import { describe, expect, it } from 'vitest';
import { avatarFrame, createAnimator, EXPRESSIONS, STATES, renderAvatarSvg, sceneFrame } from '../src/index.ts';
import { getExample } from '../src/examples.ts';
import { getGalleryAvatar } from '../src/gallery.ts';
import { morphProps, outlineField, type PropPiece } from '../src/morph.ts';
import { flattenPath, isInside, parsePath, type Point } from '../src/path.ts';
import type { AvatarState, RenderOptions } from '../src/types.ts';

const cat = getGalleryAvatar('fox')!, ghost = getExample('ghost') ?? cat;
const between = (from: AvatarState, state: AvatarState, t: number, extra: RenderOptions = {}): RenderOptions =>
  ({ state, stateAge: 0.2, time: 2, motionBlend: { from: { state: from, age: 2 }, t }, ...extra });
const melt = (o: RenderOptions, def = cat) => avatarFrame(def, o).shapes.find((s) => s.key === 'melt');
const props = (o: RenderOptions) => avatarFrame(cat, o).shapes.filter((s) => s.kind === 'emote' && s.key !== 'melt');
const polysOf = (d: string): Point[][] => flattenPath(parsePath(d, false));
const area = (d: string) => {
  const polys = polysOf(d);
  let n = 0;
  for (let y = -20; y < 120; y += 1) for (let x = -20; x < 120; x += 1) if (isInside(polys, x + 0.5, y + 0.5)) n++;
  return n;
};
const square = (r: number) => `M${-r} ${-r}L${r} ${-r}L${r} ${r}L${-r} ${r}Z`;
const piece = (id: string, d: string, over: Partial<PropPiece> = {}): PropPiece => ({ id, d, matrix: [1, 0, 0, 1, 50, 50], front: true, fill: '#ff0000', ink: false, ...over });

describe('a body and its marks', () => {
  it('flow into each other in one shape behind the body, in its color, and only on the way', () => {
    for (const def of [cat, ghost]) {
      for (const [a, b] of [['idle', 'thinking'], ['blocked', 'coding']] as const) {
        const shape = melt(between(a, b, 0.5), def);
        expect(shape).toMatchObject({ kind: 'emote', front: false, body: true });
        expect(melt({ state: b, time: 2 }, def)).toBeUndefined();
        expect(melt(between(a, b, 0.5, { reducedMotion: true }), def)).toBeUndefined();
      }
    }
    expect(melt(between('idle', 'sad', 0.5))).toBeUndefined();
  });

  it('keep their mass on the way: it never thins out to nothing', () => {
    const at = (a: AvatarState, b: AvatarState, t: number) => area((melt(between(a, b, t)) as { d: string }).d);
    for (const [a, b] of [['idle', 'thinking'], ['crying', 'blocked']] as const) {
      const ends = Math.min(at(a, b, 0.02), at(a, b, 0.98));
      for (const t of [0.3, 0.5, 0.7]) expect(at(a, b, t), `${a} ${b} ${t}`).toBeGreaterThan(0.7 * ends);
    }
  });

  it('turn into each other part by part, and go on into a body from where they are', () => {
    const marks = (o: RenderOptions) => avatarFrame(cat, o).shapes.filter((s) => s.key.startsWith('mark-'));
    expect(marks({ state: 'thinking', time: 2 })).toHaveLength(3);
    expect(marks(between('thinking', 'blocked', 0.5))).toHaveLength(3);
    expect(melt(between('thinking', 'blocked', 0.5))).toBeUndefined();
    const half = { from: { state: 'thinking' as const, age: 2 }, t: 0.5 };
    const on = marks({ state: 'idle', stateAge: 0, time: 2, motionBlend: { from: { state: 'blocked', age: 0.2, blend: half }, t: 0.001 } });
    marks(between('thinking', 'blocked', 0.5)).forEach((m, i) => m.matrix.forEach((v, k) => expect(on[i].matrix[k]).toBeCloseTo(v, 0)));
  });

  it('is in the body\'s color in the scene too, whatever CSS color that is', () => {
    expect(sceneFrame(cat, between('idle', 'thinking', 0.5)).back).toContain('fill="currentColor"');
  });
});

describe('props', () => {
  it('turn into each other instead of both being there', () => {
    const n = (o: RenderOptions) => props(o).length;
    const pen = n({ state: 'writing', time: 2 }), lens = n({ state: 'researching', time: 2 });
    expect(n(between('writing', 'researching', 0.5))).toBeLessThanOrEqual(Math.max(pen, lens));
  });

  it('are exactly themselves at either end, and mix in place, size and color between', () => {
    const a = [piece('a-0', square(4))], b = [piece('b-0', square(8), { matrix: [1, 0, 0, 1, 70, 50], fill: '#0000ff' })];
    expect(morphProps(a, b, 0)).toEqual(a);
    expect(morphProps(a, b, 1)).toEqual(b);
    const [mid] = morphProps(a, b, 0.5);
    expect(mid.fill).toBe('#800080');
    expect(mid.matrix[4]).toBeCloseTo(60, 6);
    expect(mid.matrix[0]).toBeCloseTo(6, 6);
  });

  it('split and join where the counts differ, and one both sides show stays as it is', () => {
    const three = [0, 1, 2].map((i) => piece(`c-${i}`, square(3)));
    expect(morphProps([piece('a-0', square(4))], three, 0.5)).toHaveLength(3);
    expect(morphProps(three, [piece('a-0', square(4))], 0.5)).toHaveLength(3);
    const both = piece('same-0', square(5));
    expect(morphProps([both], [both, piece('b-0', square(3))], 0.5)[0]).toBe(both);
  });

  it('keep their holes open, and a line too thin to sample is scaled instead', () => {
    const ring = `${square(8)}M-5 -5L-5 5L5 5L5 -5Z`;
    const [near] = morphProps([piece('a-0', ring)], [piece('b-0', square(8))], 0.02);
    expect(isInside(polysOf(near.d), 0, 0)).toBe(false);
    expect(isInside(polysOf(near.d), 8, 0)).toBe(true);
    expect(outlineField('M-50 0L50 0L50 0.5L-50 0.5Z')).toBeNull();
    expect(outlineField('nonsense')).toBeNull();
    expect(morphProps([piece('a-0', 'nonsense')], [piece('b-0', square(8))], 0.25)[0].d).toBe('nonsense');
  });

  it('go on from where they are when a change is interrupted', () => {
    const a = createAnimator(), step = (now: number, state: AvatarState) => a.step({ now, state, target: null, reducedMotion: false });
    step(0, 'writing');
    step(1000, 'building');
    const before = step(1240, 'building'), after = step(1240, 'love');
    const frame = (s: AvatarState, x: typeof before) => props({ state: s, time: 2, stateAge: x.stateAge, motionBlend: x.motionBlend });
    expect(frame('love', after)).toEqual(frame('building', before));
  });
});

it('every change of state draws with finite numbers all the way', () => {
  const all = [...STATES, ...EXPRESSIONS];
  all.forEach((from, i) => {
    for (const to of [all[(i + 7) % all.length], all[(i + 29) % all.length], 'thinking', 'blocked'] as const) {
      for (const t of [0.01, 0.5, 0.99]) expect(renderAvatarSvg(cat, between(from, to, t)), `${from} ${to} ${t}`).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
});
