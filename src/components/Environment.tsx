import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useUI } from '../store'
import { createSkyMaterial, skyUniforms } from '../lib/skyMaterial'

/**
 * Bakes the procedural sky into a PMREM environment so glass facades reflect
 * the actual dusk/noon/night gradient instead of a generic studio room.
 * Re-baked (debounced) whenever the time of day changes.
 */
export function Environment() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const timeOfDay = useUI((s) => s.timeOfDay)

  const pmrem = useMemo(() => new THREE.PMREMGenerator(gl), [gl])
  const envScene = useMemo(() => {
    const s = new THREE.Scene()
    const mat = createSkyMaterial(skyUniforms)
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mat)
    s.add(mesh)
    return s
  }, [])

  const target = useRef<THREE.WebGLRenderTarget | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const bake = useCallback(() => {
    const rt = pmrem.fromScene(envScene, 0.02, 0.1, 100)
    if (target.current) target.current.dispose()
    target.current = rt
    scene.environment = rt.texture
    scene.environmentIntensity = 0.95
  }, [pmrem, envScene, scene])

  useEffect(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(bake, 160)
    return () => window.clearTimeout(timer.current)
  }, [timeOfDay, bake])

  useEffect(() => {
    return () => {
      window.clearTimeout(timer.current)
      if (target.current) {
        target.current.dispose()
        target.current = null
      }
      scene.environment = null
      pmrem.dispose()
      envScene.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) {
          m.geometry.dispose()
          const mat = m.material as THREE.Material
          mat.dispose()
        }
      })
    }
  }, [pmrem, envScene, scene])

  return null
}
