---
name: game-art-2d
description: Build 2D and HD-2D browser game visuals to a real art standard — painted scenes, sprite characters, dynamic lighting, bloom, tilt-shift depth of field, map-and-collision co-design, and preview-first visual QA.
---

# Game Art 2D (HD-2D Standard)

## When this applies

- Apply this when building or rebuilding the visuals of a 2D or 2.5D browser game: top-down exploration, HD-2D scenes, sprite characters on painted maps.

- Apply it before generating any asset, so map, collision, lighting and preview are planned together rather than patched after.

- Pair this with `game-design` for rules and `browser_mini_game_playtest_qa` for verification; this skill owns how the game looks and how the picture matches the playable space.

## The standard: HD-2D, not colour blocks

- The reference look is Square Enix HD-2D (Octopath Traveler, Triangle Strategy, Dragon Quest III HD-2D): 2D pixel or sprite characters standing in a detailed, fully realised environment, lit as one miniature set.

- Visual quality is asset pipeline × lighting × post-processing, not code volume. A scene drawn from programmatic colour blocks with no art assets and no light layers reads as perfunctory next to that standard, however correct the gameplay is — that is exactly how the first 長安星圖 build failed review.

- The recipe, all layers together: painted or modelled environment with real material detail; sprite characters that belong to the same palette; dynamic light that touches characters and environment alike and casts shadows; bloom on light sources; depth of field or tilt-shift blur on foreground and background; fog or colour grading for atmosphere; vignette to close the frame.

- We cannot match a full engine's real-time 3D lighting in a single HTML file, and should say so; the reachable target is the same atmosphere — warm light pools against cool night, layered depth, one sharp band of focus — built from generated art plus canvas lighting effects.

## Generate assets as one set, not one by one

- Generate the map painting first, in the exact viewpoint the game uses (top-down or oblique), with streets, plazas, bridge and goal structure placed where gameplay needs them. The painting is the level; design its layout before prompting, not after.

- Generate characters as sprite sheets with directional walk frames, and props (NPCs, chests open and closed, lanterns, trees, stalls, goal structure) in the same style and palette, then key out backgrounds and slice them into individual sprites. The Agent Sprite Forge pipeline used for 金毛小島 is the working example: generated art as host image, prop-pack extraction for keying.

- Keep one palette across map, sprites and UI: pick the scene's warm and cool anchors (lantern amber against night blue, festival red against island green) and grade every asset toward them.

- Compress for delivery early: check total file size against the channel limit while assets can still be resized, since a single self-contained HTML carries every image inline. The HD-2D 長安星圖 shipped at about 888KB; know the budget before generating, not after.

## Co-design map and collision

- Design the walkable ground with the painting, not after it. Mark streets, plazas, bridge decks and shorelines as the walkable whitelist; everything outside it — rooftops, walls, city walls, water, tree canopies, stall tops — is solid. Whitelist ground beats approximating buildings with collision rectangles, whose gaps let the player walk onto roofs and make the character look pasted onto a picture.

- Give permanent scenery (lantern posts, trees, stalls, NPCs, the goal structure) its own base collision so the player walks around objects, never through them; remove collision together with the sprite when a consumable object is used up.

- Sort drawing by Y depth so the character passes in front of and behind props and building fronts correctly; depth sorting gives the 2.5D feel, the whitelist keeps it honest.

- Place every objective visually on walkable ground: a token in front of a building door or a lantern at the water's edge reads as unreachable even when its coordinates are reachable. Move the art or the object, not the player's trust.

- Verify with a reachability search over the whitelist plus prop collision, and a reverse check that rooftops, walls and water really are solid, before calling the map done.

## Light the scene in layers

- Lay a cool ambient grade over the whole scene first, then add warm light pools (additive glow) at lanterns, windows, collectibles, the player and the goal, so light sources bloom against the darker ground.

- Breathe the glows slightly and let collectibles float and shine; motion in the light layer signals what is interactive without UI arrows.

- Add tilt-shift depth: blur bands at the top and bottom of the frame, a vignette, and foreground silhouettes where the painting allows, so the sharp band sits where the player is.

- Ground every character and prop with a contact shadow; a sprite without one floats over the painting no matter how good the art is.

- Spend the ending payoff in light: fireworks, the goal's glow widening, night falling as lanterns are recovered. Lighting change is the cheapest spectacle in a 2D game.

- Watch mobile performance of blur and backdrop effects; if a phone cannot hold frame rate, reduce blur radius or bake the bands into the painting rather than dropping the depth entirely.

## Preview first, then build

- Produce a preview image of the scene — composite of map, sprites, lighting and HUD — and show it before finalising the build, so style, palette and objective placement can be judged in one look.

- Check the preview against the reference standard honestly: does it read as a miniature set with layered depth, or as flat shapes on a background? If the latter, the fix is assets and lighting, not more code.

- Check every objective, NPC and chest in the preview for visual overlap and grounding; a token hidden behind a lantern post was caught this way and moved before shipping.

- Regenerate the preview after visual fixes and send the newest build once, rather than successive partial versions.

## Pixel VFX and scene discipline (from VfxSmith, 2026-12-31)

Source case: `framework/cases/vfxsmith.md` in game-dev-lab. These rules are tool-independent; apply them whether or not VfxSmith itself is used.

- **Parts-first**: a move or scene is a set of named parts (arc, sparks, cracks, afterimage, shock ring), each a pure function of time, palette and parameters, independently toggleable, recolourable and reusable in another move. Write the part list before drawing; verify by toggling parts off one at a time. All parts off must render zero pixels.
- **Trajectory-first**: define the weapon-tip / effect-head path first; derive character displacement, facing, blade angle and hit-stop timing from that path (IK), never animate the character and paste the slash on afterwards. One driving source per alignment pair (slash/hand, voice/mouth, shadow/feet) — the other side is derived, not hand-tuned.
- **Export semantics, not just images**: a move ships as sprite sheet + per-frame timing + socket coordinates (hand, weapon grip, weapon tip) + hit-stop/shake moments, with a versioned schema. The host triggers damage from the same timeline that draws the effect.
- **No dither fade**: pixel effects never dissolve by lowering alpha into a Bayer checkerboard. Dissolve physically — sparks flake off, the trail tail chases the head and shrinks, cracks cool, darken and narrow. Any fade needs a material reason: decide what the thing becomes before touching opacity.
- **Anti-sticker checklist**: anticipation pose, blade angle tangent to trajectory, mid-air facing flip, hit-stop freeze frame, socket data for the judgement frame. Missing any one reads as a sticker pasted on the character.
- **Short palette**: one move, one 4-colour palette (main, highlight, shadow, accent), flat hex, no gradient mush. Element variants share structure and swap values only; keep 2D and 3D element colours registered to the same values.
- **Apex and rhythm**: every move has at least one screenshot-worthy apex frame and one hit-stop frame; inspect those two frames alone at acceptance. Constant-speed playback has no memorable beat.
- **Static/dynamic split**: scenes ship as a static base (terrain, buildings) plus individually looping dynamic parts (waterwheel, water, lanterns, trees), each toggleable, with a walkmask produced in the same batch — never guessed from the picture. Accompanying elements get their own part status and acceptance, at the subject's standard; cut layers must leave no holes (hole_ratio == 0).
- **Derive, don't redraw**: later moves import the flagship move's drawing functions and vary trajectory, palette and rhythm parameters. Style consistency comes from shared code, not discipline. Ask "can this be a parameter variant of an existing part?" before creating anything new.
- **Quality gates are executable**: every art rule above should have a check that runs — palette colour count, all-off zero pixels, socket-frame completeness, apex/hit-stop frame presence, IK reach shortfall within tolerance. A rule in a document gets forgotten; a rule in a check gets executed.

## Visual QA checklist

- Style: map, sprites, props and UI share one palette and one rendering style; nothing looks imported from another game.
- Depth: Y-sorting correct in front of and behind props; foreground and background blur present; vignette closes the frame.
- Light: light pools on sources, characters lit by the scene, contact shadows under everything that stands.
- Ground truth: player can only stand on streets, plazas and bridges; no walking on roofs, walls or water; no passing through permanent props.
- Object lifecycle: consumed items and looted chests gone with their glow and collision; permanent scenery intact.
- Readability: objectives visible and glowing, NPCs distinguishable, HUD legible over the busiest part of the scene.
- Performance and size: smooth on a phone, file size inside the delivery limit, loading state shown if assets take time.

- Report visual verification for what it is: a preview composite and logic checks are not a playtest. Name the gap and ask for concrete sticking points — tight plaza edges, collision feel, blur performance on the player's phone.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
