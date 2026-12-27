import type { ViewBasis } from '../../render.ts';
import type { MaterialImage, MaterialLook } from '../materials/material.ts';
import type { MaterialShape } from '../materials/shape.ts';
import { renderSdfMaterial } from '../sdf/renderer.ts';
import { fragmentShader } from './shaders.ts';

let warned = false;

export function renderHologram(shape: MaterialShape, view: ViewBasis, look: MaterialLook, scale: number): MaterialImage | null {
  const image = renderSdfMaterial('hologram', fragmentShader, shape, view, look, scale);
  if (!image && !warned) {
    warned = true;
    console.warn('moodbots: hologram is unavailable, drawing flat');
  }
  return image;
}
