/**
 * Sci-fi hologram / CRT neon finish over the 3D SDF:
 * luminous electric Fresnel shell, unmistakable horizontal CRT scanlines,
 * iridescent cyan/magenta chromatic rim shift, and glowing visor eyes.
 */
import { sdfFragmentPreamble } from '../sdf/common.ts';

export const fragmentShader = `${sdfFragmentPreamble}

vec4 shadeHolo(vec2 screenXY, mat3 invView, vec3 holoTint, vec3 altTint) {
  vec3 p1, rd;
  if (!marchSurface(screenXY, invView, p1, rd)) return vec4(0.0);

  vec3 n1 = calcNormal(p1);
  vec3 nS = normalize(view * n1);
  float cos1 = clamp(dot(vec3(0.0, 0.0, 1.0), nS), 0.0, 1.0);

  // Luminous electric Fresnel shell: glowing translucent core, blazing neon edge
  float fresnel = pow(1.0 - cos1, 1.55);
  float rimHot  = pow(1.0 - cos1, 3.0);

  // Unmistakable horizontal CRT scanlines (scaled in viewBox space so density is steady at every size)
  float scanWave = sin((screenXY.y + radius) * 1.15 * 3.14159);
  float scan = 0.46 + 0.54 * smoothstep(-0.35, 0.45, scanWave);
  // Secondary slow hologram band across the body
  float sweep = 0.85 + 0.30 * smoothstep(-0.2, 0.8, sin((screenXY.y - screenXY.x * 0.25) * 0.14));

  // Analogous iridescent shift (keeps saturation blazing instead of canceling complementary hues)
  float shift = clamp(0.5 + 0.5 * (nS.x * 0.75 - nS.y * 0.55), 0.0, 1.0);
  vec3 irid = mix(holoTint, altTint, shift * 0.42);

  vec3 keyL = normalize(vec3(-0.45, -0.60, 0.66));
  float spec = pow(clamp(dot(nS, normalize(keyL + vec3(0.0, 0.0, 1.0))), 0.0, 1.0), 14.0);

  vec3 col =
    holoTint * (0.62 + 0.42 * cos1) * sweep +
    irid * (fresnel * 2.45) +
    mix(irid, vec3(1.0), 0.55) * (rimHot * 1.65 + spec * 0.65);
  col *= scan;

  float alpha = clamp(0.42 + fresnel * 0.54 + rimHot * 0.18, 0.38, 0.96) * (0.68 + 0.32 * scan);

  // Glowing neon visor eyes with crisp halo bloom
  if (isCapsule == 0) {
    vec2 eyeUV;
    vec3 local;
    float dEye = socketDistance(p1, n1, eyeUV, local);
    if (dEye < 2.6) {
      float halo = exp(-max(dEye, 0.0) * 1.15) * 0.95;
      col += mix(holoTint, vec3(1.0), 0.60) * halo;
      alpha = clamp(alpha + halo * 0.52, 0.0, 0.99);

      if (dEye < 0.35) {
        float aa = max(0.10, pixelSize * 1.2);
        float eyeMask = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, dEye);
        vec3 visorCore = mix(vec3(1.0), holoTint, 0.22) * 1.65;
        col = mix(col, visorCore, eyeMask);
        alpha = mix(alpha, 0.99, eyeMask);
      }
    }
  }

  float peak = max(col.r, max(col.g, col.b));
  if (peak > 0.0001) {
    float mapped = peak / (1.0 + peak * 0.26);
    col *= mapped / peak;
  }
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  return vec4(col * alpha, alpha);
}

void main() {
  vec2 screenXY = vec2(vNdc.x, -vNdc.y) * radius;
  mat3 invView = transpose(view);

  // Electric neon hue: neutral colors glow sci-fi cyan; saturated colors keep rich neon chroma
  float maxC = max(color.r, max(color.g, color.b));
  float minC = min(color.r, min(color.g, color.b));
  float sat = maxC > 0.001 ? (maxC - minC) / maxC : 0.0;
  vec3 pureHue = maxC > 0.05 ? pow(color / maxC, vec3(1.35)) : vec3(0.08, 0.92, 1.0);
  vec3 holoTint = mix(vec3(0.08, 0.92, 1.0), pureHue, clamp(sat * 1.15, 0.0, 1.0));
  // Analogous vibrant neighbor (warm colors shift toward hot magenta/gold, cool colors shift toward electric violet/cyan)
  vec3 warmAlt = vec3(1.0, 0.24, 0.72);
  vec3 coolAlt = vec3(0.32, 0.58, 1.0);
  vec3 altTint = mix(coolAlt, warmAlt, smoothstep(0.35, 0.85, holoTint.r));

  vec3 probePos = pivot + invView * vec3(screenXY, 0.0);
  float edgeDist = abs(mapSDF(probePos));

  if (pixelSize < 0.85 && edgeDist < max(2.2, pixelSize * 3.0)) {
    vec2 o1 = vec2( 0.375,  0.125) * pixelSize;
    vec2 o2 = vec2(-0.125,  0.375) * pixelSize;
    vec2 o3 = vec2(-0.375, -0.125) * pixelSize;
    vec2 o4 = vec2( 0.125, -0.375) * pixelSize;
    result = 0.25 * (
      shadeHolo(screenXY + o1, invView, holoTint, altTint) +
      shadeHolo(screenXY + o2, invView, holoTint, altTint) +
      shadeHolo(screenXY + o3, invView, holoTint, altTint) +
      shadeHolo(screenXY + o4, invView, holoTint, altTint)
    );
  } else {
    result = shadeHolo(screenXY, invView, holoTint, altTint);
  }
}
`;
