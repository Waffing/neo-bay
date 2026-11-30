<div align="center">

# NEO BAY · 暮光新湾

**A fully procedural golden-dusk city — every window, street, tree, car and wave is generated at runtime.**

React 18 · TypeScript · Three.js r170 · React Three Fiber · WebGL2 · postprocessing

[![build](https://img.shields.io/badge/build-tsc%20%2B%20vite-brightgreen)](#quick-start)
[![three](https://img.shields.io/badge/three-r170-000)](https://threejs.org)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![assets](https://img.shields.io/badge/external%20assets-0-orange)](#design-principles)

</div>

![NEO BAY golden dusk hero shot](docs/screens/hero-dusk.webp)

**Live showcase →** [hero](docs/screens/hero-dusk.png) · [night](docs/screens/night.png) · [noon](docs/screens/noon.png) · [dawn](docs/screens/dawn.png) ·
[architecture notes](docs/ARCHITECTURE.md) · [making-of & tools](docs/MAKING-OF.md) · [original prompt](docs/PROMPT.md)

> Default state: **18:43, Golden Dusk** — blue-hour sky, low amber sun, windows just switching on,
> the camera parked in a three-quarter aerial that reads *foreground river → midground cable-stayed bridge → background CBD*.

---

## Quick start

```bash
npm install            # once
npm run dev            # http://localhost:5173
npm run build          # tsc --noEmit && vite build  → dist/
npm run preview        # serve the production build on http://localhost:4173
```

Requires a **WebGL2** browser (Chrome / Edge / Firefox, hardware acceleration on).
No backend, no API keys, no network assets.

---

## What you can do

| Control | Behaviour |
| --- | --- |
| **Time slider (0–24h)** | One `timeOfDay` value drives sun azimuth/elevation, the four-band sky gradient, fog colour & density, key-light colour/intensity, hemisphere fill, window emissive, street lamps, bloom strength, water tint, star field and city glow — all together. |
| **Presets** | 清晨 / 正午 / 黄昏 / 夜晚. Dusk is the default. |
| **Quality** | High / Medium / Low — switches in place, **no reload, no layout rebuild** (seed unchanged). |
| **Camera** | 漫游 Orbit · 巡游 Tour (5-pose circuit with eased transitions) · 滨水 River (low flight along the centreline). |
| **View** | 全景 (wide three-quarter hero) / 影棚 (closer cinematic lens). |
| **Traffic** | Pause / resume the instanced car flow. |
| **重播运镜** | Replays the 9.5 s intro flythrough, then hands the camera back to OrbitControls. |
| **Mouse** | Drag to orbit, wheel to zoom, right-drag to pan (orbit mode). |

---

## Gallery

| Night | Noon |
| --- | --- |
| ![night](docs/screens/night.webp) | ![noon](docs/screens/noon.webp) |

| Dawn | Tour camera |
| --- | --- |
| ![dawn](docs/screens/dawn.webp) | ![tour](docs/screens/tour.webp) |

| River flight | Cinema lens |
| --- | --- |
| ![river](docs/screens/river.webp) | ![cinema](docs/screens/cinema.webp) |

<details>
<summary>Loading screen</summary>

![loading](docs/screens/loading.webp)

</details>

---

## Design principles

1. **Deterministic.** The whole city comes from `mulberry32(20261129)` — same seed, same skyline, every time.
2. **Zero external assets.** Facades are painted into `<canvas>` atlases (1024 diffuse + 512 emissive + 256 roughness),
   the ground/road map is painted at 2048², glow sprites and sign boards are canvas too.
3. **Instanced by construction.** Buildings are grouped by prototype + district into `InstancedMesh` batches with
   per-instance tone variation; trees, lamps, rails, benches, bus stops, rooftop clutter and cars are instanced.
4. **Built for a hero frame.** Landmarks don't share geometry: twist tower (per-floor 1.2° rotation), a 3-tier stepped
   tower with a green roof, twin towers with a glowing skybridge, a 40-segment cylinder with radial windows, and the
   cable-stayed bridge pylon as the fifth landmark.

---

## Architecture

```
src/
  config.ts               frozen constants: seed, sizes, roads, bridges, quality tiers, hero cameras
  store.ts                zustand UI state + pure atmosphere model (timeOfDay → light/colour/intensity)

  lib/rng.ts              mulberry32 + value noise / fbm
  lib/cityLayout.ts       road lattice, S-curve river (CatmullRom), districts, lots, setbacks, landmarks,
                          spatial hashing for tree placement, car lanes
  lib/textures.ts         8 facade atlases, 2048² city ground map, paving, roof, concrete, glow, neon signs
  lib/geometry.ts         5-face boxes, twisted tower, canopies, car bodies, lamps, bridges, road markings
  lib/assets.ts           shared materials + triplanar facade shader patch + atmosphere → material broadcast
  lib/skyMaterial.ts      sky shader: 4-band gradient, sun disc & corona, fbm clouds, stars, city glow
  lib/waterMaterial.ts    river shader: two opposing flow layers, Fresnel, sun glitter path, foam, planar reflection
  lib/riverReflect.ts     half-res planar reflection (mirrored camera → HDR target)
  lib/perf.ts             cross-boundary perf record (written in canvas, read by the HUD)

  components/
    Scene.tsx             composes the whole world
    AtmosphereDriver.tsx  the single place timeOfDay is pushed into lights / fog / sky / water / materials
    Sky.tsx               sky dome
    Environment.tsx       bakes the *live* sky into a PMREM environment (glass facades reflect it)
    Lighting.tsx          sun + hemisphere + ambient + 4 warm practicals (<= 6 point lights by design)
    Ground.tsx            ground plane, plinth instances, merged road markings, plaza fountain, park track
    River.tsx             water surface, stone banks, railings, bollards, 3 bridges, cable pylon
    RiverReflection.tsx   drives the planar reflection pass
    City.tsx              instanced buildings, rooftop detail, podiums/canopies, neon signs, 4 landmark meshes
    Vegetation.tsx        two tree archetypes (noised icosahedron / cone), instanced with tone variation
    StreetLights.tsx      instanced pole + emissive head + additive glow sprite + ground light pool
    Furniture.tsx         benches, bus shelters with lit ad panels
    Traffic.tsx           instanced low-poly cars + additive head/tail light points, bridge-aware height
    Particles.tsx         ~460 golden dust motes drifting in the backlight
    CameraRig.tsx         intro flythrough, orbit, 5-pose tour, river flight, lens switch
    Effects.tsx           post chain (see below)
    StatsProbe.tsx        FPS / draw calls / triangles

  ui/                     Brand, ControlPanel, Stats, Loading
```

More detail (data flow, shader breakdown, performance notes) → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Rendering pipeline

- `canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' })`
- `outputColorSpace = SRGBColorSpace`, `shadowMap.type = PCFSoftShadowMap`, `autoUpdate = false` (shadows refresh on time-of-day change)
- Tone mapping is **ACESFilmic inside the effect chain** (`EffectComposer` switches the renderer's tone mapping off)
- Fixed effect order:

```
N8AO → Bloom (luminanceThreshold 0.78, mipmapBlur) → DepthOfField (tour/intro only)
     → ChromaticAberration (0.00022) → Noise (0.032, overlay) → Vignette (0.30 / 0.50)
     → BrightnessContrast (+0.018 / +0.06) → ACES tone map → SMAA
```

- **Water** = analytic sky reflection + Fresnel + sun glitter + shore foam, blended with a
  **half-resolution planar reflection** captured through a mirrored camera.
- **Glass** reflects a PMREM environment baked from the procedural sky itself — it changes with the time of day.

### Quality tiers

| | High | Medium | Low |
| --- | --- | --- | --- |
| DPR | ≤ 2 | ≤ 1.5 | 1 |
| Shadow map | 4096 | 2048 | off |
| N8AO | half-res / performance | off | off |
| Bloom · grain · vignette | on | on | bloom + vignette |
| SMAA | on | on | off |
| Planar water reflection | on | on | off (analytic only) |
| Cars / trees / dust | 100 % | 70 % | 40 % |

The first load picks a tier from the GPU string (software raster → Low, integrated → Medium, discrete → High);
you can always switch manually.

---

## Measured numbers (be honest with your readers)

Test box: AMD Radeon integrated GPU, Windows 11, Edge (ANGLE / D3D11), 1920×1080.

| Tier | FPS | Draw calls | Triangles |
| --- | --- | --- | --- |
| High | 27–49 (depends on frame content) | 197–269 | 843k–849k |
| Medium *(auto on this machine)* | 52 | 263 | 764k |
| Low | 60 | 139 | 340k |

The FPS column swings a lot on the same build (shared iGPU, automated browser, other processes).
Draw calls and triangle counts are stable and well inside budget — **High on integrated graphics is fill-rate
bound, not CPU bound**, which is why the automatic tier selection lands on Medium there.

---

## Known limitations

1. **High tier does not reach 60 FPS on integrated graphics** (27–49 here); the app auto-selects Medium for such GPUs.
2. **Draw calls are 263–281 on High**, slightly above the 250 target, because the water planar reflection re-renders the scene.
3. Cars loop in lanes with no following distance, no avoidance and no traffic lights — crossings can overlap.
4. Cars ride the bridge slope but do not pitch.
5. Water reflection is a mirror projection with noise distortion, not SSR — slight stretching near the banks.
6. The city stops at 900 × 900; the edge is hidden by fog on High/Medium, more visible on Low.
7. Terrain is flat by design (buildings sit on plinths, all grounded, all set back from roads).
8. Night frames intentionally crush the darkest shadows for contrast.

---

## Repo layout

```
docs/            screenshots, architecture notes, making-of, the original agent prompt
scripts/         Playwright acceptance sweep (needs a running preview server)
tools/           screenshot post-processing helper
src/             the app
```

## How this was made

This project was built end-to-end by an AI coding agent from a single large prompt — tools, model, workflow
and the **full original prompt** are archived in [docs/MAKING-OF.md](docs/MAKING-OF.md) and
[docs/PROMPT.md](docs/PROMPT.md). Camera framing, palette, window density, water shader, planar reflection and
the canopy/sign yaw bug were all found and fixed through automated screenshot review, not by hand.

## License

MIT — see [LICENSE](LICENSE). Code, generated art and screenshots in this repo are original work.
