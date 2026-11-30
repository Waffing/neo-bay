// ============================================================================
// assets.ts — shared materials + the atmosphere → material bridge.
// All materials are created once and reused; nothing is allocated in useFrame.
// ============================================================================
import * as THREE from 'three'
import { FacadeKey } from './cityLayout'
import { Atmosphere } from '../store'
import {
  getCarLightTexture,
  getConcreteTexture,
  getFacade,
  getGlowTexture,
  getPavingTexture,
  getRoofTexture,
  getSignTextures,
} from './textures'

// ---------------------------------------------------------------------------
// Facade material: triplanar UVs so every instance keeps a consistent window
// scale regardless of its dimensions. Per-instance UV offsets break repetition.
// ---------------------------------------------------------------------------
function patchFacade(mat: THREE.MeshStandardMaterial, tileW: number, tileH: number): void {
  const scale = new THREE.Vector2(1 / tileW, 1 / tileH)
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFacadeScale = { value: scale }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec2 uFacadeScale;
        varying vec3 vNbWorldPos;
        varying vec3 vNbWorldNormal;
        varying vec2 vNbUvOffset;
        #ifdef USE_INSTANCING
          attribute vec2 aUvOffset;
        #endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 nbWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          nbWorld = instanceMatrix * nbWorld;
        #endif
        nbWorld = modelMatrix * nbWorld;
        vNbWorldPos = nbWorld.xyz;
        vec3 nbNormal = objectNormal;
        #ifdef USE_INSTANCING
          mat3 nbMat = mat3(instanceMatrix);
          nbNormal /= vec3(dot(nbMat[0], nbMat[0]), dot(nbMat[1], nbMat[1]), dot(nbMat[2], nbMat[2]));
          nbNormal = nbMat * nbNormal;
        #endif
        vNbWorldNormal = normalize(mat3(modelMatrix) * nbNormal);
        #ifdef USE_INSTANCING
          vNbUvOffset = aUvOffset;
        #else
          vNbUvOffset = vec2(0.0);
        #endif`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec2 uFacadeScale;
        varying vec3 vNbWorldPos;
        varying vec3 vNbWorldNormal;
        varying vec2 vNbUvOffset;
        vec2 nbFacadeUv() {
          vec3 n = normalize(vNbWorldNormal);
          vec2 base = abs(n.x) > abs(n.z)
            ? vec2(vNbWorldPos.z, vNbWorldPos.y)
            : vec2(vNbWorldPos.x, vNbWorldPos.y);
          return base * uFacadeScale + vNbUvOffset;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 nbUv = nbFacadeUv();
        #ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D(map, nbUv);
          diffuseColor *= sampledDiffuseColor;
        #endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = roughness;
        #ifdef USE_ROUGHNESSMAP
          vec4 texelRoughness = texture2D(roughnessMap, nbUv);
          roughnessFactor *= texelRoughness.g;
        #endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#ifdef USE_EMISSIVEMAP
          vec4 emissiveColor = texture2D(emissiveMap, nbUv);
          totalEmissiveRadiance *= emissiveColor.rgb;
        #endif`,
      )
  }
  mat.customProgramCacheKey = () => 'neo-facade-v1'
}

const facadeMaterials = new Map<FacadeKey, THREE.MeshStandardMaterial>()

export function getFacadeMaterial(key: FacadeKey): THREE.MeshStandardMaterial {
  let mat = facadeMaterials.get(key)
  if (mat) return mat
  const set = getFacade(key)
  mat = new THREE.MeshStandardMaterial({
    map: set.map,
    emissiveMap: set.emissiveMap,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.2,
    roughnessMap: set.roughnessMap,
    roughness: set.roughness,
    metalness: set.metalness,
    envMapIntensity: set.envIntensity,
    color: new THREE.Color(0xffffff),
  })
  patchFacade(mat, set.tileW, set.tileH)
  facadeMaterials.set(key, mat)
  return mat
}

export function getFacadeMaterialMap(): Map<FacadeKey, THREE.MeshStandardMaterial> {
  return facadeMaterials
}

const extraFacadeMats = new Set<THREE.MeshStandardMaterial>()
export function registerFacadeMaterial(mat: THREE.MeshStandardMaterial): void {
  extraFacadeMats.add(mat)
}
export function unregisterFacadeMaterial(mat: THREE.MeshStandardMaterial): void {
  extraFacadeMats.delete(mat)
}

// ---------------------------------------------------------------------------
// Shared simple materials
// ---------------------------------------------------------------------------
let roofMat: THREE.MeshStandardMaterial | null = null
export function getRoofMaterial(): THREE.MeshStandardMaterial {
  if (roofMat) return roofMat
  const tex = getRoofTexture()
  tex.repeat.set(2.5, 2.5)
  roofMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: new THREE.Color(0x8f8f8c),
    roughness: 0.94,
    metalness: 0.04,
  })
  return roofMat
}

let greenRoofMat: THREE.MeshStandardMaterial | null = null
export function getGreenRoofMaterial(): THREE.MeshStandardMaterial {
  if (greenRoofMat) return greenRoofMat
  const tex = getRoofTexture()
  greenRoofMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: new THREE.Color(0x4f6b45),
    emissive: new THREE.Color(0x1f3a20),
    emissiveIntensity: 0.35,
    roughness: 0.95,
    metalness: 0,
  })
  return greenRoofMat
}

let pavingMat: THREE.MeshStandardMaterial | null = null
export function getPavingMaterial(): THREE.MeshStandardMaterial {
  if (pavingMat) return pavingMat
  const tex = getPavingTexture()
  tex.repeat.set(2, 2)
  pavingMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: new THREE.Color(0xa8a49c),
    roughness: 0.86,
    metalness: 0.02,
  })
  return pavingMat
}

let concreteMat: THREE.MeshStandardMaterial | null = null
export function getConcreteMaterial(): THREE.MeshStandardMaterial {
  if (concreteMat) return concreteMat
  const tex = getConcreteTexture()
  tex.repeat.set(3, 3)
  concreteMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: new THREE.Color(0x8d8a82),
    roughness: 0.9,
    metalness: 0.03,
  })
  return concreteMat
}

let bridgeDeckMat: THREE.MeshStandardMaterial | null = null
export function getBridgeDeckMaterial(): THREE.MeshStandardMaterial {
  if (bridgeDeckMat) return bridgeDeckMat
  const tex = getConcreteTexture()
  bridgeDeckMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: new THREE.Color(0x9a968c),
    roughness: 0.88,
    metalness: 0.04,
    emissive: new THREE.Color(0x1a1510),
    emissiveIntensity: 0.4,
  })
  return bridgeDeckMat
}

let darkMetalMat: THREE.MeshStandardMaterial | null = null
export function getDarkMetalMaterial(): THREE.MeshStandardMaterial {
  if (darkMetalMat) return darkMetalMat
  darkMetalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x2c3238),
    roughness: 0.38,
    metalness: 0.72,
    envMapIntensity: 0.9,
  })
  return darkMetalMat
}

let darkGlassMat: THREE.MeshStandardMaterial | null = null
export function getDarkGlassMaterial(): THREE.MeshStandardMaterial {
  if (darkGlassMat) return darkGlassMat
  darkGlassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x101a22),
    roughness: 0.08,
    metalness: 0.92,
    envMapIntensity: 1.3,
  })
  return darkGlassMat
}

let warmEmissiveMat: THREE.MeshStandardMaterial | null = null
export function getWarmEmissiveMaterial(): THREE.MeshStandardMaterial {
  if (warmEmissiveMat) return warmEmissiveMat
  warmEmissiveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x2a2620),
    emissive: new THREE.Color(0xffb36b),
    emissiveIntensity: 1.8,
    roughness: 0.5,
    metalness: 0.2,
  })
  return warmEmissiveMat
}

let crownMat: THREE.MeshStandardMaterial | null = null
export function getCrownMaterial(): THREE.MeshStandardMaterial {
  if (crownMat) return crownMat
  crownMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x181410),
    emissive: new THREE.Color(0xffd2a0),
    emissiveIntensity: 2.8,
    roughness: 0.4,
    metalness: 0.4,
  })
  return crownMat
}

let beaconMat: THREE.MeshStandardMaterial | null = null
export function getBeaconMaterial(): THREE.MeshStandardMaterial {
  if (beaconMat) return beaconMat
  beaconMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x120202),
    emissive: new THREE.Color(0xff2a1a),
    emissiveIntensity: 3.2,
    roughness: 0.35,
    metalness: 0.1,
  })
  return beaconMat
}

let lampHeadMat: THREE.MeshStandardMaterial | null = null
export function getLampHeadMaterial(): THREE.MeshStandardMaterial {
  if (lampHeadMat) return lampHeadMat
  lampHeadMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x1a1814),
    emissive: new THREE.Color(0xffcf9a),
    emissiveIntensity: 2.2,
    roughness: 0.4,
    metalness: 0.3,
  })
  return lampHeadMat
}

let roadMarkMat: THREE.MeshStandardMaterial | null = null
export function getRoadMarkMaterial(): THREE.MeshStandardMaterial {
  if (roadMarkMat) return roadMarkMat
  roadMarkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xd7d1bf),
    roughness: 0.72,
    metalness: 0.02,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    emissive: new THREE.Color(0x2c2820),
    emissiveIntensity: 0.22,
  })
  return roadMarkMat
}

let carBodyMat: THREE.MeshStandardMaterial | null = null
export function getCarBodyMaterial(): THREE.MeshStandardMaterial {
  if (carBodyMat) return carBodyMat
  carBodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xffffff),
    vertexColors: true,
    roughness: 0.26,
    metalness: 0.62,
    envMapIntensity: 1.1,
  })
  return carBodyMat
}

let carLightMat: THREE.PointsMaterial | null = null
export function getCarLightMaterial(): THREE.PointsMaterial {
  if (carLightMat) return carLightMat
  carLightMat = new THREE.PointsMaterial({
    map: getCarLightTexture(),
    size: 2.6,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
  return carLightMat
}

let treeTrunkMat: THREE.MeshStandardMaterial | null = null
export function getTreeTrunkMaterial(): THREE.MeshStandardMaterial {
  if (treeTrunkMat) return treeTrunkMat
  treeTrunkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x3b2f25),
    roughness: 0.95,
    metalness: 0,
  })
  return treeTrunkMat
}

let treeLeafMat: THREE.MeshStandardMaterial | null = null
export function getTreeLeafMaterial(): THREE.MeshStandardMaterial {
  if (treeLeafMat) return treeLeafMat
  treeLeafMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xffffff),
    roughness: 0.86,
    metalness: 0,
    flatShading: true,
  })
  return treeLeafMat
}

let benchMat: THREE.MeshStandardMaterial | null = null
export function getBenchMaterial(): THREE.MeshStandardMaterial {
  if (benchMat) return benchMat
  benchMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x4b3f33),
    roughness: 0.88,
    metalness: 0.08,
  })
  return benchMat
}

let busAdMat: THREE.MeshStandardMaterial | null = null
export function getBusAdMaterial(): THREE.MeshStandardMaterial {
  if (busAdMat) return busAdMat
  busAdMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x101010),
    emissive: new THREE.Color(0xffd6a4),
    emissiveIntensity: 1.6,
    roughness: 0.6,
    metalness: 0.1,
  })
  return busAdMat
}

let dustMat: THREE.PointsMaterial | null = null
export function getDustMaterial(): THREE.PointsMaterial {
  if (dustMat) return dustMat
  dustMat = new THREE.PointsMaterial({
    map: getGlowTexture(),
    color: new THREE.Color(0xffd9b0),
    size: 1.35,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
  return dustMat
}

let lampGlowMat: THREE.PointsMaterial | null = null
export function getLampGlowMaterial(): THREE.PointsMaterial {
  if (lampGlowMat) return lampGlowMat
  lampGlowMat = new THREE.PointsMaterial({
    map: getGlowTexture(),
    color: new THREE.Color(0xffcf9a),
    size: 7.5,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
  return lampGlowMat
}

let lampPoolMat: THREE.MeshBasicMaterial | null = null
export function getLampPoolMaterial(): THREE.MeshBasicMaterial {
  if (lampPoolMat) return lampPoolMat
  lampPoolMat = new THREE.MeshBasicMaterial({
    map: getGlowTexture('rgba(255,222,178,0.55)', 'rgba(255,168,92,0.2)', 'rgba(255,140,60,0)'),
    color: new THREE.Color(0xffffff),
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    side: THREE.DoubleSide,
  })
  return lampPoolMat
}

let beaconGlowMat: THREE.PointsMaterial | null = null
export function getBeaconGlowMaterial(): THREE.PointsMaterial {
  if (beaconGlowMat) return beaconGlowMat
  beaconGlowMat = new THREE.PointsMaterial({
    map: getGlowTexture('rgba(255,120,90,1)', 'rgba(255,40,20,0.5)', 'rgba(255,0,0,0)'),
    color: new THREE.Color(0xff3a22),
    size: 9,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
  return beaconGlowMat
}

// ---------------------------------------------------------------------------
// Rooftop advertising signs (commercial district)
// ---------------------------------------------------------------------------
const signMaterials: THREE.MeshStandardMaterial[] = []
export function getSignMaterial(index: number): THREE.MeshStandardMaterial {
  if (signMaterials[index]) return signMaterials[index]
  const textures = getSignTextures()
  const tex = textures[index % textures.length]
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.15,
    color: new THREE.Color(0x2a2a2a),
    roughness: 0.55,
    metalness: 0.1,
    side: THREE.DoubleSide,
  })
  signMaterials[index] = mat
  return mat
}

// ---------------------------------------------------------------------------
// Cross-component uniform registries (sky / water). Written once on mount.
// ---------------------------------------------------------------------------
export const sceneRefs: {
  skyUniforms: Record<string, THREE.IUniform> | null
  waterUniforms: Record<string, THREE.IUniform> | null
} = {
  skyUniforms: null,
  waterUniforms: null,
}

// ---------------------------------------------------------------------------
// Atmosphere → materials (called only when timeOfDay changes)
// ---------------------------------------------------------------------------
export function applyAtmosphereToMaterials(a: Atmosphere): void {
  facadeMaterials.forEach((m) => {
    m.emissiveIntensity = a.windowIntensity
  })
  extraFacadeMats.forEach((m) => {
    m.emissiveIntensity = a.windowIntensity
  })
  if (lampHeadMat) lampHeadMat.emissiveIntensity = 0.4 + a.lampIntensity * 1.2
  if (crownMat) crownMat.emissiveIntensity = 0.8 + a.windowIntensity * 0.55
  if (warmEmissiveMat) warmEmissiveMat.emissiveIntensity = 0.5 + a.windowIntensity * 0.6
  if (busAdMat) busAdMat.emissiveIntensity = 0.4 + a.windowIntensity * 0.6
  if (carLightMat) carLightMat.opacity = a.carLightOpacity
  if (lampGlowMat) lampGlowMat.opacity = 0.16 + a.lampIntensity * 0.24
  if (lampPoolMat) lampPoolMat.opacity = Math.min(0.62, a.lampIntensity * 0.28)
  if (beaconGlowMat) beaconGlowMat.opacity = 0.2 + a.windowIntensity * 0.15
  if (dustMat) dustMat.opacity = 0.16 + a.windowIntensity * 0.16
  for (let i = 0; i < signMaterials.length; i++) {
    if (signMaterials[i]) signMaterials[i].emissiveIntensity = 0.25 + a.windowIntensity * 0.45
  }
}

export function disposeAssets(): void {
  facadeMaterials.forEach((m) => {
    m.map?.dispose()
    m.emissiveMap?.dispose()
    m.roughnessMap?.dispose()
    m.dispose()
  })
  facadeMaterials.clear()
  signMaterials.forEach((m) => m.dispose())
  signMaterials.length = 0
  roofMat?.dispose()
  greenRoofMat?.dispose()
  pavingMat?.dispose()
  concreteMat?.dispose()
  bridgeDeckMat?.dispose()
  darkMetalMat?.dispose()
  darkGlassMat?.dispose()
  warmEmissiveMat?.dispose()
  crownMat?.dispose()
  beaconMat?.dispose()
  lampHeadMat?.dispose()
  roadMarkMat?.dispose()
  carBodyMat?.dispose()
  carLightMat?.dispose()
  treeTrunkMat?.dispose()
  treeLeafMat?.dispose()
  benchMat?.dispose()
  busAdMat?.dispose()
  dustMat?.dispose()
  lampGlowMat?.dispose()
  lampPoolMat?.dispose()
  beaconGlowMat?.dispose()
}
