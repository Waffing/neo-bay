# Architecture notes

## Data flow: one number drives the whole scene

```
useUI.timeOfDay (zustand, 0..1)
        │
        ▼
computeAtmosphere(t, atmosphere)      // store.ts — pure, allocation-free
        │  sunDir · sunColor · zenith · mid · horizonWarm/Cool · fog · hemiSky/Ground
        │  sun/hemi/ambient intensity · window glow · lamp glow · bloom · stars · exposure
        ▼
AtmosphereDriver (useFrame, runs only when t changes)
        ├─ DirectionalLight  position/colour/intensity (shadow area 320 m around the CBD)
        ├─ HemisphereLight / AmbientLight
        ├─ 4 warm PointLights (plaza, landmark bridge, promenade, park) — never per-lamp lights
        ├─ scene.fog (FogExp2) colour + density
        ├─ renderer.toneMappingExposure
        ├─ sky shader uniforms  (sceneRefs.skyUniforms)
        ├─ water shader uniforms (sceneRefs.waterUniforms)
        └─ applyAtmosphereToMaterials() — facade emissive, lamp heads, crowns, neon, car lights, dust
```

Because the driver only writes shared uniforms and material properties, **changing the time never
re-renders React** — the slider stays at 60 fps of interaction even while the scene recolours.

`Environment.tsx` re-bakes the procedural sky into a PMREM environment (debounced 160 ms) so glass
facades reflect *the actual dusk sky*, not a studio HDR.

## Deterministic layout

`lib/cityLayout.ts` is pure data, generated once at module load from `mulberry32(20261129)`:

1. **River** — a `CatmullRomCurve3` through 8 control points, sampled and sorted by `z` so
   `riverCenterX(z)` is a binary search. Road blocks that intersect the channel are dropped.
2. **Roads** — an 18 × 18 lattice at 50 m pitch; every 3rd line is a 14 m main road, others 9 m.
3. **Lots** — each block is inset by 9.5 m (sidewalk + setback), then subdivided 1×1 (CBD),
   3×3 (commercial), 4×4 (residential). A lot is rejected if it hits water, a park, a road,
   a landmark clearance circle, the plaza or the park running track.
4. **Heights** — Gaussian falloff from the CBD centre with noise perturbation: 126–166 m at the core,
   decaying to 9–36 m at the outskirts. Nothing is uniform.
5. **Trees** — park clusters, river-bank promenade, main-road street trees and scattered fill, with a
   spatial hash for O(1) building/neighbour rejection.
6. **Cars** — lane entries per road; the two bridge roads are included so traffic crosses the river on
   the deck height `bridgeSurfaceY(x, z)`.

## Facades

Eight atlases (`glassTower, stoneOffice, residential, podium, shop, twist, stepped, cylinder`), each
1024² diffuse + 512² emissive + 256² roughness:

- window glass with sky gradient, diagonal reflection streak, frame depth, balcony slabs, shop awnings
- per-floor occupancy variation so lit windows aren't a uniform checkerboard
- warm (≈2700 K) vs cool (≈5000 K) lit windows, ratio per building type, ~40–50 % lit at dusk
- grime streaks and a bottom AO band

The facade material uses a **world-space triplanar UV patch** (`onBeforeCompile`) so windows keep a
consistent size on any instance regardless of its width/depth/height, plus a per-instance UV offset
so neighbouring towers don't repeat in lockstep.

## Water

`lib/waterMaterial.ts` is a standalone `ShaderMaterial`:

- two fbm flow layers moving in opposite directions + a low-frequency ripple → finite-difference normal
- Schlick Fresnel (F0 0.025, boosted 1.35×) blending a deep-water body into a reflected sky sampled
  along the reflected view ray, tinted by the sun azimuth (warm toward the sun, cool away from it)
- sun glitter: `pow(N·H, 240)` core + `pow(N·H, 40)` halo, modulated by a sparkle noise → a glitter path on the sun side
- shallow band and foam near the banks using the ribbon UV
- **planar reflection**: `lib/riverReflect.ts` renders the scene from a mirrored camera into a half-res
  HDR target each frame; the water shader projects it back through screen space and samples it with the
  wave normal as distortion. Disabled on the Low tier, where the analytic sky reflection takes over.

## Post chain

`components/Effects.tsx` — see the README table. `@react-three/postprocessing` groups consecutive
non-convolution effects into one `EffectPass`, so the 7 tail effects cost 2–3 fullscreen passes.
`EffectComposer` sets `renderer.toneMapping = NoToneMapping`, therefore ACES is applied by the
`ToneMapping` effect at the end of the chain.

## Performance techniques used

- InstancedMesh for buildings (batched by type × district), trees, lamps, rails, bollards, benches,
  bus stops, rooftop parapets/clutter, podiums, canopies, signs, cars, bridge lamps.
- Static ground / road markings / bridge decks / banks merged into single geometries.
- Shadows only from instanced buildings inside the CBD (330 m radius); shadow maps are 4096/2048/1024 and
  refreshed only on time change (`shadowMap.autoUpdate = false` + `needsUpdate`).
- `gl.info.autoReset = false` with an explicit reset per frame so the HUD counters include the reflection pass.
- Zero allocation inside `useFrame` hot paths: scratch `Vector3`/`Object3D`/`Color` instances are module-level
  or refs; cars and dust write straight into `instanceMatrix` / attribute buffers.
- Textures: 8 atlases reused by thousands of buildings, no per-building textures or geometries.

## Debugging checklist used during development

1. WebGL2 context created? (`canvas.getContext('webgl2')` in `App.tsx`, with a readable fatal card)
2. Camera inside the world looking at the CBD, `near = 1`, `far = 20000`, sky sphere radius 6000 < far
3. Sun + hemisphere + ambient present before tuning any material
4. Effect passes bisected one by one when the canvas went black
5. Geometry overlaps fixed in the data layer (`cityLayout`) — never patched in the renderer
