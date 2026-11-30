import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useUI } from '../store'
import { waterUniforms } from '../lib/waterMaterial'
import { createPlanarReflection } from '../lib/riverReflect'

/**
 * Planar reflection for the river: a mirrored camera renders the scene into a
 * half-resolution HDR target every frame. Disabled on the low tier, where the
 * water shader falls back to the analytic sky reflection.
 */
export function RiverReflection() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const size = useThree((s) => s.size)
  const quality = useUI((s) => s.qualitySettings)

  const reflection = useMemo(
    () => createPlanarReflection(size.width, size.height),
    [size.width, size.height],
  )

  useEffect(() => {
    const enabled = quality.reflection
    waterUniforms.uReflectTex.value = enabled ? reflection.texture : null
    waterUniforms.uReflectStrength.value = enabled ? 1 : 0
    return () => {
      waterUniforms.uReflectStrength.value = 0
    }
  }, [quality, reflection])

  useEffect(() => () => reflection.dispose(), [reflection])

  useFrame((state) => {
    if (!quality.reflection) return
    reflection.update(gl, scene, state.camera)
  })

  return null
}
