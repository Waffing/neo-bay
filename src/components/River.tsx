import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import {
  BRIDGE_FLAT_HALF,
  BRIDGE_HALF_SPAN,
  BRIDGE_WIDTH,
  HALF,
  CITY_SIZE,
} from '../config'
import {
  BridgeSpec,
  BRIDGES,
  ROAD_LINES,
  bridgeSurfaceY,
  getRiverSamples,
  riverCenterX,
} from '../lib/cityLayout'
import { mergeAll } from '../lib/geometry'
import {
  getBridgeDeckMaterial,
  getConcreteMaterial,
  getDarkMetalMaterial,
  getLampHeadMaterial,
  getLampGlowMaterial,
  getLampPoolMaterial,
  sceneRefs,
} from '../lib/assets'
import { mulberry32, lerp } from '../lib/rng'
import { createRiverRibbon } from '../lib/geometry'
import { waterMaterial, waterUniforms } from '../lib/waterMaterial'

const WATER_Y = -0.55

export function Water() {
  const geo = useMemo(() => createRiverRibbon(41.2, WATER_Y, -HALF - 700, HALF + 700, 440), [])
  useEffect(() => {
    sceneRefs.waterUniforms = waterUniforms
    return () => {
      if (sceneRefs.waterUniforms === waterUniforms) sceneRefs.waterUniforms = null
    }
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  useFrame((_, delta) => {
    waterUniforms.uTime.value += Math.min(delta, 0.1)
  })
  return <mesh name="neo-water" geometry={geo} material={waterMaterial} frustumCulled={false} />
}

/**
 * The river water mesh, banks, railings and all three bridges (deck, lamp
 * posts, warm glow pools, cable pylon, arch, piers). Water animation lives in
 * the shader; this file only owns static geometry plus the lamp layout.
 */

const BANK_TOP = 0.14
const BANK_INNER = 39 + 2
const BANK_OUTER = 39 + 7

function bridgeTopAt(x: number, z: number): number {
  return bridgeSurfaceY(x, z)
}

// ---------------------------------------------------------------------------
// bank geometry (top walkway + stone walls), built per side
// ---------------------------------------------------------------------------
function bankSurface(side: -1 | 1): THREE.BufferGeometry {
  const rows = 220
  const zStart = -HALF - 60
  const zEnd = HALF + 60
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []

  for (let j = 0; j <= rows; j++) {
    const z = lerp(zStart, zEnd, j / rows)
    const cx = riverCenterX(z)
    const xi = cx + side * BANK_INNER
    const xo = cx + side * BANK_OUTER
    pos.push(xi, BANK_TOP, z, xo, BANK_TOP, z)
    uv.push(0, z / 6, 1, z / 6)
  }
  for (let j = 0; j < rows; j++) {
    const a = j * 2
    const b = a + 1
    const c = a + 3
    const d = a + 2
    if (side > 0) idx.push(a, d, c, a, c, b)
    else idx.push(a, c, d, a, b, c)
  }

  // inner stone wall down toward the water
  for (let j = 0; j <= rows; j++) {
    const z = lerp(zStart, zEnd, j / rows)
    const x = riverCenterX(z) + side * BANK_INNER
    pos.push(x, BANK_TOP, z, x, -1.9, z)
    uv.push(z / 6, 1, z / 6, 0)
  }
  const wallBase = (rows + 1) * 2
  for (let j = 0; j < rows; j++) {
    const a = wallBase + j * 2
    const b = a + 1
    const c = a + 3
    const d = a + 2
    if (side > 0) idx.push(a, b, d, a, d, c)
    else idx.push(a, d, b, a, c, d)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

// ---------------------------------------------------------------------------
// bridge decor: plaza-landing stairs are omitted — the deck itself is walkable
// ---------------------------------------------------------------------------
function createArchGeometry(b: BridgeSpec): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (const sz of [-1, 1]) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(b.cx - BRIDGE_FLAT_HALF, b.deckY + 0.2, b.z + sz * 7.4),
      new THREE.Vector3(b.cx, b.deckY + 15, b.z + sz * 7.4),
      new THREE.Vector3(b.cx + BRIDGE_FLAT_HALF, b.deckY + 0.2, b.z + sz * 7.4),
    )
    parts.push(new THREE.TubeGeometry(curve, 36, 0.5, 6, false))
    for (let x = -BRIDGE_FLAT_HALF + 9; x < BRIDGE_FLAT_HALF - 4; x += 9) {
      const t = (x + BRIDGE_FLAT_HALF) / (BRIDGE_FLAT_HALF * 2)
      const y = (1 - t) * (1 - t) * (b.deckY + 0.2) + 2 * (1 - t) * t * (b.deckY + 15) + t * t * (b.deckY + 0.2)
      const h = Math.max(0.5, y - b.deckY)
      const bar = new THREE.BoxGeometry(0.16, h, 0.16)
      bar.translate(b.cx + x, b.deckY + h / 2, b.z + sz * 7.4)
      parts.push(bar)
    }
  }
  return mergeAll(parts)
}

// ---------------------------------------------------------------------------
export function River() {
  const bankGeo = useMemo(() => mergeAll([bankSurface(-1), bankSurface(1)]), [])
  const concrete = getConcreteMaterial()

  const railPosts = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number }> = []
    for (let z = -HALF + 8; z <= HALF - 8; z += 3.8) {
      for (const side of [-1, 1] as const) {
        list.push({ x: riverCenterX(z) + side * (BANK_INNER + 5.4), y: BANK_TOP, z })
      }
    }
    return list
  }, [])
  const railGeo = useMemo(() => {
    const g = new THREE.BoxGeometry(0.07, 1.06, 0.07)
    g.translate(0, 0.53, 0)
    return g
  }, [])
  const railRef = useRef<THREE.InstancedMesh>(null)
  const metal = getDarkMetalMaterial()

  useLayoutEffect(() => {
    const m = railRef.current
    if (!m) return
    const d = new THREE.Object3D()
    for (let i = 0; i < railPosts.length; i++) {
      const p = railPosts[i]
      d.position.set(p.x, p.y, p.z)
      d.rotation.set(0, 0, 0)
      d.scale.set(1, 1, 1)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [railPosts])

  const bridgePosts = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number }> = []
    for (const b of BRIDGES) {
      for (let x = b.cx - BRIDGE_HALF_SPAN + 3; x <= b.cx + BRIDGE_HALF_SPAN - 3; x += 4.2) {
        const y = bridgeTopAt(x, b.z)
        list.push({ x, y, z: b.z - BRIDGE_WIDTH / 2 + 0.22 })
        list.push({ x, y, z: b.z + BRIDGE_WIDTH / 2 - 0.22 })
      }
    }
    return list
  }, [])
  const bridgePostRef = useRef<THREE.InstancedMesh>(null)
  const bridgePostGeo = useMemo(() => {
    const g = new THREE.BoxGeometry(0.08, 1.05, 0.08)
    g.translate(0, 0.52, 0)
    return g
  }, [])

  useLayoutEffect(() => {
    const m = bridgePostRef.current
    if (!m) return
    const d = new THREE.Object3D()
    for (let i = 0; i < bridgePosts.length; i++) {
      const p = bridgePosts[i]
      d.position.set(p.x, p.y, p.z)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [bridgePosts])

  return (
    <group>
      <mesh geometry={bankGeo} material={concrete} receiveShadow />
      <instancedMesh ref={railRef} args={[railGeo, metal, railPosts.length]} />
      <instancedMesh ref={bridgePostRef} args={[bridgePostGeo, metal, bridgePosts.length]} />
    </group>
  )
}

// ---------------------------------------------------------------------------
export function Bridges() {
  const deckGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    for (const b of BRIDGES) {
      const segs = 40
      const pos: number[] = []
      const nor: number[] = []
      const idx: number[] = []
      const x0 = b.cx - BRIDGE_HALF_SPAN
      const x1 = b.cx + BRIDGE_HALF_SPAN
      const rows: Array<{ x: number; y: number }> = []
      for (let i = 0; i <= segs; i++) {
        const x = lerp(x0, x1, i / segs)
        rows.push({ x, y: bridgeTopAt(x, b.z) })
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
        const zl = b.z - BRIDGE_WIDTH / 2
        const zr = b.z + BRIDGE_WIDTH / 2
        quad([r0.x, r0.y, zl], [r0.x, r0.y, zr], [r1.x, r1.y, zr], [r1.x, r1.y, zl], [0, 1, 0])
        quad([r0.x, r0.y, zr], [r0.x, r0.y, zl], [r1.x, r1.y, zl], [r1.x, r1.y, zr], [0, 0, -1])
        quad([r0.x, r0.y, zl], [r0.x, r0.y, zr], [r1.x, r1.y, zr], [r1.x, r1.y, zl], [0, 0, 1])
        quad(
          [r0.x, r0.y - 0.9, zl],
          [r1.x, r1.y - 0.9, zl],
          [r1.x, r1.y - 0.9, zr],
          [r0.x, r0.y - 0.9, zr],
          [0, -1, 0],
        )
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
      g.setIndex(idx)
      g.computeBoundingSphere()
      parts.push(g)
    }
    return mergeAll(parts)
  }, [])
  const deckMat = getBridgeDeckMaterial()

  const lamps = useRef<THREE.InstancedMesh>(null)
  const posts = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number }> = []
    for (const b of BRIDGES) {
      for (let x = b.cx - BRIDGE_HALF_SPAN + 4; x <= b.cx + BRIDGE_HALF_SPAN - 4; x += 8) {
        list.push({ x, y: bridgeTopAt(x, b.z), z: b.z - BRIDGE_WIDTH / 2 + 0.6 })
        list.push({ x, y: bridgeTopAt(x, b.z), z: b.z + BRIDGE_WIDTH / 2 - 0.6 })
      }
    }
    return list
  }, [])
  const lampGeo = useMemo(() => {
    const pole = new THREE.CylinderGeometry(0.05, 0.06, 3.2, 5)
    pole.translate(0, 1.6, 0)
    const head = new THREE.BoxGeometry(0.5, 0.1, 0.22)
    head.translate(0, 3.22, 0)
    return mergeAll([pole, head], true)
  }, [])
  const lampMats = useMemo(
    () => [getDarkMetalMaterial(), getLampHeadMaterial()],
    [],
  )

  useLayoutEffect(() => {
    const m = lamps.current
    if (!m) return
    const d = new THREE.Object3D()
    for (let i = 0; i < posts.length; i++) {
      const p = posts[i]
      d.position.set(p.x, p.y, p.z)
      d.rotation.set(0, 0, 0)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [posts])

  const glowGeo = useMemo(() => {
    const arr = new Float32Array(posts.length * 3)
    posts.forEach((p, i) => {
      arr[i * 3] = p.x
      arr[i * 3 + 1] = p.y + 3.24
      arr[i * 3 + 2] = p.z
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    g.computeBoundingSphere()
    return g
  }, [posts])

  const pylon = BRIDGES.find((b) => b.landmark)!
  const archGeo = useMemo(() => createArchGeometry(BRIDGES[0]), [])
  const piers = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const b = BRIDGES[2]
    for (const off of [-26, 0, 26]) {
      const g = new THREE.BoxGeometry(2.6, 5, BRIDGE_WIDTH - 2)
      g.translate(b.cx + off, b.deckY - 3.4, b.z)
      parts.push(g)
    }
    return mergeAll(parts)
  }, [])

  const cableGeo = useMemo(() => {
    const positions: number[] = []
    for (const sx of [-1, 1]) {
      const px = pylon.cx + sx * (39 + 11)
      for (const sz of [-1, 1]) {
        for (const off of [-30, -22, -14, 10, 18, 26, 34]) {
          const x = px + off
          if (Math.abs(x - pylon.cx) > BRIDGE_HALF_SPAN - 2) continue
          positions.push(px, 74, pylon.z + sz * 1.6)
          positions.push(x, bridgeTopAt(x, pylon.z) + 0.8, pylon.z + sz * (BRIDGE_WIDTH / 2 - 0.6))
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    g.computeBoundingSphere()
    return g
  }, [pylon])
  const cableMat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: new THREE.Color(0xffcf9a),
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  )

  const beamMat = getDarkMetalMaterial()
  const glowMat = getLampGlowMaterial()
  const poolMat = getLampPoolMaterial()
  const poolRef = useRef<THREE.InstancedMesh>(null)
  const poolGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), [])

  useLayoutEffect(() => {
    const m = poolRef.current
    if (!m) return
    const d = new THREE.Object3D()
    for (let i = 0; i < posts.length; i++) {
      const p = posts[i]
      d.position.set(p.x, p.y + 0.05, p.z)
      d.rotation.set(-Math.PI / 2, 0, 0)
      d.scale.set(9, 9, 1)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [posts])

  return (
    <group>
      <mesh geometry={deckGeo} material={deckMat} receiveShadow />
      <instancedMesh ref={lamps} args={[lampGeo, lampMats, posts.length]} frustumCulled={false} />
      <instancedMesh ref={poolRef} args={[poolGeo, poolMat, posts.length]} frustumCulled={false} renderOrder={3} />
      <points geometry={glowGeo} material={glowMat} />

      {/* cable-stayed bridge pylons */}
      {[-1, 1].map((sx) => {
        const px = pylon.cx + sx * (39 + 11)
        return (
          <group key={sx} position={[px, 0, pylon.z]}>
            {[-1, 1].map((sz) => (
              <mesh
                key={sz}
                position={[0, 39, sz * 9]}
                rotation={[sz * 0.075, 0, 0]}
                material={beamMat}
                castShadow
              >
                <boxGeometry args={[2.2, 78, 2.2]} />
              </mesh>
            ))}
            {[22, 44, 66].map((y) => (
              <mesh key={y} position={[0, y, 0]} material={beamMat} castShadow>
                <boxGeometry args={[1.4, 1.4, 17]} />
              </mesh>
            ))}
            <mesh position={[0, 80, 0]} material={getLampHeadMaterial()}>
              <boxGeometry args={[0.6, 3, 0.6]} />
            </mesh>
          </group>
        )
      })}
      <lineSegments geometry={cableGeo} material={cableMat} />
      <mesh geometry={archGeo} material={beamMat} castShadow />
      <mesh geometry={piers} material={getConcreteMaterial()} castShadow />
    </group>
  )
}

export { CITY_SIZE }
