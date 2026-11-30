// ============================================================================
// riverReflect.ts — planar reflection for the river.
// A mirrored camera renders the scene into a half-resolution render target;
// the water shader projects that image back through screen space and samples it
// with the wave normal as a distortion. Also exports the shader patch that the
// shared water material uses.
// ============================================================================
import * as THREE from 'three'

export interface PlanarReflection {
  target: THREE.WebGLRenderTarget
  /** call every frame before rendering the main scene */
  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void
  texture: THREE.Texture
  dispose(): void
}

const reflectionPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const tmpPlanePoint = new THREE.Vector3()
const tmpDir = new THREE.Vector3()
const tmpCamPos = new THREE.Vector3()
const tmpLookAt = new THREE.Vector3()

export function createPlanarReflection(width: number, height: number): PlanarReflection {
  const target = new THREE.WebGLRenderTarget(
    Math.max(2, Math.floor(width / 2)),
    Math.max(2, Math.floor(height / 2)),
    {
      type: THREE.HalfFloatType,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 0,
    },
  )
  target.texture.colorSpace = THREE.NoColorSpace
  target.texture.minFilter = THREE.LinearFilter
  target.texture.magFilter = THREE.LinearFilter

  const virtualCamera = new THREE.PerspectiveCamera()
  virtualCamera.matrixAutoUpdate = true

  let visible = true

  const update = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => {
    if (!visible) return
    // mirror the camera
    tmpCamPos.setFromMatrixPosition(camera.matrixWorld)
    tmpDir.set(0, 0, -1).applyQuaternion(camera.quaternion)
    tmpLookAt.copy(tmpCamPos).add(tmpDir)

    virtualCamera.position.set(tmpCamPos.x, -tmpCamPos.y, tmpCamPos.z)
    virtualCamera.up.set(0, 1, 0)
    virtualCamera.lookAt(tmpLookAt.x, -tmpLookAt.y, tmpLookAt.z)
    virtualCamera.fov = (camera as THREE.PerspectiveCamera).fov ?? 50
    virtualCamera.aspect = (camera as THREE.PerspectiveCamera).aspect ?? 1
    virtualCamera.near = 1
    virtualCamera.far = (camera as THREE.PerspectiveCamera).far ?? 20000
    virtualCamera.updateProjectionMatrix()
    virtualCamera.updateMatrixWorld()

    const prevTarget = renderer.getRenderTarget()
    const prevShadowAuto = renderer.shadowMap.autoUpdate
    const prevShadowDirty = renderer.shadowMap.needsUpdate

    // hide the water surface so it cannot reflect itself
    const water = scene.getObjectByName('neo-water')
    const wasVisible = water ? water.visible : false
    if (water) water.visible = false

    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(target)
    renderer.setClearColor(0x000000, 1)
    renderer.clear()
    renderer.render(scene, virtualCamera)
    renderer.setRenderTarget(prevTarget)
    renderer.shadowMap.autoUpdate = prevShadowAuto
    renderer.shadowMap.needsUpdate = prevShadowDirty

    if (water) water.visible = wasVisible
  }

  return {
    target,
    update,
    get texture() {
      return target.texture
    },
    dispose() {
      visible = false
      target.dispose()
    },
  }
}

export const REFLECTION_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec2 vUv;
varying vec4 vScreen;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vUv = uv;
  vec4 clip = projectionMatrix * viewMatrix * wp;
  vScreen = clip;
  gl_Position = clip;
}
`

export const REFLECTION_UNIFORMS = () => ({
  uReflectTex: { value: null as THREE.Texture | null },
  uReflectStrength: { value: 0 },
})
