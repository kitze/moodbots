import { describe, expect, it } from 'vitest';
import { createAnimator } from '../src/animator.ts';
import { getExample } from '../src/examples.ts';
import { getGalleryAvatar, gallery } from '../src/gallery.ts';
import { EXPRESSION_GROUPS } from '../src/expressions.ts';
import { EXPRESSIONS, MOODS, STATES, blendPoses, computePose, hashString, isExpression, isState, resolveLook, type Pose } from '../src/motion.ts';
import { MOOD_MS } from '../src/mood.ts';
import { isInside } from '../src/path.ts';
import { avatarFrame, preparedVolume, renderAvatarSvg, sceneFrame } from '../src/render.ts';
import { analyzeBody } from '../src/validate.ts';
import type { AvatarState } from '../src/types.ts';

const ghost = getGalleryAvatar('ghost')!, bulb = getExample('lightbulb')!;
const seed = hashString('ghost');
const all: AvatarState[] = [...STATES, ...EXPRESSIONS];
const at = (state: AvatarState, time: number, reducedMotion = false) => computePose({ seed, time, state, stateAge: time, reducedMotion });
/** Every number of a pose but its emotes, marks and the ribbons' sweep, which stays with the side that shows them. */
const values = (p: Pose) => {
  const face = p.face ?? [{}, {}];
  return [p.yaw, p.pitch, p.roll, p.lift, p.sx, p.sy, p.shift ?? 0, p.gazeX, p.gazeY, p.blink, p.squintL, p.squintR, p.eyes.arc, p.eyes.slit, p.ribbons, ...face.flatMap((e) => Object.values(e) as number[])];
};
const numbers = (d: string) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

describe('expressions', () => {
  it('are at least fifty new names, listed once each and read like any state', () => {
    expect(EXPRESSIONS.length).toBe(58);
    expect(new Set(all).size).toBe(all.length);
    expect([...EXPRESSION_GROUPS.work, ...EXPRESSION_GROUPS.feelings, ...EXPRESSION_GROUPS.vibes].sort()).toEqual([...EXPRESSIONS].sort());
    for (const id of EXPRESSIONS) {
      expect(isState(id) && isExpression(id)).toBe(true);
      expect(resolveLook({ state: id })).toEqual({ state: id, mood: 'neutral' });
    }
    for (const id of ['idle', 'toString', 'constructor', '', null, 3]) expect(isExpression(id)).toBe(false);
  });

  it('look different from each other: no two share a face and a prop', () => {
    const looks = EXPRESSIONS.map((id) => {
      const p = at(id, 0, true);
      return JSON.stringify([p.eyes, p.face, p.emotes?.map((e) => e.emote.id)]);
    });
    expect(new Set(looks).size).toBe(looks.length);
    const faces = EXPRESSIONS.map((id) => { const p = at(id, 0, true); return JSON.stringify([p.eyes, p.face]); });
    expect(new Set(faces).size).toBe(faces.length);
  });

  it('blend from and to every other state with finite numbers and no jump at either end', () => {
    const poses = all.map((id) => at(id, 2.37));
    for (const a of poses) {
      for (const b of poses) {
        for (const t of [0, 0.03, 0.5, 0.97, 1]) expect(values(blendPoses(a, b, t)).every(Number.isFinite)).toBe(true);
        const from = values(blendPoses(a, b, 1e-6)), to = values(blendPoses(a, b, 1 - 1e-6));
        // A plain pose has no face; one on its way to a face starts from the plain eye.
        if (a.face && b.face) {
          const off = (p: number[], q: number[]) => Math.max(...p.map((v, i) => Math.abs(v - q[i])));
          expect(off(values(a), from)).toBeLessThan(1e-2);
          expect(off(values(b), to)).toBeLessThan(1e-2);
        }
      }
    }
  });

  it('move without a jump from frame to frame, glitching aside', () => {
    for (const id of EXPRESSIONS) {
      if (id === 'glitching') continue;
      let last = at(id, 0);
      for (let time = 1 / 240; time < 9; time += 1 / 240) {
        const next = at(id, time);
        const by = (key: 'yaw' | 'pitch' | 'roll' | 'lift' | 'sx' | 'sy') => Math.abs(next[key] - last[key]);
        const moved = [by('yaw') * 40, by('pitch') * 40, by('roll') * 0.8, by('lift'), by('sx') * 40, by('sy') * 40, Math.abs((next.shift ?? 0) - (last.shift ?? 0))];
        if (Math.max(...moved) > 0.75) expect.fail(`${id} jumps ${Math.max(...moved).toFixed(2)} at ${time.toFixed(3)}`);
        last = next;
      }
    }
  });

  it('keep both eyes on the body and out of each other, whatever they do', () => {
    for (const d of [ghost, bulb, ...['frog', 'key', 'umbrella', 'whale', 'satellite', 'guitar'].map((id) => getGalleryAvatar(id)!)]) {
      const { polys } = analyzeBody(preparedVolume(d).def.body.path);
      for (const state of EXPRESSIONS) {
        for (const time of [0.2, 1.3, 2.9]) {
          for (const s of avatarFrame(d, { state, time }).shapes) {
            if (s.kind !== 'eye') continue;
            expect(s.mark.shape).toBe('path');
            const n = s.mark.shape === 'path' ? numbers(s.mark.d) : [];
            expect(n.length).toBeGreaterThan(100);
            for (let i = 2; i < n.length; i += 4) if (!isInside(polys, n[i], n[i + 1])) expect.fail(`${d.id} ${state}: an eye leaves the body at ${n[i]}, ${n[i + 1]}`);
          }
        }
      }
    }
  });

  it('draw in the SVG and in the scene, at every step of a change, without a bad number', () => {
    for (const state of all) {
      for (const [from, t] of [['idle', 0.4], ['love', 0.7], ['heroic', 0.2]] as const) {
        const options = { state, time: 1.9, stateAge: 1.9, motionBlend: { from: { state: from, age: 3 }, t } };
        const scene = sceneFrame(bulb, options);
        for (const text of [renderAvatarSvg(bulb, options), scene.motion, scene.view, scene.back, scene.front, ...scene.eyes.map((e) => e.d + e.transform)]) {
          expect(text).not.toMatch(/NaN|Infinity|undefined/);
        }
      }
    }
  });

  it('show the same props in the scene as in the frame', () => {
    for (const state of EXPRESSIONS) {
      const frame = avatarFrame(ghost, { state, time: 1.1 }), scene = sceneFrame(ghost, { state, time: 1.1 });
      const props = frame.shapes.flatMap((s) => (s.kind === 'emote' ? [s] : []));
      expect((scene.front + scene.back).match(/<path d="[^"]+" transform/g)?.length ?? 0).toBe(props.length);
      for (const p of props) expect([...p.matrix, p.box.x, p.box.y, p.box.w, p.box.h].every(Number.isFinite)).toBe(true);
    }
  });

  it('hold still under reduced motion', () => {
    for (const state of EXPRESSIONS) {
      const still = renderAvatarSvg(ghost, { state, time: 0, reducedMotion: true });
      for (const time of [0.7, 3.1]) expect(renderAvatarSvg(ghost, { state, time, stateAge: time, reducedMotion: true })).toBe(still);
      expect(renderAvatarSvg(ghost, { state, time: 0.7 })).not.toBe(renderAvatarSvg(ghost, { state, time: 1 }));
    }
  });

  it('leave a plain state exactly as it was once the change is over', () => {
    for (const mood of MOODS) {
      const plain = avatarFrame(ghost, { state: 'idle', mood, time: 4 });
      expect(avatarFrame(ghost, { state: 'idle', mood, time: 4, motionBlend: { from: { state: 'love' }, t: 1 } })).toEqual(plain);
      expect(plain.shapes.some((s) => s.kind === 'emote')).toBe(false);
    }
  });

  it('change one into the next through the animator, and settle', () => {
    const animator = createAnimator();
    let now = 0;
    for (const state of EXPRESSIONS.slice(0, 12)) {
      animator.step({ now, state, target: null, reducedMotion: false });
      now += 100;
      const step = animator.step({ now, state, target: null, reducedMotion: false });
      if (now > 100) expect(step.moving).toBe(true);
    }
    expect(animator.step({ now: now + MOOD_MS + 1, state: EXPRESSIONS[11], target: null, reducedMotion: false }).motionBlend).toBeUndefined();
  });

  it('fit every gallery avatar', () => {
    for (const d of gallery) for (const state of ['reading', 'heroic', 'cool'] as const) expect(() => renderAvatarSvg(d, { state, time: 1 })).not.toThrow();
  });
});
