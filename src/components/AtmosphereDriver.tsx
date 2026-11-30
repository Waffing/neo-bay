import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { SHADOW_DISTANCE } from '../config'
import { CBD } from '../lib/cityLayout'
import { applyAtmosphereToMaterials, sceneRefs } from '../lib/assets'
import { atmosphere, computeAtmosphere, useUI } from '../store'

const CBD_VEC = new THREE.Vector3(CBD.x, 0, CBD.z)
const TMP_POINT_NAMES = ['neo-point-0', 'neo-point-1', 'neo-point-2', 'neo-point-3']

/**
 * Single source of truth: reads timeOfDay, computes the atmosphere once per
 * change, then drives sun, fog, exposure, sky, water and all emissive materials.
 */
export function AtmosphereDriver() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const lastT = useRef(-1)
  const lastShadowT = useRef(-1)

  useEffect(() => {
    gl.shadowMap.enabled = true
    gl.shadowMap.type = THREE.PCFSoftShadowMap
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
  }, [gl])

  useFrame(() => {
    const t = useUI.getState().timeOfDay
    if (Math.abs(t - lastT.current) < 1e-6) return
    lastT.current = t
    computeAtmosphere(t, atmosphere)

    const sun = scene.getObjectByName('neo-sun') as THREE.DirectionalLight | null
    if (sun) {
      sun.color.copy(atmosphere.sunColor)
      sun.intensity = atmosphere.sunIntensity
      sun.position.set(
        CBD.x + atmosphere.sunDir.x * SHADOW_DISTANCE,
        atmosphere.sunDir.y * SHADOW_DISTANCE,
        CBD.z + atmosphere.sunDir.z * SHADOW_DISTANCE,
      )
      sun.target.position.copy(CBD_VEC)
      sun.target.updateMatrixWorld()
    }

    const hemi = scene.getObjectByName('neo-hemi') as THREE.HemisphereLight | null
    if (hemi) {
      hemi.color.copy(atmosphere.hemiSky)
      hemi.groundColor.copy(atmosphere.hemiGround)
      hemi.intensity = atmosphere.hemiIntensity
    }
    const amb = scene.getObjectByName('neo-ambient') as THREE.AmbientLight | null
    if (amb) amb.intensity = atmosphere.ambient

    for (let i = 0; i < TMP_POINT_NAMES.length; i++) {
      const pl = scene.getObjectByName(TMP_POINT_NAMES[i]) as THREE.PointLight | null
      if (pl) pl.intensity = 10 + atmosphere.lampIntensity * 30
    }

    if (scene.fog) {
      const fog = scene.fog as THREE.FogExp2
      fog.color.copy(atmosphere.fog)
      fog.density = atmosphere.fogDensity
    }

    gl.toneMappingExposure = atmosphere.exposure
    applyAtmosphereToMaterials(atmosphere)

    const su = sceneRefs.skyUniforms
    if (su) {
      ;(su.uSunDir.value as THREE.Vector3).copy(atmosphere.sunDir)
      ;(su.uSunColor.value as THREE.Color).copy(atmosphere.sunColor)
      ;(su.uZenith.value as THREE.Color).copy(atmosphere.zenith)
      ;(su.uMid.value as THREE.Color).copy(atmosphere.mid)
      ;(su.uHorizonWarm.value as THREE.Color).copy(atmosphere.horizonWarm)
      ;(su.uHorizonCool.value as THREE.Color).copy(atmosphere.horizonCool)
      ;(su.uFog.value as THREE.Color).copy(atmosphere.fog)
      ;(su.uCloudWarm.value as THREE.Color).copy(atmosphere.cloudWarm)
      ;(su.uCloudCool.value as THREE.Color).copy(atmosphere.cloudCool)
      su.uStars.value = atmosphere.starAmount
      su.uNight.value = atmosphere.isNight ? 1 : 0
      su.uSunGlow.value = atmosphere.sunDiscGlow
    }

    const wu = sceneRefs.waterUniforms
    if (wu) {
      ;(wu.uSunDir.value as THREE.Vector3).copy(atmosphere.sunDir)
      ;(wu.uSunColor.value as THREE.Color).copy(atmosphere.sunColor)
      ;(wu.uZenith.value as THREE.Color).copy(atmosphere.zenith)
      ;(wu.uMid.value as THREE.Color).copy(atmosphere.mid)
      ;(wu.uHorizonWarm.value as THREE.Color).copy(atmosphere.horizonWarm)
      ;(wu.uHorizonCool.value as THREE.Color).copy(atmosphere.horizonCool)
      ;(wu.uFog.value as THREE.Color).copy(atmosphere.fog)
      wu.uFogDensity.value = atmosphere.fogDensity
      wu.uNight.value = atmosphere.isNight ? 1 : 0.001
      wu.uSunGlow.value = atmosphere.sunDiscGlow
    }

    if (Math.abs(t - lastShadowT.current) > 0.0015) {
      lastShadowT.current = t
      gl.shadowMap.needsUpdate = true
    }
  })

  return null
}
