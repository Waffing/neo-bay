import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useUI } from '../store'
import { TreeSpec, layout } from '../lib/cityLayout'
import { createCanopyGeometry } from '../lib/geometry'
import { getTreeLeafMaterial, getTreeTrunkMaterial } from '../lib/assets'

const TRUNK_GEO = () => {
  const g = new THREE.CylinderGeometry(0.12, 0.2, 2.4, 5)
  g.translate(0, 1.2, 0)
  return g
}

function TreeBatch({ shape, list, ratio }: { shape: 0 | 1; list: TreeSpec[]; ratio: number }) {
  const trunkRef = useRef<THREE.InstancedMesh>(null)
  const canopyRef = useRef<THREE.InstancedMesh>(null)
  const trunkGeo = useMemo(TRUNK_GEO, [])
  const canopyGeo = useMemo(() => createCanopyGeometry(shape, 0x7a3 + shape * 91), [shape])
  const trunkMat = getTreeTrunkMaterial()
  const leafMat = getTreeLeafMaterial()
  const visible = Math.max(1, Math.floor(list.length * ratio))

  useLayoutEffect(() => {
    const trunk = trunkRef.current
    const canopy = canopyRef.current
    if (!trunk || !canopy) return
    const dummy = new THREE.Object3D()
    const color = new THREE.Color()
    for (let i = 0; i < list.length; i++) {
      const t = list[i]
      dummy.position.set(t.x, 0, t.z)
      dummy.rotation.set(0, t.rot, 0)
      dummy.scale.set(t.s, t.s, t.s)
      dummy.updateMatrix()
      trunk.setMatrixAt(i, dummy.matrix)

      dummy.position.set(t.x, 1.35 * t.s, t.z)
      dummy.rotation.set(0, t.rot, 0)
      dummy.scale.set(t.s, t.s, t.s)
      dummy.updateMatrix()
      canopy.setMatrixAt(i, dummy.matrix)
      color.setHSL(0.23 + t.tone * 0.075, 0.26 + t.tone * 0.14, 0.22 + t.tone * 0.13)
      canopy.setColorAt(i, color)
    }
    trunk.instanceMatrix.needsUpdate = true
    canopy.instanceMatrix.needsUpdate = true
    if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true
    trunk.computeBoundingSphere()
    canopy.computeBoundingSphere()
  }, [list])

  useEffect(
    () => () => {
      trunkGeo.dispose()
      canopyGeo.dispose()
    },
    [trunkGeo, canopyGeo],
  )

  return (
    <>
      <instancedMesh
        ref={trunkRef}
        args={[trunkGeo, trunkMat, list.length]}
        count={visible}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={canopyRef}
        args={[canopyGeo, leafMat, list.length]}
        count={visible}
        castShadow
        receiveShadow
      />
    </>
  )
}

export function Vegetation() {
  const treeRatio = useUI((s) => s.qualitySettings.treeRatio)
  const groups = useMemo(() => {
    const a: TreeSpec[] = []
    const b: TreeSpec[] = []
    for (const t of layout.trees) (t.shape === 0 ? a : b).push(t)
    return [a, b] as const
  }, [])

  return (
    <group>
      <TreeBatch shape={0} list={groups[0]} ratio={treeRatio} />
      <TreeBatch shape={1} list={groups[1]} ratio={treeRatio} />
    </group>
  )
}
