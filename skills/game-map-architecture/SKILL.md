---
name: game-map-architecture
description: Build a game world before gameplay systems — choose one coherent asset kit, define map grammar and placement rules, assemble the scene, and pass a character-free walkthrough before adding characters, collision gameplay, or quests.
---

# Game Map Architecture

## When this applies

- Apply this before building or remaking any game world with a place the player moves through: top-down exploration, isometric RPG, 3D scene, city builder, strategy map.
- Scope criterion (from the Mote case study, 2026-12-27): if the player is inside the world (exploration, action, RPG), the world comes first and this skill applies. If the player watches from above (god simulation, idle, strategy), the simulation comes first and the world is a projection of sim state — see `framework/world-simulation-design.md` instead.
- This skill owns the world itself — asset kit, map structure, placement, harmony. Pair with `game-design` for rules, `game-art-2d`/`game-art-3d` for rendering quality, `game-controls-camera` for movement feel.
- Source material: `framework/asset-libraries.md` (free asset libraries and licenses) and `framework/retrospective.md` (why this order) in the game-dev-lab repo.

## The paradigm: world before systems

- A shipped game's scene exists before any character enters it. Every object is designed to hold up from every angle the camera can reach, and the map is assembled by placing designed objects, not by drawing or generating geometry in place.
- Harmony comes from constraint: one asset kit means shared scale, palette, texture style, and lighting assumptions, so objects agree with each other and with the player's expectations of the real world. Fantasy or alternate-history elements layer on top of that base; they do not replace it.
- Ugly is a bigger problem than weak gameplay, except in puzzle games. The player judges whether the world is worth staying in before any system gets a chance.
- Therefore the build order is fixed: world specification → asset kit → map architecture → character-free walkthrough → characters and systems. Do not start with mechanics and dress the scene afterwards.

## Step 1: Write the world specification

- Fix these before choosing assets, in a short document per world:
  - Scale: one unit = how many metres; character height; door height; tile size if grid-based.
  - Camera: angle, distance, field of view, and which angles the player can actually reach. Assets only need to hold up inside that envelope.
  - Palette and light: dominant colours, time of day, sun direction, fog colour, saturation ceiling. One lighting setup per world.
  - Vocabulary: the object categories the world is made of (terrain, buildings, vegetation, props, landmarks, clutter) and what each category is allowed to look like.
- Reference products are the benchmark, not decoration: pick two or three well-reviewed games or films with similar elements, screenshot them, and name the specific qualities being matched (detail density, light layering, material variation, composition).

## Step 2: Choose one primary asset kit

- One world, one primary kit. Mixing kits is the main source of disharmony: different proportions, palettes, and texture styles fight each other even when each piece is good alone.
- Prefer complete CC0 kits over beautiful singletons: Kenney, Quaternius, and KayKit for stylized 3D; Poly Haven and ambientCG for PBR surfaces and HDRI light; Poly Pizza (CC0 filter) for single missing props. See the inventory for licenses and per-world recommendations.
- Check the kit actually covers the vocabulary from Step 1 before committing. A kit missing a category (for example no East Asian architecture) means that category is custom-built to match the kit, budgeted explicitly — not improvised later.
- Register every downloaded asset in the manifest (name, source URL, license, author, date, path, use). CC0 included. No SA/GPL/NC assets; CC-BY only with attribution recorded.
- Style-align supplements: recolour, rescale, and re-light single props to the kit's palette and scale before placing them. A prop that cannot be aligned does not go in.

## Step 3: Define the map grammar

- Decide the spatial structure before placing anything:
  - Grid or free placement; tile size or module size; how roads, paths, and water connect.
  - Zones: where the player enters, where landmarks sit, how sight lines guide movement. The goal should be guessable from the layout.
  - Density rules: how much clutter per area, vegetation spacing, prop repetition limits. Professional scenes are denser than intuition suggests, but density is distributed, not uniform — foreground, midground, background layers.
  - Collision and walkability are part of the grammar, designed with the visuals: buildings and roads block, streets and plazas and bridges carry movement. Never approximate collision after the art is placed.
- Each placeable object carries metadata from birth: category, footprint, collision shape, lifecycle (consumable disappears when taken; permanent scenery stays), and interaction type if any. Systems later read this metadata; they do not redefine it.

## Step 4: Assemble, then walk it without a character

- Build the scene by placement only. If an area looks wrong, the fix is a different object, a different arrangement, or a missing category in the kit — not procedural geometry patched in.
- Walkthrough gate: move a free or first-person camera through the scene at player eye height and at the gameplay camera angle. Check every reachable angle: silhouettes, texture stretching, floating objects, empty foregrounds, light direction consistency, scale against doors and paths.
- Screenshot the walkthrough and compare against the Step 1 references side by side. Name the remaining gaps concretely (detail density, light layers, material variation, composition) before proceeding.
- The world passes when it looks like a place with nobody in it. Only then add characters.

## Step 5: Layer systems onto the finished world

- Characters, animation, dialogue, quests, economy, and combat attach to the world's metadata. If a system needs the world changed, change the map grammar and re-walk it; do not bend the scene per-system.
- Keep the walkthrough repeatable: after any significant world change, re-run Step 4 before judging gameplay changes, so visual regressions are caught separately from system bugs.

## Refactor this skill

- This skill is a provisional paradigm. When using it produces friction — a step that does not fit a genre, a missing dependency (asset pipeline, lighting design, level streaming), a boundary that overlaps another skill — record the friction in `framework/retrospective.md` and then split, merge, or extend the skill.
- Splitting is expected: map grammar, asset-kit curation, and scene lighting may each become their own skill as they grow, recombining bottom-up into a more extensible structure. Keep the global view in the framework docs and the local optimum in the skill; when they conflict, record the conflict first, then decide which side changes.
