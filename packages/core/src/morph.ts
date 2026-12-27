/**
 * Shape shifting: outlines that flow into one another. Each outline is sampled once as a signed
 * distance field, and a shape part way between two is the contour of their mix. So one body can
 * split into three dots and a pen can become a hammer, whatever their paths look like, with no
 * points to match up. Pure functions; every field is cached by its outline.
 */
import { contourOutlines, loopsToPath, type Field } from './contour.ts';
import { EdgeIndex } from './distance.ts';
import { parseHex, mix as mixRgb, toHex } from './color.ts';
import type { MarkPart } from './marks.ts';
import { bounds, flattenPath, insideRow, parsePath, type Bounds, type Point } from './path.ts';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** 2D affine matrix in SVG order. */
type M = [number, number, number, number, number, number];

/** Signed distance to an outline at every sample of a grid: positive inside. */
function distanceField(polys: Point[][], box: Bounds, x0: number, y0: number, step: number, n: number): Field {
  const values = new EdgeIndex(polys, box).distances({ x0, y0, step, nx: n, ny: n });
  const xs = Array.from({ length: n }, (_, i) => x0 + i * step);
  const inside = new Uint8Array(n);
  for (let j = 0; j < n; j++) {
    insideRow(polys, y0 + j * step, xs, inside);
    for (let i = 0; i < n; i++) if (!inside[i]) values[j * n + i] *= -1;
  }
  return { values, nx: n, ny: n, x0, y0, step };
}

/** A field between its samples; past its edge, the value at the edge. Written out plainly: it runs per sample per frame. */
function sample(values: Float64Array, n: number, from: number, step: number, x: number, y: number): number {
  const top = n - 1.001;
  let u = (x - from) / step, v = (y - from) / step;
  u = u < 0 ? 0 : u > top ? top : u;
  v = v < 0 ? 0 : v > top ? top : v;
  const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i;
  const p = values[k], q = values[k + n];
  return (p + (values[k + 1] - p) * a) * (1 - b) + (q + (values[k + n + 1] - q) * a) * b;
}

/** A field smoothed over a few samples: the same shape gone soft, its thin parts and notches filled out. */
function softened(field: Field, radius: number): Field {
  const { nx, ny } = field;
  let from = field.values;
  for (let pass = 0; pass < 2; pass++) {
    for (const [step, line, count] of [[1, nx, ny], [nx, 1, nx]] as const) {
      const n = step === 1 ? nx : ny, to = new Float64Array(from.length);
      for (let q = 0; q < count; q++) {
        const at = (i: number) => from[q * line + clamp(i, 0, n - 1) * step];
        let sum = 0;
        for (let i = -radius; i <= radius; i++) sum += at(i);
        for (let i = 0; i < n; i++) {
          to[q * line + i * step] = sum / (2 * radius + 1);
          sum += at(i + radius + 1) - at(i - radius);
        }
      }
      from = to;
    }
  }
  return { ...field, values: from };
}

/** How many samples lie inside `level`, those near it counted in part, so it changes smoothly. */
function areaAt(values: Float64Array, level: number, step: number): number {
  let sum = 0;
  for (let k = 0; k < values.length; k++) {
    const u = (values[k] - level) / step + 0.5;
    sum += u <= 0 ? 0 : u >= 1 ? 1 : u;
  }
  return sum;
}

const BINS = 96;
const bins = new Float64Array(BINS + 1);
/**
 * The level whose contour holds `area`. A mix of two fields shrinks half way (it can vanish), so
 * a shape is cut at the level that keeps it as large as the two it is between.
 */
function levelFor(values: Float64Array, area: number, reach: number): number {
  bins.fill(0);
  const k = BINS / (2 * reach);
  let over = 0;
  for (let i = 0; i < values.length; i++) {
    const at = (values[i] + reach) * k;
    if (at >= BINS) over++;
    else if (at > 0) bins[at | 0]++;
  }
  for (let b = BINS - 1; b >= 0; b--) {
    if (over + bins[b] >= area) return (b + 1 - clamp((area - over) / bins[b], 0, 1)) / k - reach;
    over += bins[b];
  }
  return -reach;
}

function loopArea(loop: Point[]): number {
  let area = 0;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) area += loop[j][0] * loop[i][1] - loop[i][0] * loop[j][1];
  return Math.abs(area) / 2;
}

/** Loops wound so that the nonzero rule leaves their holes open. */
function wound(loops: Point[][]): Point[][] {
  if (loops.length < 2) return loops;
  return loops.map((loop, n) => {
    let area = 0;
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) area += loop[j][0] * loop[i][1] - loop[i][0] * loop[j][1];
    const [x, y] = loop[0];
    let hole = false;
    loops.forEach((other, m) => {
      if (m === n) return;
      for (let i = 0, j = other.length - 1; i < other.length; j = i++) {
        const [xi, yi] = other[i], [xj, yj] = other[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hole = !hole;
      }
    });
    return area > 0 === hole ? [...loop].reverse() : loop;
  });
}

/** How soft a shape between two is: itself at either end, all goo for the middle of the way. */
const softness = (t: number) => {
  const x = Math.min(1, 5 * t * (1 - t));
  return x * x * (3 - 2 * x);
};

// ---------------------------------------------------------------------------
// The body, melting into a mark

export interface BodyField { sharp: Field; soft: Field; area: number }

const BODY_FROM = -14, BODY_STEP = 2, BODY_N = 65;

/** The field of a body's outline, in its own coordinates. */
export function bodyField(polys: Point[][]): BodyField {
  const sharp = distanceField(polys, bounds(polys), BODY_FROM, BODY_FROM, BODY_STEP, BODY_N);
  return { sharp, soft: softened(sharp, 3), area: areaAt(sharp.values, 0, BODY_STEP) * (BODY_STEP / MELT_STEP) ** 2 };
}

const MELT_STEP = 2.8, MELT_FROM = -8, MELT_N = 43;
const melt: Field = { values: new Float64Array(MELT_N * MELT_N), nx: MELT_N, ny: MELT_N, x0: MELT_FROM, y0: MELT_FROM, step: MELT_STEP };

/** Distance into a mark's part, from a point relative to the mark's centre. */
function partDistance(part: MarkPart, c: number, s: number, x: number, y: number): number {
  const px = (c * x + s * y - part.x) / part.scale, py = (c * y - s * x - part.y) / part.scale;
  const { box } = part;
  if (part.round) {
    const r = Math.min(box.w, box.h) / 2, mx = px - (box.x + box.w / 2), my = py - (box.y + box.h / 2);
    const ax = Math.max(0, Math.abs(mx) - (box.w / 2 - r)), ay = Math.max(0, Math.abs(my) - (box.h / 2 - r));
    return (r - Math.sqrt(ax * ax + ay * ay)) * part.scale;
  }
  const o = outlineField(part.d);
  return o ? sample(o.shape.field.values, PROP_N, PROP_FROM, PROP_STEP, (px - o.cx) / o.half, (py - o.cy) / o.half) * o.half * part.scale : -Infinity;
}

/**
 * The outline of a body part way into its marks, in viewBox units, or '' where nothing is left of
 * it. `toBody` takes a point on screen to the body's own coordinates. Close to either end it lies
 * just inside the body and the marks, which are drawn as well, so it comes and goes unseen.
 */
export function meltPath(body: BodyField, toBody: M, center: Point, marks: readonly { parts: readonly MarkPart[]; weight: number }[]): string {
  const rest = clamp(1 - marks.reduce((sum, m) => sum + m.weight, 0), 0, 1);
  const total = rest + marks.reduce((sum, m) => sum + m.weight, 0);
  const heaviest = Math.max(rest, ...marks.map((m) => m.weight)) / total;
  const turned = marks.map((m) => ({ weight: m.weight / total, parts: m.parts.map((part) => ({ part, c: Math.cos(part.turn), s: Math.sin(part.turn) })) }));
  const [a, b, c, d, e, f] = toBody, { values } = melt;
  // Soft in between, and as itself at either end. Marks run together while they are only half there.
  const soft = Math.min(1, 2.4 * (1 - heaviest)), blur = 15 * soft;
  // The parts of a mark lie apart, so its area is the sum of theirs.
  let area = (rest / total) * body.area;
  for (const mark of turned) for (const { part } of mark.parts) area += mark.weight * (part.round ? 0.86 : 0.6) * part.box.w * part.box.h * (part.scale / MELT_STEP) ** 2;
  for (let j = 0, k = 0; j < MELT_N; j++) {
    const y = MELT_FROM + j * MELT_STEP;
    for (let i = 0; i < MELT_N; i++, k++) {
      const x = MELT_FROM + i * MELT_STEP;
      const bx = a * x + c * y + e, by = b * x + d * y + f;
      let v = rest > 0 ? (rest / total) * ((soft < 1 ? (1 - soft) * sample(body.sharp.values, BODY_N, BODY_FROM, BODY_STEP, bx, by) : 0) + soft * sample(body.soft.values, BODY_N, BODY_FROM, BODY_STEP, bx, by)) : 0;
      for (const mark of turned) {
        let near = -Infinity;
        for (const { part, c: pc, s: ps } of mark.parts) {
          const far = partDistance(part, pc, ps, x - center[0], y - center[1]);
          const over = blur > 0 ? Math.max(0, blur - Math.abs(near - far)) / blur : 0;
          near = Math.max(near, far) + (over * over * blur) / 4;
        }
        v += mark.weight * (near === -Infinity ? -100 : near);
      }
      values[k] = i === 0 || j === 0 || i === MELT_N - 1 || j === MELT_N - 1 ? Math.min(v, -1) : v;
    }
  }
  const level = Math.min(1, 6 * (1 - heaviest)) * levelFor(values, area, 24) + 1.4 * heaviest ** 8;
  const loops = contourOutlines(melt, level, 0.12), sizes = loops.map(loopArea), crumb = Math.max(5, 0.06 * Math.max(...sizes));
  return loopsToPath(wound(loops.filter((_, i) => sizes[i] > crumb)));
}

// ---------------------------------------------------------------------------
// Props, turning into other props

interface Mixed { readonly field: Field; readonly soft: Float64Array; readonly area: number }
interface Outline { shape: Mixed; cx: number; cy: number; half: number }

/** A prop's grid runs a little past its outline, which spans -1..1 along its longer side. */
const PROP_N = 30, PROP_FROM = -1.32, PROP_STEP = (2 * 1.32) / (PROP_N - 1);
/** EdgeIndex is made for outlines tens of units wide. */
const PROP_SCALE = 40;
const MAX_OUTLINES = 256;
const outlines = new Map<string, Outline | null>();

/** `soft` is made when asked for: of a mixed shape it is only needed if the change is itself interrupted. */
function propField(values: Float64Array): Mixed {
  const field: Field = { values, nx: PROP_N, ny: PROP_N, x0: PROP_FROM, y0: PROP_FROM, step: PROP_STEP };
  let soft: Float64Array | undefined, area: number | undefined;
  return {
    field,
    get soft() { return (soft ??= softened(field, 3).values); },
    get area() { return (area ??= areaAt(values, 0, PROP_STEP)); },
  };
}

/** The field of an outline about the middle of its box, at a size of its own; null for one that cannot be read. */
export function outlineField(d: string): Outline | null {
  const hit = outlines.get(d);
  if (hit !== undefined) return hit;
  let made: Outline | null = null;
  try {
    const polys = flattenPath(parsePath(d, false)).filter((p) => p.length > 2);
    const b = bounds(polys), half = Math.max(b.maxX - b.minX, b.maxY - b.minY) / 2;
    if (half > 0 && Number.isFinite(half)) {
      const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2, k = PROP_SCALE / half;
      const large = polys.map((p) => p.map(([x, y]): Point => [(x - cx) * k, (y - cy) * k]));
      const field = distanceField(large, bounds(large), PROP_FROM * PROP_SCALE, PROP_FROM * PROP_SCALE, PROP_STEP * PROP_SCALE, PROP_N);
      const values = field.values.map((v) => v / PROP_SCALE);
      // Lines thinner than the grid would break up.
      if (Math.max(...values) > 0.6 * PROP_STEP) made = { shape: propField(values), cx, cy, half };
    }
  } catch { /* A host's outline that cannot be read is scaled instead of morphed. */ }
  if (outlines.size >= MAX_OUTLINES) outlines.clear();
  outlines.set(d, made);
  return made;
}

/** A piece of a prop on its way to being drawn, with its matrix in viewBox units. */
export interface PropPiece {
  /** Which part of which prop, so one that both sides show is carried over as it is. '' for a mix of two. */
  id: string;
  d: string;
  matrix: M;
  front: boolean;
  fill: string;
  ink: boolean;
  /** The field `d` was traced from, in the coordinates of `matrix`; made from `d` when missing. */
  mixed?: Mixed;
}

/** A matrix as a place, a turn, two sizes and a shear, which mix without folding over. */
const apartOf = ([a, b, c, d, x, y]: M) => {
  const w = Math.hypot(a, b) || 1e-6, turn = Math.atan2(b, a);
  return { x, y, turn, w, h: (a * d - b * c) / w, shear: (a * c + b * d) / w };
};

function mixMatrix(m: M, n: M, t: number): M {
  const p = apartOf(m), q = apartOf(n);
  let by = q.turn - p.turn;
  by -= 2 * Math.PI * Math.round(by / (2 * Math.PI));
  const turn = p.turn + by * t, c = Math.cos(turn), s = Math.sin(turn);
  const w = mix(p.w, q.w, t), h = mix(p.h, q.h, t), k = mix(p.shear, q.shear, t);
  return [c * w, s * w, c * k - s * h, s * k + c * h, mix(p.x, q.x, t), mix(p.y, q.y, t)];
}

/** A piece in the coordinates of its field. */
function centred(piece: PropPiece): { shape: Mixed; matrix: M } | null {
  if (piece.mixed) return { shape: piece.mixed, matrix: piece.matrix };
  const o = outlineField(piece.d);
  if (!o) return null;
  const [a, b, c, d, e, f] = piece.matrix;
  return { shape: o.shape, matrix: [a * o.half, b * o.half, c * o.half, d * o.half, a * o.cx + c * o.cy + e, b * o.cx + d * o.cy + f] };
}

const scaled = (piece: PropPiece, k: number): PropPiece => {
  const [a, b, c, d, e, f] = piece.matrix;
  return { ...piece, matrix: [a * k, b * k, c * k, d * k, e, f] };
};

/**
 * The props part way from `from` to `to`. A piece both show stays; the others pair up in order and
 * flow into each other, one splitting into several or several joining where the counts differ.
 * Where one side has nothing to turn into, the other's pieces grow in or shrink away.
 */
export function morphProps(from: readonly PropPiece[], to: readonly PropPiece[], t: number): PropPiece[] {
  if (!(t > 0)) return [...from];
  if (t >= 1) return [...to];
  const kept = new Set(from.filter((p) => p.id && to.some((q) => q.id === p.id)).map((p) => p.id));
  const a = from.filter((p) => !kept.has(p.id)), b = to.filter((p) => !kept.has(p.id));
  const out = to.filter((p) => kept.has(p.id));
  if (!a.length) return [...out, ...b.map((p) => scaled(p, t))];
  if (!b.length) return [...a.map((p) => scaled(p, 1 - t)), ...out];
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const p = a[Math.floor((i * a.length) / n)], q = b[Math.floor((i * b.length) / n)];
    const x = centred(p), y = centred(q);
    if (!x || !y) { out.push(scaled(t < 0.5 ? p : q, Math.abs(2 * t - 1))); continue; }
    const values = new Float64Array(PROP_N * PROP_N), soft = softness(t);
    const xs = x.shape.field.values, ys = y.shape.field.values, xq = x.shape.soft, yq = y.shape.soft;
    const kx = (1 - t) * (1 - soft), kxq = (1 - t) * soft, ky = t * (1 - soft), kyq = t * soft;
    for (let k = 0; k < values.length; k++) values[k] = kx * xs[k] + kxq * xq[k] + ky * ys[k] + kyq * yq[k];
    // Its own outline is where the field is 0, so a change that starts half way goes on from here.
    const level = soft * levelFor(values, mix(x.shape.area, y.shape.area, t), 0.6);
    for (let k = 0; k < values.length; k++) values[k] -= level;
    for (let k = 0; k < PROP_N; k++) for (const e of [k, k * PROP_N, (k + 1) * PROP_N - 1, PROP_N * (PROP_N - 1) + k]) values[e] = Math.min(values[e], -0.01);
    const mixed = propField(values);
    // Path numbers are hundredths, so a field that spans -1..1 is written at a larger size.
    const loops = wound(contourOutlines(mixed.field, 0, 0.006).map((loop) => loop.map(([lx, ly]): Point => [lx * 10, ly * 10])));
    if (!loops.length) continue;
    const m = mixMatrix(x.matrix, y.matrix, t);
    const ca = parseHex(p.fill), cb = parseHex(q.fill);
    out.push({
      id: '', d: loopsToPath(loops), matrix: m, mixed,
      // Behind the body until it is clear of it, so a cape does not pass over the face.
      front: p.front && q.front,
      fill: ca && cb ? toHex(mixRgb(ca, cb, t)) : (t < 0.5 ? p : q).fill, ink: p.ink && q.ink,
    });
  }
  return out;
}

/** What `d` of a piece is drawn with: a mixed one is written ten times its size. */
export const pieceMatrix = (piece: PropPiece): M => (piece.mixed ? scaled(piece, 0.1).matrix : piece.matrix);
