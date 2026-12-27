/**
 * One animation loop for every avatar in the app. It sleeps when none needs a frame, and while the
 * app is in the background.
 */
import { AccessibilityInfo, AppState } from 'react-native';

export interface Subscriber {
  /** Draw the frame for `time` seconds; how long until the next, in seconds, or null if none is needed. */
  draw(time: number): number | null;
  /** The next frame prepares a new shape, which is slow: only one of those is let into a tick. */
  readonly heavy: boolean;
}

const due = new Map<Subscriber, number>();
let frame = 0;
let started = 0;
let active = AppState.currentState !== 'background';
/** Tolerance for the display's own timing, so 60 Hz does not slip by a frame. */
const EARLY = 0.004;

function tick(now: number) {
  frame = 0;
  started ||= now;
  const time = (now - started) / 1000;
  let heavy = false;
  for (const [subscriber, at] of due) {
    if (at - time > EARLY) continue;
    if (subscriber.heavy) {
      if (heavy) continue;
      heavy = true;
    }
    const wait = subscriber.draw(time);
    if (wait === null) due.delete(subscriber);
    // Counted from when it was due, so waiting for the display does not add up.
    else due.set(subscriber, Math.max(at + wait, time + wait / 2));
  }
  wake();
}

function wake() {
  if (!frame && active && due.size > 0) frame = requestAnimationFrame(tick);
}

/** Ask for a frame as soon as there is one. */
export function request(subscriber: Subscriber) {
  due.set(subscriber, 0);
  wake();
}

export function cancel(subscriber: Subscriber) { due.delete(subscriber); }

AppState.addEventListener('change', (state) => {
  active = state !== 'background';
  if (active) wake();
  else if (frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
});

let reduced = false;
const listeners = new Set<() => void>();
function setReduced(next: boolean) {
  if (next === reduced) return;
  reduced = next;
  for (const listener of listeners) listener();
}
AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
AccessibilityInfo.isReduceMotionEnabled().then(setReduced, () => {});

export const reducedMotion = {
  get: () => reduced,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};
