/**
 * Liquid chrome / anodized metallic finish over the 3D SDF:
 * high-contrast studio cyclorama reflections, crisp horizon band, color-tinted
 * conductor Fresnel (Schlick), and recessed obsidian eyes with a bright bezel.
 */
import { sdfFragmentPreamble } from '../sdf/common.ts';

export const fragmentShader = `${sdfFragmentPreamble}

vec3 sampleChromeEnv(vec3 dirS, vec3 metalTint) {
  vec3 d = normalize(dirS);

  // Classic liquid-chrome studio horizon: bright arched sky, crisp dark horizon band, warm floor bounce
  float sky   = smoothstep( 0.08, -0.58, d.y);
  float band  = exp(-pow((d.y + 0.04) * 5.8, 2.0));
  float floorB = smoothstep( 0.06,  0.72, d.y);

  vec3 skyCol   = mix(vec3(0.86, 0.90, 0.96), vec3(1.0, 0.98, 0.95), smoothstep(-0.2, -0.9, d.y));
  vec3 darkBand = vec3(0.04, 0.05, 0.07);
  vec3 floorCol = mix(vec3(0.14, 0.15, 0.19), metalTint * 0.55, 0.48);

  vec3 col = mix(darkBand, skyCol, sky);
  col = mix(col, floorCol, floorB);
  col *= (1.0 - 0.72 * band);

  // Crisp studio softboxes for liquid-metal specular arcs
  float topStrip   = softbox(d, vec3(-0.36, -0.78, -0.50), vec2(0.85, 0.14), 0.06, -0.32);
  float sideLeft   = softbox(d, vec3(-0.90, -0.14, -0.40), vec2(0.12, 0.44), 0.06,  0.10);
  float sideRight  = softbox(d, vec3( 0.84, -0.22, -0.48), vec2(0.11, 0.48), 0.06, -0.12);
  float bottomRim  = softbox(d, vec3( 0.25,  0.72, -0.64), vec2(0.65, 0.12), 0.09,  0.22);

  col += vec3(1.0) * (topStrip * 2.8 + sideLeft * 1.9 + sideRight * 2.1);
  col += mix(vec3(0.92, 0.96, 1.0), metalTint, 0.45) * (bottomRim * 1.35);
  return col;
}

vec4 shadeChrome(vec2 screenXY, mat3 invView, vec3 metalF0, vec3 inkLin) {
  vec3 p1, rd;
  if (!marchSurface(screenXY, invView, p1, rd)) return vec4(0.0);

  vec3 n1 = calcNormal(p1);
  vec3 nS = normalize(view * n1);
  vec3 rdS = vec3(0.0, 0.0, -1.0);
  float cos1 = clamp(dot(-rdS, nS), 0.0, 1.0);

  // Conductor Schlick Fresnel tinted by metalF0
  vec3 F = metalF0 + (vec3(1.0) - metalF0) * pow(1.0 - cos1, 5.0);
  vec3 reflDir = reflect(rdS, nS);
  vec3 env = sampleChromeEnv(reflDir, metalF0);

  // Slight blurred secondary reflection for subtle brushed sheen
  vec3 envSoft = sampleChromeEnv(normalize(reflDir + vec3(0.0, -0.12, 0.0)), metalF0);
  vec3 col = mix(env, envSoft, 0.22) * F;

  // Crisp bright Fresnel grazing rim
  float rim = pow(1.0 - cos1, 3.2);
  col += mix(metalF0, vec3(1.0), 0.72) * rim * 0.48;

  // Recessed glossy dark eyes with metallic bezel highlight
  if (isCapsule == 0) {
    vec2 eyeUV;
    vec3 local;
    float dEye = socketDistance(p1, n1, eyeUV, local);
    if (dEye < 1.8) {
      float lip = smoothstep(1.05, 0.08, dEye) * smoothstep(-0.04, 0.22, dEye);
      float lowerRight = smoothstep(-0.25, 0.85, local.y * 0.80 + local.x * 0.45);
      col += mix(metalF0, vec3(1.0), 0.65) * (lip * lowerRight * 0.95);
      col *= (1.0 - lip * (1.0 - lowerRight) * 0.45);

      if (dEye < 0.35) {
        vec2 curve = clamp(local.xy * 0.90, vec2(-0.96), vec2(0.96));
        vec3 dome = normalize(vec3(curve, sqrt(max(0.04, 1.0 - dot(curve, curve)))));
        vec3 beadN = normalize(view * dome);
        vec3 beadRefl = reflect(rdS, beadN);
        float spec = softbox(beadRefl, vec3(-0.50, -0.68, 0.54), vec2(0.20, 0.26), 0.08, -0.32);
        vec3 eyeCol = inkLin * 0.10 + vec3(1.0) * (spec * 1.65);
        float aa = max(0.10, pixelSize * 1.2);
        float eyeMask = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, dEye);
        col = mix(col, eyeCol, eyeMask);
      }
    }
  }

  // ACES-like highlight rolloff so metallic glints gleam cleanly
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  return vec4(col, 1.0);
}

void main() {
  vec2 screenXY = vec2(vNdc.x, -vNdc.y) * radius;
  mat3 invView = transpose(view);

  float maxC = max(color.r, max(color.g, color.b));
  float minC = min(color.r, min(color.g, color.b));
  float sat = maxC > 0.001 ? (maxC - minC) / maxC : 0.0;
  vec3 pureHue = maxC > 0.05 ? pow(color / maxC, vec3(1.6)) : vec3(0.86, 0.89, 0.94);
  vec3 metalF0 = mix(vec3(0.84, 0.87, 0.92), mix(vec3(0.95), pureHue, 0.72), clamp(sat * 1.05, 0.0, 1.0));
  vec3 inkLin  = pow(clamp(ink, 0.0, 1.0), vec3(2.2));

  vec3 probePos = pivot + invView * vec3(screenXY, 0.0);
  float edgeDist = abs(mapSDF(probePos));

  if (pixelSize < 0.85 && edgeDist < max(2.2, pixelSize * 3.0)) {
    vec2 o1 = vec2( 0.375,  0.125) * pixelSize;
    vec2 o2 = vec2(-0.125,  0.375) * pixelSize;
    vec2 o3 = vec2(-0.375, -0.125) * pixelSize;
    vec2 o4 = vec2( 0.125, -0.375) * pixelSize;
    result = 0.25 * (
      shadeChrome(screenXY + o1, invView, metalF0, inkLin) +
      shadeChrome(screenXY + o2, invView, metalF0, inkLin) +
      shadeChrome(screenXY + o3, invView, metalF0, inkLin) +
      shadeChrome(screenXY + o4, invView, metalF0, inkLin)
    );
  } else {
    result = shadeChrome(screenXY, invView, metalF0, inkLin);
  }
}
`;
