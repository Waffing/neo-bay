import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { CAR_COUNT, CITY_SIZE, HALF } from '../config'
import { bridgeSurfaceY, layout } from '../lib/cityLayout'
import { createCarGeometry } from '../lib/geometry'
import { getCarBodyMaterial, getCarLightMaterial } from '../lib/assets'
import { useUI } from '../store'

const CAR_PALETTE = [
  '#d8d8d2',
  '#8a8f96',
  '#2b3440',
  '#6b6f73',
  '#8a3a2c',
  '#3d5a63',
  '#c9c3b4',
  '#20242a',
]

export function Traffic() {
  const carRatio = useUI((s) => s.qualitySettings.carRatio)
  const carRef = useRef<THREE.InstancedMesh>(null)
  const lightRef = useRef<THREE.Points>(null)
  const geo = useMemo(() => createCarGeometry(), [])
  const carMat = getCarBodyMaterial()
  const lightMat = getCarLightMaterial()
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const timeRef = useRef(0)
  const cars = layout.cars
  const visible = Math.max(1, Math.floor(Math.min(CAR_COUNT, cars.length) * carRatio))

  const lightGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(cars.length * 2 * 3)
    const col = new Float32Array(cars.length * 2 * 3)
    for (let i = 0; i < cars.length; i++) {
      const a = i * 6
      col[a] = 1.0
      col[a + 1] = 0.93
      col[a + 2] = 0.78
      col[a + 3] = 1.0
      col[a + 4] = 0.08
      col[a + 5] = 0.035
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setDrawRange(0, visible * 2)
    g.computeBoundingSphere()
    return g
  }, [cars.length, visible])

  useLayoutEffect(() => {
    const m = carRef.current
    if (!m) return
    const color = new THREE.Color()
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i]
      const hex = CAR_PALETTE[Math.floor(c.hue * CAR_PALETTE.length) % CAR_PALETTE.length]
      color.set(hex)
      color.multiplyScalar(0.82 + c.hue * 0.32)
      m.setColorAt(i, color)
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [cars])

  useEffect(
    () => () => {
      geo.dispose()
      lightGeo.dispose()
    },
    [geo, lightGeo],
  )

  useFrame((_, delta) => {
    const m = carRef.current
    if (!m) return
    if (!useUI.getState().trafficPaused) {
      timeRef.current += Math.min(delta, 0.05)
    }
    const t = timeRef.current
    const posAttr = lightGeo.attributes.position as THREE.BufferAttribute
    const arr = posAttr.array as Float32Array
    const n = Math.min(visible, cars.length)

    for (let i = 0; i < n; i++) {
      const c = cars[i]
      let s = c.offset + c.dir * c.speed * t
      s = ((s + HALF) % CITY_SIZE + CITY_SIZE) % CITY_SIZE - HALF
      const x = c.axis === 'x' ? s : c.line + c.lane
      const z = c.axis === 'x' ? c.line + c.lane : s
      const y = bridgeSurfaceY(x, z) + 0.02
      const rot =
        c.axis === 'x'
          ? c.dir > 0
            ? Math.PI / 2
            : -Math.PI / 2
          : c.dir > 0
            ? 0
            : Math.PI

      dummy.position.set(x, y, z)
      dummy.rotation.set(0, rot, 0)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)

      const sin = Math.sin(rot)
      const cos = Math.cos(rot)
      const a = i * 6
      arr[a] = x + 2.22 * sin
      arr[a + 1] = y + 0.62
      arr[a + 2] = z + 2.22 * cos
      arr[a + 3] = x - 2.22 * sin
      arr[a + 4] = y + 0.62
      arr[a + 5] = z - 2.22 * cos
    }
    m.instanceMatrix.needsUpdate = true
    posAttr.needsUpdate = true
    lightGeo.setDrawRange(0, n * 2)
    if (lightRef.current) lightRef.current.geometry = lightGeo
  })

  return (
    <>
      <instancedMesh
        ref={carRef}
        args={[geo, carMat, cars.length]}
        count={visible}
        castShadow={false}
        receiveShadow
        frustumCulled={false}
      />
      <points ref={lightRef} geometry={lightGeo} material={lightMat} frustumCulled={false} />
    </>
  )
}
