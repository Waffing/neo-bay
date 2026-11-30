// ============================================================================
// cityLayout — pure deterministic data layer. No meshes / materials / React.
// Structure: one S-shaped river + one CBD core + four districts.
// Everything derives from mulberry32(CITY_SEED).
// ============================================================================
import * as THREE from 'three'
import {
  CITY_SEED,
  CITY_SIZE,
  GRID,
  RIVER_WIDTH,
  HALF,
  BLOCK_SIZE,
  BLOCK_INSET,
  ROAD_MAIN,
  ROAD_SECONDARY,
  TREE_COUNT,
  CAR_COUNT,
  BRIDGE_ZS,
  BRIDGE_DECK_Y,
  BRIDGE_HALF_SPAN,
  BRIDGE_FLAT_HALF,
  BRIDGE_WIDTH,
  SIDEWALK_HEIGHT,
  WATER_Y,
  PALETTE,
} from '../config'
import { mulberry32, range, gauss, clamp, smoothstep, RNG } from './rng'

export type BoxBuildingType = 'glassTower' | 'stoneOffice' | 'residential' | 'podium' | 'shop'
export type FacadeKey = BoxBuildingType | 'twist' | 'stepped' | 'cylinder'

export interface BuildingSpec {
  x: number
  z: number
  w: number
  d: number
  h: number
  rot: number
  type: BoxBuildingType
  tint: number
  seed: number
  /** true when inside the shadowed downtown core */
  core: boolean
}

export type LandmarkKind = 'twist' | 'stepped' | 'twin' | 'cylinder' | 'bridgeTower'

export interface LandmarkSpec {
  kind: LandmarkKind
  x: number
  z: number
  h: number
  rot: number
  radius: number
}

export interface TreeSpec {
  x: number
  z: number
  s: number
  shape: 0 | 1
  tone: number
  rot: number
}

export interface LampSpec {
  x: number
  z: number
  rot: number
}

export interface CarSpec {
  axis: 'x' | 'z'
  line: number
  lane: number
  dir: 1 | -1
  speed: number
  offset: number
  hue: number
  bridge: boolean
}

export interface BridgeSpec {
  z: number
  cx: number
  span: number
  landmark: boolean
  deckY: number
}

export type Zone = 'cbd' | 'commercial' | 'residential' | 'park' | 'water' | 'promenade'

export interface RoadLine {
  axis: 'x' | 'z'
  coord: number
  width: number
  main: boolean
}

export interface BenchSpec {
  x: number
  z: number
  rot: number
}

// ---------------------------------------------------------------------------
// River: S-shaped centreline defined by a CatmullRom curve, sampled by z.
// ---------------------------------------------------------------------------
const RIVER_CTRL: Array<[number, number]> = [
  [10, -540],
  [118, -390],
  [52, -235],
  [-34, -90],
  [12, 60],
  [86, 195],
  [128, 335],
  [58, 540],
]

const riverCurve = new THREE.CatmullRomCurve3(
  RIVER_CTRL.map(([x, z]) => new THREE.Vector3(x, WATER_Y, z)),
  false,
  'catmullrom',
  0.5,
)

const RIVER_SAMPLES: Array<{ x: number; z: number }> = (() => {
  const raw: Array<{ x: number; z: number }> = []
  const N = 420
  for (let i = 0; i <= N; i++) {
    const p = riverCurve.getPoint(i / N)
    raw.push({ x: p.x, z: p.z })
  }
  raw.sort((a, b) => a.z - b.z)
  return raw
})()

export const RIVER_HALF = RIVER_WIDTH / 2

export function riverCenterX(z: number): number {
  const s = RIVER_SAMPLES
  if (z <= s[0].z) return s[0].x
  if (z >= s[s.length - 1].z) return s[s.length - 1].x
  let lo = 0
  let hi = s.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (s[mid].z <= z) lo = mid
    else hi = mid
  }
  const a = s[lo]
  const b = s[hi]
  const t = (z - a.z) / (b.z - a.z || 1)
  return a.x + (b.x - a.x) * t
}

export function isWater(x: number, z: number, pad = 0): boolean {
  return Math.abs(x - riverCenterX(z)) < RIVER_HALF + pad
}

export function getRiverSamples(): Array<{ x: number; z: number; tx: number; tz: number }> {
  const out: Array<{ x: number; z: number; tx: number; tz: number }> = []
  const N = 280
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const p = riverCurve.getPoint(t)
    const tan = riverCurve.getTangent(t)
    out.push({ x: p.x, z: p.z, tx: tan.x, tz: tan.z })
  }
  return out
}

// ---------------------------------------------------------------------------
// Districts
// ---------------------------------------------------------------------------
export const CBD = { x: 168, z: -34 }
export const PLAZA = { x: 96, z: -18, r: 40 }
export const PARK_TRACK = { x: -224, z: 0, r: 84, width: 8 }

const PARK_RECTS: Array<[number, number, number, number]> = [
  [-370, -30, 150, 400],
  [-360, -90, -400, -170],
  [-300, -140, -60, 60],
]

function inRect(x: number, z: number, r: [number, number, number, number]): boolean {
  return x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]
}

export function zoneAt(x: number, z: number): Zone {
  if (isWater(x, z, 3)) return 'water'
  for (const r of PARK_RECTS) if (inRect(x, z, r)) return 'park'
  const dRiver = Math.abs(x - riverCenterX(z))
  if (dRiver < RIVER_HALF + 19) return 'promenade'
  const d = Math.hypot(x - CBD.x, z - CBD.z)
  if (d < 175) return 'cbd'
  if (d < 330) return 'commercial'
  return 'residential'
}

export function insideTrack(x: number, z: number, pad = 7): boolean {
  const d = Math.hypot(x - PARK_TRACK.x, z - PARK_TRACK.z)
  return Math.abs(d - PARK_TRACK.r) < PARK_TRACK.width / 2 + pad
}

// ---------------------------------------------------------------------------
// Road grid
// ---------------------------------------------------------------------------
export const ROAD_LINES: RoadLine[] = (() => {
  const lines: RoadLine[] = []
  for (let i = 0; i <= GRID; i++) {
    const coord = -HALF + i * BLOCK_SIZE
    const main = i % 3 === 0
    const width = main ? ROAD_MAIN : ROAD_SECONDARY
    lines.push({ axis: 'z', coord, width, main })
    lines.push({ axis: 'x', coord, width, main })
  }
  return lines
})()

export function isOnRoad(x: number, z: number, pad = 1.4): boolean {
  if (Math.abs(x) > HALF + 4 || Math.abs(z) > HALF + 4) return false
  for (let i = 0; i < ROAD_LINES.length; i++) {
    const l = ROAD_LINES[i]
    if (l.axis === 'z') {
      if (Math.abs(x - l.coord) < l.width / 2 + pad) return true
    } else if (Math.abs(z - l.coord) < l.width / 2 + pad) return true
  }
  return false
}

// ---------------------------------------------------------------------------
// Bridges — aligned to main-road centrelines.
// ---------------------------------------------------------------------------
export const BRIDGES: BridgeSpec[] = BRIDGE_ZS.map((z) => ({
  z,
  cx: riverCenterX(z),
  span: BRIDGE_HALF_SPAN * 2,
  landmark: z === 0,
  deckY: BRIDGE_DECK_Y,
}))

/** Height of the drivable surface at (x,z); 0 away from bridges. */
export function bridgeSurfaceY(x: number, z: number): number {
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i]
    if (Math.abs(z - b.z) > BRIDGE_WIDTH / 2 + 1) continue
    const dx = Math.abs(x - b.cx)
    if (dx <= BRIDGE_FLAT_HALF) return b.deckY
    if (dx >= BRIDGE_HALF_SPAN) return 0
    const t = (dx - BRIDGE_FLAT_HALF) / (BRIDGE_HALF_SPAN - BRIDGE_FLAT_HALF)
    return b.deckY * (1 - smoothstep(0, 1, t))
  }
  return 0
}

export function isOnBridge(x: number, z: number, pad = 0): boolean {
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i]
    if (Math.abs(z - b.z) < BRIDGE_WIDTH / 2 + pad && Math.abs(x - b.cx) < BRIDGE_HALF_SPAN) return true
  }
  return false
}

// ---------------------------------------------------------------------------
// Landmarks (fixed, composed for the hero shot)
// ---------------------------------------------------------------------------
export const LANDMARKS: LandmarkSpec[] = [
  { kind: 'twist', x: 150, z: -104, h: 178, rot: 0.5, radius: 30 },
  { kind: 'stepped', x: 246, z: 22, h: 138, rot: -0.35, radius: 31 },
  { kind: 'twin', x: 104, z: 74, h: 146, rot: 0.12, radius: 42 },
  { kind: 'cylinder', x: 262, z: -96, h: 158, rot: 0, radius: 24 },
]

// cable-stayed bridge pylon is the fifth landmark
{
  const b = BRIDGES.find((b) => b.landmark)!
  LANDMARKS.push({ kind: 'bridgeTower', x: b.cx, z: b.z, h: 82, rot: 0, radius: 20 })
}

function tooCloseToLandmark(x: number, z: number, pad = 0): boolean {
  for (let i = 0; i < LANDMARKS.length; i++) {
    const l = LANDMARKS[i]
    if (Math.hypot(x - l.x, z - l.z) < l.radius + pad) return true
  }
  if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + pad) return true
  return false
}

// ---------------------------------------------------------------------------
// Buildings
// ---------------------------------------------------------------------------
function heightFor(zone: Zone, x: number, z: number, rng: RNG): number {
  const d = Math.hypot(x - CBD.x, z - CBD.z)
  const n = 1 + gauss(rng) * 0.16
  if (zone === 'cbd') {
    const g = Math.exp(-(d * d) / (2 * 112 * 112))
    let h = 30 + 136 * g
    if (d < 46) h = range(rng, 126, 166)
    return clamp(h * n, 58, 168)
  }
  if (zone === 'commercial') {
    const g = Math.exp(-(d * d) / (2 * 150 * 150))
    return clamp((34 + 44 * g) * n, 24, 86)
  }
  return clamp(range(rng, 10, 30) * n, 9, 36)
}

function chooseType(zone: Zone, rng: RNG): BoxBuildingType {
  if (zone === 'cbd') {
    const r = rng()
    if (r < 0.6) return 'glassTower'
    if (r < 0.86) return 'stoneOffice'
    return 'podium'
  }
  if (zone === 'commercial') {
    const r = rng()
    if (r < 0.42) return 'stoneOffice'
    if (r < 0.74) return 'podium'
    return 'glassTower'
  }
  const r = rng()
  if (r < 0.68) return 'residential'
  if (r < 0.87) return 'shop'
  return 'podium'
}

function footprintFor(zone: Zone, lot: number, rng: RNG): { w: number; d: number } {
  const max = Math.max(4.4, lot - 2.4)
  if (zone === 'cbd') {
    const s = Math.min(max, range(rng, 22, 31))
    return { w: s, d: s * range(rng, 0.72, 1.0) }
  }
  if (zone === 'commercial') {
    const s = Math.min(max, range(rng, 6.6, max))
    return { w: s, d: s * range(rng, 0.7, 1.02) }
  }
  const s = Math.min(max, range(rng, 5.2, 8.2))
  return { w: s, d: s * range(rng, 0.74, 1.06) }
}

function buildBuildings(rng: RNG): BuildingSpec[] {
  const out: BuildingSpec[] = []
  const usable = BLOCK_SIZE - BLOCK_INSET * 2 // 31 m of buildable depth per block

  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      const cx = -HALF + (i + 0.5) * BLOCK_SIZE
      const cz = -HALF + (j + 0.5) * BLOCK_SIZE
      const zone = zoneAt(cx, cz)
      if (zone === 'water' || zone === 'park' || zone === 'promenade') continue

      let nx = 1
      let nz = 1
      let occupancy = 1
      if (zone === 'cbd') {
        nx = 1
        nz = 1
        occupancy = 0.96
      } else if (zone === 'commercial') {
        nx = 3
        nz = 3
        occupancy = 0.8
      } else {
        nx = 4
        nz = 4
        occupancy = 0.68
      }

      const lotW = usable / nx
      const lotD = usable / nz
      const lot = Math.min(lotW, lotD)

      for (let a = 0; a < nx; a++) {
        for (let b = 0; b < nz; b++) {
          if (rng() > occupancy) continue
          const jx = (a + 0.5) / nx - 0.5
          const jz = (b + 0.5) / nz - 0.5
          const px = cx + jx * usable + (rng() - 0.5) * lotW * 0.18
          const pz = cz + jz * usable + (rng() - 0.5) * lotD * 0.18
          if (zoneAt(px, pz) === 'water' || zoneAt(px, pz) === 'park') continue
          if (isOnRoad(px, pz, 2.6)) continue
          if (tooCloseToLandmark(px, pz, 2)) continue
          if (insideTrack(px, pz)) continue

          const type = chooseType(zone, rng)
          const { w, d } = footprintFor(zone, lot, rng)
          const h = heightFor(zone, px, pz, rng)
          const seed = Math.floor(rng() * 1e9)
          const rot = (rng() < 0.5 ? 0 : Math.PI / 2) + (zone === 'residential' ? (rng() - 0.5) * 0.08 : 0)
          out.push({
            x: px,
            z: pz,
            w,
            d,
            h,
            rot,
            type,
            tint: rng(),
            seed,
            core: Math.hypot(px - CBD.x, pz - CBD.z) < 330,
          })
        }
      }
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Trees — spatial hashing so generation stays fast.
// ---------------------------------------------------------------------------
class BuildingHash {
  private cell = 10
  private map = new Map<number, BuildingSpec[]>()

  constructor(buildings: BuildingSpec[]) {
    for (const b of buildings) {
      const r = Math.max(b.w, b.d) * 0.5 + 1.8
      const x0 = Math.floor((b.x - r) / this.cell)
      const x1 = Math.floor((b.x + r) / this.cell)
      const z0 = Math.floor((b.z - r) / this.cell)
      const z1 = Math.floor((b.z + r) / this.cell)
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const key = ix * 73856093 ^ iz * 19349663
          const list = this.map.get(key)
          if (list) list.push(b)
          else this.map.set(key, [b])
        }
      }
    }
  }

  hits(x: number, z: number, pad = 0): boolean {
    const ix = Math.floor(x / this.cell)
    const iz = Math.floor(z / this.cell)
    const list = this.map.get(ix * 73856093 ^ iz * 19349663)
    if (!list) return false
    for (let i = 0; i < list.length; i++) {
      const b = list[i]
      const c = Math.cos(-b.rot)
      const s = Math.sin(-b.rot)
      const dx = x - b.x
      const dz = z - b.z
      const lx = dx * c - dz * s
      const lz = dx * s + dz * c
      if (Math.abs(lx) < b.w * 0.5 + 1.4 + pad && Math.abs(lz) < b.d * 0.5 + 1.4 + pad) return true
    }
    return false
  }
}

function buildTrees(rng: RNG, buildings: BuildingSpec[]): TreeSpec[] {
  const out: TreeSpec[] = []
  const hash = new BuildingHash(buildings)
  const placed = new Map<number, Array<{ x: number; z: number }>>()
  const cell = 4
  const minDist = 3.4
  const keyOf = (x: number, z: number) => Math.floor(x / cell) * 92837111 ^ Math.floor(z / cell) * 689287499

  const canPlace = (x: number, z: number): boolean => {
    if (Math.abs(x) > HALF - 8 || Math.abs(z) > HALF - 8) return false
    if (isWater(x, z, 1.5)) return false
    if (isOnRoad(x, z, 1.2)) return false
    if (isOnBridge(x, z, 2)) return false
    if (hash.hits(x, z)) return false
    if (tooCloseToLandmark(x, z, 1)) return false
    if (insideTrack(x, z, 1)) return false
    const gx = Math.floor(x / cell)
    const gz = Math.floor(z / cell)
    for (let ix = gx - 1; ix <= gx + 1; ix++) {
      for (let iz = gz - 1; iz <= gz + 1; iz++) {
        const list = placed.get(ix * 92837111 ^ iz * 689287499)
        if (!list) continue
        for (let k = 0; k < list.length; k++) {
          if (Math.hypot(list[k].x - x, list[k].z - z) < minDist) return false
        }
      }
    }
    return true
  }

  const add = (x: number, z: number) => {
    const key = keyOf(x, z)
    const list = placed.get(key)
    const p = { x, z }
    if (list) list.push(p)
    else placed.set(key, [p])
    out.push({
      x,
      z,
      s: range(rng, 0.78, 1.55),
      shape: rng() < 0.66 ? 0 : 1,
      tone: rng(),
      rot: rng() * Math.PI * 2,
    })
  }

  let guard = 0
  while (out.length < TREE_COUNT && guard < TREE_COUNT * 26) {
    guard++
    const mode = rng()
    let x: number
    let z: number
    if (mode < 0.46) {
      const r = PARK_RECTS[Math.floor(rng() * PARK_RECTS.length)]
      x = range(rng, r[0], r[1])
      z = range(rng, r[2], r[3])
    } else if (mode < 0.74) {
      z = range(rng, -HALF + 24, HALF - 24)
      const side = rng() < 0.5 ? -1 : 1
      x = riverCenterX(z) + side * (RIVER_HALF + range(rng, 7, 18))
    } else if (mode < 0.9) {
      // street trees along main road edges
      const line = ROAD_LINES[Math.floor(rng() * ROAD_LINES.length)]
      if (!line.main) continue
      const along = range(rng, -HALF + 30, HALF - 30)
      const side = rng() < 0.5 ? -1 : 1
      const off = line.width / 2 + range(rng, 2.4, 4.2)
      if (line.axis === 'z') {
        x = line.coord + off * side
        z = along
      } else {
        x = along
        z = line.coord + off * side
      }
    } else {
      x = range(rng, -HALF + 20, HALF - 20)
      z = range(rng, -HALF + 20, HALF - 20)
    }
    if (!canPlace(x, z)) continue
    add(x, z)
  }
  return out
}

// ---------------------------------------------------------------------------
// Street lamps along main roads (bridges carry their own lights)
// ---------------------------------------------------------------------------
function buildLamps(): LampSpec[] {
  const out: LampSpec[] = []
  const step = 36
  for (const line of ROAD_LINES) {
    if (!line.main) continue
    for (let t = -HALF + 22; t <= HALF - 22; t += step) {
      for (const side of [-1, 1] as const) {
        let x: number
        let z: number
        let rot: number
        if (line.axis === 'z') {
          x = line.coord + side * (line.width / 2 + 1.7)
          z = t
          rot = side > 0 ? Math.PI : 0 // arm points toward the road
        } else {
          x = t
          z = line.coord + side * (line.width / 2 + 1.7)
          rot = side > 0 ? Math.PI / 2 : -Math.PI / 2
        }
        if (isWater(x, z, 2)) continue
        if (isOnBridge(x, z, 4)) continue
        if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 3) continue
        out.push({ x, z, rot })
      }
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Cars — grid lanes. Bridge roads get a drivable deck height.
// ---------------------------------------------------------------------------
function roadCrossesWater(line: RoadLine): boolean {
  if (line.axis === 'x') {
    const c = riverCenterX(line.coord)
    return c > -HALF && c < HALF
  }
  for (let z = -HALF; z <= HALF; z += 10) {
    if (Math.abs(line.coord - riverCenterX(z)) < RIVER_HALF + 3) return true
  }
  return false
}

function buildCars(rng: RNG): CarSpec[] {
  const usable: Array<{ line: RoadLine; bridge: boolean }> = []
  for (const line of ROAD_LINES) {
    const isBridgeRoad = line.axis === 'x' && BRIDGES.some((b) => Math.abs(b.z - line.coord) < 0.5)
    if (isBridgeRoad) {
      usable.push({ line, bridge: true })
    } else if (!roadCrossesWater(line)) {
      usable.push({ line, bridge: false })
    }
  }

  const out: CarSpec[] = []
  let guard = 0
  while (out.length < CAR_COUNT && guard < CAR_COUNT * 20) {
    guard++
    const entry = usable[Math.floor(rng() * usable.length)]
    const line = entry.line
    const dir: 1 | -1 = rng() < 0.5 ? 1 : -1
    const lane = (line.width / 4) * dir
    const speed = line.main ? range(rng, 15, 24) : range(rng, 9, 15)
    out.push({
      axis: line.axis,
      line: line.coord,
      lane,
      dir,
      speed,
      offset: range(rng, -HALF, HALF),
      hue: rng(),
      bridge: entry.bridge,
    })
  }
  return out
}

// ---------------------------------------------------------------------------
// Promenade furniture
// ---------------------------------------------------------------------------
function buildBenches(): BenchSpec[] {
  const out: BenchSpec[] = []
  for (let z = -HALF + 30; z <= HALF - 30; z += 30) {
    for (const side of [-1, 1] as const) {
      const x = riverCenterX(z) + side * (RIVER_HALF + 5.4)
      if (isOnRoad(x, z, 2)) continue
      out.push({ x, z, rot: side > 0 ? -Math.PI / 2 : Math.PI / 2 })
    }
  }
  // park benches
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    const r = PARK_TRACK.r + 14
    out.push({
      x: PARK_TRACK.x + Math.cos(a) * r,
      z: PARK_TRACK.z + Math.sin(a) * r,
      rot: -a,
    })
  }
  return out
}

// ---------------------------------------------------------------------------
// Public layout singleton
// ---------------------------------------------------------------------------
export interface CityLayout {
  buildings: BuildingSpec[]
  trees: TreeSpec[]
  lamps: LampSpec[]
  cars: CarSpec[]
  bridges: BridgeSpec[]
  landmarks: LandmarkSpec[]
  benches: BenchSpec[]
  plaza: { x: number; z: number; r: number }
}

function buildLayout(): CityLayout {
  const rng = mulberry32(CITY_SEED)
  const buildings = buildBuildings(rng)
  const trees = buildTrees(rng, buildings)
  const lamps = buildLamps()
  const cars = buildCars(rng)
  const benches = buildBenches()
  return {
    buildings,
    trees,
    lamps,
    cars,
    bridges: BRIDGES,
    landmarks: LANDMARKS,
    benches,
    plaza: PLAZA,
  }
}

export const layout: CityLayout = buildLayout()

export const CITY_STATS = {
  buildings: layout.buildings.length,
  trees: layout.trees.length,
  cars: layout.cars.length,
  lamps: layout.lamps.length,
  landmarks: layout.landmarks.length,
  bridges: layout.bridges.length,
}

export { WATER_Y, BLOCK_SIZE, HALF, SIDEWALK_HEIGHT, PALETTE }
