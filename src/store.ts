// ============================================================================
// store.ts — UI state (zustand) + the pure atmosphere model.
// One timeOfDay value drives sun, sky, fog, lights, window glow, bloom, water.
// ============================================================================
import * as THREE from 'three'
import { create } from 'zustand'
import { DEFAULT_TIME, HERO_CAMERA, QualityTier, QualitySettings, QUALITY } from './config'
import { clamp, smoothstep } from './lib/rng'

export type CameraMode = 'orbit' | 'tour' | 'river'

interface UIState {
  timeOfDay: number
  quality: QualityTier
  /** true until the player picks a tier by hand (drives the 自动 badge) */
  qualityAuto: boolean
  cameraMode: CameraMode
  trafficPaused: boolean
  showStats: boolean
  introPlaying: boolean
  introNonce: number
  lens: 'wide' | 'cinema'
  heroPos: [number, number, number]
  heroTarget: [number, number, number]
  loaded: boolean
  qualitySettings: QualitySettings
  setTime: (t: number) => void
  setQuality: (q: QualityTier) => void
  setCameraMode: (m: CameraMode) => void
  toggleTraffic: () => void
  toggleStats: () => void
  setIntroPlaying: (v: boolean) => void
  replayIntro: () => void
  setLens: (l: 'wide' | 'cinema') => void
  setLoaded: (v: boolean) => void
}

function detectDefaultQuality(): QualityTier {
  if (typeof navigator === 'undefined') return 'high'
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 8
  if (mobile || mem <= 4) return 'medium'
  return 'high'
}

/**
 * Heuristic GPU tier from the WebGL renderer string. Integrated parts and
 * software rasterisers start on Medium; discrete cards stay on High.
 */
export function detectGpuTier(): QualityTier {
  if (typeof document === 'undefined') return 'high'
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null
    if (!gl) return 'low'
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase()
    const lose = gl.getExtension('WEBGL_lose_context')
    lose?.loseContext()
    if (/(swiftshader|basic render|llvmpipe|software)/.test(name)) return 'low'
    if (/(radeon\(tm\) graphics|uhd graphics|iris|apple m1|apple m2|mali|adreno)/.test(name)) return 'medium'
    return 'high'
  } catch {
    return 'high'
  }
}

export function resolveInitialQuality(): QualityTier {
  const browser = detectDefaultQuality()
  if (browser !== 'high') return browser
  return detectGpuTier()
}

const initialQuality = resolveInitialQuality()

export const useUI = create<UIState>((set) => ({
  timeOfDay: DEFAULT_TIME,
  quality: initialQuality,
  qualityAuto: true,
  cameraMode: 'orbit',
  trafficPaused: false,
  showStats: true,
  introPlaying: true,
  introNonce: 0,
  lens: 'wide',
  heroPos: HERO_CAMERA.position,
  heroTarget: HERO_CAMERA.target,
  loaded: false,
  qualitySettings: QUALITY[initialQuality],
  setTime: (t) => set({ timeOfDay: clamp(t, 0, 1) }),
  setQuality: (q) => set({ quality: q, qualitySettings: QUALITY[q], qualityAuto: false }),
  setCameraMode: (m) => set({ cameraMode: m }),
  toggleTraffic: () => set((s) => ({ trafficPaused: !s.trafficPaused })),
  toggleStats: () => set((s) => ({ showStats: !s.showStats })),
  setIntroPlaying: (v) => set({ introPlaying: v }),
  replayIntro: () => set((s) => ({ introPlaying: true, introNonce: s.introNonce + 1 })),
  setLens: (l) => set({ lens: l }),
  setLoaded: (v) => set({ loaded: v }),
}))

// ---------------------------------------------------------------------------
// Atmosphere — pure function of timeOfDay. Mutates a preallocated object so it
// can run from useFrame without allocating.
// ---------------------------------------------------------------------------
export interface Atmosphere {
  sunDir: THREE.Vector3
  sunColor: THREE.Color
  zenith: THREE.Color
  mid: THREE.Color
  horizonWarm: THREE.Color
  horizonCool: THREE.Color
  fog: THREE.Color
  hemiSky: THREE.Color
  hemiGround: THREE.Color
  cloudWarm: THREE.Color
  cloudCool: THREE.Color
  sunIntensity: number
  hemiIntensity: number
  ambient: number
  windowIntensity: number
  lampIntensity: number
  bloomStrength: number
  starAmount: number
  exposure: number
  fogDensity: number
  elevationDeg: number
  isNight: boolean
  sunDiscGlow: number
  carLightOpacity: number
}

export function createAtmosphere(): Atmosphere {
  return {
    sunDir: new THREE.Vector3(0, 1, 0),
    sunColor: new THREE.Color('#ffffff'),
    zenith: new THREE.Color('#0e1a33'),
    mid: new THREE.Color('#26395e'),
    horizonWarm: new THREE.Color('#e08a52'),
    horizonCool: new THREE.Color('#4f5f86'),
    fog: new THREE.Color('#414c68'),
    hemiSky: new THREE.Color('#7f98c4'),
    hemiGround: new THREE.Color('#443a30'),
    cloudWarm: new THREE.Color('#ffd0b0'),
    cloudCool: new THREE.Color('#6b7694'),
    sunIntensity: 2.1,
    hemiIntensity: 0.8,
    ambient: 0.1,
    windowIntensity: 1.35,
    lampIntensity: 1.35,
    bloomStrength: 0.82,
    starAmount: 0,
    exposure: 1.12,
    fogDensity: 0.0009,
    elevationDeg: 7.5,
    isNight: false,
    sunDiscGlow: 1,
    carLightOpacity: 0.85,
  }
}

export const atmosphere = createAtmosphere()

interface Stop {
  elev: number
  zenith: string
  mid: string
  horizonWarm: string
  horizonCool: string
  fog: string
  sun: string
  hemiSky: string
  hemiGround: string
  sunIntensity: number
  hemiIntensity: number
  ambient: number
  window: number
  lamp: number
  bloom: number
  stars: number
  exposure: number
  fogDensity: number
}

// Ordered from deep night to high noon.
const STOPS: Stop[] = [
  {
    elev: -28,
    zenith: '#0b1428',
    mid: '#141f38',
    horizonWarm: '#2a2c42',
    horizonCool: '#1a2334',
    fog: '#141b2a',
    sun: '#4a5878',
    hemiSky: '#202c44',
    hemiGround: '#171310',
    sunIntensity: 0.02,
    hemiIntensity: 0.36,
    ambient: 0.07,
    window: 1.7,
    lamp: 2.2,
    bloom: 1.0,
    stars: 1,
    exposure: 1.2,
    fogDensity: 0.0011,
  },
  {
    elev: -8,
    zenith: '#070d1c',
    mid: '#0f1828',
    horizonWarm: '#20253a',
    horizonCool: '#121a2c',
    fog: '#0f1624',
    sun: '#4a5878',
    hemiSky: '#1a2438',
    hemiGround: '#121015',
    sunIntensity: 0.06,
    hemiIntensity: 0.4,
    ambient: 0.08,
    window: 1.55,
    lamp: 2.0,
    bloom: 0.95,
    stars: 0.65,
    exposure: 1.18,
    fogDensity: 0.00105,
  },
  {
    elev: 0,
    zenith: '#0c1730',
    mid: '#22365c',
    horizonWarm: '#f07a3c',
    horizonCool: '#4a5a80',
    fog: '#38435e',
    sun: '#ff7a3c',
    hemiSky: '#6a82b0',
    hemiGround: '#3e332a',
    sunIntensity: 1.2,
    hemiIntensity: 0.68,
    ambient: 0.09,
    window: 1.45,
    lamp: 1.55,
    bloom: 0.86,
    stars: 0.04,
    exposure: 1.14,
    fogDensity: 0.001,
  },
  {
    elev: 6,
    zenith: '#0e1a33',
    mid: '#26395e',
    horizonWarm: '#e08a52',
    horizonCool: '#4f5f86',
    fog: '#414c68',
    sun: '#ffb36b',
    hemiSky: '#7f98c4',
    hemiGround: '#443a30',
    sunIntensity: 2.1,
    hemiIntensity: 0.8,
    ambient: 0.1,
    window: 1.35,
    lamp: 1.35,
    bloom: 0.82,
    stars: 0,
    exposure: 1.12,
    fogDensity: 0.0009,
  },
  {
    elev: 16,
    zenith: '#1b3155',
    mid: '#3d5d8c',
    horizonWarm: '#e8b48c',
    horizonCool: '#7f96b8',
    fog: '#5f6f88',
    sun: '#ffd2a0',
    hemiSky: '#96add2',
    hemiGround: '#4a3e34',
    sunIntensity: 2.6,
    hemiIntensity: 0.98,
    ambient: 0.105,
    window: 0.6,
    lamp: 0.5,
    bloom: 0.62,
    stars: 0,
    exposure: 1.09,
    fogDensity: 0.00085,
  },
  {
    elev: 34,
    zenith: '#2a5386',
    mid: '#5b86bb',
    horizonWarm: '#c8d8e8',
    horizonCool: '#93a6bc',
    fog: '#93a6bc',
    sun: '#fff0d8',
    hemiSky: '#aec8e8',
    hemiGround: '#57503f',
    sunIntensity: 3.0,
    hemiIntensity: 1.18,
    ambient: 0.11,
    window: 0.18,
    lamp: 0.12,
    bloom: 0.5,
    stars: 0,
    exposure: 1.08,
    fogDensity: 0.00078,
  },
  {
    elev: 58,
    zenith: '#2f6fae',
    mid: '#6da2d6',
    horizonWarm: '#d3e2ef',
    horizonCool: '#b8c9dc',
    fog: '#b0c4da',
    sun: '#fff6e8',
    hemiSky: '#bcd6ff',
    hemiGround: '#5a5240',
    sunIntensity: 3.2,
    hemiIntensity: 1.35,
    ambient: 0.12,
    window: 0.02,
    lamp: 0.04,
    bloom: 0.42,
    stars: 0,
    exposure: 1.07,
    fogDensity: 0.00072,
  },
  {
    elev: 78,
    zenith: '#2a6bb0',
    mid: '#6ba3d8',
    horizonWarm: '#d8e6f2',
    horizonCool: '#c2d2e4',
    fog: '#b8cbe0',
    sun: '#ffffff',
    hemiSky: '#c4daff',
    hemiGround: '#5d5542',
    sunIntensity: 3.3,
    hemiIntensity: 1.4,
    ambient: 0.12,
    window: 0,
    lamp: 0.02,
    bloom: 0.4,
    stars: 0,
    exposure: 1.06,
    fogDensity: 0.0007,
  },
]

const COLOR_KEYS = [
  'zenith',
  'mid',
  'horizonWarm',
  'horizonCool',
  'fog',
  'sun',
  'hemiSky',
  'hemiGround',
] as const

/** Night ground bounce: city light spilling onto streets and roofs. */
const NIGHT_BOUNCE = new THREE.Color('#2a2620')

const stopColors: Array<Record<string, THREE.Color>> = STOPS.map((s) => {
  const rec: Record<string, THREE.Color> = {}
  for (const k of COLOR_KEYS) rec[k] = new THREE.Color(s[k])
  return rec
})

const DEG = Math.PI / 180
const dawnTint = new THREE.Color('#ff9f92')
const cloudWarmBase = new THREE.Color('#ffd9c0')
const cloudCoolBase = new THREE.Color('#7a7f9a')

export function sunPosition(t: number, out: THREE.Vector3): number {
  const p = (t - 0.24) / 0.56
  const elevation = Math.sin(p * Math.PI) * 68
  // Stylised arc: at dusk the sun hangs just above the skyline so every tower
  // gets a warm rim and the river carries a glitter path toward it.
  const az = (-42 + p * 44) * DEG
  const e = elevation * DEG
  out.set(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)).normalize()
  return elevation
}

export function computeAtmosphere(t: number, out: Atmosphere): Atmosphere {
  const elevation = sunPosition(t, out.sunDir)
  out.elevationDeg = elevation

  let i = 0
  while (i < STOPS.length - 2 && elevation > STOPS[i + 1].elev) i++
  const a = STOPS[i]
  const b = STOPS[i + 1]
  const f = clamp((elevation - a.elev) / (b.elev - a.elev), 0, 1)
  const ca = stopColors[i]
  const cb = stopColors[i + 1]

  out.zenith.copy(ca.zenith).lerp(cb.zenith, f)
  out.mid.copy(ca.mid).lerp(cb.mid, f)
  out.horizonWarm.copy(ca.horizonWarm).lerp(cb.horizonWarm, f)
  out.horizonCool.copy(ca.horizonCool).lerp(cb.horizonCool, f)
  out.fog.copy(ca.fog).lerp(cb.fog, f)
  out.sunColor.copy(ca.sun).lerp(cb.sun, f)
  out.hemiSky.copy(ca.hemiSky).lerp(cb.hemiSky, f)
  out.hemiGround.copy(ca.hemiGround).lerp(cb.hemiGround, f)

  out.sunIntensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * f
  out.hemiIntensity = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * f
  out.ambient = a.ambient + (b.ambient - a.ambient) * f
  out.windowIntensity = a.window + (b.window - a.window) * f
  out.lampIntensity = a.lamp + (b.lamp - a.lamp) * f
  out.bloomStrength = a.bloom + (b.bloom - a.bloom) * f
  out.starAmount = a.stars + (b.stars - a.stars) * f
  out.exposure = a.exposure + (b.exposure - a.exposure) * f
  out.fogDensity = a.fogDensity + (b.fogDensity - a.fogDensity) * f

  // dawn has a slightly pinker horizon than dusk
  const dawn = 1 - smoothstep(0.4, 0.62, t)
  if (dawn > 0 && elevation < 20) {
    out.horizonWarm.lerp(dawnTint, dawn * 0.22 * (1 - clamp(elevation / 20, 0, 1)))
  }

  out.isNight = elevation < -2
  out.sunDiscGlow = clamp((elevation + 3) / 10, 0, 1)
  out.carLightOpacity = clamp(0.22 + out.windowIntensity * 0.52, 0.22, 1)

  // after dark the streets are lit by the city itself, not by the sky
  const nightAmt = 1 - smoothstep(-6, 4, elevation)
  if (nightAmt > 0) {
    out.hemiGround.lerp(NIGHT_BOUNCE, nightAmt * 0.65)
  }

  out.cloudWarm.copy(out.sunColor).lerp(cloudWarmBase, 0.35)
  out.cloudCool.copy(out.zenith).lerp(cloudCoolBase, 0.45)
  return out
}

/** Preset times for the four time-of-day buttons. */
export const TIME_PRESETS: Array<{ label: string; t: number }> = [
  { label: '清晨', t: 0.27 },
  { label: '正午', t: 0.5 },
  { label: '黄昏', t: 0.78 },
  { label: '夜晚', t: 0.95 },
]
