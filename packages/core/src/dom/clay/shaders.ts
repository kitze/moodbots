/**
 * Soft matte polymer clay / designer vinyl toy material over the 3D SDF:
 * world-space micro-grain, SDF ambient occlusion in creases, warm studio wrap light,
 * soft rim bounce, and glossy lacquered bead eyes seated in gentle dimples.
 */
import { sdfFragmentPreamble } from '../sdf/common.ts';

export const fragmentShader = `${sdfFragmentPreamble}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
        mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
        mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

float calcAO(vec3 pos, vec3 nor) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 1; i <= 4; i++) {
    float h = 0.55 * float(i);
    float d = mapSDF(pos + nor * h);
    occ += clamp(h - d, 0.0, h) * sca;
    sca *= 0.62;
  }
  return clamp(1.0 - 0.18 * occ, 0.45, 1.0);
}

vec4 shadeClay(vec2 screenXY, mat3 invView, vec3 baseLin, vec3 inkLin) {
  vec3 p1, rd;
  if (!marchSurface(screenXY, invView, p1, rd)) return vec4(0.0);

  vec3 n1 = calcNormal(p1);

  // Subtle world-space clay micro-grain that moves naturally with the sculpted body
  vec3 gp = p1 * 0.42;
  vec3 grain = vec3(
    noise3(gp + vec3(1.7, 0.0, 0.0)) - 0.5,
    noise3(gp + vec3(0.0, 3.1, 0.0)) - 0.5,
    noise3(gp + vec3(0.0, 0.0, 5.3)) - 0.5
  );
  vec3 nClay = normalize(n1 + grain * 0.055);
  vec3 nS = normalize(view * nClay);

  float ao = calcAO(p1, n1);
  vec3 viewDirS = vec3(0.0, 0.0, 1.0);
  float ndotv = clamp(dot(nS, viewDirS), 0.0, 1.0);

  // 3-point softbox studio wrap lighting for tactile matte clay
  vec3 keyL  = normalize(vec3(-0.46, -0.62, 0.64));
  vec3 fillL = normalize(vec3( 0.65, -0.25, 0.72));
  vec3 rimL  = normalize(vec3( 0.12, -0.78, -0.62));

  float wrapKey  = clamp((dot(nS, keyL)  + 0.48) / 1.48, 0.0, 1.0);
  float wrapFill = clamp((dot(nS, fillL) + 0.55) / 1.55, 0.0, 1.0);
  float rim      = pow(1.0 - ndotv, 2.6) * (0.45 + 0.55 * smoothstep(0.5, -0.7, nS.y));
  float backRim  = pow(clamp(dot(nS, rimL) * 0.5 + 0.5, 0.0, 1.0), 3.0) * pow(1.0 - ndotv, 1.8);

  // Subtle subsurface warmth on shadowed edges
  vec3 warmShadow = baseLin * baseLin * 0.36;
  vec3 diffuse =
    baseLin * (vec3(1.06, 1.02, 0.96) * wrapKey * 0.84 + vec3(0.86, 0.93, 1.04) * wrapFill * 0.32 + vec3(0.16)) +
    warmShadow * (1.0 - wrapKey) * 0.55;

  // Broad velvety matte sheen (distinctly clay, not glossy plastic)
  vec3 hKey = normalize(keyL + viewDirS);
  float sheen = pow(clamp(dot(nS, hKey), 0.0, 1.0), 10.0) * 0.10;
  vec3 col = diffuse * ao + mix(baseLin, vec3(1.0), 0.55) * (sheen + rim * 0.24 + backRim * 0.16);

  // Glossy lacquered eyes seated in soft clay dimples
  if (isCapsule == 0) {
    vec2 eyeUV;
    vec3 local;
    float dEye = socketDistance(p1, n1, eyeUV, local);
    if (dEye < 1.8) {
      float dimple = smoothstep(1.35, 0.05, dEye) * smoothstep(-0.08, 0.35, dEye);
      col *= (1.0 - dimple * 0.28);
      if (dEye < 0.35) {
        vec2 curve = clamp(local.xy * 0.92, vec2(-0.96), vec2(0.96));
        vec3 dome = normalize(vec3(curve, sqrt(max(0.04, 1.0 - dot(curve, curve)))));
        vec3 beadN = normalize(view * dome);
        vec3 beadRefl = reflect(vec3(0.0, 0.0, -1.0), beadN);
        float spec1 = softbox(beadRefl, vec3(-0.48, -0.65, 0.58), vec2(0.20, 0.24), 0.08, -0.30);
        float spec2 = softbox(beadRefl, vec3( 0.55,  0.42, 0.72), vec2(0.10, 0.10), 0.10,  0.20);
        vec3 eyeCol = inkLin * 0.16 + vec3(1.0) * (spec1 * 1.35 + spec2 * 0.38);
        float aa = max(0.10, pixelSize * 1.2);
        float eyeMask = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, dEye);
        col = mix(col, eyeCol, eyeMask);
      }
    }
  }

  // Filmic tone curve + gamma
  col = col / (1.0 + col * 0.22);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  return vec4(col, 1.0);
}

void main() {
  vec2 screenXY = vec2(vNdc.x, -vNdc.y) * radius;
  mat3 invView = transpose(view);
  vec3 baseLin = pow(clamp(color, 0.0, 1.0), vec3(2.2));
  vec3 inkLin  = pow(clamp(ink, 0.0, 1.0), vec3(2.2));

  vec3 probePos = pivot + invView * vec3(screenXY, 0.0);
  float edgeDist = abs(mapSDF(probePos));

  if (pixelSize < 0.85 && edgeDist < max(2.2, pixelSize * 3.0)) {
    vec2 o1 = vec2( 0.375,  0.125) * pixelSize;
    vec2 o2 = vec2(-0.125,  0.375) * pixelSize;
    vec2 o3 = vec2(-0.375, -0.125) * pixelSize;
    vec2 o4 = vec2( 0.125, -0.375) * pixelSize;
    result = 0.25 * (
      shadeClay(screenXY + o1, invView, baseLin, inkLin) +
      shadeClay(screenXY + o2, invView, baseLin, inkLin) +
      shadeClay(screenXY + o3, invView, baseLin, inkLin) +
      shadeClay(screenXY + o4, invView, baseLin, inkLin)
    );
  } else {
    result = shadeClay(screenXY, invView, baseLin, inkLin);
  }
}
`;
