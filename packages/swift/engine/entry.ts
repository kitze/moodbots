/**
 * The engine the Swift package runs in JavaScriptCore: the same core as on the web, plus a flat
 * encoding of its frames. Swift asks for a frame, reads the numbers straight out of `buffer`, and
 * draws them (see Frame.swift, which is this file's other half).
 *
 * scripts/build-engine.ts bundles this into Sources/BotAvatarKit/Resources/engine.js.
 */
import { createAnimator, type Animator } from '../../core/src/animator.ts';
import { examples } from '../../core/src/examples.ts';
import { avatarColors, gallery } from '../../core/src/gallery.ts';
import { lookOf } from '../../core/src/motion.ts';
import { liveFrame, liveTransform, preparedVolume, ribbonPointsOf, type AvatarFrame, type EyeMark, type Matrix, type SurfaceEye, type ViewBasis } from '../../core/src/render.ts';
import { validateAvatar } from '../../core/src/validate.ts';
import type { AvatarDefinition, AvatarMood, AvatarState, RenderOptions } from '../../core/src/types.ts';

/** What Swift sends when an avatar's options change. */
interface Config {
  shape: string | AvatarDefinition;
  state: AvatarState;
  mood: AvatarMood;
  color?: string;
  eyeColor?: string;
  depth?: number;
  size: number;
  look?: [number, number];
  view?: [number, number];
  reducedMotion: boolean;
}

interface Avatar {
  animator: Animator;
  config: Config;
  definition: AvatarDefinition;
  /** The last frame's eyes, and the view of the bitmap Swift holds, if that can be used again. */
  eyes: string;
  painted: { view: ViewBasis; eyes: string } | null;
  /** Half the body's size each way. */
  reach: [x: number, y: number, z: number] | null;
}

/** One of a frame's operations, by its first number. Swift skips a number it does not know. */
const OP = { slice: 1, sliceEvenOdd: 2, eyePill: 3, eyeArc: 4, eyePath: 5, ribbon: 6, emote: 7 } as const;
/**
 * Set in a frame's flags: it needs another frame; that frame may come at half rate; the last bitmap
 * still fits, moved by this frame's root; the root is for moving the bitmap, not drawn into it.
 */
const MORE = 1, CALM = 2, REUSE = 4, LOOSE = 8;
/** How far the turning body may have moved, in points, before it is drawn again: as on the web. */
const VIEW_EPSILON = 0.6;

/** The most a view's change moves any point of a box this large, viewBox units. */
function viewShift(a: ViewBasis, b: ViewBasis, [x, y, z]: [number, number, number]): number {
  return Math.hypot(
    x * Math.abs(a.cY - b.cY) + z * Math.abs(a.sY - b.sY),
    y * Math.abs(a.cP - b.cP) + x * Math.abs(a.sY * a.sP - b.sY * b.sP) + z * Math.abs(a.cY * a.sP - b.cY * b.sP),
  );
}

function reachOf(definition: AvatarDefinition, depth: number | undefined): [number, number, number] {
  const { bounds: b, parts } = preparedVolume(definition, depth).vol;
  return [(b.maxX - b.minX) / 2, (b.maxY - b.minY) / 2, Math.max(0, ...parts.map((part) => part.depth / 2))];
}

const r = (n: number) => Math.round(n * 20);
/** Two pairs of eyes with one key look the same. */
const eyesKey = (eyes: SurfaceEye[]) => eyes.map(({ mark, dx, dy }) =>
  `${r(dx)},${r(dy)},${mark.shape === 'pill' ? `${r(mark.width)},${r(mark.height)}` : mark.d}`).join('|');

const byId = new Map([...examples, ...gallery].map((d) => [d.id, d]));
const avatars = new Map<number, Avatar>();
let nextAvatar = 1;

let buffer = new Float64Array(16_384);
let at = 0;
const put = (n: number) => {
  if (at >= buffer.length) {
    const grown = new Float64Array(buffer.length * 2);
    grown.set(buffer);
    buffer = grown;
  }
  buffer[at++] = n;
};
const putMatrix = (m: Matrix) => { for (let i = 0; i < 6; i++) put(m[i]); };

/**
 * Outlines go over as text once and are then named by a slot, where Swift keeps the parsed path.
 * The least recently used one gives up its slot, so outlines that change every frame (a morph)
 * never push out those in use, and the cache stays bounded.
 */
const MAX_PATHS = 4096;
const slots = new Map<string, number>();
let fresh: string[] = [];
function putPath(d: string) {
  let slot = slots.get(d);
  if (slot !== undefined) {
    slots.delete(d);
    slots.set(d, slot);
    put(slot);
    return;
  }
  if (slots.size >= MAX_PATHS) {
    const oldest = slots.keys().next().value as string;
    slot = slots.get(oldest) as number;
    slots.delete(oldest);
  } else slot = slots.size;
  slots.set(d, slot);
  fresh.push(d);
  // Negative: the next outline of the text belongs in this slot.
  put(-slot - 1);
}

const colors = new Map<string, number>();
function rgb(hex: string): number {
  let n = colors.get(hex);
  if (n === undefined) {
    if (colors.size >= 512) colors.clear();
    colors.set(hex, n = Number.parseInt(hex.slice(1), 16));
  }
  return n;
}

function putEye(matrix: Matrix, mark: EyeMark) {
  const start = at;
  put(mark.shape === 'pill' ? OP.eyePill : mark.shape === 'arc' ? OP.eyeArc : OP.eyePath);
  put(0);
  putMatrix(matrix);
  if (mark.shape === 'pill') { put(mark.x); put(mark.y); put(mark.width); put(mark.height); put(mark.radius); }
  else {
    putPath(mark.d);
    if (mark.shape === 'arc') put(mark.strokeWidth);
  }
  buffer[start + 1] = at - start;
}

function putHeader(flags: number, root: Matrix, color: string, ink: string) {
  at = 0;
  fresh = [];
  put(0);
  put(flags);
  putMatrix(root);
  put(rgb(color));
  put(rgb(ink));
  buffer[0] = at;
}

/** Write a frame to `buffer` and return the outlines Swift has not seen, one a line. */
function encode(frame: AvatarFrame, flags: number): string {
  putHeader(flags, frame.root, frame.color, frame.ink);
  const paths = new Map(frame.paths.map((p) => [p.id, p]));
  for (const shape of frame.shapes) {
    const start = at;
    if (shape.kind === 'slice') {
      const path = paths.get(shape.path);
      if (!path) continue;
      put(path.evenOdd ? OP.sliceEvenOdd : OP.slice);
      put(0);
      putMatrix(shape.matrix);
      putPath(path.d);
    } else if (shape.kind === 'eye') {
      putEye(shape.matrix, shape.mark);
      continue;
    } else if (shape.kind === 'emote') {
      put(OP.emote);
      put(0);
      putMatrix(shape.matrix);
      putPath(shape.d);
      put(rgb(shape.fill));
    } else if (shape.kind === 'ribbon') {
      const points = ribbonPointsOf(shape) ?? [];
      const g = shape.gradient;
      put(OP.ribbon);
      put(0);
      putMatrix(shape.matrix);
      put(g.x1); put(g.y1); put(g.x2); put(g.y2);
      put(g.stops.length);
      for (const stop of g.stops) put(rgb(stop));
      for (const [x, y] of points) { put(x); put(y); }
    } else continue;
    buffer[start + 1] = at - start;
  }
  buffer[0] = at;
  return fresh.join('\n');
}

function definitionOf(shape: string | AvatarDefinition): AvatarDefinition {
  if (typeof shape === 'string') {
    const known = byId.get(shape);
    if (!known) throw new Error(`No avatar is called "${shape}"`);
    return known;
  }
  const result = validateAvatar(shape);
  if (!result.ok) throw new Error(`Invalid avatar definition: ${result.errors.join('; ')}`);
  return result.value;
}

const colorOf = (color: string | undefined, id: string) => color ?? avatarColors[id];

const engine = {
  get buffer() { return buffer; },
  /** Take in an avatar's options, making it on its first call (id 0). Returns its id. */
  configure(id: number, json: string): number {
    const config = JSON.parse(json) as Config;
    const known = avatars.get(id);
    // The same definition object again keeps what the core has prepared for it.
    const same = known && JSON.stringify(known.config.shape) === JSON.stringify(config.shape);
    const definition = same ? known.definition : definitionOf(config.shape);
    if (known) {
      known.config = config;
      known.definition = definition;
      known.painted = known.reach = null;
      return id;
    }
    avatars.set(nextAvatar, { animator: createAnimator(), config, definition, eyes: '', painted: null, reach: null });
    return nextAvatar++;
  },
  destroy(id: number) { avatars.delete(id); },
  /** The frame an avatar shows now: `now` in ms drives its easing, `time` in seconds its motion. */
  frame(id: number, now: number, time: number): string {
    const avatar = avatars.get(id);
    if (!avatar) throw new Error(`No avatar ${id}`);
    const { definition, config: c } = avatar;
    const look = lookOf({ state: c.state, mood: c.mood });
    const step = avatar.animator.step({
      now, state: look.state, mood: look.mood, reducedMotion: c.reducedMotion,
      target: c.look ? { x: c.look[0], y: c.look[1] } : null,
    });
    const next = liveTransform(definition, {
      color: colorOf(c.color, definition.id), eyeColor: c.eyeColor, depth: c.depth, size: c.size,
      state: look.state, mood: look.mood, stateAge: step.stateAge, motionBlend: step.motionBlend,
      time, gaze: step.gaze, reducedMotion: c.reducedMotion,
      view: c.view && { yaw: c.view[0], pitch: c.view[1] },
    });
    const eyes = eyesKey(next.eyes);
    const calm = !step.moving && look.mood !== 'happy' && (look.state === 'idle' || look.state === 'waiting' || look.state === 'done')
      && eyes === avatar.eyes && !next.hasOverlay;
    avatar.eyes = eyes;
    const flags = (!c.reducedMotion || step.moving ? MORE : 0) | (calm ? CALM : 0);
    if (next.hasOverlay) {
      avatar.painted = null;
      return encode(next.buildFrame(), flags);
    }
    avatar.reach ??= reachOf(definition, c.depth);
    if (avatar.painted?.eyes === eyes && viewShift(next.view, avatar.painted.view, avatar.reach) * c.size < 100 * VIEW_EPSILON) {
      putHeader(flags | REUSE | LOOSE, next.root, next.color, next.ink);
      return '';
    }
    avatar.painted = { view: next.view, eyes };
    return encode(next.buildFrame(), flags | LOOSE);
  },
  /** One frame from plain render options, with every cross-section unless `live`. */
  still(json: string): string {
    const { shape, live, ...options } = JSON.parse(json) as RenderOptions & { shape: string | AvatarDefinition; live?: boolean };
    const definition = definitionOf(shape);
    const given = { ...options, color: colorOf(options.color, definition.id) };
    // A size too large to skip anything still has ribbons come as points rather than text.
    return encode(liveFrame(definition, live ? given : { ...given, size: 1e6 }), 0);
  },
};

export type Engine = typeof engine;

(globalThis as { BotAvatarEngine?: Engine }).BotAvatarEngine = engine;
