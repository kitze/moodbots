import { renderChrome } from '../chrome/renderer.ts';
import type { CanvasMaterial } from './material.ts';

/** Opt-in liquid chrome / anodized metallic finish. */
export const chrome: CanvasMaterial = {
  id: 'chrome',
  margin: 3,
  render: (...args) => renderChrome(...args),
};
