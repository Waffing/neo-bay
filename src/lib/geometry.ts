// ============================================================================
// geometry.ts — procedural geometry builders (pure three.js, no React).
// ============================================================================
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  CITY_SIZE,
  HALF,
  RIVER_WIDTH,
  BRIDGE_WIDTH,
  BRIDGE_HALF_SPAN,
  BRIDGE_FLAT_HALF,
  BRIDGE_DECK_Y,
} from '../config'
import {
  BRIDGES,
  BridgeSpec,
  ROAD_LINES,
  RIVER_HALF,
  bridgeSurfaceY,
  isWater,
  isOnBridge,
  riverCenterX,
} from './cityLayout'
import { mulberry32, hash2 } from './rng'

// ---------------------------------------------------------------------------
// 5-face box, base at y=0. Groups: 0 = sides, 1 = top.
// ---------------------------------------------------------------------------
export function createBox5Geometry(): THREE.BufferGeometry {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const idx: number[] = []

  const face = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    n: [number, number, number],
  ) => {
    const base = pos.length / 3
    for (const v of [a, b, c, d]) pos.push(v[0], v[1], v[2])
    for (let i = 0; i < 4; i++) nor.push(n[0], n[1], n[2])
    uv.push(0, 0, 1, 0, 1, 1, 0, 1)
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }

  // +x
  face([1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1], [1, 0, 0])
  // -x
  face([0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0], [-1, 0, 0])
  // +z
  face([1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1], [0, 0, 1])
  // -z
  face([0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, -1])
  // +y (roof)
  face([0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0])

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.addGroup(0, 24, 0)
  geo.addGroup(24, 6, 1)
  geo.computeBoundingSphere()
  return geo
}

export function createInstancedBuildingGeometry(count: number, seed: number): THREE.BufferGeometry {
  const geo = createBox5Geometry()
  const rng = mulberry32(seed)
  const off = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    off[i * 2] = rng()
    off[i * 2 + 1] = rng()
  }
  geo.setAttribute('aUvOffset', new THREE.InstancedBufferAttribute(off, 2))
  return geo
}

// ---------------------------------------------------------------------------
// Twisted tower — rectangular tube with per-floor rotation.
// ---------------------------------------------------------------------------
export function createTwistGeometry(h: number, segments = 46): THREE.BufferGeometry {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const step = h / segments
  const baseW = 15.5
  const baseD = 12.5
  const topW = 10
  const topD = 8
  const twist = (1.2 * Math.PI) / 180 // per floor

  const ring = (i: number): Array<[number, number, number]> => {
    const t = i / segments
    const w = THREE.MathUtils.lerp(baseW, topW, t)
    const d = THREE.MathUtils.lerp(baseD, topD, t)
    const a = i * twist
    const c = Math.cos(a)
    const s = Math.sin(a)
    const y = i * step
    const corners: Array<[number, number, number]> = [
      [-w, y, -d],
      [w, y, -d],
      [w, y, d],
      [-w, y, d],
    ]
    return corners.map(([x, yy, z]) => [x * c - z * s, yy, x * s + z * c])
  }

  let prev = ring(0)
  for (let i = 1; i <= segments; i++) {
    const cur = ring(i)
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4
      const a = prev[k]
      const b = prev[k2]
      const c = cur[k2]
      const d = cur[k]
      const base = pos.length / 3
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2])
      // face normal
      const v1 = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      const v2 = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])
      const n = new THREE.Vector3().crossVectors(v1, v2).normalize()
      for (let q = 0; q < 4; q++) nor.push(n.x, n.y, n.z)
      uv.push(0, 0, 1, 0, 1, 1, 0, 1)
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    prev = cur
  }

  // top cap
  const top = ring(segments)
  const tb = pos.length / 3
  for (const p of top) pos.push(p[0], p[1], p[2])
  for (let i = 0; i < 4; i++) nor.push(0, 1, 0)
  uv.push(0, 0, 1, 0, 1, 1, 0, 1)
  idx.push(tb, tb + 1, tb + 2, tb, tb + 2, tb + 3)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.addGroup(0, idx.length - 6, 0)
  geo.addGroup(idx.length - 6, 6, 1)
  geo.computeBoundingSphere()
  return geo
}

// ---------------------------------------------------------------------------
// Tree canopies — low-poly icosahedron with deterministic vertex noise.
// ---------------------------------------------------------------------------
export function createCanopyGeometry(shape: 0 | 1, seed: number): THREE.BufferGeometry {
  const geo =
    shape === 0
      ? new THREE.IcosahedronGeometry(1, 1)
      : new THREE.ConeGeometry(1, 1.75, 7, 3, false)
  geo.translate(0, shape === 0 ? 1.0 : 1.0, 0)
  const rng = mulberry32(seed)
  const p = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const n = 0.82 + rng() * 0.36
    p.setXYZ(i, x * n, y * (0.9 + rng() * 0.2), z * n)
  }
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

// ---------------------------------------------------------------------------
// Cars — body + cabin merged, vertex colours so instanceColor tints the body.
// ---------------------------------------------------------------------------
export function createCarGeometry(): THREE.BufferGeometry {
  const body = new THREE.BoxGeometry(1.92, 0.56, 4.4)
  body.translate(0, 0.5, 0)
  const cabin = new THREE.BoxGeometry(1.62, 0.52, 2.15)
  cabin.translate(0, 1.0, -0.12)
  const hood = new THREE.BoxGeometry(1.84, 0.16, 1.1)
  hood.translate(0, 0.82, 1.35)

  const parts = [body, cabin, hood]
  const colors: number[][] = [
    [1, 1, 1],
    [0.1, 0.12, 0.15],
    [1, 1, 1],
  ]
  parts.forEach((g, i) => {
    const c = colors[i]
    const arr = new Float32Array(g.attributes.position.count * 3)
    for (let k = 0; k < g.attributes.position.count; k++) {
      arr[k * 3] = c[0]
      arr[k * 3 + 1] = c[1]
      arr[k * 3 + 2] = c[2]
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  })
  const merged = mergeGeometries(parts, false)!
  merged.computeBoundingSphere()
  return merged
}

// ---------------------------------------------------------------------------
// Street lamp: pole + arm (group 0) + head (group 1)
// ---------------------------------------------------------------------------
export function createLampGeometry(): THREE.BufferGeometry {
  const pole = new THREE.CylinderGeometry(0.1, 0.16, 7.4, 6)
  pole.translate(0, 3.7, 0)
  const arm = new THREE.BoxGeometry(1.7, 0.1, 0.1)
  arm.translate(0.85, 7.28, 0)
  const head = new THREE.BoxGeometry(0.72, 0.16, 0.34)
  head.translate(1.62, 7.18, 0)
  const g0 = mergeGeometries([pole, arm], false)!
  const g = mergeGeometries([g0, head], true)!
  g.computeBoundingSphere()
  return g
}

// ---------------------------------------------------------------------------
// Bench / bus shelter
// ---------------------------------------------------------------------------
export function createBenchGeometry(): THREE.BufferGeometry {
  const seat = new THREE.BoxGeometry(1.9, 0.1, 0.52)
  seat.translate(0, 0.46, 0)
  const back = new THREE.BoxGeometry(1.9, 0.46, 0.09)
  back.translate(0, 0.7, -0.24)
  const l1 = new THREE.BoxGeometry(0.09, 0.46, 0.5)
  l1.translate(-0.75, 0.23, 0)
  const l2 = l1.clone()
  l2.translate(1.5, 0, 0)
  const g = mergeGeometries([seat, back, l1, l2], false)!
  g.computeBoundingSphere()
  return g
}

export function createBusStopGeometry(): THREE.BufferGeometry {
  const post1 = new THREE.BoxGeometry(0.1, 2.8, 0.1)
  post1.translate(-1.7, 1.4, 0)
  const post2 = post1.clone()
  post2.translate(3.4, 0, 0)
  const roof = new THREE.BoxGeometry(3.7, 0.12, 1.5)
  roof.translate(0, 2.8, 0)
  const frame = mergeGeometries([post1, post2, roof], false)!
  const glass = new THREE.BoxGeometry(3.4, 1.9, 0.05)
  glass.translate(0, 1.55, -0.66)
  const g = mergeGeometries([frame, glass], true)!
  g.computeBoundingSphere()
  return g
}

// ---------------------------------------------------------------------------
// Ground — two warped panels either side of the river (no river hole overlap)
// ---------------------------------------------------------------------------
export function createGroundGeometry(): THREE.BufferGeometry {
  const rows = 180
  const cols = 40
  const pos: number[] = []
  const uv: number[] = []
  const nor: number[] = []
  const idx: number[] = []

  const buildSide = (side: -1 | 1) => {
    const base = pos.length / 3
    for (let j = 0; j <= rows; j++) {
      const z = -HALF + (j / rows) * CITY_SIZE
      const cx = riverCenterX(z)
      const inner = cx + side * (RIVER_HALF + 2)
      const outer = side < 0 ? -HALF : HALF
      for (let i = 0; i <= cols; i++) {
        const x = inner + (outer - inner) * (i / cols)
        pos.push(x, 0, z)
        uv.push((x + HALF) / CITY_SIZE, (z + HALF) / CITY_SIZE)
        nor.push(0, 1, 0)
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = base + j * (cols + 1) + i
        const b = a + 1
        const c = a + cols + 2
        const d = a + cols + 1
        // winding chosen so the normal is +Y for either panel
        if (side < 0) {
          idx.push(a, c, d, a, b, c)
        } else {
          idx.push(a, d, c, a, c, b)
        }
      }
    }
  }

  buildSide(-1)
  buildSide(1)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeBoundingSphere()
  return geo
}

// ---------------------------------------------------------------------------
// Road markings — one merged mesh of thin quads (no chunky white boxes).
// ---------------------------------------------------------------------------
function pushQuad(
  pos: number[],
  idx: number[],
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y = 0.025,
) {
  const base = pos.length / 3
  pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0)
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
}

export function createRoadMarkingsGeometry(): THREE.BufferGeometry {
  const pos: number[] = []
  const idx: number[] = []

  for (const line of ROAD_LINES) {
    const w = line.width
    if (line.axis === 'z') {
      const x = line.coord
      // dashed centre line
      for (let z = -HALF + 4; z < HALF - 4; z += 9) {
        const zc = z + 1.8
        if (isWater(x, zc, 2)) continue
        if (isOnBridge(x, zc, 1)) continue
        pushQuad(pos, idx, x - 0.09, z, x + 0.09, z + 3.6)
      }
      // edge lines
      for (let z = -HALF; z < HALF; z += 8) {
        const zc = z + 4
        if (isWater(x, zc, 2)) continue
        if (isOnBridge(x, zc, 1)) continue
        pushQuad(pos, idx, x - w / 2 + 0.35, z, x - w / 2 + 0.49, z + 8)
        pushQuad(pos, idx, x + w / 2 - 0.49, z, x + w / 2 - 0.35, z + 8)
      }
    } else {
      const z = line.coord
      for (let x = -HALF + 4; x < HALF - 4; x += 9) {
        const xc = x + 1.8
        if (isWater(xc, z, 2)) continue
        if (isOnBridge(xc, z, 1)) continue
        pushQuad(pos, idx, x, z - 0.09, x + 3.6, z + 0.09)
      }
      for (let x = -HALF; x < HALF; x += 8) {
        const xc = x + 4
        if (isWater(xc, z, 2)) continue
        if (isOnBridge(xc, z, 1)) continue
        pushQuad(pos, idx, x, z - w / 2 + 0.35, x + 8, z - w / 2 + 0.49)
        pushQuad(pos, idx, x, z + w / 2 - 0.49, x + 8, z + w / 2 - 0.35)
      }
    }
  }

  // crosswalks at main intersections
  for (let i = 0; i <= 18; i += 3) {
    for (let j = 0; j <= 18; j += 3) {
      const ix = -HALF + i * 50
      const iz = -HALF + j * 50
      if (Math.abs(ix) > HALF - 24 || Math.abs(iz) > HALF - 24) continue
      if (isWater(ix, iz, 8)) continue
      const half = 7
      const stripes = 6
      const sw = 1.1
      const total = stripes * sw * 2 - sw
      for (let s = 0; s < stripes; s++) {
        const off = -total / 2 + s * sw * 2
        // north & south approaches
        pushQuad(pos, idx, ix + off, iz - half - 5.2, ix + off + sw, iz - half - 1.2)
        pushQuad(pos, idx, ix + off, iz + half + 1.2, ix + off + sw, iz + half + 5.2)
        // east & west approaches
        pushQuad(pos, idx, ix - half - 5.2, iz + off, ix - half - 1.2, iz + off + sw)
        pushQuad(pos, idx, ix + half + 1.2, iz + off, ix + half + 5.2, iz + off + sw)
      }
      // stop lines
      pushQuad(pos, idx, ix - half - 0.8, iz - half - 6.1, ix + half + 0.8, iz - half - 5.7)
      pushQuad(pos, idx, ix - half - 0.8, iz + half + 5.7, ix + half + 0.8, iz + half + 6.1)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

// ---------------------------------------------------------------------------
// River ribbon (water / banks / promenade)
// ---------------------------------------------------------------------------
export function createRiverRibbon(
  halfWidth: number,
  y: number,
  zStart = -HALF - 120,
  zEnd = HALF + 120,
  rows = 300,
): THREE.BufferGeometry {
  const pos: number[] = []
  const uv: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  const cols = 2
  for (let j = 0; j <= rows; j++) {
    const z = zStart + (j / rows) * (zEnd - zStart)
    const cx = riverCenterX(z)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols
      const x = cx + (u * 2 - 1) * halfWidth
      pos.push(x, y, z)
      uv.push(u, j / rows)
      nor.push(0, 1, 0)
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i
      const b = a + 1
      const c = a + cols + 2
      const d = a + cols + 1
      idx.push(a, d, c, a, c, b)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeBoundingSphere()
  return geo
}

// ---------------------------------------------------------------------------
// Bridge deck: top surface follows bridgeSurfaceY, with sides and underside.
// ---------------------------------------------------------------------------
export function createBridgeDeckGeometry(b: BridgeSpec): THREE.BufferGeometry {
  const segs = 44
  const width = BRIDGE_WIDTH
  const pos: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  const x0 = b.cx - BRIDGE_HALF_SPAN
  const x1 = b.cx + BRIDGE_HALF_SPAN

  const topAt = (x: number) => bridgeSurfaceY(x, b.z)
  const rows: Array<{ x: number; y: number }> = []
  for (let i = 0; i <= segs; i++) {
    const x = x0 + (i / segs) * (x1 - x0)
    rows.push({ x, y: topAt(x) })
  }

  const quad = (
    a: [number, number, number],
    bb: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    n: [number, number, number],
  ) => {
    const base = pos.length / 3
    pos.push(...a, ...bb, ...c, ...d)
    for (let i = 0; i < 4; i++) nor.push(...n)
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }

  for (let i = 0; i < segs; i++) {
    const r0 = rows[i]
    const r1 = rows[i + 1]
    const zl = b.z - width / 2
    const zr = b.z + width / 2
    // top
    quad([r0.x, r0.y, zl], [r0.x, r0.y, zr], [r1.x, r1.y, zr], [r1.x, r1.y, zl], [0, 1, 0])
    // sides
    quad([r0.x, r0.y, zr], [r0.x, r0.y, zl], [r1.x, r1.y, zl], [r1.x, r1.y, zr], [0, 0, -1])
    quad([r0.x, r0.y, zl], [r0.x, r0.y, zr], [r1.x, r1.y, zr], [r1.x, r1.y, zl], [0, 0, 1])
    // underside
    quad(
      [r0.x, r0.y - 0.85, zl],
      [r1.x, r1.y - 0.85, zl],
      [r1.x, r1.y - 0.85, zr],
      [r0.x, r0.y - 0.85, zr],
      [0, -1, 0],
    )
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setIndex(idx)
  const uvArr = new Float32Array((pos.length / 3) * 2)
  for (let i = 0; i < pos.length / 3; i++) {
    uvArr[i * 2] = pos[i * 3] / 9
    uvArr[i * 2 + 1] = pos[i * 3 + 2] / 9
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2))
  geo.computeBoundingSphere()
  return geo
}
// ---------------------------------------------------------------------------
export function createRiverRailGeometry(offset: number, heights: number[]): THREE.BufferGeometry {
  const rows = 260
  const pos: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  const half = 0.055

  for (const h of heights) {
    const base = pos.length / 3
    for (let j = 0; j <= rows; j++) {
      const z = -HALF + (j / rows) * CITY_SIZE
      const cx = riverCenterX(z) + offset
      pos.push(cx - half, h, z, cx + half, h, z, cx + half, h - 0.1, z, cx - half, h - 0.1, z)
      for (let k = 0; k < 4; k++) nor.push(0, 0, 1)
    }
    for (let j = 0; j < rows; j++) {
      const a = base + j * 4
      const b = a + 4
      // two faces (front/back)
      idx.push(a, a + 1, a + 2, a, a + 2, a + 3)
      idx.push(b, b + 2, b + 1, b, b + 3, b + 2)
      idx.push(a, b, b + 1, a, b + 1, a + 1)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

// ---------------------------------------------------------------------------
// Bridge deck markings / warm edge strips
// ---------------------------------------------------------------------------
export function createBridgeMarkings(b: BridgeSpec, edgeLights = false): THREE.BufferGeometry {
  const pos: number[] = []
  const idx: number[] = []
  const width = BRIDGE_WIDTH
  const x0 = b.cx - BRIDGE_HALF_SPAN
  const x1 = b.cx + BRIDGE_HALF_SPAN
  const step = 8
  if (!edgeLights) {
    for (let x = x0 + 3; x < x1 - 3; x += step) {
      const y0 = bridgeSurfaceY(x, b.z) + 0.035
      const y1 = bridgeSurfaceY(x + 3.4, b.z) + 0.035
      pushQuad(pos, idx, x, b.z - 0.1, x + 3.4, b.z + 0.1, Math.max(y0, y1))
    }
    for (let x = x0 + 2; x < x1 - 2; x += 6) {
      const y0 = bridgeSurfaceY(x, b.z) + 0.035
      const y1 = bridgeSurfaceY(x + 6, b.z) + 0.035
      pushQuad(pos, idx, x, b.z - width / 2 + 0.35, x + 6, b.z - width / 2 + 0.48, Math.max(y0, y1))
      pushQuad(pos, idx, x, b.z + width / 2 - 0.48, x + 6, b.z + width / 2 - 0.35, Math.max(y0, y1))
    }
  } else {
    for (let x = x0 + 1; x < x1 - 1; x += 3.2) {
      const y0 = bridgeSurfaceY(x, b.z) + 0.55
      const y1 = bridgeSurfaceY(x + 3.2, b.z) + 0.55
      pushQuad(pos, idx, x, b.z - width / 2 + 0.15, x + 3.2, b.z - width / 2 + 0.42, Math.max(y0, y1))
      pushQuad(pos, idx, x, b.z + width / 2 - 0.42, x + 3.2, b.z + width / 2 - 0.15, Math.max(y0, y1))
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

// ---------------------------------------------------------------------------
// Merge helper for ad-hoc static assemblies
// ---------------------------------------------------------------------------
export function mergeAll(geos: THREE.BufferGeometry[], useGroups = false): THREE.BufferGeometry {
  const g = mergeGeometries(geos, useGroups)!
  g.computeBoundingSphere()
  return g
}

export const RIVER_WIDTH_M = RIVER_WIDTH
export const DECK_Y = BRIDGE_DECK_Y
export const BRIDGE_LIST = BRIDGES
export const BRIDGE_FLAT = BRIDGE_FLAT_HALF
