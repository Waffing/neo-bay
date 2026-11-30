// ============================================================================
// waterMaterial.ts — custom river shader.
// Two opposing flow layers, Fresnel sky reflection, sun glitter aligned with the
// sun azimuth, shallow-water edge band and shore foam. Linear HDR output.
// ============================================================================
import * as THREE from 'three'

const vertexShader = /* glsl */ `
varying vec3 vWorldPos;
varying vec2 vUv;
varying vec4 vScreen;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vUv = uv;
  vec4 clip = projectionMatrix * viewMatrix * wp;
  vScreen = clip;
  gl_Position = clip;
}
`

const fragmentShader = /* glsl */ `
precision highp float;
varying vec3 vWorldPos;
varying vec2 vUv;
varying vec4 vScreen;

uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizonWarm;
uniform vec3 uHorizonCool;
uniform vec3 uFog;
uniform float uFogDensity;
uniform float uNight;
uniform float uSunGlow;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform sampler2D uReflectTex;
uniform float uReflectStrength;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise2(p);
    p = p * 2.07 + 11.3;
    a *= 0.5;
  }
  return v;
}

// Loop-free derivative probe for the planar reflection so the distort term
// never appears inside a divergent branch.
vec3 nbViewNormalDir() {
  return normalize(vWorldPos - cameraPosition);
}

float waterHeight(vec2 p) {
  float t = uTime;
  vec2 flowA = vec2(0.0, -t * 0.62);
  vec2 flowB = vec2(t * 0.16, -t * 0.31);
  float n1 = fbm2(vec2(p.x * 0.9, p.y) * 0.075 + flowA);
  float n2 = fbm2(vec2(p.x * 1.4, p.y) * 0.21 + flowB);
  float ripple = sin(p.x * 0.42 + p.y * 0.11 + t * 1.35) * 0.5 + 0.5;
  return n1 * 0.62 + n2 * 0.3 + ripple * 0.08;
}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec2 p = vWorldPos.xz;

  // finite-difference normal from two opposing flow layers
  float e = 0.55;
  float h0 = waterHeight(p);
  float hx = waterHeight(p + vec2(e, 0.0));
  float hz = waterHeight(p + vec2(0.0, e));
  float strength = 2.2;
  vec3 N = normalize(vec3((h0 - hx) * strength, 1.0, (h0 - hz) * strength));

  float ndv = max(dot(N, V), 0.0);
  float fres = 0.025 + 0.975 * pow(1.0 - ndv, 5.0);
  fres = clamp(fres * 1.35, 0.0, 1.0);

  // reflected sky, tinted by the sun azimuth
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec2 r2 = normalize(R.xz + vec2(1e-4));
  vec2 s2 = normalize(uSunDir.xz + vec2(1e-4));
  float sunSide = dot(r2, s2) * 0.5 + 0.5;
  vec3 horizon = mix(uHorizonCool, uHorizonWarm, smoothstep(-0.5, 0.95, sunSide));
  vec3 skyRef = mix(horizon, uMid, smoothstep(0.0, 0.3, R.y));
  skyRef = mix(skyRef, uZenith, smoothstep(0.28, 0.75, R.y));
  skyRef += uSunColor * pow(max(dot(R, uSunDir), 0.0), 24.0) * 0.6 * uSunGlow;

  // deep water body + subsurface warmth near the banks
  vec3 body = mix(uDeep, uShallow, 0.22 + 0.4 * (1.0 - ndv));
  body += uHorizonWarm * 0.07 * (1.0 - uNight);

  vec3 col = mix(body, skyRef, fres);

  // planar reflection of the real city (half-res, distorted by the waves)
  if (uReflectStrength > 0.001) {
    vec2 screenUv = vScreen.xy / vScreen.w * 0.5 + 0.5;
    vec2 distort = vec2(N.x, N.z * 1.6) * 0.045;
    vec3 refl = texture2D(uReflectTex, clamp(screenUv + distort, vec2(0.001), vec2(0.999))).rgb;
    col = mix(col, refl * vec3(1.02, 0.98, 0.94), clamp(fres * 1.25 + 0.12, 0.0, 1.0) * uReflectStrength);
  }

  // sun glitter — a wide path plus sharp sparkles, aligned with the sun
  vec3 H = normalize(uSunDir + V);
  float ndh = max(dot(N, H), 0.0);
  float glitter = pow(ndh, 240.0) * 5.0 + pow(ndh, 40.0) * 0.55;
  float sparkleNoise = noise2(p * 2.6 + vec2(uTime * 0.9, -uTime * 1.4));
  float sparkle = smoothstep(0.55, 0.95, sparkleNoise);
  glitter *= 0.55 + 0.9 * sparkle;
  col += uSunColor * glitter * uSunGlow;

  // shallow band + foam at the banks
  float edge = smoothstep(0.0, 0.09, vUv.x) * smoothstep(1.0, 0.91, vUv.x);
  float foamNoise = fbm2(vec2(p.x * 0.5, p.y * 0.5) + vec2(uTime * 0.25, -uTime * 0.5));
  float foam = (1.0 - edge) * smoothstep(0.42, 0.8, foamNoise) * 0.55;
  float shallow = (1.0 - edge) * 0.35;
  col = mix(col, uShallow * 1.35 + uHorizonWarm * 0.16, shallow);
  col += vec3(0.72, 0.74, 0.7) * foam * (0.35 + 0.65 * (1.0 - uNight));

  // broad ambient sky sheen + warm scatter toward the sun side
  col += skyRef * 0.09;
  col += uSunColor * 0.055 * sunSide * (1.0 - uNight);

  // exponential-squared fog matching scene.fog
  float dist = length(cameraPosition - vWorldPos);
  float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
  col = mix(col, uFog, clamp(fogF, 0.0, 1.0));

  gl_FragColor = vec4(col, 1.0);
}
`

export function createWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.25, 0.14, -0.95).normalize() },
      uSunColor: { value: new THREE.Color('#ffb36b') },
      uZenith: { value: new THREE.Color('#101c36') },
      uMid: { value: new THREE.Color('#2c4068') },
      uHorizonWarm: { value: new THREE.Color('#ffa268') },
      uHorizonCool: { value: new THREE.Color('#63759e') },
      uFog: { value: new THREE.Color('#4a5470') },
      uFogDensity: { value: 0.00095 },
      uNight: { value: 0 },
      uSunGlow: { value: 1 },
      uDeep: { value: new THREE.Color('#0a1a22') },
      uShallow: { value: new THREE.Color('#1d3c44') },
      uReflectTex: { value: null as THREE.Texture | null },
      uReflectStrength: { value: 0 },
    },
    vertexShader,
    fragmentShader,
    fog: false,
  })
}

export const waterMaterial = createWaterMaterial()
export const waterUniforms = waterMaterial.uniforms
