/**
 * The moments every renderer draws for the parity check: each state twice, each avatar turned a
 * little further than the one before, and changes of state part way.
 */
import { EXPRESSIONS, STATES, examples, type AvatarDefinition, type AvatarFrame, type AvatarState, type RenderOptions } from 'open-bot-avatar';
import { avatarColors, gallery } from 'open-bot-avatar/gallery';

export interface Moment { name: string; definition: AvatarDefinition; options: RenderOptions }

const shapes = [...examples, ...gallery];
const states: AvatarState[] = [...STATES, ...EXPRESSIONS];
export const moments: Moment[] = [];
const add = (name: string, definition: AvatarDefinition, options: RenderOptions) =>
  moments.push({ name, definition, options: { color: avatarColors[definition.id], ...options } });

states.forEach((state, i) => {
  [1.37, 4.81].forEach((time, k) => {
    add(`state-${state}-${k}`, shapes[(i * 7 + k * 31) % shapes.length], { state, time, stateAge: time - 0.6, mood: (i + k) % 5 ? 'neutral' : 'happy' });
  });
});
shapes.forEach((d, i) => add(`shape-${d.id}`, d, { time: i * 0.37, view: { yaw: -1.1 + (2.2 * i) / shapes.length, pitch: 0.3 * Math.sin(i) } }));
const changes: [AvatarState, AvatarState][] = [
  ['idle', 'thinking'], ['thinking', 'working'], ['working', 'done'], ['done', 'blocked'], ['blocked', 'idle'], ['idle', 'love'], ['love', 'furious'],
  ['furious', 'zen'], ['coding', 'thinking'], ['thinking', 'celebrating'], ['sleeping', 'alert'], ['detective', 'cool'], ['heroic', 'rocket'],
  ['rocket', 'blocked'], ['crying', 'laughing'], ['glitching', 'frozen'], ['cooking', 'reading'], ['blocked', 'thinking'],
  ['celebrating', 'furious'], ['thinking', 'blocked'], ['love', 'thinking'],
];
changes.forEach(([from, to], i) => {
  for (const t of [0.15, 0.4, 0.6, 0.85]) {
    add(`change-${from}-${to}-${t}`, shapes[(i * 11 + 3) % shapes.length], { state: to, time: 2.2 + i / 3, stateAge: 0.42 * t, motionBlend: { from: { state: from, mood: 'neutral', age: 2 }, t } });
  }
});

/**
 * Every number in a frame, boiled down to how many there are and a weighted sum, to compare what
 * two JavaScript engines work out. Their sines differ in the last digit, so the sums do too, a little.
 */
export function digest(frame: AvatarFrame): [count: number, sum: number] {
  let count = 0, sum = 0;
  const add = (n: number) => { sum += n * ((count++ % 97) + 1); };
  const text = (d: string) => { for (const n of d.match(/-?\d+(?:\.\d+)?/g) ?? []) add(Number(n)); };
  frame.root.forEach(add);
  for (const path of frame.paths) text(path.d);
  for (const shape of frame.shapes) {
    shape.matrix.forEach(add);
    if (shape.kind === 'emote' || shape.kind === 'ribbon') text(shape.d);
    else if (shape.kind === 'eye' && shape.mark.shape !== 'pill') text(shape.mark.d);
  }
  return [count, sum];
}
