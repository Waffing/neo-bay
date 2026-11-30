// ============================================================================
// skyMaterial.ts — custom gradient sky: 4-band horizon→zenith, sun disc/glow,
// drifting fbm clouds lit by the low sun, stars at night.
// Output is linear HDR; the post pipeline tone-maps at the end.
// ============================================================================
import * as THREE from 'three'

const vertexShader = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const fragmentShader = /* glsl */ `
precision highp float;
varying vec3 vWorldPos;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizonWarm;
uniform vec3 uHorizonCool;
uniform vec3 uFog;
uniform vec3 uCloudWarm;
uniform vec3 uCloudCool;
uniform float uNight;
uniform float uStars;
uniform float uTime;
uniform float uSunGlow;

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
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = p * 2.03;
    a *= 0.5;
  }
  return v;
}

// (normals for the cloud layer are derived from the view ray itself, so the
// cloud branch stays loop-free and derivative-safe)

void main() {
  vec3 dir = normalize(vWorldPos - cameraPosition);
  float h = dir.y;

  vec2 d2 = normalize(dir.xz + vec2(1e-4));
  vec2 s2 = normalize(uSunDir.xz + vec2(1e-4));
  float sunSide = dot(d2, s2) * 0.5 + 0.5;

  // four-band gradient: horizon → low → mid → zenith
  vec3 horizon = mix(uHorizonCool, uHorizonWarm, smoothstep(-0.55, 0.95, sunSide));
  vec3 col = horizon;
  col = mix(col, uMid, smoothstep(0.0, 0.085, h));
  col = mix(col, uZenith, smoothstep(0.075, 0.32, h));
  col = mix(col, uZenith * 0.52, smoothstep(0.3, 0.88, h));

  // warm scatter around the sun azimuth, strongest near the horizon
  float sunAmt = max(dot(dir, uSunDir), 0.0);
  float haze = pow(sunAmt, 7.0) * 0.26 + pow(sunAmt, 32.0) * 0.38;
  col += uSunColor * haze * uSunGlow * (1.0 - smoothstep(0.0, 0.34, h)) * 0.28;

  // sun disc + corona
  float disc = smoothstep(0.99935, 0.99972, sunAmt);
  float corona = pow(sunAmt, 420.0) * 1.6 + pow(sunAmt, 60.0) * 0.35 + pow(sunAmt, 9.0) * 0.1;
  col += uSunColor * (disc * 7.0 + corona) * uSunGlow;

  // clouds — two drifting fbm layers, pink-gold on the sun side. Kept thin and
  // dim so they never read as a flat haze sheet across the whole sky.
  if (h > 0.002) {
    vec2 cp = dir.xz / (h + 0.14);
    float t = uTime * 0.012;
    float c1 = fbm2(cp * 0.62 + vec2(t, t * 0.45));
    float c2 = fbm2(cp * 1.5 - vec2(t * 0.7, t * 0.22));
    float cloud = smoothstep(0.56, 0.8, c1 * 0.66 + c2 * 0.34);
    cloud *= smoothstep(0.0, 0.04, h);
    cloud *= 1.0 - smoothstep(0.9965, 0.9998, sunAmt);
    cloud *= 1.0 - smoothstep(0.4, 0.9, h) * 0.7;
    float lit = pow(max(dot(normalize(vec3(dir.x, 0.3, dir.z)), uSunDir), 0.0), 2.2);
    vec3 cloudCol = mix(uCloudCool, uCloudWarm, clamp(lit * 1.1 + 0.08, 0.0, 1.0));
    cloudCol += uSunColor * pow(sunAmt, 10.0) * 0.55 * uSunGlow;
    cloudCol *= 0.6 + 0.5 * c2;
    cloudCol *= 0.35 + 0.65 * (1.0 - uNight * 0.6);
    col = mix(col, cloudCol, cloud * 0.55);
  }

  // stars (only at night)
  if (uStars > 0.01 && h > 0.0) {
    vec3 sp = dir * 170.0;
    vec3 id = floor(sp);
    vec3 f = fract(sp) - 0.5;
    float hh = hash21(id.xy + vec2(id.z * 17.0, id.z * 3.1));
    float star = smoothstep(0.38, 0.0, length(f)) * step(0.9935, hh);
    float tw = 0.65 + 0.35 * sin(uTime * 1.3 + hh * 50.0);
    col += vec3(0.86, 0.92, 1.0) * star * uStars * tw * 3.0 * smoothstep(0.0, 0.1, h);
  }

  // night city glow along the horizon (light pollution)
  col += vec3(0.11, 0.075, 0.05) * uNight * (1.0 - smoothstep(0.0, 0.14, h)) * 1.1;

  // below the horizon: darken into the fog colour (visible in reflections)
  if (h < 0.0) {
    col = mix(col, uFog * 0.45, smoothstep(0.0, -0.22, h));
  }

  // tiny dither to kill banding
  col += (hash21(gl_FragCoord.xy) - 0.5) * 0.0022;

  gl_FragColor = vec4(col, 1.0);
}
`

export function createSkyMaterial(sharedUniforms?: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  const uniforms = sharedUniforms ?? {
    uSunDir: { value: new THREE.Vector3(-0.25, 0.14, -0.95).normalize() },
    uSunColor: { value: new THREE.Color('#ffb36b') },
    uZenith: { value: new THREE.Color('#101c36') },
    uMid: { value: new THREE.Color('#2c4068') },
    uHorizonWarm: { value: new THREE.Color('#ffa268') },
    uHorizonCool: { value: new THREE.Color('#63759e') },
    uFog: { value: new THREE.Color('#4a5470') },
    uCloudWarm: { value: new THREE.Color('#ffd0b0') },
    uCloudCool: { value: new THREE.Color('#6b7694') },
    uNight: { value: 0 },
    uStars: { value: 0 },
    uTime: { value: 0 },
    uSunGlow: { value: 1 },
  }
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  })
}

export const skyMaterial = createSkyMaterial()
export const skyUniforms = skyMaterial.uniforms
