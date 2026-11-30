import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { SHADOW_AREA, SHADOW_DISTANCE } from '../config'
import { BRIDGES, CBD, PARK_TRACK, PLAZA, riverCenterX } from '../lib/cityLayout'
import { useUI } from '../store'

/**
 * Key light + fill + a small number of real point lights (max 6 by spec).
 * Shadow map resolution follows the quality tier without rebuilding the city.
 */
export function Lighting() {
  const sunRef = useRef<THREE.DirectionalLight>(null)
  const scene = useThree((s) => s.scene)
  const quality = useUI((s) => s.qualitySettings)

  useEffect(() => {
    const target = new THREE.Object3D()
    target.position.set(CBD.x, 0, CBD.z)
    scene.add(target)
    const sun = sunRef.current
    if (sun) {
      sun.target = target
      sun.position.set(CBD.x + 220, 460, CBD.z + 240)
    }
    return () => {
      scene.remove(target)
    }
  }, [scene])

  useEffect(() => {
    scene.fog = new THREE.FogExp2(new THREE.Color('#4a5470'), 0.00095)
    return () => {
      scene.fog = null
    }
  }, [scene])

  useEffect(() => {
    const sun = sunRef.current
    if (!sun) return
    sun.castShadow = quality.shadowsEnabled
    sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap)
    if (sun.shadow.map) {
      sun.shadow.map.dispose()
      sun.shadow.map = null
    }
    sun.shadow.needsUpdate = true
  }, [quality])

  const bridgeCx = BRIDGES[1].cx
  const promenadeX = riverCenterX(120)

  return (
    <>
      <directionalLight
        ref={sunRef}
        name="neo-sun"
        color="#ffb36b"
        intensity={2.2}
        castShadow
        shadow-mapSize-width={quality.shadowMap}
        shadow-mapSize-height={quality.shadowMap}
        shadow-camera-left={-SHADOW_AREA}
        shadow-camera-right={SHADOW_AREA}
        shadow-camera-top={SHADOW_AREA}
        shadow-camera-bottom={-SHADOW_AREA}
        shadow-camera-near={1}
        shadow-camera-far={SHADOW_DISTANCE * 2}
        shadow-bias={-0.00035}
        shadow-normalBias={0.75}
      />
      <hemisphereLight name="neo-hemi" color="#8098c4" groundColor="#3e342c" intensity={0.6} />
      <ambientLight name="neo-ambient" intensity={0.07} />

      {/* Four warm practicals: plaza, landmark bridge, promenade, park. */}
      <pointLight
        name="neo-point-0"
        position={[PLAZA.x, 7.5, PLAZA.z]}
        color="#ffb36b"
        intensity={70}
        distance={80}
        decay={2}
      />
      <pointLight
        name="neo-point-1"
        position={[bridgeCx, 6.5, 0]}
        color="#ffc08a"
        intensity={55}
        distance={70}
        decay={2}
      />
      <pointLight
        name="neo-point-2"
        position={[promenadeX, 5.5, 120]}
        color="#ffb36b"
        intensity={42}
        distance={60}
        decay={2}
      />
      <pointLight
        name="neo-point-3"
        position={[PARK_TRACK.x, 6, PARK_TRACK.z]}
        color="#ffd0a0"
        intensity={38}
        distance={55}
        decay={2}
      />
    </>
  )
}
