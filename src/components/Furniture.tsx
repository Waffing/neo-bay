import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BANK_TOP } from '../config'
import { PLAZA, isOnBridge, isWater, layout, riverCenterX, RIVER_HALF } from '../lib/cityLayout'
import { createBenchGeometry, createBusStopGeometry } from '../lib/geometry'
import { getBenchMaterial, getBusAdMaterial, getDarkGlassMaterial, getDarkMetalMaterial } from '../lib/assets'

interface BenchItem {
  x: number
  z: number
  rot: number
}

export function Furniture() {
  const benchRef = useRef<THREE.InstancedMesh>(null)
  const stopRef = useRef<THREE.InstancedMesh>(null)
  const adRef = useRef<THREE.InstancedMesh>(null)

  const benchGeo = useMemo(() => createBenchGeometry(), [])
  const stopGeo = useMemo(() => createBusStopGeometry(), [])
  const adGeo = useMemo(() => new THREE.BoxGeometry(2.8, 1.55, 0.08), [])
  const benchMat = getBenchMaterial()
  const metal = getDarkMetalMaterial()
  const glass = getDarkGlassMaterial()
  const adMat = getBusAdMaterial()
  const stopMats = useMemo(() => [metal, glass], [metal, glass])

  const benches = useMemo<BenchItem[]>(() => {
    const out: BenchItem[] = [...layout.benches]
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      out.push({
        x: PLAZA.x + Math.cos(a) * 33,
        z: PLAZA.z + Math.sin(a) * 33,
        rot: Math.atan2(-Math.cos(a), -Math.sin(a)),
      })
    }
    return out
  }, [])

  const stops = useMemo(() => {
    const candidates = [
      { x: -291, z: -120, rot: -Math.PI / 2 },
      { x: 9, z: -120, rot: -Math.PI / 2 },
      { x: 309, z: -120, rot: -Math.PI / 2 },
      { x: -309, z: 80, rot: Math.PI / 2 },
      { x: -9, z: 80, rot: Math.PI / 2 },
      { x: 141, z: -200, rot: -Math.PI / 2 },
      { x: -141, z: 160, rot: -Math.PI / 2 },
      { x: 150, z: -309, rot: Math.PI },
      { x: 150, z: 309, rot: 0 },
      { x: -150, z: -9, rot: 0 },
    ]
    return candidates.filter((c) => !isWater(c.x, c.z, 2) && !isOnBridge(c.x, c.z, 2))
  }, [])

  useLayoutEffect(() => {
    const m = benchRef.current
    if (!m) return
    const dummy = new THREE.Object3D()
    for (let i = 0; i < benches.length; i++) {
      const b = benches[i]
      const nearRiver = Math.abs(b.x - riverCenterX(b.z)) < RIVER_HALF + 9
      dummy.position.set(b.x, nearRiver ? BANK_TOP : 0.02, b.z)
      dummy.rotation.set(0, b.rot, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [benches])

  useLayoutEffect(() => {
    const s = stopRef.current
    const a = adRef.current
    if (!s || !a) return
    const dummy = new THREE.Object3D()
    for (let i = 0; i < stops.length; i++) {
      const st = stops[i]
      dummy.position.set(st.x, 0.14, st.z)
      dummy.rotation.set(0, st.rot, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      s.setMatrixAt(i, dummy.matrix)

      const cos = Math.cos(st.rot)
      const sin = Math.sin(st.rot)
      const lz = -0.72
      dummy.position.set(st.x + lz * sin, 0.14 + 1.6, st.z + lz * cos)
      dummy.rotation.set(0, st.rot, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      a.setMatrixAt(i, dummy.matrix)
    }
    s.instanceMatrix.needsUpdate = true
    a.instanceMatrix.needsUpdate = true
    s.computeBoundingSphere()
    a.computeBoundingSphere()
  }, [stops])

  useEffect(
    () => () => {
      benchGeo.dispose()
      stopGeo.dispose()
      adGeo.dispose()
    },
    [benchGeo, stopGeo, adGeo],
  )

  return (
    <>
      <instancedMesh ref={benchRef} args={[benchGeo, benchMat, benches.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={stopRef} args={[stopGeo, stopMats, stops.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={adRef} args={[adGeo, adMat, stops.length]} frustumCulled={false} />
    </>
  )
}
