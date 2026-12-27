---
name: game-art-3d
description: Make a 3D browser game look like a real game — one coherent asset kit or generation pipeline, Three.js PBR rendering with environment light, shadows, fog and post-processing, composed scene, and screenshot verification against reference products.
---

# Game Art 3D

## When this applies

- Apply when building or remaking any 3D game scene: exploration, action, strategy map, diorama.
- Pair with `game-map-architecture` (world structure and placement), `game-controls-camera` (movement feel), `game-design` (rules). This skill owns how the 3D world looks.
- Evidence base: our C++ renderer experiments (procedural geometry stays ugly; real models + PBR + shadows transform it), Meng To's Fallout-style game (Tripo3D models + Three.js in browser), Mote (deliberately plain low-poly, simulation-led).

## The stack

- **Engine: Three.js in the browser.** It is enough for a good-looking game; do not hand-roll rendering for production. Reserve custom renderers for learning experiments.
- **Assets: one coherent source per world.** Either a complete free kit (Kenney, Quaternius, KayKit — CC0, see `framework/asset-libraries.md`) or a generation factory (Tripo3D, Meshy, Rodin — paid, style controlled by prompt and reference images). Mixing sources is the main source of disharmony; align any supplement by recolour, rescale, re-light before placing.
- **Register every asset** in `framework/assets-manifest.csv` with source, license, date. CC0 included.

## Rendering configuration (fixed baseline)

Set these up once per project; do not rediscover per scene:

- Renderer: antialias, ACES filmic tone mapping, exposure ~1.0–1.2, output colour space sRGB, shadows PCFSoft.
- Environment light: an HDRI (Poly Haven, CC0) via PMREM as `scene.environment` for PBR reflections; or a hemisphere light as cheap fallback. Flat ambient-only lighting is what made our first 3D game look perfunctory.
- Key light: one directional sun with shadow camera fitted to the play area (tight bounds = sharper shadows), shadow map 2048.
- Fog matched to sky colour for depth; background gradient or sky dome, never flat black unless night scene.
- Post-processing when the scene earns it: bloom for emissive/glow, vignette, FXAA/SMAA if MSAA is off. Add after the scene reads well without it.
- Materials: MeshStandardMaterial (or Physical for crystal/glass). Generated/kit models bring their own PBR maps; procedural placeholder geometry must not ship as final art.

## Scene composition

- Build by placement from the kit (see game-map-architecture): terrain tiles, buildings, vegetation, props, landmarks. Density distributed in foreground/midground/background layers; professional scenes are denser than intuition.
- One palette and one lighting setup per world. Time of day is an art decision: golden hour flatters almost everything; noon flattens.
- Silhouette first: check the scene in flat grey — if shapes do not read, no material will save it.
- Scale consistency: doors, characters, trees, buildings in one proportion system from the kit; never eyeball per-object scale.

## Verification

- Screenshot the scene from the gameplay camera and at least two other angles; compare side by side with the reference products chosen in the world spec. Name remaining gaps concretely: detail density, light layers, material variation, composition.
- Walkthrough gate from game-map-architecture applies: the world must look like a place with nobody in it before characters and systems.
- Performance: instancing for repeated props/vegetation, texture sizes sane for mobile, draw calls counted. Logic tests do not prove frame rate; measure on device.

## Refactor this skill

- Provisional paradigm. Friction found in use (kit gaps, generation style drift, mobile performance) goes to `framework/retrospective.md`, then split or extend: asset generation prompting, lighting design, and post-processing may each become their own skill.
