import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useUI } from '../store'
import { layout } from '../lib/cityLayout'
import { createLampGeometry } from '../lib/geometry'
import {
  getDarkMetalMaterial,
  getLampGlowMaterial,
  getLampHeadMaterial,
  getLampPoolMaterial,
} from '../lib/assets'

export function StreetLights() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const poolRef = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => createLampGeometry(), [])
  const poolGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), [])
  const metal = getDarkMetalMaterial()
  const head = getLampHeadMaterial()
  const poolMat = getLampPoolMaterial()
  const mats = useMemo(() => [metal, head], [metal, head])
  const lamps = layout.lamps

  const glowGeo = useMemo(() => {
    const arr = new Float32Array(lamps.length * 3)
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i]
      const c = Math.cos(l.rot)
      const s = Math.sin(l.rot)
      arr[i * 3] = l.x + 1.62 * c
      arr[i * 3 + 1] = 7.18
      arr[i * 3 + 2] = l.z - 1.62 * s
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    g.computeBoundingSphere()
    return g
  }, [lamps])

  const glowMat = getLampGlowMaterial()

  useLayoutEffect(() => {
    const m = ref.current
    const p = poolRef.current
    if (!m || !p) return
    const dummy = new THREE.Object3D()
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i]
      dummy.position.set(l.x, 0.02, l.z)
      dummy.rotation.set(0, l.rot, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)

      const c = Math.cos(l.rot)
      const s = Math.sin(l.rot)
      dummy.position.set(l.x + 1.62 * c, 0.035, l.z - 1.62 * s)
      dummy.rotation.set(-Math.PI / 2, 0, 0)
      dummy.scale.set(16, 16, 1)
      dummy.updateMatrix()
      p.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    p.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
    p.computeBoundingSphere()
  }, [lamps])

  useEffect(
    () => () => {
      geo.dispose()
      poolGeo.dispose()
      glowGeo.dispose()
    },
    [geo, glowGeo, poolGeo],
  )

  return (
    <>
      <instancedMesh
        ref={ref}
        args={[geo, mats, lamps.length]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      />
      <instancedMesh
        ref={poolRef}
        args={[poolGeo, poolMat, lamps.length]}
        frustumCulled={false}
        renderOrder={3}
      />
      <points geometry={glowGeo} material={glowMat} />
    </>
  )
}
