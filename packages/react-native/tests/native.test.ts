import { EXPRESSIONS, STATES, avatarFrame, liveFrame, type AvatarFrame } from 'open-bot-avatar';
import { describe, expect, it } from 'vitest';
import { createPainter } from '../src/draw.ts';
import { MARGIN, avatars, definitionOf } from '../src/options.ts';

/** A Skia that only counts what it is asked for. */
function counter() {
  const calls: Record<string, number> = {};
  const count = (name: string) => { calls[name] = (calls[name] ?? 0) + 1; };
  const path = (): object => ({ dispose: () => count('dispose') });
  const any = new Proxy({}, { get: () => () => {} });
  const Skia = {
    Paint: () => any, Color: (hex: string) => hex, XYWHRect: () => ({}), RRectXY: () => ({}),
    Path: { Make: path, MakeFromSVGString: () => { count('parse'); return path(); }, Polygon: path },
    PathBuilder: { MakeFromPath: () => ({ setFillType: () => ({ build: path }) }) },
    Shader: { MakeLinearGradient: () => ({ dispose() {} }) },
  };
  const canvas = new Proxy({}, { get: (_, name: string) => () => count(name) });
  return { calls, canvas: canvas as never, painter: createPainter(Skia as never) };
}

describe('React Native', () => {
  it('leaves room for every prop', () => {
    let reach = 0;
    for (const state of [...STATES, ...EXPRESSIONS]) for (const avatar of avatars.filter((_, i) => i % 6 === 0)) for (const time of [0.7, 3.1]) {
      const frame = avatarFrame(avatar, { state, time, stateAge: time });
      const [ra, rb, rc, rd, re, rf] = frame.root;
      for (const shape of frame.shapes) {
        if (shape.kind !== 'emote' && shape.kind !== 'ribbon') continue;
        const [a, b, c, d, e, f] = shape.matrix, { x, y, w, h } = shape.box;
        for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
          const mx = a * px + c * py + e, my = b * px + d * py + f;
          const sx = ra * mx + rc * my + re, sy = rb * mx + rd * my + rf;
          reach = Math.max(reach, -sx, -sy, sx - 100, sy - 100);
        }
      }
    }
    expect(reach / 100).toBeLessThan(MARGIN);
  });

  it('parses a lasting outline once, and draws every shape', () => {
    const { calls, canvas, painter } = counter();
    const frame = liveFrame(definitionOf('cat'), { state: 'love', size: 96, time: 1 });
    painter.draw(canvas, frame);
    const parsed = calls.parse;
    painter.draw(canvas, frame);
    expect(calls.parse).toBe(parsed);
    expect((calls.drawPath ?? 0) + (calls.drawRRect ?? 0)).toBe(2 * frame.shapes.length);
  });

  it('bounds the outlines it keeps, and skips kinds it does not know', () => {
    const { calls, canvas, painter } = counter();
    const frame = liveFrame(definitionOf('cat'), { size: 96 });
    const morph = (i: number): AvatarFrame => ({ ...frame, paths: [], shapes: [
      { kind: 'emote', key: 'm', d: `M0 0L${i} 1L1 1Z`, box: { x: 0, y: 0, w: 1, h: 1 }, matrix: [1, 0, 0, 1, 0, 0], front: true, fill: '#ff0000', ink: false },
      { kind: 'from the future', matrix: [1, 0, 0, 1, 0, 0] } as never,
    ] });
    for (let i = 0; i < 3000; i++) painter.draw(canvas, morph(i));
    expect(calls.drawPath).toBe(3000);
    expect(calls.dispose).toBe(3000 - 2048);
    expect(calls.save).toBe(calls.restore);
  });

  it('knows its avatars by id', () => {
    expect(avatars.length).toBeGreaterThan(70);
    expect(() => definitionOf('nobody')).toThrow('nobody');
  });
});
