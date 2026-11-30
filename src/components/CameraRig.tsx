import { useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import {
  CINEMATIC_CAMERA,
  HERO_CAMERA,
  INTRO_DURATION,
  ORBIT_MAX_DISTANCE,
  ORBIT_MAX_POLAR,
  ORBIT_MIN_DISTANCE,
} from '../config'
import { riverCenterX } from '../lib/cityLayout'
import { CameraMode, useUI } from '../store'

const HERO_POS = new THREE.Vector3(...HERO_CAMERA.position)
const HERO_TARGET = new THREE.Vector3(...HERO_CAMERA.target)

function smoothstep(u: number): number {
  const c = Math.min(1, Math.max(0, u))
  return c * c * (3 - 2 * c)
}

export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const controlsRef = useRef<any>(null)
  const mode = useUI((s) => s.cameraMode)
  const introPlaying = useUI((s) => s.introPlaying)
  const introNonce = useUI((s) => s.introNonce)
  const lens = useUI((s) => s.lens)
  const loaded = useUI((s) => s.loaded)

  const cameraPos = useRef(new THREE.Vector3())
  const cameraTarget = useRef(new THREE.Vector3())
  const cameraFov = useRef(HERO_CAMERA.fov)

  const tmpPos = useRef(new THREE.Vector3())
  const tmpTarget = useRef(new THREE.Vector3())
  const tmp = useRef(new THREE.Vector3())
  const introStart = useRef<number | null>(null)
  const introNonceSeen = useRef(-1)
  const tourStart = useRef<number | null>(null)
  const tourPhase = useRef<'intro' | 'cycle'>('intro')
  const tourFromPos = useRef(new THREE.Vector3())
  const tourFromTarget = useRef(new THREE.Vector3())
  const riverStart = useRef<number | null>(null)
  const lastMode = useRef<CameraMode>(mode)
  const lastLens = useRef(lens)
  const lensBlend = useRef<number | null>(null)

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime
    const controls = controlsRef.current
    const ui = useUI.getState()

    // current hero framing (wide vs cinema lens)
    const target = ui.lens === 'cinema' ? CINEMATIC_CAMERA : HERO_CAMERA
    const heroPos = new THREE.Vector3().fromArray(target.position)
    const heroTarget = new THREE.Vector3().fromArray(target.target)

    if (ui.introNonce !== introNonceSeen.current) {
      introNonceSeen.current = ui.introNonce
      introStart.current = null
    }

    // ---- intro flythrough -----------------------------------------------
    if (ui.introPlaying) {
      if (!loaded) return
      if (controls) controls.enabled = false
      if (introStart.current === null) {
        introStart.current = t
        // start low over the river, far south
        cameraPos.current.set(heroPos.x - 15, 18, heroPos.z + 130)
        cameraTarget.current.set(60, 26, heroPos.z - 40)
      }
      const u = Math.min(1, (t - introStart.current) / INTRO_DURATION)
      const e = smoothstep(u)
      tmpPos.current.lerpVectors(cameraPos.current, heroPos, e)
      tmpPos.current.y += Math.sin(e * Math.PI) * 6
      tmpTarget.current.lerpVectors(cameraTarget.current, heroTarget, e)
      camera.position.copy(tmpPos.current)
      camera.fov = THREE.MathUtils.lerp(58, target.fov, e)
      camera.updateProjectionMatrix()
      camera.lookAt(tmpTarget.current)
      if (u >= 1) {
        ui.setIntroPlaying(false)
        cameraPos.current.copy(heroPos)
        cameraTarget.current.copy(heroTarget)
        cameraFov.current = target.fov
        if (controls) {
          controls.target.copy(heroTarget)
          controls.enabled = true
          controls.update()
        }
      }
      return
    }

    // ---- lens switch: short cinematic transition -------------------------
    if (lastLens.current !== ui.lens) {
      lastLens.current = ui.lens
      if (ui.cameraMode === 'orbit') {
        lensBlend.current = 0
        tmpPos.current.copy(camera.position)
      }
    }
    if (lensBlend.current !== null) {
      lensBlend.current = Math.min(1, lensBlend.current + delta / 1.2)
      const e = smoothstep(lensBlend.current)
      camera.position.lerpVectors(tmpPos.current, heroPos, e)
      camera.fov = THREE.MathUtils.lerp(58, target.fov, e)
      camera.updateProjectionMatrix()
      tmpTarget.current.copy(controls ? controls.target : heroTarget).lerp(heroTarget, e)
      camera.lookAt(tmpTarget.current)
      if (controls) controls.target.copy(tmpTarget.current)
      if (lensBlend.current >= 1) lensBlend.current = null
      return
    }

    // ---- mode bookkeeping ------------------------------------------------
    if (lastMode.current !== ui.cameraMode) {
      lastMode.current = ui.cameraMode
      if (ui.cameraMode === 'tour') {
        tourStart.current = t
        tourPhase.current = 'intro'
        tourFromPos.current.copy(camera.position)
        tmp.current.set(0, 0, -200).applyQuaternion(camera.quaternion)
        tourFromTarget.current.copy(camera.position).add(tmp.current)
      }
      if (ui.cameraMode === 'river') riverStart.current = t
      if (ui.cameraMode === 'orbit' && controls) {
        controls.target.copy(heroTarget)
        controls.update()
      }
    }

    if (ui.cameraMode === 'orbit') {
      if (controls && !controls.enabled) {
        controls.enabled = true
        controls.target.copy(heroTarget)
        controls.update()
      }
      return
    }
    if (controls) controls.enabled = false

    // ---- tour: 5 poses, hold + eased transitions -------------------------
    if (ui.cameraMode === 'tour') {
      if (tourStart.current === null) tourStart.current = t
      const poses = TOUR_POSES
      const elapsed = t - tourStart.current
      if (tourPhase.current === 'intro') {
        const u = smoothstep(Math.min(1, elapsed / 3.4))
        tmpPos.current.lerpVectors(tourFromPos.current, poses[0].pos, u)
        tmpTarget.current.lerpVectors(tourFromTarget.current, poses[0].target, u)
        camera.position.copy(tmpPos.current)
        camera.fov = THREE.MathUtils.lerp(camera.fov, poses[0].fov, 0.06)
        camera.updateProjectionMatrix()
        camera.lookAt(tmpTarget.current)
        if (elapsed >= 3.4) {
          tourPhase.current = 'cycle'
          tourStart.current = t
        }
        return
      }
      const cycle = (t - tourStart.current) % (poses.length * 8)
      const idx = Math.floor(cycle / 8) % poses.length
      const frac = (cycle % 8) / 8
      const a = poses[idx]
      const b = poses[(idx + 1) % poses.length]
      if (frac < 0.62) {
        tmpPos.current.copy(a.pos)
        tmpTarget.current.copy(a.target)
        camera.fov = a.fov
      } else {
        const u = smoothstep((frac - 0.62) / 0.38)
        tmpPos.current.lerpVectors(a.pos, b.pos, u)
        tmpTarget.current.lerpVectors(a.target, b.target, u)
        camera.fov = THREE.MathUtils.lerp(a.fov, b.fov, u)
      }
      camera.position.copy(tmpPos.current)
      camera.updateProjectionMatrix()
      camera.lookAt(tmpTarget.current)
      return
    }

    // ---- river: glide along the centreline, low over the water ----------
    if (riverStart.current === null) riverStart.current = t
    const riverPhase = (t - riverStart.current) * 0.05
    const z = Math.sin(riverPhase) * 400
    const dz = Math.cos(riverPhase)
    const cx = riverCenterX(z)
    const y = 8.5 + Math.sin(riverPhase * 2.1) * 0.4
    camera.position.set(cx, y, z)
    tmpTarget.current.set(riverCenterX(z + dz * 80), y + 4.5, z + dz * 80)
    camera.fov = 60
    camera.updateProjectionMatrix()
    camera.lookAt(tmpTarget.current)
  })

  return (
    <OrbitControls
      ref={controlsRef}
      enabled={mode === 'orbit' && !introPlaying}
      enableDamping
      dampingFactor={0.055}
      rotateSpeed={0.45}
      zoomSpeed={0.8}
      panSpeed={0.55}
      screenSpacePanning={false}
      minDistance={ORBIT_MIN_DISTANCE}
      maxDistance={ORBIT_MAX_DISTANCE}
      minPolarAngle={0.12}
      maxPolarAngle={ORBIT_MAX_POLAR}
      target={HERO_TARGET}
    />
  )
}

interface Pose {
  pos: THREE.Vector3
  target: THREE.Vector3
  fov: number
}

const TOUR_POSES: Pose[] = [
  { pos: HERO_POS.clone(), target: HERO_TARGET.clone(), fov: HERO_CAMERA.fov },
  { pos: new THREE.Vector3(-120, 26, 120), target: new THREE.Vector3(40, 30, 10), fov: 56 },
  { pos: new THREE.Vector3(330, 70, 150), target: new THREE.Vector3(150, 60, -60), fov: 50 },
  { pos: new THREE.Vector3(-300, 90, -150), target: new THREE.Vector3(-180, 20, -10), fov: 52 },
  { pos: new THREE.Vector3(60, 42, -330), target: new THREE.Vector3(140, 50, -40), fov: 52 },
]
