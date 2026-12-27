/**
 * The outline of one eye for any look. The plain pill, the happy arc and the flat slit of a
 * waiting bot are each walked as a closed outline from the top centre, clockwise, at even steps;
 * mixing them point by point gives every shape in between, so a change of state or mood morphs
 * the eyes instead of swapping them. The slit lies inside the room validation keeps for the arc.
 */
import type { EyeLook, EyeShape } from './motion.ts';
import type { Point } from './path.ts';
import { HAPPY_ARC } from './validate.ts';

/** Where one eye is drawn this frame, in its face plane (viewBox units). */
export interface EyeSpot {
  /** Centre, gaze included. */
  x: number;
  y: number;
  /** Neutral size. */
  w: number;
  h: number;
  /** Height of the pill after blink and squint, and how far that moves it down. */
  open: number;
  shift: number;
}

/** Points per outline. */
const STEPS = 40;
/** The slit: as long as the happy arc is wide, this thick (both as shares of the eye's width), tipped this far. */
const SLIT = { length: 1.9, thick: 0.5, tip: 0.2 } as const;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** `count` points at even steps along a closed polyline, the first one at its first point. */
function resample(pts: Point[], count: number): Point[] {
  const n = pts.length;
  const at: number[] = [0];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    at.push(at[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = at[n];
  const out: Point[] = [];
  let i = 0;
  for (let k = 0; k < count; k++) {
    const s = (k / count) * total;
    while (i < n - 1 && at[i + 1] < s) i++;
    const a = pts[i], b = pts[(i + 1) % n];
    const u = at[i + 1] > at[i] ? (s - at[i]) / (at[i + 1] - at[i]) : 0;
    out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
  }
  return out;
}

/** An arc of a circle as points, from angle `from` to `to` (radians, y down), ends included. */
function sweep(cx: number, cy: number, r: number, from: number, to: number, steps: number): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

/** The pill: a stadium `w` wide and `h` tall about (cx, cy), from the top centre, clockwise. */
function pill(cx: number, cy: number, w: number, h: number): Point[] {
  const r = Math.min(w, h) / 2;
  const fx = w / 2 - r, fy = h / 2 - r;
  const q = Math.PI / 2;
  return [
    [cx, cy - h / 2] as Point,
    ...sweep(cx + fx, cy - fy, r, -q, 0, 6),
    ...sweep(cx + fx, cy + fy, r, 0, q, 6),
    ...sweep(cx - fx, cy + fy, r, q, 2 * q, 6),
    ...sweep(cx - fx, cy - fy, r, 2 * q, 3 * q, 6),
  ];
}

/** The happy arc as an outline: its stroke's two edges and round ends, from the top centre, clockwise. */
function arc(e: EyeSpot): Point[] {
  const hw = e.w * HAPPY_ARC.halfWidth, base = e.y + e.h * HAPPY_ARC.base, peak = e.y - e.h * HAPPY_ARC.peak;
  const r = (e.w * HAPPY_ARC.stroke) / 2;
  // The centre line and its upward normal at s (0 = left end, 1 = right end).
  const at = (s: number): { p: Point; n: Point } => {
    const m = 1 - s;
    const x = e.x + hw * (2 * s - 1), y = (m * m + s * s) * base + 2 * m * s * peak;
    const tx = 2 * hw, ty = 2 * (2 * s - 1) * (base - peak);
    const len = Math.hypot(tx, ty);
    return { p: [x, y], n: [ty / len, -tx / len] };
  };
  const edge = (from: number, to: number, side: 1 | -1): Point[] => {
    const pts: Point[] = [];
    for (let i = 0; i <= 8; i++) {
      const { p, n } = at(from + ((to - from) * i) / 8);
      pts.push([p[0] + n[0] * r * side, p[1] + n[1] * r * side]);
    }
    return pts;
  };
  const end = (s: 0 | 1): Point[] => {
    const { p, n } = at(s);
    const up = Math.atan2(n[1], n[0]);
    // Round the end from the upper edge to the lower one, the long way round its tip.
    return s === 1 ? sweep(p[0], p[1], r, up, up + Math.PI, 8) : sweep(p[0], p[1], r, up + Math.PI, up + 2 * Math.PI, 8);
  };
  return [...edge(0.5, 1, 1), ...end(1), ...edge(1, 0, -1), ...end(0), ...edge(0, 0.5, 1)];
}

/** The slit: a thin capsule lying almost flat, both eyes tipped the same way; a blink thins it. */
function slit(e: EyeSpot): Point[] {
  const length = e.w * SLIT.length, thick = e.w * SLIT.thick * clamp(e.open / e.h, 0.3, 1);
  const cos = Math.cos(SLIT.tip), sin = Math.sin(SLIT.tip);
  return pill(0, 0, length, thick).map(([x, y]) => [e.x + x * cos - y * sin, e.y + x * sin + y * cos]);
}

/** Whether a look is exactly the plain pill or exactly the happy arc: those are drawn as before. */
export function plainLook(look: EyeLook): 'pill' | 'arc' | null {
  if (look.arc >= 1) return 'arc';
  return look.arc <= 0 && look.slit <= 0 ? 'pill' : null;
}

/** The outline of one eye, closed, clockwise from the top: the pill, the arc and the slit mixed by the look. */
export function eyeOutline(look: EyeLook, e: EyeSpot): Point[] {
  const a = clamp(look.arc, 0, 1), s = clamp(look.slit, 0, 1 - a);
  const shapes: [number, Point[]][] = [[1 - a - s, pill(e.x, e.y + e.shift, e.w, e.open)], [a, arc(e)], [s, slit(e)]];
  const out: Point[] = Array.from({ length: STEPS }, () => [0, 0]);
  for (const [weight, shape] of shapes) {
    if (weight <= 0) continue;
    resample(shape, STEPS).forEach(([x, y], i) => {
      out[i][0] += x * weight;
      out[i][1] += y * weight;
    });
  }
  return out;
}

const f = (n: number) => {
  const r = Math.round(n * 100) / 100;
  return (Object.is(r, -0) ? 0 : r).toString();
};

/** A smooth closed path through an outline: a quadratic per point, joined at the midpoints. Absolute M, Q and Z only. */
export function outlinePath(pts: Point[]): string {
  const n = pts.length;
  const mid = (i: number): Point => {
    const a = pts[i % n], b = pts[(i + 1) % n];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  const start = mid(n - 1);
  let d = `M${f(start[0])} ${f(start[1])}`;
  for (let i = 0; i < n; i++) {
    const m = mid(i);
    d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f(m[0])} ${f(m[1])}`;
  }
  return `${d}Z`;
}

/** The path of one eye for a look that is neither the plain pill nor the plain arc. */
export function eyePath(look: EyeLook, e: EyeSpot): string {
  return outlinePath(eyeOutline(look, e));
}

// ---------------------------------------------------------------------------
// Expressions

/** Points per outline of an expression's eye: enough for a star's tips. */
const FINE = 72;

/** A closed outline with its corners rounded off, resampled: neighbours averaged a few times. */
function soft(poly: Point[], passes: number): Point[] {
  let pts = resample(poly, FINE);
  for (let k = 0; k < passes; k++) {
    pts = pts.map(([x, y], i) => {
      const a = pts[(i + FINE - 1) % FINE], b = pts[(i + 1) % FINE];
      return [(a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * y + b[1]) / 4];
    });
  }
  return pts;
}

const spokes = (count: number, outer: number, inner: number, cy = 0): Point[] =>
  Array.from({ length: 2 * count }, (_, i) => {
    const a = (Math.PI * i) / count - Math.PI / 2, r = i % 2 ? inner : outer;
    return [Math.cos(a) * r, cy + Math.sin(a) * r];
  });

function heart(): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < 60; i++) {
    const a = (Math.PI * 2 * i) / 60;
    pts.push([1.04 * Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 15 - 0.08]);
  }
  return pts;
}

const X = 0.3, XO = 0.98;
/** The shapes a pill can give way to, in eye widths about its centre, clockwise from the top; the nose is at +x. */
const SHAPES: Record<'chevron' | 'heart' | 'star' | 'cross' | 'block' | 'shade', Point[]> = {
  chevron: soft([[-0.55, -1.05], [1, -0.18], [1, 0.18], [-0.55, 1.05], [-0.98, 0.62], [0.1, 0], [-0.98, -0.62]], 3),
  heart: soft(heart(), 1),
  star: soft(spokes(5, 1.2, 0.56, 0.06), 2),
  cross: soft([[0, -X * 1.4], [XO - X, -XO], [XO, -XO + X], [X * 1.4, 0], [XO, XO - X], [XO - X, XO], [0, X * 1.4], [X - XO, XO], [-XO, XO - X], [-X * 1.4, 0], [-XO, X - XO], [X - XO, -XO]], 2),
  block: soft([[0, -0.95], [0.95, -0.95], [0.95, 0.95], [-0.95, 0.95], [-0.95, -0.95]], 1),
  shade: soft([[0, -0.78], [1.02, -0.78], [1.0, 0.1], [0.62, 0.86], [-0.5, 0.86], [-0.98, 0.3], [-1.02, -0.78]], 3),
};
const SHAPE_NAMES = Object.keys(SHAPES) as (keyof typeof SHAPES)[];
/** Half the room an eye may fill, in eye widths and heights: that of the happy arc and the pill, plus a hair. */
const ROOM_X = 1.1, ROOM_Y = 0.54;

/**
 * The outline of one eye of an expression. `open` is what blinking and squinting leave of its
 * height, 0..1; `side` is 1 for the eye on the viewer's left and -1 for the right one, mirrored.
 */
export function faceOutline(look: EyeLook, shape: EyeShape, e: EyeSpot, open: number, side: 1 | -1): Point[] {
  const { w, h } = e;
  const spot: EyeSpot = { x: 0, y: 0, w, h, open: h, shift: 0 };
  const rest = Math.max(0, 1 - look.arc - look.slit - shape.closed - SHAPE_NAMES.reduce((sum, name) => sum + shape[name], 0));
  const pts: Point[] = Array.from({ length: FINE }, () => [0, 0]);
  const add = (weight: number, from: () => Point[], unit = 1) => {
    if (weight > 0) from().forEach(([x, y], i) => { pts[i][0] += x * weight * unit; pts[i][1] += y * weight * unit; });
  };
  add(rest, () => resample(pill(0, 0, w * Math.max(0.1, shape.sx), h * Math.max(0.05, shape.sy)), FINE));
  add(look.arc, () => resample(arc(spot), FINE));
  add(look.slit, () => resample(slit(spot), FINE).map(([x, y]) => [x * side, y]));
  // A shut eye: the happy arc upside down, still clockwise from the top.
  add(shape.closed, () => resample(arc(spot).map(([x, y]): Point => [-x, -y]), FINE).map((_, i, all) => all[(i + FINE / 2) % FINE]));
  for (const name of SHAPE_NAMES) add(shape[name], () => SHAPES[name], w);

  let top = Infinity, bottom = -Infinity, reach = 1e-6;
  for (const [x, y] of pts) {
    if (y < top) top = y;
    if (y > bottom) bottom = y;
    if (Math.abs(x) > reach) reach = Math.abs(x);
  }
  const tall = bottom - top, thin = Math.min(tall, 0.42 * w);
  const upper = top + clamp(shape.lid, 0, 1) * tall, lower = bottom - clamp(shape.cheek, 0, 1) * tall * 0.42;
  const mid = (upper + lower) / 2 + 0.1 * tall;
  const keep = Math.max(open, tall > 0 ? (0.42 * w) / tall : 1);
  const size = Math.max(0, shape.size);
  const turn = shape.turn, cos = Math.cos(turn), sin = Math.sin(turn);
  const out = pts.map(([px, py]): Point => {
    let x = px, y = py;
    // The lids: the outline is pressed onto a sloped line above and an arched one below.
    const low = lower - clamp(shape.cheek, 0, 1) * tall * 0.16 * (1 - (x / reach) ** 2);
    y = Math.min(y, low);
    y = Math.max(y, Math.min(upper + shape.tilt * x, Math.max(low, bottom - thin) - (low < bottom - thin ? thin * 0.5 : 0)));
    if (keep < 1) y = mid + (y - mid) * keep;
    x *= size;
    y *= size;
    const rx = x * cos - y * sin + shape.dx * w, ry = x * sin + y * cos + shape.dy * h;
    return [e.x + side * clamp(rx, -ROOM_X * w, ROOM_X * w), e.y + clamp(ry, -ROOM_Y * h, ROOM_Y * h)];
  });
  // Mirroring turned the right eye's outline anticlockwise: walk it the other way.
  return side === 1 ? out : [out[0], ...out.slice(1).reverse()];
}
