/**
 * Draws the core's frames with Skia. Nothing here touches React Native, so the same code runs on
 * CanvasKit in Node for the parity check (tools/parity).
 */
import type { AvatarFrame, Matrix } from 'open-bot-avatar';
import { ribbonPointsOf } from 'open-bot-avatar';
import type { FillType, PaintStyle, SkCanvas, SkColor, SkPaint, SkPath, Skia as SkiaValue, StrokeCap, TileMode } from '@shopify/react-native-skia';

type Skia = typeof SkiaValue;

// Skia's enums by value: importing them would load the native module.
const EVEN_ODD = 1 as FillType, STROKE = 1 as PaintStyle, ROUND = 1 as StrokeCap, CLAMP = 0 as TileMode;

/** A map that forgets what was used longest ago: outlines that change every frame never push out those in use. */
class Recent<T> {
  readonly #entries = new Map<string, T>();
  readonly #limit: number;
  readonly #drop: ((value: T) => void) | undefined;
  constructor(limit: number, drop?: (value: T) => void) {
    this.#limit = limit;
    this.#drop = drop;
  }
  get(key: string, make: () => T): T {
    let value = this.#entries.get(key);
    if (value !== undefined) this.#entries.delete(key);
    else value = make();
    this.#entries.set(key, value);
    if (this.#entries.size > this.#limit) {
      const [oldest, dropped] = this.#entries.entries().next().value as [string, T];
      this.#entries.delete(oldest);
      this.#drop?.(dropped);
    }
    return value;
  }
}

const MAX_PATHS = 2048;

export interface Painter {
  /** Draw a frame into a canvas whose units are the frame's: 100 to the avatar's width. */
  draw(canvas: SkCanvas, frame: AvatarFrame): void;
}

export function createPainter(Skia: Skia): Painter {
  // A path that is dropped may still be in a picture, which holds on to it by itself.
  const paths = new Recent<SkPath>(MAX_PATHS, (path) => path.dispose());
  const colors = new Recent<SkColor>(256);
  const fill: SkPaint = Skia.Paint();
  fill.setAntiAlias(true);
  const stroke: SkPaint = Skia.Paint();
  stroke.setAntiAlias(true);
  stroke.setStyle(STROKE);
  stroke.setStrokeCap(ROUND);

  const color = (hex: string) => colors.get(hex, () => Skia.Color(hex));
  const outline = (d: string, evenOdd = false) => paths.get(evenOdd ? `e${d}` : d, () => {
    const path = Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();
    return evenOdd ? Skia.PathBuilder.MakeFromPath(path).setFillType(EVEN_ODD).build() : path;
  });
  const matrix = ([a, b, c, d, e, f]: Matrix) => [a, c, e, b, d, f, 0, 0, 1];

  return {
    draw(canvas, frame) {
      const sections = new Map(frame.paths.map((path) => [path.id, path]));
      canvas.save();
      canvas.concat(matrix(frame.root));
      for (const shape of frame.shapes) {
        canvas.save();
        canvas.concat(matrix(shape.matrix));
        if (shape.kind === 'slice') {
          const section = sections.get(shape.path);
          fill.setColor(color(frame.color));
          if (section) canvas.drawPath(outline(section.d, section.evenOdd), fill);
        } else if (shape.kind === 'eye') {
          const { mark } = shape;
          if (mark.shape === 'arc') {
            stroke.setColor(color(frame.ink));
            stroke.setStrokeWidth(mark.strokeWidth);
            canvas.drawPath(outline(mark.d), stroke);
          } else {
            fill.setColor(color(frame.ink));
            if (mark.shape === 'path') canvas.drawPath(outline(mark.d), fill);
            else canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(mark.x, mark.y, mark.width, mark.height), mark.radius, mark.radius), fill);
          }
        } else if (shape.kind === 'emote') {
          fill.setColor(color(shape.fill));
          canvas.drawPath(outline(shape.d), fill);
        } else if (shape.kind === 'ribbon') {
          const { x1, y1, x2, y2, stops } = shape.gradient;
          const points = ribbonPointsOf(shape);
          // A live frame gives a ribbon's corners as numbers, any other as path data.
          const path = points?.length ? Skia.Path.Polygon(points.map(([x, y]) => ({ x, y })), true) : outline(shape.d);
          const shader = Skia.Shader.MakeLinearGradient({ x: x1, y: y1 }, { x: x2, y: y2 }, stops.map(color), null, CLAMP);
          fill.setColor(color(frame.color));
          fill.setShader(shader);
          canvas.drawPath(path, fill);
          fill.setShader(null);
          shader.dispose();
          if (points?.length) path.dispose();
        }
        // Any other kind is from a newer core: leave it out.
        canvas.restore();
      }
      canvas.restore();
    },
  };
}
