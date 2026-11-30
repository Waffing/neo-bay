import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { SIDEWALK_HEIGHT } from '../config'
import {
  BoxBuildingType,
  BuildingSpec,
  LANDMARKS,
  LandmarkSpec,
  layout,
  zoneAt,
} from '../lib/cityLayout'
import {
  createBox5Geometry,
  createInstancedBuildingGeometry,
  createTwistGeometry,
  mergeAll,
} from '../lib/geometry'
import {
  getBeaconGlowMaterial,
  getBeaconMaterial,
  getCrownMaterial,
  getDarkMetalMaterial,
  getFacadeMaterial,
  getGreenRoofMaterial,
  getPavingMaterial,
  getRoofMaterial,
  getSignMaterial,
  getWarmEmissiveMaterial,
  registerFacadeMaterial,
  unregisterFacadeMaterial,
} from '../lib/assets'
import { useUI } from '../store'

// ---------------------------------------------------------------------------
// Instanced building batches
// ---------------------------------------------------------------------------
interface Batch {
  type: BoxBuildingType
  core: boolean
  items: BuildingSpec[]
}

const TINT_BASE: Record<BoxBuildingType, { h: number; s: number; l: number }> = {
  glassTower: { h: 0.56, s: 0.07, l: 0.82 },
  stoneOffice: { h: 0.09, s: 0.045, l: 0.88 },
  residential: { h: 0.075, s: 0.06, l: 0.9 },
  podium: { h: 0.08, s: 0.04, l: 0.86 },
  shop: { h: 0.055, s: 0.07, l: 0.84 },
}

function BuildingInstances({ batch, castShadow }: { batch: Batch; castShadow: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(
    () => createInstancedBuildingGeometry(batch.items.length, 0x51ed + batch.type.length * 977 + (batch.core ? 13 : 0)),
    [batch],
  )
  const facadeMat = getFacadeMaterial(batch.type)
  const roofMat = getRoofMaterial()
  const materials = useMemo(() => [facadeMat, roofMat], [facadeMat, roofMat])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    const color = new THREE.Color()
    const base = TINT_BASE[batch.type]
    for (let i = 0; i < batch.items.length; i++) {
      const b = batch.items[i]
      dummy.position.set(b.x, SIDEWALK_HEIGHT, b.z)
      dummy.rotation.set(0, b.rot, 0)
      dummy.scale.set(b.w, b.h, b.d)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      const l = base.l + (b.tint - 0.5) * 0.14
      color.setHSL(base.h + (b.tint - 0.5) * 0.02, base.s, Math.min(0.98, Math.max(0.62, l)))
      mesh.setColorAt(i, color)
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [batch])

  useEffect(() => () => geo.dispose(), [geo])

  return (
    <instancedMesh
      ref={ref}
      args={[geo, materials, batch.items.length]}
      castShadow={castShadow}
      receiveShadow
      frustumCulled={false}
    />
  )
}

// ---------------------------------------------------------------------------
// Roof detail: parapets + water tanks / HVAC boxes
// ---------------------------------------------------------------------------
function RoofDetails() {
  const parapetRef = useRef<THREE.InstancedMesh>(null)
  const clutterRef = useRef<THREE.InstancedMesh>(null)
  const boxGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), [])
  const parapetMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: new THREE.Color(0x4a4a48), roughness: 0.92, metalness: 0.05 }),
    [],
  )
  const clutterMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: new THREE.Color(0x5c5c58), roughness: 0.88, metalness: 0.18 }),
    [],
  )

  const counts = useMemo(() => {
    let clutter = 0
    for (const b of layout.buildings) clutter += 1 + (b.seed % 3)
    return { parapet: layout.buildings.length * 4, clutter }
  }, [])

  useLayoutEffect(() => {
    const pm = parapetRef.current
    const cm = clutterRef.current
    if (!pm || !cm) return
    const dummy = new THREE.Object3D()
    let pi = 0
    let ci = 0
    for (const b of layout.buildings) {
      const cos = Math.cos(b.rot)
      const sin = Math.sin(b.rot)
      const baseY = SIDEWALK_HEIGHT + b.h
      const top = (lx: number, lz: number): [number, number] => [
        b.x + lx * cos + lz * sin,
        b.z - lx * sin + lz * cos,
      ]
      const edges: Array<[number, number, number, number, number]> = [
        [0, b.d / 2 - 0.2, b.w, 0.9, 0.4],
        [0, -(b.d / 2 - 0.2), b.w, 0.9, 0.4],
        [b.w / 2 - 0.2, 0, 0.4, 0.9, b.d],
        [-(b.w / 2 - 0.2), 0, 0.4, 0.9, b.d],
      ]
      for (const [lx, lz, sx, sy, sz] of edges) {
        const [wx, wz] = top(lx, lz)
        dummy.position.set(wx, baseY + sy / 2, wz)
        dummy.rotation.set(0, b.rot, 0)
        dummy.scale.set(sx, sy, sz)
        dummy.updateMatrix()
        pm.setMatrixAt(pi++, dummy.matrix)
      }

      const n = 1 + (b.seed % 3)
      for (let k = 0; k < n; k++) {
        const h1 = ((b.seed >> (k * 3)) & 15) / 15
        const h2 = ((b.seed >> (k * 5 + 2)) & 15) / 15
        const h3 = ((b.seed >> (k * 7 + 4)) & 15) / 15
        const lx = (h1 - 0.5) * Math.max(1, b.w - 4)
        const lz = (h2 - 0.5) * Math.max(1, b.d - 4)
        const sx = 1.4 + h3 * 3.6
        const sy = 0.8 + h1 * 2.6
        const sz = 1.2 + h2 * 2.8
        const [wx, wz] = top(lx, lz)
        dummy.position.set(wx, baseY + sy / 2, wz)
        dummy.rotation.set(0, b.rot, 0)
        dummy.scale.set(sx, sy, sz)
        dummy.updateMatrix()
        cm.setMatrixAt(ci++, dummy.matrix)
      }
    }
    pm.instanceMatrix.needsUpdate = true
    cm.instanceMatrix.needsUpdate = true
    pm.computeBoundingSphere()
    cm.computeBoundingSphere()
  }, [])

  return (
    <>
      <instancedMesh
        ref={parapetRef}
        args={[boxGeo, parapetMat, counts.parapet]}
        castShadow={false}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={clutterRef}
        args={[boxGeo, clutterMat, counts.clutter]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
    </>
  )
}

// ---------------------------------------------------------------------------
// Podium bases + entrance canopies for CBD / commercial towers
// ---------------------------------------------------------------------------
function Podiums() {
  const podiumRef = useRef<THREE.InstancedMesh>(null)
  const canopyRef = useRef<THREE.InstancedMesh>(null)
  const stripRef = useRef<THREE.InstancedMesh>(null)

  const items = useMemo(
    () =>
      layout.buildings.filter(
        (b) =>
          (b.type === 'glassTower' || b.type === 'stoneOffice') &&
          b.h > 22 &&
          (b.core || zoneAt(b.x, b.z) === 'commercial'),
      ),
    [],
  )

  const boxGeo = useMemo(
    () => createInstancedBuildingGeometry(items.length, 0x9a71 + items.length),
    [items.length],
  )
  const shopMat = getFacadeMaterial('shop')
  const roofMat = getRoofMaterial()
  const podiumMats = useMemo(() => [shopMat, roofMat], [shopMat, roofMat])
  const canopyGeo = useMemo(() => {
    const g = new THREE.BoxGeometry(1, 1, 1)
    return g
  }, [])
  const canopyMat = getDarkMetalMaterial()
  const stripMat = getWarmEmissiveMaterial()

  useLayoutEffect(() => {
    const pm = podiumRef.current
    const cm = canopyRef.current
    const sm = stripRef.current
    if (!pm || !cm || !sm) return
    const dummy = new THREE.Object3D()
    for (let i = 0; i < items.length; i++) {
      const b = items[i]
      const cos = Math.cos(b.rot)
      const sin = Math.sin(b.rot)
      // three.js rotationY(rot) maps local +z onto (sin rot, cos rot)
      const fYaw = Math.atan2(sin, cos)
      const local = (lx: number, lz: number): [number, number] => [
        b.x + lx * cos + lz * sin,
        b.z - lx * sin + lz * cos,
      ]
      // sub-mesh local +x axis -> (cos, -sin): pick whichever axis points away from the block
      const swap = cos < 0

      dummy.position.set(b.x, SIDEWALK_HEIGHT, b.z)
      dummy.rotation.set(0, b.rot, 0)
      dummy.scale.set(b.w + 2.0, 4.4, b.d + 2.0)
      dummy.updateMatrix()
      pm.setMatrixAt(i, dummy.matrix)

      const cw = Math.min(7.2, b.w * 0.55)
      const [cx, cz] = local(0, b.d / 2 + 1.9)
      dummy.position.set(cx, SIDEWALK_HEIGHT + 3.9, cz)
      dummy.rotation.set(0, fYaw, 0)
      dummy.scale.set(swap ? 2.3 : cw, 0.28, swap ? cw : 2.3)
      dummy.updateMatrix()
      cm.setMatrixAt(i, dummy.matrix)

      const [sx, sz] = local(0, b.d / 2 + 3.0)
      dummy.position.set(sx, SIDEWALK_HEIGHT + 3.72, sz)
      dummy.rotation.set(0, fYaw, 0)
      dummy.scale.set(swap ? 0.14 : cw, 0.08, swap ? cw : 0.14)
      dummy.updateMatrix()
      sm.setMatrixAt(i, dummy.matrix)
    }
    pm.instanceMatrix.needsUpdate = true
    cm.instanceMatrix.needsUpdate = true
    sm.instanceMatrix.needsUpdate = true
    pm.computeBoundingSphere()
    cm.computeBoundingSphere()
    sm.computeBoundingSphere()
  }, [items])

  return (
    <>
      <instancedMesh ref={podiumRef} args={[boxGeo, podiumMats, items.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={canopyRef} args={[canopyGeo, canopyMat, items.length]} castShadow={false} frustumCulled={false} />
      <instancedMesh ref={stripRef} args={[canopyGeo, stripMat, items.length]} frustumCulled={false} />
    </>
  )
}

// ---------------------------------------------------------------------------
// Neon signs on commercial facades
// ---------------------------------------------------------------------------
function Signs() {
  const refs = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)]
  const planeGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), [])
  const mats = useMemo(() => [0, 1, 2, 3].map((i) => getSignMaterial(i)), [])

  const groups = useMemo(() => {
    const buckets: BuildingSpec[][] = [[], [], [], []]
    for (const b of layout.buildings) {
      if (b.h < 18) continue
      if (!b.core && zoneAt(b.x, b.z) !== 'commercial') continue
      if (b.type === 'residential' || b.type === 'shop') continue
      if (b.seed % 4 !== 0) continue
      buckets[b.seed % 4].push(b)
    }
    return buckets
  }, [])

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D()
    for (let k = 0; k < 4; k++) {
      const mesh = refs[k].current
      if (!mesh) continue
      const list = groups[k]
      for (let i = 0; i < list.length; i++) {
        const b = list[i]
        const cos = Math.cos(b.rot)
        const sin = Math.sin(b.rot)
        const lz = b.d / 2 + 0.22
        const x = b.x + lz * sin
        const z = b.z + lz * cos
        const y = SIDEWALK_HEIGHT + Math.min(b.h - 3.5, 7 + (b.seed % 15))
        const w = Math.min(9, Math.max(4, (Math.abs(Math.sin(b.rot)) > 0.5 ? b.d : b.w) * 0.8))
        dummy.position.set(x, y, z)
        dummy.rotation.set(0, Math.atan2(sin, cos), 0)
        dummy.scale.set(w, w * 0.5, 1)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }, [groups])

  return (
    <>
      {refs.map((r, i) => (
        <instancedMesh
          key={i}
          ref={r}
          args={[planeGeo, mats[i], groups[i].length]}
          frustumCulled={false}
        />
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------
// Landmarks
// ---------------------------------------------------------------------------
function TwistTower({ l }: { l: LandmarkSpec }) {
  const geo = useMemo(() => createTwistGeometry(l.h, 46), [l.h])
  const facade = getFacadeMaterial('twist')
  const roof = getRoofMaterial()
  const crown = getCrownMaterial()
  const mats = useMemo(() => [facade, roof], [facade, roof])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <group position={[l.x, SIDEWALK_HEIGHT, l.z]} rotation={[0, l.rot, 0]}>
      <mesh geometry={geo} material={mats} castShadow receiveShadow />
      <mesh position={[0, l.h - 0.8, 0]} material={crown}>
        <cylinderGeometry args={[10.6, 10.6, 1.4, 32, 1, true]} />
      </mesh>
      <mesh position={[0, l.h + 2.2, 0]} material={getDarkMetalMaterial()}>
        <cylinderGeometry args={[0.22, 0.32, 5, 8]} />
      </mesh>
    </group>
  )
}

function SteppedTower({ l }: { l: LandmarkSpec }) {
  const geo = useMemo(() => createBox5Geometry(), [])
  const facade = getFacadeMaterial('stepped')
  const green = getGreenRoofMaterial()
  const metal = getDarkMetalMaterial()
  const mats = useMemo(() => [facade, green], [facade, green])
  const tiers = [
    { w: 46, d: 46, h: 58, y: 0 },
    { w: 35, d: 36, h: 46, y: 58 },
    { w: 25, d: 26, h: 34, y: 104 },
  ]
  return (
    <group position={[l.x, SIDEWALK_HEIGHT, l.z]} rotation={[0, l.rot, 0]}>
      {tiers.map((t, i) => (
        <mesh
          key={i}
          geometry={geo}
          material={mats}
          position={[0, t.y, 0]}
          scale={[t.w, t.h, t.d]}
          castShadow
          receiveShadow
        />
      ))}
      <mesh position={[0, 142, 0]} material={metal} castShadow>
        <cylinderGeometry args={[0.5, 0.9, 16, 8]} />
      </mesh>
    </group>
  )
}

function TwinTowers({ l }: { l: LandmarkSpec }) {
  const geo = useMemo(() => createBox5Geometry(), [])
  const facade = getFacadeMaterial('glassTower')
  const roof = getRoofMaterial()
  const crown = getCrownMaterial()
  const metal = getDarkMetalMaterial()
  const mats = useMemo(() => [facade, roof], [facade, roof])
  return (
    <group position={[l.x, SIDEWALK_HEIGHT, l.z]} rotation={[0, l.rot, 0]}>
      {[-22, 22].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh geometry={geo} material={mats} scale={[24, l.h, 24]} castShadow receiveShadow />
          {[-12.05, 12.05].map((z) => (
            <mesh key={`z${z}`} position={[0, l.h + 0.55, z]} material={crown}>
              <boxGeometry args={[24.6, 0.5, 0.5]} />
            </mesh>
          ))}
          {[-12.05, 12.05].map((xx) => (
            <mesh key={`x${xx}`} position={[xx, l.h + 0.55, 0]} material={crown}>
              <boxGeometry args={[0.5, 0.5, 24.6]} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 100, 0]} material={metal} castShadow>
        <boxGeometry args={[24, 5.2, 9]} />
      </mesh>
      <mesh position={[0, 97.2, 0]} material={crown}>
        <boxGeometry args={[24, 0.18, 8.4]} />
      </mesh>
      <mesh position={[0, 101.4, 0]} material={crown}>
        <boxGeometry args={[23.4, 0.12, 8]} />
      </mesh>
    </group>
  )
}

function CylinderTower({ l }: { l: LandmarkSpec }) {
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(13.5, 16, l.h, 40, 1, true)
    const uv = g.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 1.1)
    }
    return g
  }, [l.h])
  const facade = getFacadeMaterial('cylinder')
  const roof = getRoofMaterial()
  const crown = getCrownMaterial()
  const metal = getDarkMetalMaterial()
  const mat = useMemo(() => {
    // standard UVs (no triplanar) for a clean cylindrical wrap
    const set = getFacadeMaterial('cylinder')
    const m = new THREE.MeshStandardMaterial({
      map: set.map,
      emissiveMap: set.emissiveMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.2,
      roughnessMap: set.roughnessMap,
      roughness: set.roughness,
      metalness: set.metalness,
      envMapIntensity: set.envMapIntensity,
    })
    registerFacadeMaterial(m)
    return m
  }, [facade])
  useEffect(
    () => () => {
      geo.dispose()
      unregisterFacadeMaterial(mat)
      mat.dispose()
    },
    [geo, mat],
  )
  return (
    <group position={[l.x, SIDEWALK_HEIGHT, l.z]}>
      <mesh geometry={geo} material={mat} castShadow receiveShadow />
      <mesh position={[0, l.h, 0]} rotation={[-Math.PI / 2, 0, 0]} material={roof}>
        <circleGeometry args={[13.5, 40]} />
      </mesh>
      {[38, 82, 126].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} material={crown}>
          <torusGeometry args={[15.4, 0.3, 6, 48]} />
        </mesh>
      ))}
      <mesh position={[0, l.h + 3, 0]} material={metal}>
        <cylinderGeometry args={[0.18, 0.4, 6, 8]} />
      </mesh>
    </group>
  )
}

function Landmarks() {
  const beaconMat = getBeaconMaterial()
  const glowMat = getBeaconGlowMaterial()
  const beaconGeo = useMemo(() => new THREE.SphereGeometry(0.75, 10, 8), [])
  const tops = useMemo(
    () => [
      [150, SIDEWALK_HEIGHT + 181, -104],
      [246, SIDEWALK_HEIGHT + 146, 22],
      [104 - 22, SIDEWALK_HEIGHT + 147.5, 74],
      [104 + 22, SIDEWALK_HEIGHT + 147.5, 74],
      [262, SIDEWALK_HEIGHT + 164, -96],
    ] as Array<[number, number, number]>,
    [],
  )
  const glowGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const arr = new Float32Array(tops.length * 3)
    tops.forEach((t, i) => {
      arr[i * 3] = t[0]
      arr[i * 3 + 1] = t[1]
      arr[i * 3 + 2] = t[2]
    })
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    g.computeBoundingSphere()
    return g
  }, [tops])

  useFrame(({ clock }) => {
    const p = (Math.sin(clock.elapsedTime * 2.2) + 1) * 0.5
    beaconMat.emissiveIntensity = 1.2 + p * 4
    glowMat.opacity = 0.16 + p * 0.45
  })

  useEffect(
    () => () => {
      beaconGeo.dispose()
      glowGeo.dispose()
    },
    [beaconGeo, glowGeo],
  )

  return (
    <>
      {LANDMARKS.map((l) => {
        if (l.kind === 'twist') return <TwistTower key={l.kind} l={l} />
        if (l.kind === 'stepped') return <SteppedTower key={l.kind} l={l} />
        if (l.kind === 'twin') return <TwinTowers key={l.kind} l={l} />
        if (l.kind === 'cylinder') return <CylinderTower key={l.kind} l={l} />
        return null
      })}
      {tops.map((t, i) => (
        <mesh key={i} position={t} geometry={beaconGeo} material={beaconMat} />
      ))}
      <points geometry={glowGeo} material={glowMat} />
    </>
  )
}

// ---------------------------------------------------------------------------
// Landmark plinths
// ---------------------------------------------------------------------------
function LandmarkPlinths() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), [])
  const mat = getPavingMaterial()
  const items = useMemo(
    () => LANDMARKS.filter((l) => l.kind !== 'bridgeTower'),
    [],
  )
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const dummy = new THREE.Object3D()
    for (let i = 0; i < items.length; i++) {
      const l = items[i]
      const size = l.kind === 'twin' ? 78 : l.kind === 'stepped' ? 52 : 40
      dummy.position.set(l.x, SIDEWALK_HEIGHT / 2, l.z)
      dummy.rotation.set(0, l.rot, 0)
      dummy.scale.set(size, SIDEWALK_HEIGHT, size)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [items])
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} receiveShadow frustumCulled={false} />
}

// ---------------------------------------------------------------------------
export function City() {
  const quality = useUI((s) => s.qualitySettings)

  const batches = useMemo(() => {
    const map = new Map<string, Batch>()
    for (const b of layout.buildings) {
      const key = `${b.type}:${b.core ? 1 : 0}`
      let batch = map.get(key)
      if (!batch) {
        batch = { type: b.type, core: b.core, items: [] }
        map.set(key, batch)
      }
      batch.items.push(b)
    }
    return Array.from(map.values())
  }, [])

  return (
    <group>
      {batches.map((b) => (
        <BuildingInstances
          key={`${b.type}-${b.core}`}
          batch={b}
          castShadow={quality.shadowsEnabled && b.core}
        />
      ))}
      <RoofDetails />
      <Podiums />
      <Signs />
      <Landmarks />
      <LandmarkPlinths />
    </group>
  )
}
