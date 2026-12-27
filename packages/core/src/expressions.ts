/**
 * Expressions: 58 more states by name, each with eyes, a motion and mostly a prop of its own. They
 * are written like a host's own states (see AvatarStateDefinition), so they mount, blend and draw
 * the same way, in every renderer. Nothing here has a mouth or brows: the eyes' lids and shapes,
 * the way the body carries itself and the emotes (emotes.ts) say it.
 *
 * A motion keeps to waves and eased cycles, so no field jumps from one frame to the next
 * (glitching aside), and to `t`, which stands still under reduced motion.
 */
import { EMOTES } from './emotes.ts';
import type { AvatarStateDefinition, EyeShape, Pose, StateContext } from './motion.ts';
import { blinkAt, noise } from './noise.ts';
import type { AvatarExpression } from './types.ts';

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (u: number) => { const x = clamp(u, 0, 1); return x * x * (3 - 2 * x); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const frac = (v: number) => v - Math.floor(v);

const PLAIN: EyeShape = {
  sx: 1, sy: 1, size: 1, dx: 0, dy: 0, turn: 0, lid: 0, tilt: 0, cheek: 0,
  closed: 0, chevron: 0, heart: 0, star: 0, cross: 0, block: 0, shade: 0,
};
type Eye = Partial<EyeShape>;
type Face = readonly [EyeShape, EyeShape];
/** Both eyes alike, or the left and the right one. */
const face = (left: Eye, right: Eye = left): Face => [{ ...PLAIN, ...left }, { ...PLAIN, ...right }];
/** The happy arcs are the renderer's own; they are one look for both eyes. */
const ARCS = { arc: 1, slit: 0 };
const NONE = { arc: 0, slit: 0 };

type Emote = keyof typeof EMOTES;
const emotes = (...names: Emote[]) => names.map((name) => ({ emote: EMOTES[name], weight: 1 }));

/** Where a repeating motion is, 0..1; `still` under reduced motion. */
const cycle = (c: StateContext, period: number, still = 0) => (c.reducedMotion ? still : frac(c.t / period));
/** A smooth rise and fall between `a` and `b` of a cycle, flat at both ends. */
const bump = (p: number, a: number, b: number) => (p <= a || p >= b ? 0 : Math.sin((Math.PI * (p - a)) / (b - a)) ** 2);
/** Up over `a`..`b`, held, and back down over `c`..`d`. */
const hold = (p: number, a: number, b: number, c: number, d: number) => smooth((p - a) / (b - a)) * (1 - smooth((p - c) / (d - c)));
/** Quick looks from one thing to the next, each held a moment. */
function dart(c: StateContext, slot: number, n: number, wide: number, tall: number, low = 0): [number, number] {
  if (c.reducedMotion) return [0, low];
  const s = Math.floor(c.t / slot), e = smooth((c.t - s * slot) / Math.min(0.13, slot / 2));
  const to = (k: number, q: number) => noise(c.seed, n + k * 3 + q) * 2 - 1;
  return [mix(to(s - 1, 0), to(s, 0), e) * wide, low + mix(to(s - 1, 1), to(s, 1), e) * tall];
}
/** A hop: in the air over the first part of a cycle, pressed flat round the landing. */
function hop(p: number, height: number, squash: number): Pick<Pose, 'lift' | 'sx' | 'sy'> {
  const air = 4 * p * (1 - p), land = smooth(1 - Math.min(p, 1 - p) / 0.16);
  return { lift: -height * air, sy: 1 - squash * land + 0.035 * air, sx: 1 + 0.8 * squash * land - 0.02 * air };
}

type Make = (c: StateContext) => Partial<Pose>;

const POSES: Record<AvatarExpression, Make> = {
  // ---- At work
  // Low lids on a screen, a fast line of glances, fingers drumming.
  coding: (c) => {
    const p = cycle(c, 1.7, 0.4), run = smooth(p / 0.82) * (1 - smooth((p - 0.86) / 0.14));
    return {
      pitch: c.base.pitch - 0.1, roll: 0.8 * c.wave(3.4), lift: -0.5 * Math.abs(c.wave(0.36)), sy: 1 - 0.01 * Math.abs(c.wave(0.36)),
      gazeX: -0.9 + 1.8 * run, gazeY: 0.45, face: face({ sx: 1.3, sy: 0.66, dy: 0.06, lid: 0.12 }), emotes: emotes('code'),
    };
  },
  // One eye huge behind the glass.
  researching: (c) => ({
    yaw: c.base.yaw + 0.16 + 0.12 * c.wave(3.2), roll: 5 + 2 * c.wave(3.2, 0.6), pitch: c.base.pitch + 0.04, sy: 1 + 0.01 * c.wave(2.6),
    gazeX: 0.6 + 0.3 * c.wave(3.2), gazeY: -0.35 + 0.3 * c.wave(3.2, 1.5), face: face({ sy: 0.72, lid: 0.22 }, { sx: 1.95, sy: 0.72 }), emotes: emotes('lens'),
  }),
  // Heavy lids sweeping a page line by line.
  reading: (c) => {
    const p = cycle(c, 2.6, 0.3), run = frac(p * 3), e = run < 0.84 ? run / 0.84 : 1 - smooth((run - 0.84) / 0.16);
    return {
      pitch: c.base.pitch - 0.16, roll: -2 + 0.8 * c.wave(5.2), sy: 1 + 0.01 * c.wave(3.6), sx: 1 - 0.006 * c.wave(3.6),
      gazeX: -0.8 + 1.6 * e, gazeY: 0.75, face: face({ sx: 1.25, sy: 0.62, dy: 0.1, lid: 0.42 }), emotes: emotes('book'),
    };
  },
  // Leaning into the line, tongue out if it had one.
  writing: (c) => {
    const p = cycle(c, 1.8, 0.7), run = smooth(p / 0.8) * (1 - smooth((p - 0.82) / 0.18));
    return {
      yaw: c.base.yaw + 0.22, pitch: c.base.pitch - 0.08, roll: 8 + 1.6 * run, shift: 0.5 * c.wave(0.3), lift: 0.4,
      gazeX: 0.3 + 0.6 * run, gazeY: 0.8, face: face({ sy: 0.6, lid: 0.3, tilt: 0.22 }, { sy: 0.74, lid: 0.12 }), emotes: emotes('pencil'),
    };
  },
  // Up on its toes, turning all the way left, then all the way right.
  searching: (c) => {
    const p = cycle(c, 3.4, 0.62), way = hold(p, 0.04, 0.2, 0.46, 0.6) - hold(frac(p + 0.5), 0.04, 0.2, 0.46, 0.6);
    return {
      yaw: c.base.yaw * 0.4 + 0.5 * way, pitch: c.base.pitch + 0.04, roll: 3 * way, sy: 1.03, sx: 0.985, lift: -0.8 * Math.abs(way),
      gazeX: way, gazeY: -0.2, face: face({ sx: 1.45, sy: 0.6 }), emotes: emotes('ping'),
    };
  },
  // A flick of the wrist, a pleased look up at the pancake.
  cooking: (c) => {
    const p = cycle(c, 1.5, 0.42), toss = bump(p, 0, 0.4), up = 4 * clamp(p / 0.75, 0, 1) * (1 - clamp(p / 0.75, 0, 1));
    return {
      yaw: c.base.yaw + 0.2, roll: 3 - 5 * toss, lift: -1.6 * toss, sy: 1 + 0.03 * toss - 0.02 * bump(p, 0.7, 1), sx: 1 - 0.015 * toss,
      gazeX: 0.8, gazeY: 0.4 - 1.3 * up, face: face({ sx: 1.6, sy: 0.78, cheek: 0.62 }), emotes: emotes('pan'),
    };
  },
  // Winds up with the hammer and jolts when it lands.
  building: (c) => {
    const p = cycle(c, 0.9, 0.2), up = Math.sin((Math.PI / 2) * clamp(p / 0.55, 0, 1)) * (1 - smooth((p - 0.55) / 0.13)), hit = bump(p, 0.62, 0.92);
    return {
      yaw: c.base.yaw + 0.18, roll: -4 * up + 5 * hit, lift: -1.2 * up, sy: 1 + 0.02 * up - 0.06 * hit, sx: 1 - 0.01 * up + 0.045 * hit,
      gazeX: 0.8, gazeY: 0.5 - 0.6 * up, face: face({ sx: 1.5, sy: 0.62, lid: 0.18 + 0.22 * hit, tilt: 0.3 }), emotes: emotes('hammer'),
    };
  },
  // Squinting from both sides at one bug, wherever it goes.
  debugging: (c) => {
    const at = c.wave(4.2);
    return {
      yaw: c.base.yaw + 0.2 + 0.22 * at, pitch: c.base.pitch + 0.1, roll: 2 + 4 * at, sy: 0.985,
      gazeX: 0.35 + 0.6 * at, gazeY: -0.9, face: face({ sx: 1.75, sy: 0.5, lid: 0.3, tilt: 0.12, cheek: 0.3 }, { sx: 1.75, sy: 0.62, lid: 0.14, cheek: 0.24 }), emotes: emotes('bug'),
    };
  },
  // An ear turned to it, and small nods.
  listening: (c) => ({
    yaw: c.base.yaw - 0.16, roll: 11 + 1.5 * c.wave(3.8), pitch: c.base.pitch - 0.05 * bump(cycle(c, 2.4), 0.5, 0.8), sy: 1 + 0.01 * c.wave(3),
    gazeX: 0.75, gazeY: -0.1, face: face({ sx: 1.12, sy: 0.9 }, { sx: 1.12, sy: 1 }), emotes: emotes('waves'),
  }),
  // The whole body talks: it opens and shuts with every syllable.
  speaking: (c) => {
    const say = 0.5 * c.wave(0.46) + 0.32 * c.wave(0.31, 1) + 0.25 * c.wave(1.7);
    return {
      yaw: c.base.yaw + 0.1 * c.wave(2.9), roll: 2.4 * c.wave(1.7), lift: -0.9 * Math.abs(say), sy: 1 + 0.045 * say, sx: 1 - 0.032 * say,
      gazeX: 0.25 * c.wave(2.9), gazeY: -0.1, face: face({ sx: 1.18, sy: 0.84 + 0.1 * say, cheek: 0.08 }), emotes: emotes('bubble'),
    };
  },
  // It rings, the body rattles with it, then a pause to see who it is.
  calling: (c) => {
    const ring = c.reducedMotion ? 0 : clamp(3 * Math.sin(TAU * cycle(c, 1.6)), 0, 1);
    return {
      yaw: c.base.yaw + 0.24, roll: -5 + 2.2 * ring * c.wave(0.11), shift: 0.7 * ring * c.wave(0.09), lift: -0.9 * ring,
      gazeX: 0.9, gazeY: -0.6, face: face({ sx: 1.42, sy: 0.74 + 0.1 * ring }), emotes: emotes('phone'),
    };
  },
  // A band that goes round and round, and eyes that go with it.
  syncing: (c) => {
    const a = (TAU * c.t) / 1.7;
    return {
      yaw: c.base.yaw + 0.1 * Math.sin(a) * c.live, roll: 4.5, lift: -0.5 - 0.5 * c.wave(1.7, 1),
      gazeX: 0.9 * Math.cos(a) * c.live, gazeY: 0.55 * Math.sin(a) * c.live, face: face({ sx: 1.05, sy: 0.72 }),
      ribbons: c.live, sweep: c.live * a, emotes: emotes('sync'),
    };
  },
  // Eyes down to dots, chasing each other round.
  loading: (c) => {
    const a = (TAU * c.t) / 1.05, x = Math.cos(a) * c.live, y = Math.sin(a) * c.live;
    return {
      roll: 1.5 * Math.sin(a) * c.live, sy: 1 + 0.012 * c.wave(2.1), gazeX: x, gazeY: y,
      face: face({ sx: 1.1, sy: 0.4, dx: 0.16 * x, dy: 0.1 * y }, { sx: 1.1, sy: 0.4, dx: -0.16 * x, dy: 0.1 * y }), emotes: emotes('spinner'),
    };
  },

  // ---- Feelings
  // Cannot stay on the floor.
  excited: (c) => {
    const p = cycle(c, 0.56, 0.5);
    return {
      ...hop(p, 6, 0.1), roll: 6 * c.wave(1.12), yaw: c.base.yaw + 0.12 * c.wave(1.12, 0.8),
      gazeY: -0.3, face: face({ sx: 1.75, sy: 0.92, cheek: 0.34 }), emotes: emotes('bursts'),
    };
  },
  // Not shouting. Yet. Looks away, jaw set.
  pissed: (c) => {
    const p = cycle(c, 4, 0.4), no = bump(p, 0.55, 0.95) * Math.sin(TAU * 2 * (p - 0.55) / 0.4);
    return {
      yaw: c.base.yaw - 0.24 + 0.2 * no, pitch: c.base.pitch - 0.02, roll: -3, sy: 0.985 + 0.008 * c.wave(1.9), sx: 1.01,
      gazeX: 0.95, gazeY: 0.1, face: face({ sx: 1.7, sy: 0.6, lid: 0.5, tilt: 0.14 }), emotes: emotes('grumble'),
    };
  },
  // Leans at you, breathing hard.
  angry: (c) => ({
    yaw: c.base.yaw * 0.5, pitch: c.base.pitch - 0.16, roll: 1.4 * c.wave(1.24), lift: 0.4, sy: 0.965 + 0.022 * c.wave(1.24), sx: 1.03 + 0.016 * c.wave(1.24),
    gazeY: 0.25, face: face({ sx: 1.75, sy: 0.72, lid: 0.3, tilt: 0.52 }), emotes: emotes('vein'),
  }),
  // On fire, and shaking the floor.
  furious: (c) => ({
    yaw: c.base.yaw * 0.3, pitch: c.base.pitch - 0.2, roll: 1.8 * c.wave(0.13), shift: 1.1 * c.wave(0.083), lift: 0.6 * c.wave(0.11, 1), sy: 0.95 + 0.012 * c.wave(0.4), sx: 1.045,
    gazeY: 0.3, face: face({ sx: 2, sy: 0.68, lid: 0.36, tilt: 0.78, dx: 0.06 }), emotes: emotes('fire', 'steam'),
  }),
  // Rolls its eyes, all the way round.
  annoyed: (c) => {
    const p = cycle(c, 3.6, 0.35), roll = smooth((p - 0.15) / 0.45), a = Math.PI * (1 + roll), on = hold(p, 0.05, 0.15, 0.62, 0.78);
    return {
      yaw: c.base.yaw + 0.1 * on, pitch: c.base.pitch + 0.06 * on, roll: 5 - 3 * on, sy: 1 - 0.025 * bump(p, 0.7, 1), sx: 1 + 0.012 * bump(p, 0.7, 1),
      gazeX: on * Math.cos(a), gazeY: 0.1 + on * 1.1 * Math.sin(a), face: face({ sx: 1.55, sy: 0.58, lid: 0.54 - 0.12 * on }, { sx: 1.55, sy: 0.58, lid: 0.46 - 0.12 * on }), emotes: emotes('dots'),
    };
  },
  // Now. Now. Now.
  urgent: (c) => {
    const p = cycle(c, 0.42, 0.5);
    return {
      ...hop(p, 3.2, 0.07), shift: 1.3 * c.wave(0.84), roll: 3.4 * c.wave(0.84), yaw: c.base.yaw * 0.6,
      gazeX: 0.3 * c.wave(0.84, 1), face: face({ sx: 1.5, sy: 1.02, lid: 0.12, tilt: -0.16 }), emotes: emotes('bangs'),
    };
  },
  // Snaps upright and holds.
  alert: (c) => {
    const p = cycle(c, 1.7, 0.6), up = bump(p, 0, 0.3);
    return {
      yaw: c.base.yaw * 0.55, pitch: c.base.pitch + 0.05, lift: -1 - 2.6 * up, sy: 1.045 + 0.03 * up, sx: 0.97 - 0.015 * up,
      gazeX: 0.2, gazeY: -0.55, face: face({ sx: 1.2, sy: 1.06 }), emotes: emotes('bang'),
    };
  },
  // Rocks back, eyes round.
  surprised: (c) => {
    const p = cycle(c, 2.4, 0.4), up = hold(p, 0.02, 0.1, 0.5, 0.9);
    return {
      pitch: c.base.pitch + 0.12 * up, roll: -4 * up, lift: -3.4 * up, sy: 1 + 0.05 * up, sx: 1 - 0.03 * up,
      gazeY: -0.2, face: face({ sx: 1.95, sy: 0.71, size: 0.9 + 0.12 * up }), emotes: emotes('gasp'),
    };
  },
  // Rigid. Pinpoint eyes.
  shocked: (c) => ({
    yaw: c.base.yaw * 0.5, pitch: c.base.pitch + 0.08, shift: 0.7 * c.wave(0.09), lift: -1.4, sy: 1.075 + 0.008 * c.wave(0.13), sx: 0.94,
    face: face({ sx: 0.8, sy: 0.3, dx: -0.24, dy: -0.06 }), emotes: emotes('bolt'),
  }),
  // One eye up, one eye down, and the head goes over to help.
  confused: (c) => {
    const w = Math.sin(1.2 * c.wave(3.8)) / 0.93;
    return {
      yaw: c.base.yaw + 0.1 * w, roll: -9 * w - (c.reducedMotion ? 7 : 0), lift: -0.4, gazeX: 0.4 * w, gazeY: -0.5,
      face: face({ sx: 1.7, sy: 0.64, dy: -0.05 }, { sy: 0.52, dy: 0.08, lid: 0.18 }), emotes: emotes('question'),
    };
  },
  // Is that so.
  skeptical: (c) => {
    const p = cycle(c, 4.4, 0.4), lean = hold(p, 0.05, 0.25, 0.7, 0.95);
    return {
      yaw: c.base.yaw - 0.1 + 0.14 * lean, pitch: c.base.pitch - 0.04 * lean, roll: 4 + 5 * lean, sy: 0.99,
      gazeX: 0.75, gazeY: 0, face: face({ sx: 1.6, sy: 0.56, lid: 0.56, tilt: 0.06 }, { sx: 1.3, sy: 0.98, dy: -0.02, lid: 0.05, tilt: -0.12 }),
    };
  },
  // Chin up, looking down its nose at you.
  smug: (c) => ({
    yaw: c.base.yaw - 0.12, pitch: c.base.pitch + 0.15, roll: -7 + 1.6 * c.wave(3.6), lift: -0.6, sy: 1.015 + 0.008 * c.wave(2.8), sx: 1.01,
    gazeX: 0.9, gazeY: 0.35, face: face({ sx: 1.7, sy: 0.7, lid: 0.42, tilt: -0.08, cheek: 0.36 }), emotes: emotes('glint'),
  }),
  // Chest out.
  proud: (c) => {
    const p = cycle(c, 2.6, 0.4), full = hold(p, 0, 0.3, 0.6, 1);
    return {
      yaw: c.base.yaw * 0.7, pitch: c.base.pitch + 0.13, lift: -1 - 1.2 * full, sy: 1.03 + 0.02 * full, sx: 1.03 + 0.03 * full, roll: 1.2 * c.wave(2.6),
      eyes: ARCS, face: face({ dy: -0.08, size: 1.04 }), emotes: emotes('medal'),
    };
  },
  // Hearts for eyes, beating.
  love: (c) => {
    const p = cycle(c, 0.95, 0.1), beat = bump(p, 0, 0.26) + 0.6 * bump(p, 0.26, 0.52);
    return {
      roll: 5 * c.wave(2.85), lift: -0.8 - 1 * beat, sy: 1 + 0.02 * beat, sx: 1 + 0.012 * beat, gazeY: -0.2,
      face: face({ heart: 1, size: 0.98 + 0.13 * beat, turn: -0.1 }), emotes: emotes('hearts'),
    };
  },
  // Caught out: a look, and quickly away.
  blushing: (c) => {
    const p = cycle(c, 3.6, 0.6), away = 1 - hold(p, 0.05, 0.12, 0.3, 0.38);
    return {
      yaw: c.base.yaw + 0.2 * away, pitch: c.base.pitch - 0.08 * away, roll: 5 * away + 0.8 * c.wave(1.8), sy: 0.985 + 0.01 * c.wave(1.8), sx: 1.008,
      gazeX: 0.8 * away, gazeY: 0.7 * away, face: face({ sx: 1.2, sy: 0.72, lid: 0.16, tilt: -0.16 }), emotes: emotes('blush'),
    };
  },
  // Sinks, and looks at the floor.
  sad: (c) => ({
    yaw: c.base.yaw - 0.05, pitch: c.base.pitch - 0.17, roll: -4 + 1.4 * c.wave(6.2), lift: 0.9, sy: 0.95 + 0.012 * c.wave(4.4), sx: 1.018 - 0.006 * c.wave(4.4),
    gazeX: -0.2, gazeY: 0.9, face: face({ sx: 1.45, sy: 0.7, dy: 0.05, lid: 0.32, tilt: -0.46 }), emotes: emotes('tear'),
  }),
  // Sobs, shut-eyed.
  crying: (c) => {
    const sob = Math.abs(c.wave(0.64));
    return {
      pitch: c.base.pitch - 0.06, roll: 2 * c.wave(1.28), shift: 0.35 * c.wave(0.16), lift: -1.1 * sob, sy: 0.955 + 0.035 * sob, sx: 1.025 - 0.02 * sob,
      face: face({ closed: 1, turn: -0.32, dy: -0.02 }), emotes: emotes('tears'),
    };
  },
  // Eyes everywhere, a tremble that will not stop.
  nervous: (c) => {
    const [x, y] = dart(c, 0.52, 4000, 1, 0.4);
    return {
      yaw: c.base.yaw + 0.08 * x, shift: 0.42 * c.wave(0.12), roll: 0.9 * c.wave(0.17), sy: 0.965 + 0.006 * c.wave(0.3), sx: 0.985,
      gazeX: x, gazeY: y, face: face({ sx: 1.05, sy: 0.6, dx: 0.12, lid: 0.1, tilt: -0.3 }), emotes: emotes('sweat'),
    };
  },
  // Rocks to and fro and looks up at whatever is coming.
  worried: (c) => ({
    yaw: c.base.yaw + 0.05, pitch: c.base.pitch - 0.02, roll: 3.4 * c.wave(2.3), shift: 0.7 * c.wave(2.3), sy: 0.975 + 0.008 * c.wave(1.15), sx: 0.995,
    gazeX: 0.25 * c.wave(4.6), gazeY: -0.7, face: face({ sx: 1.6, sy: 0.84, lid: 0.2, tilt: -0.62 }), emotes: emotes('bead'),
  }),
  // Lets it all out, and comes down soft.
  relieved: (c) => {
    const p = cycle(c, 3.4, 0.45), out = smooth(p / 0.5) * (1 - smooth((p - 0.62) / 0.38));
    return {
      pitch: c.base.pitch + 0.07 - 0.1 * out, roll: 2.5 - 1.5 * out, lift: -1.6 + 1.9 * out, sy: 1.035 - 0.075 * out, sx: 0.985 + 0.045 * out,
      face: face({ closed: 1, dy: 0.05 * out, turn: 0.05 }), emotes: emotes('phew'),
    };
  },

  // ---- Vibes
  // Gone. Slow and deep.
  sleeping: (c) => {
    const b = c.wave(4.6);
    return { pitch: c.base.pitch - 0.1, roll: 9 + 0.8 * b, lift: 0.4, sy: 0.965 + 0.032 * b, sx: 1.02 - 0.018 * b, face: face({ closed: 0.8, sx: 1.9, sy: 0.16, dy: 0.12 }), emotes: emotes('zzz') };
  },
  // The head goes, and goes, and is up again.
  sleepy: (c) => {
    const p = cycle(c, 3.6, 0.45), nod = smooth(p / 0.72) * (1 - smooth((p - 0.76) / 0.1));
    return {
      pitch: c.base.pitch - 0.22 * nod, roll: 3 + 7 * nod, lift: 0.9 * nod - 1.2 * bump(p, 0.78, 0.98), sy: 1 - 0.025 * nod, sx: 1 + 0.01 * nod,
      gazeY: 0.5 * nod, face: face({ sx: 1.4, sy: 0.66, dy: 0.05, lid: 0.4 + 0.5 * nod }), emotes: emotes('doze'),
    };
  },
  // One long stretch, eyes screwed shut.
  yawning: (c) => {
    const p = cycle(c, 4, 0.42), y = hold(p, 0.08, 0.34, 0.52, 0.72);
    return {
      pitch: c.base.pitch + 0.2 * y, roll: -5 * y + 2, lift: -1.4 * y, sy: 0.985 + 0.1 * y, sx: 1.01 - 0.06 * y,
      face: face({ sx: mix(1.3, 1.9, y), sy: mix(0.6, 0.17, y), lid: 0.42 * (1 - y), turn: 0.3 * y, dy: -0.06 * y }), emotes: emotes('yawn'),
    };
  },
  // Slumped to one side, following a fly that is not there.
  bored: (c) => ({
    yaw: c.base.yaw - 0.06, pitch: c.base.pitch - 0.05, roll: 13 + 1.2 * c.wave(7), lift: 0.8, sy: 0.955 + 0.012 * c.wave(5), sx: 1.025,
    gazeX: 0.9 * c.wave(6.4), gazeY: 0.2 - 0.3 * c.wave(3.2), face: face({ sx: 1.75, sy: 0.42, lid: 0.4 }), emotes: emotes('sigh'),
  }),
  // Two level lines. Nothing moves that need not.
  zen: (c) => ({
    yaw: c.base.yaw * 0.35, roll: 0.5 * c.wave(9), sy: 1 + 0.016 * c.wave(6), sx: 1 - 0.01 * c.wave(6), pitch: c.base.pitch,
    face: face({ sx: 1.85, sy: 0.17, dy: 0.06 }), emotes: emotes('lotus'),
  }),
  // Off the ground.
  meditating: (c) => ({
    yaw: c.base.yaw * 0.2, pitch: c.base.pitch - 0.02, lift: -6 + 1.7 * c.wave(4.2), sy: 1.01 + 0.008 * c.wave(4.2, 1), sx: 1,
    face: face({ closed: 1, size: 0.94, dy: 0.04 }), emotes: emotes('aura'),
  }),
  // Side to side, a hop on every beat.
  dancing: (c) => {
    const p = cycle(c, 0.5, 0.5), s = c.wave(1);
    return {
      ...hop(p, 3.4, 0.08), shift: 4 * s, roll: 11 * s, yaw: c.base.yaw * 0.4 + 0.36 * c.wave(2),
      eyes: ARCS, face: face({ turn: 0.06 }), emotes: emotes('notes'),
    };
  },
  // Eyes half shut, head going with it.
  vibing: (c) => {
    const nod = 0.5 - 0.5 * Math.cos((TAU * c.t) / 0.95) * c.live;
    return {
      pitch: c.base.pitch - 0.15 * nod + 0.03, roll: 5 * c.wave(1.9), lift: 0.9 * nod - 0.6, sy: 1.005 - 0.03 * nod, sx: 1 + 0.018 * nod,
      face: face({ sx: 1.7, sy: 0.6, lid: 0.5, cheek: 0.28 }), emotes: emotes('note'),
    };
  },
  // Jumps under the confetti.
  celebrating: (c) => {
    const p = cycle(c, 0.86, 0.4);
    return { ...hop(p, 9, 0.12), roll: 8 * c.wave(1.72), yaw: c.base.yaw * 0.3 + 0.3 * c.wave(1.72, 0.5), eyes: ARCS, face: face({ size: 1.06, dy: -0.06 }), emotes: emotes('confetti') };
  },
  // Up on tiptoe with a flag.
  cheering: (c) => {
    const p = cycle(c, 0.66, 0.5), up = 0.5 - 0.5 * Math.cos(TAU * p);
    return {
      lift: -3.4 * up, sy: 0.98 + 0.09 * up, sx: 1.02 - 0.055 * up, roll: 5 * c.wave(1.32), yaw: c.base.yaw + 0.14,
      gazeX: 0.4, gazeY: -0.5, face: face({ sx: 1.8, sy: 0.88, cheek: 0.72 }), emotes: emotes('flag'),
    };
  },
  // > <
  laughing: (c) => {
    const ha = Math.abs(c.wave(0.36));
    return {
      pitch: c.base.pitch + 0.12 + 0.04 * c.wave(1.7), roll: -4 + 5 * c.wave(1.7), lift: -2.4 * ha, sy: 0.965 + 0.06 * ha, sx: 1.03 - 0.035 * ha,
      face: face({ chevron: 1, size: 0.95 }), emotes: emotes('haha'),
    };
  },
  // Tries to hold it in: a fit, a breath, a fit.
  giggling: (c) => {
    const p = cycle(c, 1.9, 0.3), fit = hold(p, 0, 0.08, 0.5, 0.66);
    return {
      yaw: c.base.yaw + 0.12, pitch: c.base.pitch - 0.06, roll: 7 + 1.4 * fit * c.wave(0.17), shift: 0.7 * fit * c.wave(0.13), lift: -0.8 * fit * Math.abs(c.wave(0.17)), sy: 0.965 + 0.02 * fit, sx: 1.012,
      eyes: ARCS, face: face({ size: 0.84, turn: -0.12, dy: 0.04 }), emotes: emotes('blush'),
    };
  },
  // ;)
  wink: (c) => {
    const p = cycle(c, 2.4, 0.3), w = c.reducedMotion ? 1 : hold(p, 0.04, 0.11, 0.46, 0.56);
    return {
      yaw: c.base.yaw + 0.14 * w, roll: 3 + 6 * w, lift: -1 * w, sy: 1 + 0.012 * w, gazeX: 0.2 * w,
      face: face({ sx: 1.3, sy: 0.86, cheek: 0.42 * w }, { sx: mix(1.3, 1.85, w), sy: mix(0.86, 0.22, w), turn: -0.26 * w, cheek: 0.2 * (1 - w), dy: 0.03 * w }), emotes: emotes('twink'),
    };
  },
  // Comes closer, head cocked, to see better.
  curious: (c) => {
    const p = cycle(c, 3.8, 0.4), near = hold(p, 0.05, 0.25, 0.6, 0.85);
    return {
      yaw: c.base.yaw + 0.3 * near, pitch: c.base.pitch + 0.03, roll: -5 - 8 * near, lift: -1 * near, sy: 1 + 0.045 * near, sx: 1 + 0.03 * near, shift: 1.6 * near,
      gazeX: 0.8 * near, gazeY: -0.5, face: face({ sx: 1.75, sy: 0.86 }, { sx: 1.9, sy: 0.96 }),
    };
  },
  // Rubs its hands, if it had hands.
  scheming: (c) => ({
    yaw: c.base.yaw - 0.05 + 0.1 * c.wave(3.4), pitch: c.base.pitch - 0.14, roll: 2 * c.wave(3.4), shift: 0.5 * c.wave(0.24), lift: 0.5, sy: 0.955, sx: 1.025,
    gazeX: Math.sin(1.4 * c.wave(3.4)), gazeY: 0.05, face: face({ sx: 1.9, sy: 0.56, lid: 0.26, tilt: 0.42, cheek: 0.3 }), emotes: emotes('idea'),
  }),
  // Up to something, and enjoying it.
  mischievous: (c) => ({
    yaw: c.base.yaw + 0.05, roll: -8 + 3 * c.wave(1.4), lift: -0.8 * Math.abs(c.wave(0.7)), pitch: c.base.pitch - 0.05, sy: 0.99, sx: 1.01,
    gazeX: 0.6, gazeY: 0.1, face: face({ sx: 1.7, sy: 0.74, lid: 0.26, tilt: 0.42, cheek: 0.62 }, { sx: 1.7, sy: 0.82, lid: 0.12, tilt: 0.3, cheek: 0.62 }), emotes: emotes('horns'),
  }),
  // One eye through the glass, the other shut out of the way.
  detective: (c) => {
    const x = Math.sin(1.3 * c.wave(4.8));
    return {
      yaw: c.base.yaw + 0.18 + 0.2 * x, pitch: c.base.pitch - 0.09, roll: 6 + 2 * x, shift: 1.4 * x, sy: 0.99, sx: 1,
      gazeX: 0.8 * x, gazeY: 0.35, face: face({ sx: 1.5, sy: 0.44, lid: 0.35, tilt: 0.2, dx: -0.12 }, { sx: 1.7, sy: 0.62 }), emotes: emotes('monocle'),
    };
  },
  // x x, and the room goes round.
  dizzy: (c) => {
    const a = (TAU * c.t) / 1.9, x = Math.cos(a) * c.live, y = Math.sin(a) * c.live;
    return {
      yaw: c.base.yaw + 0.16 * y, pitch: c.base.pitch + 0.07 * x, roll: 8 * x + (c.reducedMotion ? 5 : 0), shift: 2.2 * x, sy: 0.985 + 0.015 * y,
      gazeX: 0.4 * x, gazeY: 0.4 * y, face: face({ cross: 1, turn: 0.35 * c.wave(1.27) }, { cross: 1, turn: 0.35 * c.wave(1.43, 1) }), emotes: emotes('stars'),
    };
  },
  // Skips frames. The one expression that is meant to jump.
  glitching: (c) => {
    const n = c.reducedMotion ? 5 : Math.floor(c.t * 9), q = (k: number) => noise(c.seed ^ 77, n * 5 + k), bad = c.reducedMotion || q(0) > 0.45 ? 1 : 0;
    return {
      yaw: c.base.yaw + bad * (q(1) - 0.5) * 0.3, roll: bad * (q(2) - 0.5) * 7, shift: bad * (q(3) - 0.5) * 6 * c.live, sy: 1 + bad * (q(4) - 0.5) * 0.12, sx: 1 + bad * (q(1) - 0.5) * 0.12,
      face: face({ block: 1, sx: 1, size: 0.62 + 0.4 * q(2), dy: 0.16 * (q(3) - 0.5) }, { block: bad, sx: 1.9, sy: bad ? 1 : 0.2, size: 0.62 + 0.4 * q(4), dy: 0.2 * (q(1) - 0.5) }), emotes: emotes('pixels'),
    };
  },
  // Stiff as a board, teeth chattering, if it had any.
  frozen: (c) => ({
    yaw: c.base.yaw * 0.7, shift: 0.5 * c.wave(0.07), roll: -2 + 0.5 * c.wave(0.09), sy: 1.015, sx: 0.945,
    gazeX: 0.12 * c.wave(0.1), face: face({ sx: 1.7, sy: 0.32, turn: -0.12, dx: 0.1 }), emotes: emotes('snow'),
  }),
  // Turned away, peeking.
  shy: (c) => {
    const p = cycle(c, 4.2, 0.2), peek = hold(p, 0.45, 0.6, 0.78, 0.9);
    return {
      yaw: c.base.yaw - 0.16 + 0.12 * peek, pitch: c.base.pitch - 0.14 + 0.06 * peek, roll: -8 + 2 * peek, lift: 0.8, sy: 0.945 + 0.02 * peek, sx: 0.98, shift: -1.2 + 1 * peek,
      gazeX: -0.8 + 1.7 * peek, gazeY: 0.8 - 0.8 * peek, face: face({ sx: 0.95, sy: 0.44 + 0.12 * peek, dx: 0.14 }), emotes: emotes('blush'),
    };
  },
  // B)
  cool: (c) => {
    const p = cycle(c, 2.8, 0.3), nod = bump(p, 0.1, 0.4);
    return {
      yaw: c.base.yaw + 0.06, pitch: c.base.pitch + 0.12 - 0.12 * nod, roll: -7 + 2 * c.wave(5.6), lift: 0.6 * nod - 0.4, sy: 1 + 0.008 * c.wave(2.8), sx: 1,
      face: face({ shade: 1 }), emotes: emotes('shades'),
    };
  },
  // Into the wind.
  heroic: (c) => ({
    yaw: c.base.yaw - 0.14, pitch: c.base.pitch + 0.14, roll: -4 + 0.8 * c.wave(3), lift: -1.6 + 0.6 * c.wave(3), sy: 1.05 + 0.008 * c.wave(3, 1), sx: 1.02,
    gazeX: -0.35, gazeY: -0.6, face: face({ sx: 1.55, sy: 0.84, lid: 0.22, tilt: 0.3 }), emotes: emotes('cape'),
  }),
  // Off it goes: a shudder, all the way up, and down again.
  rocket: (c) => {
    const climb = 0.5 - 0.5 * Math.cos((TAU * c.t) / 2.8) * c.live;
    return {
      yaw: c.base.yaw * 0.5, pitch: c.base.pitch + 0.1, shift: 0.5 * c.wave(0.08), roll: 1.6 * c.wave(1.4), lift: -5 - 6 * climb, sy: 1.05 + 0.03 * climb, sx: 0.965 - 0.015 * climb,
      gazeY: -1, face: face({ sx: 1.5, sy: 0.78, dy: -0.06, lid: 0.1, tilt: 0.18 }), emotes: emotes('thrust'),
    };
  },
  // Stars for eyes.
  sparkle: (c) => ({
    roll: 4 * c.wave(2.5), lift: -1.4 - 1 * c.wave(1.25), sy: 1.01 + 0.014 * c.wave(1.25), sx: 1, gazeY: -0.2,
    face: face({ star: 1, size: 1 + 0.08 * c.wave(1.25), turn: 0.14 * c.wave(2.5) }, { star: 1, size: 1 - 0.08 * c.wave(1.25), turn: -0.14 * c.wave(2.5) }), emotes: emotes('sparkles'),
  }),
};

/** Expressions whose eyes are shut, or hold a shape a blink would spoil. */
const NO_BLINK = new Set<AvatarExpression>(['crying', 'relieved', 'sleeping', 'zen', 'meditating', 'laughing', 'shocked', 'dizzy', 'glitching', 'frozen', 'cool', 'love', 'sparkle', 'sleepy', 'yawning', 'wink', 'proud', 'dancing', 'celebrating', 'giggling']);

/** Each expression as a state. Its eyes are its own; a happy mood lifts the lower lids of those that have lids. */
export const EXPRESSION_DEFINITIONS = Object.fromEntries((Object.keys(POSES) as AvatarExpression[]).map((id) => [id, {
  id,
  pose(c) {
    const pose = POSES[id](c);
    const blinks = !c.reducedMotion && !NO_BLINK.has(id);
    // A trace of breath under all of them, so a held moment is not a frozen one.
    const shape = c.mood === 'happy' && pose.face ? pose.face.map((e) => ({ ...e, cheek: Math.max(e.cheek, 0.5) })) as unknown as Face : pose.face;
    return { blink: blinks ? blinkAt(c.seed, c.t) : 0, eyes: NONE, ...pose, sy: (pose.sy ?? 1) + 0.006 * c.wave(3.3), face: shape };
  },
} satisfies AvatarStateDefinition])) as unknown as Record<AvatarExpression, AvatarStateDefinition>;

/** The expressions by what they are for, for a picker. */
export const EXPRESSION_GROUPS: { readonly work: readonly AvatarExpression[]; readonly feelings: readonly AvatarExpression[]; readonly vibes: readonly AvatarExpression[] } = {
  work: ['coding', 'researching', 'reading', 'writing', 'searching', 'cooking', 'building', 'debugging', 'listening', 'speaking', 'calling', 'syncing', 'loading'],
  feelings: ['excited', 'pissed', 'angry', 'furious', 'annoyed', 'urgent', 'alert', 'surprised', 'shocked', 'confused', 'skeptical', 'smug', 'proud', 'love', 'blushing', 'sad', 'crying', 'nervous', 'worried', 'relieved'],
  vibes: ['sleeping', 'sleepy', 'yawning', 'bored', 'zen', 'meditating', 'dancing', 'vibing', 'celebrating', 'cheering', 'laughing', 'giggling', 'wink', 'curious', 'scheming', 'mischievous', 'detective', 'dizzy', 'glitching', 'frozen', 'shy', 'cool', 'heroic', 'rocket', 'sparkle'],
};
