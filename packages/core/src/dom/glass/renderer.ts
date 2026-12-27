import type { ViewBasis } from '../../render.ts';
import type { MaterialImage, MaterialLook } from '../materials/material.ts';
import type { MaterialShape } from '../materials/shape.ts';
import { renderSdfMaterial } from '../sdf/renderer.ts';
import { fragmentShader } from './shaders.ts';

export type GlassShape = MaterialShape;
export type GlassLook = MaterialLook;
export type GlassImage = MaterialImage;

let warned = false;

export function renderGlass(shape: GlassShape, view: ViewBasis, look: GlassLook, scale: number): GlassImage | null {
  const image = renderSdfMaterial('glass', fragmentShader, shape, view, look, scale);
  if (!image && !warned) {
    warned = true;
    console.warn('moodbots: glass is unavailable, drawing flat');
  }
  return image;
}
