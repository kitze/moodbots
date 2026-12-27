import { renderClay } from '../clay/renderer.ts';
import type { CanvasMaterial } from './material.ts';

/** Opt-in soft matte clay / designer vinyl finish. */
export const clay: CanvasMaterial = {
  id: 'clay',
  margin: 3,
  render: (...args) => renderClay(...args),
};
