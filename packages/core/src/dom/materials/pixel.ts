import { renderPixel } from '../pixel/renderer.ts';
import type { CanvasMaterial } from './material.ts';

/** Opt-in 8-bit pixel art finish. */
export const pixel: CanvasMaterial = {
  id: 'pixel',
  margin: 4,
  render: (...args) => renderPixel(...args),
};
