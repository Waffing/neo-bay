// ============================================================================
// NEO BAY · 暮光新湾 — frozen configuration (spec §3).
// Every visual constant lives here; components must not hard-code magic values.
// ============================================================================

export const CITY_SEED = 20261129
export const CITY_SIZE = 900 // ground is 900 x 900
export const GRID = 18 // 18 x 18 block lattice
export const RIVER_WIDTH = 78
export const BUILDING_COUNT_TARGET = 2200
export const TREE_COUNT = 1500
export const CAR_COUNT = 280

// 0..1 fraction of a day. 0.78 == golden dusk (18:43).
export const DEFAULT_TIME = 0.78

export const PIXEL_RATIO_CAP = 2
export const SHADOW_MAP_HIGH = 4096
export const SHADOW_MAP_MEDIUM = 2048
export const SHADOW_MAP_LOW = 1024
export const TARGET_FPS = 60
export const TARGET_DRAW_CALLS = 250

// World levels. Ground plane y=0, river surface slightly below the bank.
export const GROUND_Y = 0
export const WATER_Y = -0.55
export const SIDEWALK_HEIGHT = 0.18
export const BANK_TOP = 0.14

export const HALF = CITY_SIZE / 2
export const BLOCK_SIZE = CITY_SIZE / GRID // 50 m cell pitch

// Road widths (meters)
export const ROAD_MAIN = 14
export const ROAD_SECONDARY = 9
export const ROAD_LOCAL = 6

// Street setback: half of the widest road + generous sidewalk.
export const BLOCK_INSET = 9.5

// Building height envelope (meters)
export const HEIGHT_CBD_MIN = 90
export const HEIGHT_CBD_MAX = 168
export const HEIGHT_OUTSKIRT_MIN = 9
export const HEIGHT_OUTSKIRT_MAX = 34

// ---------------------------------------------------------------------------
// Atmosphere key values (the actual model lives in store.ts)
// ---------------------------------------------------------------------------
export const SUN_COLOR_DUSK = '#ffb36b'
export const SUN_COLOR_NOON = '#fff4e0'
export const SUN_COLOR_NIGHT = '#3a4a78'

// Cinematic, low-saturation palette. Light does the colouring.
export const PALETTE = {
  glassBlueGray: 0x2b3a4f,
  glassTeal: 0x24424a,
  stoneWarm: 0x8d8578,
  stoneLight: 0xb8b0a2,
  terracotta: 0x8a5a44,
  metalTeal: 0x3d5459,
  concrete: 0x6d6a63,
  asphalt: 0x14161a,
  sidewalk: 0x54565c,
  grass: 0x3d5238,
  water: 0x1c2e3a,
  windowWarm: 0xffcf9a,
  windowCool: 0xcfe0ff,
} as const

// ---------------------------------------------------------------------------
// River / bridges. Bridge z values must sit on grid road centrelines.
// Road lines are at -450 + i*50, so -300 / 0 / 300 are main roads.
// ---------------------------------------------------------------------------
export const BRIDGE_ZS = [-300, 0, 300] as const
export const LANDMARK_BRIDGE_Z = 0
export const BRIDGE_DECK_Y = 2.2
export const BRIDGE_WIDTH = 18
export const BRIDGE_HALF_SPAN = RIVER_WIDTH / 2 + 24 // 63
export const BRIDGE_FLAT_HALF = RIVER_WIDTH / 2 + 2 // 41

// ---------------------------------------------------------------------------
// Hero camera / intro (spec §10 + §13 visual notes)
// ---------------------------------------------------------------------------
export const HERO_CAMERA = {
  position: [45, 70, 520] as [number, number, number],
  target: [150, 58, -60] as [number, number, number],
  fov: 52,
}

// A tighter cinematic three-quarter view (used by the 影棚 lens button).
export const CINEMATIC_CAMERA = {
  position: [40, 118, 300] as [number, number, number],
  target: [150, 62, -40] as [number, number, number],
  fov: 50,
}

export const INTRO_DURATION = 9.5
export const ORBIT_MIN_DISTANCE = 30
export const ORBIT_MAX_DISTANCE = 650
export const ORBIT_MAX_POLAR = Math.PI * 0.495

// Sun shadow volume covers the CBD (spec §8: 500 m around downtown).
export const SHADOW_AREA = 320
export const SHADOW_DISTANCE = 700

// ---------------------------------------------------------------------------
// Quality tiers
// ---------------------------------------------------------------------------
export type QualityTier = 'high' | 'medium' | 'low'

export interface QualitySettings {
  dpr: number
  shadowMap: number
  n8ao: boolean
  bloom: boolean
  carRatio: number
  treeRatio: number
  dustRatio: number
  dof: boolean
  smaa: boolean
  reflection: boolean
  shadowsEnabled: boolean
}

export const QUALITY: Record<QualityTier, QualitySettings> = {
  high: {
    dpr: 2,
    shadowMap: SHADOW_MAP_HIGH,
    n8ao: true,
    bloom: true,
    carRatio: 1,
    treeRatio: 1,
    dustRatio: 1,
    dof: true,
    smaa: true,
    reflection: true,
    shadowsEnabled: true,
  },
  medium: {
    dpr: 1.5,
    shadowMap: SHADOW_MAP_MEDIUM,
    n8ao: false,
    bloom: true,
    carRatio: 0.7,
    treeRatio: 0.7,
    dustRatio: 0.7,
    dof: false,
    smaa: true,
    reflection: true,
    shadowsEnabled: true,
  },
  low: {
    dpr: 1,
    shadowMap: SHADOW_MAP_LOW,
    n8ao: false,
    bloom: true,
    carRatio: 0.4,
    treeRatio: 0.4,
    dustRatio: 0.4,
    dof: false,
    smaa: false,
    reflection: false,
    shadowsEnabled: false,
  },
}

export const QUALITY_LABEL: Record<QualityTier, string> = {
  high: '高',
  medium: '中',
  low: '低',
}

export const QUALITY_FULL_LABEL: Record<QualityTier, string> = {
  high: '高画质',
  medium: '中画质',
  low: '低画质',
}
