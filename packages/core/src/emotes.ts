/**
 * Emotes: the small props an expression shows round the body or on the face (a letter z, a tear,
 * a pan, a cape). An emote is a value, like a mark (see marks.ts): an id and a function that lays
 * its parts out for one moment. Unlike a mark it leaves the body where it is. A pose lists its
 * emotes with how far each is out; render.ts places and colors the parts.
 */
import { noise } from './noise.ts';
import type { Bounds, Point } from './path.ts';

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const frac = (v: number) => v - Math.floor(v);
const f = (n: number) => {
  const r = Math.round(n * 100) / 100;
  return (Object.is(r, -0) ? 0 : r).toString();
};

export interface EmotePart {
  /** A filled outline about its own centre, in absolute M, L, C, Q and Z. Keep it from frame to frame and move the part. */
  d: string;
  x: number;
  y: number;
  /** Radians. */
  turn?: number;
  scale?: number;
  /** Width against height. */
  stretch?: number;
  /** A hex color, the eyes' `ink`, the `body`'s own color or its `accent`. A color too close to the body's is moved apart from it. */
  fill: string;
  /** Keep `fill` as it is, for a part that lies on another part rather than beside the body. */
  fixed?: boolean;
  /** On the face, in the plane of this eye. Without it the part stays beside the body, which moves without it. */
  on?: 0 | 1;
  /** Behind the body. */
  behind?: boolean;
}

export interface EmoteContext {
  /** Seconds, on the avatar's own offset: the clock its pose runs on. 0 when `still`. */
  time: number;
  still: boolean;
  /** Size of the body against a typical one: lengths beside the body are multiplied by it. */
  k: number;
  bounds: Bounds;
  /** Each eye as it is drawn, gaze included: centre and neutral size. */
  eyes: readonly { x: number; y: number; w: number; h: number }[];
  /**
   * A point `gap` (times `k`) outside the outline in a direction from the middle of the body:
   * degrees, 0 = right, -90 = up. It clears what lies within `spread` radians to either side.
   */
  at(degrees: number, gap?: number, spread?: number): Point;
  /** Where a repeating motion is, 0..1; `rest` under reduced motion. */
  cycle(period: number, offset?: number, rest?: number): number;
  /** A sine of this period; 0 under reduced motion. */
  wave(period: number, phase?: number): number;
}

/** @experimental With states of a host's own: the shape of an emote may change in a minor release. */
export interface AvatarEmote {
  id: string;
  parts(ctx: EmoteContext): EmotePart[];
}

/** An emote in a pose and how far it is out, 0..1. */
export interface PoseEmote {
  emote: AvatarEmote;
  weight: number;
}

/** Props turning into others: what they were, what they become (either may be turning itself) and how far, 0..1. */
export interface EmoteSwap {
  from: readonly PoseEmote[] | EmoteSwap;
  to: readonly PoseEmote[] | EmoteSwap;
  t: number;
}

// ---------------------------------------------------------------------------
// Outlines, about (0, 0)

const poly = (...pts: Point[]) => `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;
const oval = (rx: number, ry = rx, cx = 0, cy = 0, hole = false) => {
  const a = 0.5523 * rx, b = 0.5523 * ry, p = (x: number, y: number) => `${f(cx + (hole ? -x : x))} ${f(cy + y)}`;
  return `M${p(0, -ry)}C${p(a, -ry)} ${p(rx, -b)} ${p(rx, 0)}C${p(rx, b)} ${p(a, ry)} ${p(0, ry)}C${p(-a, ry)} ${p(-rx, b)} ${p(-rx, 0)}C${p(-rx, -b)} ${p(-a, -ry)} ${p(0, -ry)}Z`;
};
const box = (w: number, h: number, r: number, cx = 0, cy = 0) => {
  const x = w / 2, y = h / 2, p = (a: number, b: number) => `${f(cx + a)} ${f(cy + b)}`;
  return `M${p(-x + r, -y)}L${p(x - r, -y)}Q${p(x, -y)} ${p(x, -y + r)}L${p(x, y - r)}Q${p(x, y)} ${p(x - r, y)}L${p(-x + r, y)}Q${p(-x, y)} ${p(-x, y - r)}L${p(-x, -y + r)}Q${p(-x, -y)} ${p(-x + r, -y)}Z`;
};
/** A line of some width through points, with round ends and joints. */
const line = (width: number, ...pts: Point[]) => pts.slice(1).map((b, i) => {
  const a = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, r = width / 2;
  const ux = ((b[0] - a[0]) / len) * r, uy = ((b[1] - a[1]) / len) * r, p = (x: number, y: number) => `${f(x)} ${f(y)}`, c = 1.32;
  return `M${p(a[0] + uy, a[1] - ux)}L${p(b[0] + uy, b[1] - ux)}C${p(b[0] + uy + ux * c, b[1] - ux + uy * c)} ${p(b[0] - uy + ux * c, b[1] + ux + uy * c)} ${p(b[0] - uy, b[1] + ux)}L${p(a[0] - uy, a[1] + ux)}C${p(a[0] - uy - ux * c, a[1] + ux - uy * c)} ${p(a[0] + uy - ux * c, a[1] - ux - uy * c)} ${p(a[0] + uy, a[1] - ux)}Z`;
}).join('');
const bow = (width: number, r: number, from: number, to: number, steps = 7, cx = 0, cy = 0) =>
  line(width, ...Array.from({ length: steps + 1 }, (_, i): Point => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  }));
const spark = (r: number, n = 4, inner = 0.36) => {
  // Points with hollow sides: each side bends in to the inner radius.
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n - Math.PI / 2, m = a + Math.PI / n, b = a + TAU / n;
    if (!i) d = `M${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}`;
    d += `Q${f(Math.cos(m) * r * inner)} ${f(Math.sin(m) * r * inner)} ${f(Math.cos(b) * r)} ${f(Math.sin(b) * r)}`;
  }
  return `${d}Z`;
};
const starD = (r: number) => poly(...Array.from({ length: 10 }, (_, i): Point => {
  const a = (Math.PI * i) / 5 - Math.PI / 2, q = i % 2 ? r * 0.5 : r;
  return [Math.cos(a) * q, Math.sin(a) * q];
}));

const HEART = 'M0 5.4C-2.2 3.4 -6 0.8 -6 -2.2C-6 -4.6 -4.4 -5.8 -2.8 -5.8C-1.6 -5.8 -0.6 -5.2 0 -4C0.6 -5.2 1.6 -5.8 2.8 -5.8C4.4 -5.8 6 -4.6 6 -2.2C6 0.8 2.2 3.4 0 5.4Z';
const DROP = 'M0 -5C1 -2.8 3 -0.6 3 1.6C3 3.6 1.7 4.8 0 4.8C-1.7 4.8 -3 3.6 -3 1.6C-3 -0.6 -1 -2.8 0 -5Z';
const PUFF = `${oval(3.4, 3.2, -2.6, 0.8)}${oval(3.8, 3.8, 1, -0.6)}${oval(2.6, 2.5, 4.4, 1.3)}`;
const FLAME = 'M0.6 -7.5C1.6 -4.4 5 -2.4 5 1.8C5 5 2.8 7 0 7C-2.8 7 -5 5 -5 2C-5 0 -4 -1.4 -2.8 -2.6C-2.4 -1.6 -2 -1.2 -1.4 -1C-0.6 -3 -1 -5.4 0.6 -7.5Z';
const EMBER = 'M0.3 -3.4C1 -1.8 2.5 -0.8 2.5 1.2C2.5 2.8 1.4 3.6 0 3.6C-1.4 3.6 -2.5 2.8 -2.5 1.2C-2.5 -0.6 -0.6 -1.6 0.3 -3.4Z';
const NOTE = `${oval(3.1, 2.5, -2.4, 4.6)}${line(1.5, [0, 4.4], [0, -5.6])}M-0.7 -6.3C1.6 -5.6 4.8 -4.4 4.4 0.4C3.4 -1.4 1.6 -2 -0.7 -2.2Z`;
const NOTES = `${oval(2.8, 2.3, -5, 4.6)}${oval(2.8, 2.3, 3.6, 3.2)}${line(1.4, [-2.9, 4.4], [-2.9, -4.4])}${line(1.4, [5.7, 3], [5.7, -5.8])}${poly([-3.6, -5.2], [6.4, -6.8], [6.4, -3.6], [-3.6, -2])}`;
const ZED = line(1.9, [-2.7, -3.1], [2.7, -3.1], [-2.7, 3.1], [2.7, 3.1]);
const BANG_BAR = 'M-1.7 -7.2C-1.7 -9.4 1.7 -9.4 1.7 -7.2L1.1 0.6C1 2 -1 2 -1.1 0.6Z';
const QUESTION = `${bow(2.4, 3.5, -190, 60, 8, 0, -3.4)}${line(2.4, [1.7, -0.4], [0, 1.4], [0, 2.4])}`;
const PEN = 'M-7.4 7.4L-6.4 3.4L3.4 -6.4C4 -7 5 -7 5.6 -6.4L6.4 -5.6C7 -5 7 -4 6.4 -3.4L-3.4 6.4Z';
const LENS_RING = `${oval(6, 6)}${oval(4.2, 4.2, 0, 0, true)}`;
const HAMMER = `${line(2.4, [0, -2], [0, 10])}`;
const PHONE = 'M-7 -3.4C-7 -6 -4.8 -7.4 -3.2 -6.6L-1.6 -4C-1 -3 -1.6 -2.4 -2.4 -1.6C-1.6 0.4 -0.4 1.6 1.6 2.4C2.4 1.6 3 1 4 1.6L6.6 3.2C7.4 4.8 6 7 3.4 7C-2 6.6 -6.6 2 -7 -3.4Z';
const BULB = 'M-2.4 5.2L-2.4 3.6C-3.6 2.4 -5.2 1 -5.2 -1.8C-5.2 -4.8 -2.8 -7 0 -7C2.8 -7 5.2 -4.8 5.2 -1.8C5.2 1 3.6 2.4 2.4 3.6L2.4 5.2Z';
const SNOW = [0, 60, 120].map((a) => {
  const r = (a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const at = (x: number, y: number): Point => [x * c - y * s, x * s + y * c];
  return line(1.3, at(-6, 0), at(6, 0)) + [-1, 1].map((q) => line(1.1, at(q * 5.4, -2), at(q * 3.4, 0), at(q * 5.4, 2))).join('');
}).join('');
const VEIN = [0, 90, 180, 270].map((a) => {
  const r = (a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const at = (x: number, y: number): Point => [x * c - y * s, x * s + y * c];
  return line(1.9, at(1.5, -5.4), at(1.9, -1.9), at(5.4, -1.5));
}).join('');
const PETAL = 'M0 0C-3 -2.4 -3 -6.4 0 -9C3 -6.4 3 -2.4 0 0Z';
const BRACKET = line(1.9, [2.2, -4], [-2, 0], [2.2, 4]);
const HORN = 'M-3.6 3.4C-3.4 -0.4 -2 -3.8 2.8 -6.4C3.6 -6.8 4.2 -6 3.8 -5.2C2.8 -2.6 3.2 0.4 3.8 3.4Z';
const ARROW = `${bow(2, 5.2, 20, 150, 6)}${poly([-7.8, 3.4], [-1.9, 4.6], [-6, -0.6])}`;

const C = {
  water: '#45b4ff', love: '#ff4f81', gold: '#ffc02e', red: '#ff4238', blush: '#ff7096', ice: '#74d0ff', flame: '#ff7a1a',
  steel: '#93a1b5', wood: '#bd7f45', green: '#2fc566', violet: '#9d7bff', dream: '#8ea2ff', fog: '#a9b4c4', white: '#ffffff', dark: '#4a5263',
} as const;
const CONFETTI = [C.red, C.gold, C.green, C.water, C.violet, C.love];

/** Swells in and out over a cycle, so a particle that repeats is nothing where it starts again. */
const puff = (p: number) => Math.sin(Math.PI * clamp(p, 0, 1)) ** 0.7;
const pop = (p: number) => clamp(p / 0.18, 0, 1) * clamp((1 - p) / 0.3, 0, 1);

/** `count` particles that leave from an angle and drift, each its share of the cycle behind the last. */
function drift(c: EmoteContext, count: number, period: number, make: (p: number, i: number) => EmotePart): EmotePart[] {
  return Array.from({ length: count }, (_, i) => make(c.cycle(period, i / count, (i + 0.6) / count), i));
}

const emote = (id: string, parts: AvatarEmote['parts']): AvatarEmote => ({ id, parts });
/** A prop that keeps its place at one spot beside the body: parts about that spot, in units of `k`. */
const prop = (id: string, degrees: number, gap: number, make: (c: EmoteContext) => EmotePart[]): AvatarEmote => emote(id, (c) => {
  const [x, y] = c.at(degrees, gap);
  return make(c).map((p) => ({ ...p, x: x + p.x * c.k, y: y + p.y * c.k, scale: (p.scale ?? 1) * c.k }));
});

export const EMOTES = {
  // ---- work
  code: prop('code', -48, 7, (c) => {
    const on = c.still || c.cycle(1) < 0.55 ? 1 : 0.35;
    const tap = 0.7 * Math.abs(c.wave(0.36));
    return [
      { d: BRACKET, x: -6.4 - tap, y: 0, fill: 'accent' },
      { d: BRACKET, x: 6.4 + tap, y: 0, turn: Math.PI, fill: 'accent' },
      { d: line(1.9, [1.5, -4.4], [-1.5, 4.4]), x: 0, y: 0, scale: on, fill: 'accent' },
    ];
  }),
  lens: emote('lens', (c) => {
    const [x, y] = c.at(-38 + 16 * c.wave(3.2), 5);
    return [
      { d: line(2.8, [4.4, 4.4], [9.4, 9.4]), x, y, scale: c.k, fill: C.wood },
      { d: LENS_RING, x, y, scale: c.k, fill: C.steel },
      { d: bow(1.1, 2.6, 190, 270, 4), x, y, scale: c.k, fill: C.steel },
    ];
  }),
  book: prop('book', 90, -1, (c) => {
    // One page turns over the spread, narrowing to its edge half way.
    const p = c.cycle(2.6, 0, 0.25), flip = Math.cos(Math.PI * clamp((p - 0.45) / 0.5, 0, 1));
    const page = 'M0 -4.6C2.6 -6.4 7 -6.4 9.6 -5.2L9.6 4C7 2.8 2.6 2.8 0 4.6Z';
    return [
      { d: 'M0 -3.4C-3 -5.4 -8 -5.4 -11 -4L-11 6.2C-8 4.8 -3 4.8 0 6.8C3 4.8 8 4.8 11 6.2L11 -4C8 -5.4 3 -5.4 0 -3.4Z', x: 0, y: 0, fill: 'accent' },
      { d: page, x: 0, y: -0.6, stretch: -1, fill: '#fffaf0', fixed: true },
      { d: page, x: 0, y: -0.6, fill: '#fffaf0', fixed: true },
      { d: page, x: 0, y: -0.9, stretch: Math.abs(flip) < 0.04 ? 0.04 : flip, fill: '#e4dccb', fixed: true },
    ];
  }),
  pencil: prop('pencil', 32, 6, (c) => {
    const p = c.cycle(1.8, 0, 0.7), run = clamp(p / 0.8, 0, 1), x = -7 + 12 * run;
    return [
      { d: line(1.6, [0, 0], [12, 0]), x: -7, y: 8.6, stretch: Math.max(0.02, run), scale: 1, fill: 'accent' },
      { d: PEN, x: x + 7.4, y: 0.6 + 0.9 * c.wave(0.3), fill: C.gold },
      { d: poly([-7.4, 7.4], [-6.4, 3.4], [-3.4, 6.4]), x: x + 7.4, y: 0.6 + 0.9 * c.wave(0.3), fill: C.dark, fixed: true },
    ];
  }),
  ping: emote('ping', (c) => {
    const [x, y] = c.at(-46, 5);
    const ring = (r: number) => `${oval(r)}${oval(r - 1.5, r - 1.5, 0, 0, true)}`;
    return [
      { d: oval(2.1), x, y, scale: c.k, fill: 'accent' },
      ...[4.6, 7.8].map((r, i) => ({ d: ring(r), x, y, scale: c.k * (0.86 + 0.14 * c.wave(1.2, -i * 1.3)) * (c.still ? 1 : clamp(1.7 * Math.sin(Math.PI * c.cycle(1.2, i * 0.3)), 0, 1)), fill: 'accent' })),
    ];
  }),
  pan: prop('pan', 20, 10, (c) => {
    // The pancake goes up and over as the pan jerks.
    const p = c.cycle(1.5, 0, 0.42), air = p < 0.75 ? 4 * (p / 0.75) * (1 - p / 0.75) : 0;
    const tip = 0.16 * c.wave(1.5, 0.6);
    return [
      { d: 'M-7 -1.8L7 -1.8C7.2 1.6 5.6 3.2 3 3.2L-3 3.2C-5.6 3.2 -7.2 1.6 -7 -1.8Z', x: 0, y: 6, turn: tip, fill: C.dark },
      { d: line(2.2, [6, -0.8], [13, -2.8]), x: 0, y: 6, turn: tip, fill: C.wood },
      { d: box(9.6, 2.6, 1.3), x: 0, y: 3.4 - 13 * air, turn: air ? TAU * (p / 0.75) : 0, fill: C.gold },
    ];
  }),
  hammer: prop('hammer', 4, 3, (c) => {
    const p = c.cycle(0.9, 0, 0.2);
    // Up slowly, down fast, a rest on the nail.
    const up = p < 0.55 ? Math.sin((Math.PI / 2) * (p / 0.55)) : Math.max(0, 1 - ((p - 0.55) / 0.13) ** 2);
    const hit = p > 0.66 ? 1 - (p - 0.66) / 0.34 : 0;
    const turn = -1.35 + 1.15 * up;
    return [
      { d: HAMMER, x: 5, y: 4, turn, fill: C.wood },
      { d: `${box(12, 5, 1.4, -0.6, -4)}`, x: 5, y: 4, turn, fill: C.steel },
      ...[-150, -90, -30].map((a) => ({ d: line(1.4, [3, 0], [6, 0]), x: 1, y: 10, turn: (a * Math.PI) / 180, scale: hit, fill: C.gold })),
    ];
  }),
  bug: emote('bug', (c) => {
    // It crawls to and fro over the top of the body, looking where it goes.
    const deg = -62 + 34 * c.wave(4.2), [x, y] = c.at(deg, 3.4);
    const ahead = c.at(deg + 1.5, 3.4), way = Math.atan2(ahead[1] - y, ahead[0] - x);
    const going = c.still ? 1 : Math.cos((TAU * c.time) / 4.2);
    const step = 0.22 * c.wave(0.22);
    const legs = [-1, 0, 1].map((q) => line(1.1, [q * 2.6, 0], [q * 3.6 - 0.6, 4.6])).join('');
    return [
      { d: legs, x, y, turn: way + step, scale: c.k * 0.95, fill: C.dark },
      { d: `${oval(5, 3.6)}`, x, y, turn: way, scale: c.k * 0.95, fill: C.red },
      { d: oval(2.3, 2.5, 5, 0.2), x, y, turn: way, stretch: going >= 0 ? 1 : -1, scale: c.k * 0.95, fill: C.dark },
      { d: `${oval(0.9, 0.9, -1.6, -0.8)}${oval(0.9, 0.9, 1.2, 0.8)}`, x, y, turn: way, scale: c.k * 0.95, fill: C.dark, fixed: true },
    ];
  }),
  waves: emote('waves', (c) => [0, 1, 2].map((i) => {
    const [x, y] = c.at(-20, 3.4 + 4 * i);
    // They come in from outside.
    const on = c.still ? 1 : 0.86 + 0.18 * Math.sin(TAU * c.cycle(1.1, i / 3));
    return { d: bow(1.9, 5 + 2.4 * i, -38, 38, 5, -5 - 2.4 * i, 0), x, y, turn: -0.35, scale: c.k * on, fill: 'accent' };
  })),
  bubble: prop('bubble', -46, 9, (c) => [
    { d: 'M-6 -6.4L6 -6.4C9 -6.4 10.4 -4.6 10.4 -2.2L10.4 0.8C10.4 3.4 9 5 6 5L-2 5L-7 9C-7.8 9.6 -8.6 9 -8.4 8.2L-7.4 4.8C-9.4 4.4 -10.4 3 -10.4 0.8L-10.4 -2.2C-10.4 -4.6 -9 -6.4 -6 -6.4Z', x: 0, y: 0, scale: 1 + 0.03 * c.wave(0.46), fill: 'accent' },
    // A voice: bars that rise and fall.
    ...[-5, -1.7, 1.7, 5].map((x, i) => ({ d: box(1.9, 7, 0.95), x, y: -0.7, stretch: 1 / (0.35 + 0.5 * Math.abs(c.wave(0.5 + 0.13 * i, i * 1.7)) + (c.still ? 0.2 + 0.15 * (i % 3) : 0)), scale: 0.35 + 0.5 * Math.abs(c.wave(0.5 + 0.13 * i, i * 1.7)) + (c.still ? 0.2 + 0.15 * (i % 3) : 0), fill: C.white, fixed: true })),
  ]),
  phone: prop('phone', -40, 7, (c) => {
    const ring = c.still ? 0 : clamp(Math.sin(TAU * c.cycle(1.6)) * 3, 0, 1), turn = 0.24 * ring * Math.sin(TAU * c.time * 9);
    return [
      { d: PHONE, x: 0, y: 0, turn: turn + 0.1, scale: 1.05, fill: C.green },
      ...[6.4, 9.4].map((r) => ({ d: bow(1.5, r, -72, -18, 4), x: -1, y: 0, scale: c.still ? 1 : ring, fill: C.green })),
    ];
  }),
  sync: prop('sync', -46, 7, (c) => {
    const turn = c.still ? 0.5 : TAU * c.cycle(1.7);
    return [0, Math.PI].map((a) => ({ d: ARROW, x: 0, y: 0, turn: turn + a, fill: 'accent' }));
  }),
  spinner: emote('spinner', (c) => Array.from({ length: 8 }, (_, i) => {
    const [x, y] = c.at(-46, 6), a = (TAU * i) / 8, lead = frac(c.cycle(1.05, 0, 0) - i / 8);
    return { d: oval(1.75), x: x + Math.cos(a) * 6.4 * c.k, y: y + Math.sin(a) * 6.4 * c.k, scale: c.k * (0.42 + 0.85 * (1 - lead) ** 2), fill: 'accent' };
  })),

  // ---- feelings
  bursts: emote('bursts', (c) => [-128, -108, -72, -52].map((a, i) => {
    const p = c.cycle(0.8, i % 2 ? 0.5 : 0, 0.4), [x, y] = c.at(a, 3 + 6 * p);
    return { d: line(2, [-2.4, 0], [2.4, 0]), x, y, turn: (a * Math.PI) / 180, scale: c.k * puff(p), fill: C.gold };
  })),
  vein: prop('vein', -50, 3, (c) => [{ d: VEIN, x: 0, y: 0, turn: 0.12, scale: 1 + 0.16 * c.wave(0.62), fill: C.red }]),
  grumble: emote('grumble', (c) => drift(c, 2, 2.2, (p, i) => {
    const [x, y] = c.at(-34 - 20 * i, 4 + 8 * p);
    return { d: PUFF, x, y, scale: c.k * 0.85 * puff(p), fill: C.fog };
  })),
  steam: emote('steam', (c) => [-150, -30].flatMap((a, side) => drift(c, 3, 0.75, (p, i) => {
    const [x, y] = c.at(a, 1 + 16 * p);
    return { d: oval(3.6), x, y: y - 3 * p + (i - 1) * 1.5, stretch: side ? 1 : -1, scale: c.k * (0.4 + 0.75 * p) * pop(p), fill: C.fog };
  }))),
  fire: emote('fire', (c) => [-112, -90, -68].map((a, i) => {
    const [x, y] = c.at(a, 1.5), lick = 1 + 0.14 * c.wave(0.34, i * 2.1);
    return { d: FLAME, x, y: y - 2 * lick * c.k, turn: 0.09 * c.wave(0.5, i), stretch: 1 / lick, scale: c.k * lick * (i === 1 ? 1.35 : 0.95), fill: i === 1 ? C.red : C.flame, behind: true };
  })),
  sigh: emote('sigh', (c) => drift(c, 1, 3, (p) => {
    const q = clamp((p - 0.45) / 0.5, 0, 1), [x, y] = c.at(24, 3 + 9 * q);
    return { d: PUFF, x, y, scale: c.k * 0.9 * (c.still ? 0.9 : puff(q)), fill: C.fog };
  })),
  bangs: prop('bangs', -50, 8, (c) => [-3.4, 3.4].map((x, i) => {
    const jump = Math.abs(c.wave(0.42, i * 0.9));
    return { d: `${BANG_BAR}${oval(1.75, 1.75, 0, 4.6)}`, x, y: 1.5 - 2.6 * jump, turn: i ? 0.2 : -0.06, fill: C.red };
  })),
  bang: prop('bang', -62, 9, (c) => {
    const p = c.cycle(1.7, 0, 1), hop = p < 0.25 ? Math.sin(Math.PI * (p / 0.25)) : 0;
    return [{ d: `${BANG_BAR}${oval(1.9, 1.9, 0, 5)}`, x: 0, y: 1 - 4 * hop, turn: 0.12, scale: 1.18, fill: C.gold }];
  }),
  gasp: emote('gasp', (c) => [-140, -90, -40].map((a) => {
    const [x, y] = c.at(a, 5 + 1.4 * c.wave(0.9));
    return { d: line(2.1, [-3, 0], [3, 0]), x, y, turn: (a * Math.PI) / 180, scale: c.k, fill: 'accent' };
  })),
  bolt: emote('bolt', (c) => [-138, -42].map((a, i) => {
    const [x, y] = c.at(a, 7), flash = c.still ? 1 : 0.72 + 0.28 * Math.sign(c.wave(0.44, i * Math.PI));
    return { d: 'M1.6 -7.6L-4 1L-0.6 1L-1.8 7.6L4.2 -1.6L0.6 -1.6L3.4 -7.6Z', x, y, turn: i ? 0.35 : -0.35, scale: c.k * flash, fill: C.gold };
  })),
  question: prop('question', -56, 9, (c) => [{ d: `${QUESTION}${oval(1.6, 1.6, 0, 6)}`, x: 0, y: 0.8 * c.wave(1.9), turn: 0.24 * c.wave(1.9, 0.6), scale: 1.12, fill: 'accent' }]),
  glint: prop('glint', -32, 3, (c) => {
    const p = c.cycle(2.6, 0, 0.2), on = c.still ? 1 : p < 0.4 ? Math.sin(Math.PI * (p / 0.4)) : 0;
    return [{ d: spark(6.4), x: 0, y: 0, turn: 0.9 * (p < 0.4 ? p : 0.4), scale: on, fill: C.gold }];
  }),
  medal: prop('medal', -44, 6, (c) => [
    { d: starD(7), x: 0, y: 0, turn: 0.18 * c.wave(2.2), scale: 1 + 0.06 * c.wave(1.1), fill: C.gold },
  ]),
  hearts: emote('hearts', (c) => drift(c, 3, 2.7, (p, i) => {
    const [x, y] = c.at([-38, -66, -128][i], 3 + 12 * p);
    return { d: HEART, x: x + 1.8 * Math.sin(TAU * p + i), y, turn: 0.2 * Math.sin(TAU * p + i * 2), scale: c.k * [1.05, 0.75, 0.85][i] * pop(p), fill: C.love };
  })),
  blush: emote('blush', (c) => c.eyes.map(({ x, y, w, h }, i) => ({
    d: oval(1, 0.56), x: x + (i ? 0.42 : -0.42) * w, y: y + 0.62 * h, scale: w * 0.86 * (1 + 0.07 * c.wave(1.3)), fill: C.blush, on: i as 0 | 1,
  }))),
  tear: emote('tear', (c) => {
    const { x, y, w, h } = c.eyes[1], p = c.cycle(3.2, 0, 0.4);
    return [{ d: DROP, x: x + 0.3 * w, y: y + h * (0.28 + 1.5 * p * p), scale: (w / 5.8) * 0.8 * pop(p), fill: C.water, on: 1 }];
  }),
  tears: emote('tears', (c) => c.eyes.flatMap(({ x, y, w, h }, i) => {
    const out = (i ? 0.45 : -0.45) * w;
    return drift(c, 3, 0.95, (p) => ({ d: DROP, x: x + out * (1 + 1.6 * p), y: y + h * (0.2 + 1.7 * p * p), turn: (i ? -0.35 : 0.35) * (1 - p), scale: (w / 5.8) * 0.88 * pop(p), fill: C.water, on: i as 0 | 1 }));
  })),
  sweat: emote('sweat', (c) => drift(c, 3, 1.15, (p, i) => {
    const a = [-150, -42, -20][i], [x, y] = c.at(a, 2 + 8 * p);
    return { d: DROP, x, y: y + 5 * p * p, turn: (a * Math.PI) / 180 + Math.PI / 2, scale: c.k * 0.82 * pop(p), fill: C.water };
  })),
  bead: emote('bead', (c) => {
    // One big drop that slides down the side of the head.
    const p = c.cycle(3.4, 0, 0.35), [x, y] = c.at(-44, 2.4);
    return [{ d: DROP, x, y: y + 10 * c.k * p * p, scale: c.k * 1.25 * pop(p), fill: C.water }];
  }),
  phew: emote('phew', (c) => drift(c, 2, 3.4, (p, i) => {
    const q = clamp((p - 0.1) / 0.7, 0, 1), [x, y] = c.at(28 - 10 * i, 3 + 11 * q);
    return { d: PUFF, x, y: y - 3 * q, scale: c.k * (0.7 + 0.3 * q) * puff(q), fill: C.fog };
  })),

  // ---- vibes
  zzz: emote('zzz', (c) => drift(c, 3, 3.3, (p) => {
    const [x, y] = c.at(-54, 3);
    return { d: ZED, x: x + (12 * p + 1.6 * Math.sin(TAU * p)) * c.k, y: y - 17 * p * c.k, turn: 0.2 * Math.sin(TAU * p), scale: c.k * (0.6 + 0.75 * p) * pop(p), fill: C.dream };
  })),
  doze: emote('doze', (c) => drift(c, 1, 3.6, (p) => {
    const [x, y] = c.at(-50, 4 + 7 * p);
    return { d: ZED, x, y, turn: 0.15, scale: c.k * 1.05 * puff(p), fill: C.dream };
  })),
  yawn: emote('yawn', (c) => {
    const p = c.cycle(4, 0, 0.5), q = clamp((p - 0.2) / 0.45, 0, 1), [x, y] = c.at(-28, 4 + 5 * q);
    const r = 5.6;
    return [{ d: `${oval(r)}${oval(r - 1.7, r - 1.7, 0, 0, true)}`, x, y, scale: c.k * (0.3 + 0.9 * q) * puff(q), fill: C.dream }];
  }),
  dots: prop('dots', -50, 6, (c) => [-5.4, 0, 5.4].map((x, i) => ({ d: oval(1.8), x, y: 0, scale: c.still ? 1 : 0.5 + 0.5 * clamp(3 * Math.sin(Math.PI * c.cycle(3)) - i * 0.8, 0, 1), fill: C.fog }))),
  lotus: emote('lotus', (c) => {
    const [x, y] = c.at(-90, 1.5), open = 1 + 0.05 * c.wave(6);
    return [[-62, C.love, 0.85], [62, C.love, 0.85], [-32, '#ff8fb0', 1], [32, '#ff8fb0', 1], [0, C.love, 1.1]].map(([a, fill, s]) => ({ d: PETAL, x, y: y + 1, turn: ((a as number) * open * Math.PI) / 180, scale: c.k * 1.05 * (s as number), fill: fill as string }));
  }),
  aura: emote('aura', (c) => {
    const { minX, maxX, maxY } = c.bounds, x = (minX + maxX) / 2, w = (maxX - minX) / 2;
    return drift(c, 3, 4.2, (p) => {
      const r = w * (0.45 + 0.62 * p), b = r - 1.6 * (1 - 0.5 * p);
      return { d: `${oval(r, r * 0.2)}${oval(b, b * 0.2 - 0.5, 0, 0, true)}`, x, y: maxY + 5, scale: pop(p) > 0.02 ? 1 : 0, fill: C.violet, behind: true };
    });
  }),
  notes: emote('notes', (c) => drift(c, 3, 2.1, (p, i) => {
    const [x, y] = c.at([-36, -140, -64][i], 4 + 10 * p);
    return { d: i === 1 ? NOTES : NOTE, x: x + 2 * Math.sin(TAU * p * 1.5), y, turn: 0.28 * Math.sin(TAU * p * 1.5 + i), scale: c.k * pop(p), fill: [C.violet, C.love, C.water][i] };
  })),
  note: prop('note', -44, 7, (c) => [{ d: NOTES, x: 0, y: -1.4 * Math.abs(c.wave(1.9)), turn: 0.16 * c.wave(1.9), scale: 1.05, fill: 'accent' }]),
  confetti: emote('confetti', (c) => {
    const { minX, maxX, minY, maxY } = c.bounds;
    return drift(c, 18, 2.3, (p, i) => {
      const side = noise(97, i), x = minX - 6 + (maxX - minX + 12) * side;
      return { d: i % 3 ? box(5.4, 3.4, 0.7) : oval(2.2), x: x + 2.5 * Math.sin(TAU * p + i * 2), y: minY - 12 + (maxY - minY + 10) * p, turn: TAU * p * (i % 2 ? 1 : -1) + i, stretch: i % 3 ? Math.max(0.35, Math.abs(Math.cos(TAU * p * 1.5 + i))) : 1, scale: c.k * pop(p), fill: CONFETTI[i % 6],
        // What falls past the face falls behind it.
        behind: i % 2 === 0 || Math.abs(side - 0.5) < 0.42 };
    });
  }),
  flag: emote('flag', (c) => {
    const [x, y] = c.at(-12, 5), turn = 0.3 + 0.34 * c.wave(0.66), curl = c.wave(0.5);
    const d = `M0 -14C3 ${f(-16 - 1.4 * curl)} 7 ${f(-12 + 1.4 * curl)} 11 ${f(-14 + curl)}L11 ${f(-6 + curl)}C7 ${f(-4 + 1.4 * curl)} 3 ${f(-8 - 1.4 * curl)} 0 -6Z`;
    return [
      { d, x, y, turn, scale: c.k, fill: C.red },
      { d: line(1.7, [0, -14], [0, 7]), x, y, turn, scale: c.k, fill: C.wood },
    ];
  }),
  haha: emote('haha', (c) => [-158, -186, -22, 6].map((a, i) => {
    const p = c.cycle(0.8, i % 2 ? 0.5 : 0, i % 2 ? 0.3 : 0.45), [x, y] = c.at(a, 1 + 9 * p);
    return { d: DROP, x, y: y + 8 * p * p, turn: (i < 2 ? 1 : -1) * (0.9 + 0.5 * p), scale: c.k * (i % 2 ? 0.6 : 0.85) * pop(p), fill: C.water };
  })),
  twink: emote('twink', (c) => {
    const p = c.cycle(2.4, 0, 0.3), on = c.still ? 1 : p < 0.5 ? Math.sin(Math.PI * (p / 0.5)) : 0, [x, y] = c.at(-24, 4 + 3 * on);
    return [{ d: starD(5.6), x, y, turn: 0.5 * p, scale: c.k * on, fill: C.gold }];
  }),
  idea: prop('idea', -62, 9, (c) => [
    { d: BULB, x: 0, y: 0, turn: 0.1 * c.wave(2.4), fill: C.gold },
    { d: box(4.8, 2.2, 0.8, 0, 6.9), x: 0, y: 0, turn: 0.1 * c.wave(2.4), fill: C.steel },
    ...[-160, -125, -90, -55, -20].map((a) => ({ d: line(1.3, [8, 0], [10.4, 0]), x: 0, y: -1.8, turn: (a * Math.PI) / 180, scale: 1 + 0.09 * c.wave(0.8), fill: C.gold })),
  ]),
  horns: emote('horns', (c) => [-114, -66].map((a, i) => {
    const [x, y] = c.at(a, 0, 0);
    return { d: HORN, x, y: y - 1.4 * c.k, turn: (i ? 0.12 : -0.12) + 0.05 * c.wave(1.4), stretch: i ? 1 : -1, scale: c.k * 1.25, fill: C.red };
  })),
  monocle: emote('monocle', (c) => {
    const { x, y, w } = c.eyes[1], r = 1.52;
    return [
      { d: line(0.42, [1.06, 1.06], [2.15, 2.3]), x, y, scale: w, fill: C.wood, on: 1 },
      { d: `${oval(r)}${oval(r - 0.32, r - 0.32, 0, 0, true)}`, x, y, scale: w, fill: C.gold, on: 1 },
    ];
  }),
  stars: emote('stars', (c) => {
    // They circle over the head: the far half of the ring passes behind it.
    const { minX, maxX } = c.bounds, [, y] = c.at(-90, 3), x = (minX + maxX) / 2, r = clamp((maxX - minX) * 0.42, 16, 32);
    return Array.from({ length: 4 }, (_, i) => {
      const a = TAU * c.cycle(1.9, i / 4, i / 4 + 0.08), near = Math.sin(a);
      return { d: starD(4.6), x: x + r * Math.cos(a), y: y + 4.6 * near, turn: a, scale: c.k * (0.85 + 0.22 * near), fill: C.gold, behind: near < 0 };
    });
  }),
  pixels: emote('pixels', (c) => {
    const step = c.still ? 3 : Math.floor(c.time * 9), { minX, maxX, minY, maxY } = c.bounds;
    return Array.from({ length: 7 }, (_, i) => {
      const q = (n: number) => noise(311 + i, step * 3 + n), right = i % 2 === 0;
      return { d: box(1, 1, 0), x: right ? maxX - 5 + 11 * q(0) : minX + 5 - 11 * q(0), y: minY + (maxY - minY) * q(1), stretch: 1.4 + 3 * q(2), scale: (q(2) > 0.35 ? 2.6 : 0.9) * c.k, fill: [C.love, '#25d9e8', 'accent'][i % 3] };
    });
  }),
  snow: emote('snow', (c) => [[-46, 7, 1], [-142, 5, 0.68], [-12, 5, 0.6]].map(([a, gap, s], i) => {
    const [x, y] = c.at(a, gap);
    return { d: SNOW, x, y, turn: 0.35 * c.wave(5, i * 2), scale: c.k * s * (1 + 0.05 * c.wave(1.7, i)), fill: C.ice };
  })),
  shades: emote('shades', (c) => {
    const [l, r] = c.eyes, half = (r.x - l.x) / 2;
    return [
      { d: line(1.7, [0, 0], [half, 0]), x: l.x, y: l.y - 0.45 * l.w, fill: 'ink', on: 0 },
      { d: line(1.7, [-half, 0], [0, 0]), x: r.x, y: r.y - 0.45 * r.w, fill: 'ink', on: 1 },
      { d: line(1.7, [0, 0], [-1.75 * l.w, -0.6]), x: l.x, y: l.y - 0.45 * l.w, fill: 'ink', on: 0 },
      { d: line(1.7, [0, 0], [1.75 * r.w, -0.6]), x: r.x, y: r.y - 0.45 * r.w, fill: 'ink', on: 1 },
      ...c.eyes.map(({ x, y, w }, i) => ({ d: line(0.2, [-0.5, 0.12], [-0.12, -0.42]), x: x + (0.1 + 0.3 * c.wave(2.8)) * w, y, scale: w, fill: C.fog, fixed: true, on: i as 0 | 1 })),
    ];
  }),
  cape: emote('cape', (c) => {
    const { minX, maxX, minY, maxY } = c.bounds, w = maxX - minX, h = maxY - minY, x = (minX + maxX) / 2;
    const a = 3 * c.wave(1.5), b = 3 * c.wave(1.5, 1.4), top = -h * 0.2, end = h * 0.5 + 1;
    const d = `M${f(-w * 0.24)} ${f(top)}L${f(w * 0.24)} ${f(top)}C${f(w * 0.5)} ${f(top + h * 0.2)} ${f(w * 0.56 + 6)} ${f(end * 0.4)} ${f(w * 0.56 + 11 + a)} ${f(end - 3 + b * 0.5)}` +
      `C${f(w * 0.3 + 8)} ${f(end + 4 + b)} ${f(w * 0.2)} ${f(end - 5 - a)} 0 ${f(end + 1 + a)}C${f(-w * 0.2)} ${f(end + 6 + b)} ${f(-w * 0.36 - 5)} ${f(end - 5 + a)} ${f(-w * 0.52 - 7 + b * 0.6)} ${f(end - 1)}C${f(-w * 0.56 - 3)} ${f(end * 0.4)} ${f(-w * 0.5)} ${f(top + h * 0.2)} ${f(-w * 0.24)} ${f(top)}Z`;
    return [{ d, x, y: (minY + maxY) / 2, fill: C.red, behind: true }];
  }),
  thrust: emote('thrust', (c) => {
    const { minX, maxX, maxY } = c.bounds, x = (minX + maxX) / 2, w = clamp((maxX - minX) / 70, 0.6, 1.1);
    const lick = 1 + 0.16 * c.wave(0.16) + 0.08 * c.wave(0.27, 1);
    return [
      { d: FLAME, x, y: maxY + 7 * lick, turn: Math.PI, stretch: 1.25 / lick, scale: 2.3 * w * lick, fill: C.flame, behind: true },
      { d: EMBER, x, y: maxY + 7 * lick, turn: Math.PI, stretch: 1.25 / lick, scale: 2.3 * w * lick, fill: C.gold, fixed: true, behind: true },
      ...[-1, 1].flatMap((side) => drift(c, 2, 0.7, (p, i) => ({ d: oval(3.4), x: x + side * (9 + 15 * p) * w, y: maxY + 7 - 3 * p + i, scale: (0.7 + 0.7 * p) * w * pop(p), fill: C.fog }))),
    ];
  }),
  sparkles: emote('sparkles', (c) => [[-40, 7, 1], [-140, 6, 0.75], [-84, 5, 0.55], [18, 6, 0.6], [168, 5, 0.5]].map(([a, gap, s], i) => {
    const [x, y] = c.at(a, gap);
    return { d: spark(7.4, 4, 0.2), x, y, turn: 0.2 * c.wave(3, i), scale: c.k * s * (c.still ? 1 : 0.55 + 0.45 * c.wave(1.25, i * 2.2)), fill: C.gold };
  })),
} satisfies Record<string, AvatarEmote>;

// ---------------------------------------------------------------------------
// In a pose, and in a frame

const byId = (a: PoseEmote, b: PoseEmote) => (a.emote.id < b.emote.id ? -1 : a.emote.id > b.emote.id ? 1 : 0);

/** The emotes of a pose part way between two, as blendMarks does marks. */
export function blendEmotes(a: readonly PoseEmote[], b: readonly PoseEmote[], mix: (x: number, y: number) => number): PoseEmote[] {
  const weight = (list: readonly PoseEmote[], id: string) => list.find((m) => m.emote.id === id)?.weight ?? 0;
  return [...b, ...a.filter((m) => !b.some((n) => n.emote.id === m.emote.id))]
    .map(({ emote: e }) => ({ emote: e, weight: mix(weight(a, e.id), weight(b, e.id)) }))
    .filter((m) => m.weight > 0)
    .sort(byId);
}

/** The emotes a state's pose gave, one per id with a weight that counts, in the order of their ids. */
export function poseEmotes(given: unknown): PoseEmote[] {
  if (!Array.isArray(given)) return [];
  const out: PoseEmote[] = [];
  for (const entry of given as (Partial<PoseEmote> | null)[]) {
    const e = entry?.emote, weight = entry?.weight;
    if (typeof e?.id !== 'string' || typeof e.parts !== 'function') continue;
    if (typeof weight !== 'number' || !(weight > 0) || out.some((m) => m.emote.id === e.id)) continue;
    out.push({ emote: e, weight: Math.min(1, weight) });
  }
  return out.sort(byId);
}

/** How far `polys` reach from (cx, cy) in the direction (ux, uy); 0 where they do not. */
function reach(polys: Point[][], cx: number, cy: number, ux: number, uy: number): number {
  let far = 0;
  for (const p of polys) {
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const ex = p[i][0] - p[j][0], ey = p[i][1] - p[j][1], den = ux * ey - uy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const x = p[j][0] - cx, y = p[j][1] - cy, t = (x * ey - y * ex) / den, s = (x * uy - y * ux) / den;
      if (t > far && s >= 0 && s <= 1) far = t;
    }
  }
  return far;
}

/** The body at rest is seen turned and from a little above, so its outline lies a touch inside the drawing's. */
const NEAR = 1.5;

/** Every part of a pose's emotes at one moment, grown to their weight. */
export function emoteParts(
  list: readonly PoseEmote[],
  body: { bounds: Bounds; polys: Point[][]; eyes: EmoteContext['eyes']; seed: number; time: number; still: boolean },
): (EmotePart & { id: string })[] {
  const { bounds: b, polys, still } = body;
  const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
  const time = still ? 0 : body.time + noise(body.seed, 7) * 10;
  const k = 1.24 * clamp(Math.min(b.maxX - b.minX, b.maxY - b.minY) / 66, 0.84, 1.1);
  const ctx: EmoteContext = {
    time, still, bounds: b, eyes: body.eyes,
    k,
    at(degrees, gap = 0, spread = 0.12) {
      const a = (degrees * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a);
      // The farthest of three rays a few degrees apart, so a notch in the outline does not swallow a prop.
      const far = Math.max(...[-spread, 0, spread].map((q) => reach(polys, cx, cy, Math.cos(a + q), Math.sin(a + q))));
      return [cx + ux * (far + NEAR + gap * k), cy + uy * (far + NEAR + gap * k)];
    },
    cycle: (period, offset = 0, rest = 0.5) => (still ? frac(rest) : frac(time / period + offset)),
    wave: (period, phase = 0) => (still ? 0 : Math.sin((TAU * time) / period + phase)),
  };
  return list.flatMap(({ emote: e, weight }) => e.parts(ctx).map((part, i) => ({ ...part, id: `${e.id}-${i}`, scale: (part.scale ?? 1) * weight })));
}

const boxes = new Map<string, { x: number; y: number; w: number; h: number }>();
/** The hull of an outline's own points, which holds its curves. */
export function emoteBox(d: string, field?: unknown): { x: number; y: number; w: number; h: number } {
  // A mixed outline is written ten times the size of its field (see morph.ts).
  if (field) return { x: -13.2, y: -13.2, w: 26.4, h: 26.4 };
  const hit = boxes.get(d);
  if (hit) return hit;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  (d.match(/-?\d+(?:\.\d+)?/g) ?? []).forEach((v, i) => {
    const n = Number(v);
    if (i % 2) { y0 = Math.min(y0, n); y1 = Math.max(y1, n); }
    else { x0 = Math.min(x0, n); x1 = Math.max(x1, n); }
  });
  const box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  if (boxes.size >= 256) boxes.clear();
  boxes.set(d, box);
  return box;
}
