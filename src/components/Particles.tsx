import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mulberry32 } from '../lib/rng'
import { getDustMaterial } from '../lib/assets'

const COUNT = 460

export function Particles() {
  const ref = useRef<THREE.Points>(null)
  const material = getDustMaterial()

  const data = useMemo(() => {
    const rng = mulberry32(0xbeefcafe)
    const positions = new Float32Array(COUNT * 3)
    const phases = new Float32Array(COUNT)
    for (let i = 0; i < COUNT; i++) {
      positions[i * 3] = -280 + rng() * 620
      positions[i * 3 + 1] = 4 + rng() * 150
      positions[i * 3 + 2] = -300 + rng() * 620
      phases[i] = rng() * Math.PI * 2
    }
    return { positions, phases }
  }, [])

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(data.positions, 3))
    g.computeBoundingSphere()
    return g
  }, [data])

  useEffect(() => () => geo.dispose(), [geo])

  useFrame((state, delta) => {
    const pts = ref.current
    if (!pts) return
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const arr = data.positions
    const ph = data.phases
    for (let i = 0; i < COUNT; i++) {
      const a = i * 3
      arr[a] += Math.sin(t * 0.24 + ph[i]) * 0.006 + 0.0035
      arr[a + 1] += 0.011 + Math.sin(t * 0.31 + ph[i] * 1.7) * 0.004
      arr[a + 2] += Math.cos(t * 0.19 + ph[i]) * 0.006
      if (arr[a] > 340) arr[a] = -280
      if (arr[a + 1] > 168) arr[a + 1] = 4
      if (arr[a + 2] > 320) arr[a + 2] = -300
      if (arr[a + 2] < -310) arr[a + 2] = 300
    }
    ;(pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
  })

  return <points ref={ref} geometry={geo} material={material} frustumCulled={false} />
}
