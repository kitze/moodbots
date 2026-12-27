import { renderHologram } from '../hologram/renderer.ts';
import type { CanvasMaterial } from './material.ts';

/** Opt-in sci-fi hologram / CRT neon finish. */
export const hologram: CanvasMaterial = {
  id: 'hologram',
  margin: 3,
  render: (...args) => renderHologram(...args),
};
