# Making of — tools, model, workflow

NEO BAY was produced in a single autonomous agent session: one (very long) brief, no human edits,
no external art. This file records exactly what was used and how the result was driven to "done".

## The agent

| | |
| --- | --- |
| Harness | **DeepSeek Harness (DSH)** — local agent runtime with tools for shell, files, skills, subagents, vision |
| Model | **deepseek-v4.1-flash** (text-only — no native image input) |
| Session shape | root agent `lead`, self-directed, no subagent fan-out; the whole repo was written by one context |
| Input | the Chinese product brief archived verbatim in [PROMPT.md](PROMPT.md) |

Because the model cannot see images, every visual judgement was made through a **vision bridge** plus
**pixel statistics**, and then translated into concrete parameter changes. That loop is what turned a
first draft into the current hero frame.

## Toolchain

### Build & runtime

| Tool | Version | Role |
| --- | --- | --- |
| Node.js | 24.18 | runtime |
| npm | 11.17 | dependency install (`npm install --ignore-scripts` in this sandbox) |
| Vite | 5.4.21 | dev server / production build |
| TypeScript | 5.9.3 | `strict: true`, `tsc --noEmit` gates every build |
| React | 18.3.1 | UI |
| three | **r170 (0.170.0)** | WebGL2 renderer |
| @react-three/fiber | 8.18.0 | React renderer for three |
| @react-three/drei | 9.122.0 | OrbitControls |
| @react-three/postprocessing | 2.19.1 | effect wrappers |
| postprocessing | 6.39.6 | Bloom / N8AO / DOF / SMAA / ToneMapping … |
| n8ao | 1.10.3 | ambient occlusion pass (bundled by r3f-postprocessing) |
| zustand | 4.5.7 | UI + atmosphere state |

No font, image, model or texture was downloaded. All art is canvas-2D and GLSL generated at runtime.

### Verification & visual QA

| Tool | Role |
| --- | --- |
| **Playwright (Python, Chromium + Edge channel)** | drove the app at 1920×1080: clicked every preset, quality tier and camera mode, captured screenshots, collected console errors, read `renderer.info` counters and `window.__NEO_BAY_STATS__` |
| **`scripts/verify.py`** | the acceptance sweep kept in the repo |
| **`tools/build_screens.py`** (Pillow 12) | curates raw captures into `docs/screens/*.webp` + 1200 px PNGs |
| **PIL / NumPy** | objective checks the model cannot "see": mean luminance, p5/p95, % of pure-white or crushed-black pixels, per-region colour grids (used to catch the overexposed sky band and the black foreground) |
| **modlens vision bridge** (`antigravity-cli` → Gemini 4 Neon) | read each frame and reported defects in words: "glowing frame detached from tower", "water has no reflection", "buildings horizontally clipping", "camera too high, no sky visible" |
| Chrome/Edge DevTools-style WebGL heuristics | `WEBGL_debug_renderer_info` to detect the GPU and auto-pick a quality tier |

## The iteration loop

```
write code → tsc --noEmit → vite build → serve → Playwright capture
        ↑                                            │
        └──────── parameter change ◄── vision report + pixel stats
```

Concrete fixes that came out of that loop:

| Symptom found by QA | Root cause | Fix |
| --- | --- | --- |
| Whole page ran at 1 fps, buttons timed out | `dpr={2}` was used as an absolute pixel ratio → 3840×2160 supersampling on a 1080p screen | `dpr = min(devicePixelRatio, tier.dpr)` |
| Sky invisible, frame mostly dark ground | hero camera at 165 m looking down ~36° | re-framed to a wide three-quarter (45/70/520 → 150/58/−60) and lowered the sun onto the skyline |
| Distant buildings dissolved into a white band | fog colour too bright + sky haze overpowering | darker linear fog colour, haze weight 0.55 → 0.28, cloud cover thinned |
| Sun clipped to white, an oval at the frame corner | sun azimuth pushed it outside the frustum and into a blown highlight | azimuth re-aimed to sit above the CBD, sun disc kept HDR and bloom-driven |
| Twin-tower crowns were giant white slabs | crown made of whole glow planes | replaced with 4 thin frame bars |
| "Beams sticking sideways out of buildings" | canopy/sign placement used `(sin θ, cos θ)` as the sideways axis, but three's `rotationY(θ)` maps local +x to `(cos θ, −sin θ)` | `atan2(sin, cos)` yaw + axis-aware scaling; overlaps were fixed in the placement code, not patched per mesh |
| Water read as "flat matte ribbon" | analytic reflection only | added half-res **planar reflection** + stronger Fresnel + a proper glitter path |
| Facades read as "confetti on boxes" | 12 × 30 window atlas stretched across 150 m towers | atlases re-authored at 24 × 56 bays/floors with thinner frames |
| Auto-tier wrong on weak GPUs | only user-agent based | GPU-string heuristic (software → Low, iGPU → Medium, dGPU → High) |
| 404 icon + shader warning spam in console | missing favicon, derivative warning from a branch | inline SVG favicon, loop-free shader branch |

## Numbers at the end of the session

`tsc --noEmit` clean · `vite build` clean · 0 console errors, 0 three.js warnings ·
263–269 draw calls · 843k–849k triangles · High 27–49 fps / Medium 52–60 fps on an AMD integrated GPU ·
~2.6 m² of idling canvas… more usefully: **~4 500 lines** of TypeScript across 35 files, 0 external assets.

## Reproducing the screenshots

```bash
npm run build && npm run preview          # terminal 1
python scripts/verify.py                  # terminal 2 (needs playwright + Edge)
python tools/build_screens.py             # curate into docs/screens/
```
