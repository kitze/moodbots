/**
 * Crisp 8-bit / 16-bit pixel art material over the 3D SDF:
 * snaps rays to a chunky square pixel grid, adds a 1-pixel ink outline,
 * 4-band cel shading with 4x4 Bayer ordered dithering, specular glint, and blocky eyes.
 */
import { sdfFragmentPreamble } from '../sdf/common.ts';

export const fragmentShader = `${sdfFragmentPreamble}

float bayer4(vec2 cell) {
  int x = int(mod(cell.x, 4.0));
  int y = int(mod(cell.y, 4.0));
  int idx = y * 4 + x;
  if (idx == 0)  return  0.0 / 16.0;
  if (idx == 1)  return  8.0 / 16.0;
  if (idx == 2)  return  2.0 / 16.0;
  if (idx == 3)  return 10.0 / 16.0;
  if (idx == 4)  return 12.0 / 16.0;
  if (idx == 5)  return  4.0 / 16.0;
  if (idx == 6)  return 14.0 / 16.0;
  if (idx == 7)  return  6.0 / 16.0;
  if (idx == 8)  return  3.0 / 16.0;
  if (idx == 9)  return 11.0 / 16.0;
  if (idx == 10) return  1.0 / 16.0;
  if (idx == 11) return  9.0 / 16.0;
  if (idx == 12) return 15.0 / 16.0;
  if (idx == 13) return  7.0 / 16.0;
  if (idx == 14) return 13.0 / 16.0;
  return 5.0 / 16.0;
}

void main() {
  vec2 screenXY = vec2(vNdc.x, -vNdc.y) * radius;
  mat3 invView = transpose(view);

  float grid = isCapsule == 1 ? 14.0 : 32.0;
  float cell = (2.0 * radius) / grid;
  vec2 cellIdx = floor((screenXY + radius) / cell);
  vec2 qXY = (cellIdx + 0.5) * cell - radius;

  vec3 pHit, rd;
  bool hit = marchSurface(qXY, invView, pHit, rd);

  if (!hit) {
    // 1-pixel crisp silhouette outline if any orthogonal neighbor pixel hits the body
    vec3 tmpP, tmpRd;
    bool edge =
      marchSurface(qXY + vec2( cell, 0.0), invView, tmpP, tmpRd) ||
      marchSurface(qXY + vec2(-cell, 0.0), invView, tmpP, tmpRd) ||
      marchSurface(qXY + vec2(0.0,  cell), invView, tmpP, tmpRd) ||
      marchSurface(qXY + vec2(0.0, -cell), invView, tmpP, tmpRd);
    if (!edge) {
      result = vec4(0.0);
      return;
    }
    vec3 outlineCol = mix(color * 0.28, ink * 0.78, 0.62);
    result = vec4(outlineCol, 1.0);
    return;
  }

  vec3 n1 = calcNormal(pHit);
  vec3 n1S = normalize(view * n1);

  // Check crisp pixel eyes
  if (isCapsule == 0) {
    vec2 eyeUV;
    vec3 local;
    float dEye = socketDistance(pHit, n1, eyeUV, local);
    if (dEye < 0.36) {
      // Crisp 1-pixel specular twinkle in upper-left of tall open eyes
      bool glint = local.z > 0.45 && local.x < -0.10 && local.x > -0.75 && local.y < -0.18 && local.y > -0.78 && dEye < -0.15;
      vec3 eyeCol = glint ? vec3(0.97) : ink * 0.92;
      result = vec4(eyeCol, 1.0);
      return;
    }
  }

  // Retro 4-band cel shading + 4x4 Bayer ordered dithering
  vec3 keyL = normalize(vec3(-0.42, -0.58, 0.70));
  float ndotl = clamp(dot(n1S, keyL) * 0.52 + 0.48, 0.0, 1.0);
  float dither = (bayer4(cellIdx) - 0.5) * 0.14;
  float tone = clamp(ndotl + dither, 0.0, 1.0);

  vec3 shadowDeep = mix(color * 0.48, vec3(0.08, 0.06, 0.16), 0.18);
  vec3 shadowMid  = color * 0.76;
  vec3 midBase    = color;
  vec3 highlight  = mix(color, vec3(1.0, 0.99, 0.95), 0.34);

  vec3 col;
  if (tone < 0.30) col = shadowDeep;
  else if (tone < 0.56) col = shadowMid;
  else if (tone < 0.80) col = midBase;
  else col = highlight;

  // Crisp pixel specular sparkle on dome highlight
  vec3 halfV = normalize(keyL + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(0.0, dot(n1S, halfV)), 20.0);
  if (spec > 0.62) {
    col = mix(col, vec3(1.0), 0.65);
  }

  result = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
