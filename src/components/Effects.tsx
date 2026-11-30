import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import {
  Bloom,
  BrightnessContrast,
  ChromaticAberration,
  DepthOfField,
  EffectComposer,
  N8AO,
  Noise,
  SMAA,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing'
import { BlendFunction, ToneMappingMode } from 'postprocessing'
import { useUI, atmosphere } from '../store'

const DOF_TARGET = new THREE.Vector3(150, 58, -60)

/**
 * Post chain (fixed order): N8AO → Bloom → DOF(cinematic) → CA → Noise →
 * Vignette → BrightnessContrast → ACES tone map → SMAA.
 * The composer turns off renderer.toneMapping, so ACES runs here instead.
 */
export function Effects() {
  const quality = useUI((s) => s.qualitySettings)
  const mode = useUI((s) => s.cameraMode)
  const introPlaying = useUI((s) => s.introPlaying)
  const bloomRef = useRef<any>(null)

  const caOffset = useMemo(() => new THREE.Vector2(0.00022, 0.00022), [])
  const cinematic = mode === 'tour' || introPlaying

  useFrame(() => {
    if (bloomRef.current) bloomRef.current.intensity = atmosphere.bloomStrength
  })

  return (
    <EffectComposer multisampling={0} enableNormalPass={false} frameBufferType={THREE.HalfFloatType}>
      {quality.n8ao ? (
        <N8AO halfRes quality="performance" aoRadius={8} intensity={0.7} distanceFalloff={1.2} color="#05070a" />
      ) : (
        <></>
      )}
      <Bloom
        ref={bloomRef}
        mipmapBlur
        luminanceThreshold={0.78}
        luminanceSmoothing={0.14}
        intensity={atmosphere.bloomStrength}
      />
      {quality.dof && cinematic ? (
        <DepthOfField target={DOF_TARGET} worldFocusRange={170} bokehScale={2.1} focalLength={0.02} />
      ) : (
        <></>
      )}
      <ChromaticAberration offset={caOffset} radialModulation={false} modulationOffset={0} />
      <Noise premultiply blendFunction={BlendFunction.OVERLAY} opacity={0.032} />
      <Vignette offset={0.3} darkness={0.5} />
      <BrightnessContrast brightness={0.018} contrast={0.06} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {quality.smaa ? <SMAA /> : <></>}
    </EffectComposer>
  )
}
