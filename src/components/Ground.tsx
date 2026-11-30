import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { SIDEWALK_HEIGHT } from '../config'
import { PARK_TRACK, PLAZA, layout } from '../lib/cityLayout'
import {
  createGroundGeometry,
  createRoadMarkingsGeometry,
} from '../lib/geometry'
import {
  getConcreteMaterial,
  getPavingMaterial,
  getRoadMarkMaterial,
} from '../lib/assets'
import { getGroundTexture } from '../lib/textures'

function GroundPlane() {
  const geo = useMemo(() => createGroundGeometry(), [])
  const tex = useMemo(() => getGroundTexture(), [])
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: tex,
        color: new THREE.Color(0xffffff),
        roughness: 0.94,
        metalness: 0.02,
      }),
    [tex],
  )
  useEffect(
    () => () => {
      geo.dispose()
      tex.dispose()
      mat.dispose()
    },
    [geo, tex, mat],
  )
  return <mesh geometry={geo} material={mat} receiveShadow />
}

function Plinths() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => {
    const g = new THREE.BoxGeometry(1, 1, 1)
    g.translate(0, 0.5, 0)
    return g
  }, [])
  const mat = getPavingMaterial()
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const dummy = new THREE.Object3D()
    for (let i = 0; i < layout.buildings.length; i++) {
      const b = layout.buildings[i]
      dummy.position.set(b.x, 0, b.z)
      dummy.rotation.set(0, b.rot, 0)
      dummy.scale.set(b.w + 2.8, SIDEWALK_HEIGHT, b.d + 2.8)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <instancedMesh
      ref={ref}
      args={[geo, mat, layout.buildings.length]}
      receiveShadow
      castShadow={false}
      frustumCulled={false}
    />
  )
}

function Markings() {
  const geo = useMemo(() => createRoadMarkingsGeometry(), [])
  const mat = getRoadMarkMaterial()
  useEffect(() => () => geo.dispose(), [geo])
  return <mesh geometry={geo} material={mat} renderOrder={2} />
}

function Plaza() {
  const concrete = getConcreteMaterial()
  const waterMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(0x0d1a20),
        roughness: 0.05,
        metalness: 0.65,
        envMapIntensity: 1.4,
      }),
    [],
  )
  const bronze = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(0x7c5238),
        roughness: 0.3,
        metalness: 0.85,
        envMapIntensity: 1.2,
      }),
    [],
  )
  useEffect(() => () => waterMat.dispose(), [waterMat])
  useEffect(() => () => bronze.dispose(), [bronze])

  return (
    <group position={[PLAZA.x, 0, PLAZA.z]}>
      <mesh position={[0, 0.4, 0]} material={concrete} castShadow receiveShadow>
        <cylinderGeometry args={[6.4, 6.9, 0.8, 56]} />
      </mesh>
      <mesh position={[0, 0.82, 0]} rotation={[-Math.PI / 2, 0, 0]} material={waterMat}>
        <circleGeometry args={[5.9, 56]} />
      </mesh>
      <mesh position={[0, 0.86, 0]} rotation={[Math.PI / 2, 0, 0]} material={concrete}>
        <torusGeometry args={[6.55, 0.22, 8, 56]} />
      </mesh>
      <mesh position={[0, 1.6, 0]} material={bronze} castShadow>
        <cylinderGeometry args={[0.28, 0.4, 2.6, 10]} />
      </mesh>
      <mesh position={[0, 4.1, 0]} material={bronze} castShadow>
        <torusKnotGeometry args={[1.55, 0.34, 96, 12]} />
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]} material={concrete}>
        <ringGeometry args={[39.4, 40.2, 96]} />
      </mesh>
    </group>
  )
}

function ParkTrack() {
  const red = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(0x71392f),
        roughness: 0.94,
        metalness: 0,
      }),
    [],
  )
  const white = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(0xd8d3c4),
        roughness: 0.8,
        metalness: 0,
      }),
    [],
  )
  useEffect(
    () => () => {
      red.dispose()
      white.dispose()
    },
    [red, white],
  )
  const r = PARK_TRACK.r
  const w = PARK_TRACK.width
  return (
    <group position={[PARK_TRACK.x, 0, PARK_TRACK.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]} material={red} receiveShadow>
        <ringGeometry args={[r - w / 2, r + w / 2, 128]} />
      </mesh>
      {[r - 2.6, r + 2.6].map((rr) => (
        <mesh key={rr} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.045, 0]} material={white}>
          <ringGeometry args={[rr - 0.07, rr + 0.07, 128]} />
        </mesh>
      ))}
      <mesh position={[r, 0.05, 0]} material={white}>
        <boxGeometry args={[0.7, 0.02, w]} />
      </mesh>
    </group>
  )
}

export function Ground() {
  return (
    <group>
      <GroundPlane />
      <Plinths />
      <Markings />
      <Plaza />
      <ParkTrack />
    </group>
  )
}
