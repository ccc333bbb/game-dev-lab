---
name: game-design
description: Design a small browser game before building it — core loop, goals, difficulty, rewards, failure states, object lifecycle, dialogue and counting rules, captured in a GDD one-pager.
---

# Game Design

## When this applies

- Apply this before building or expanding any small browser game, whatever the genre: top-down exploration, tower defense, 3D action, or a new type.

- Write the GDD one-pager first and build to it; when play feedback changes a rule, update the one-pager in the same pass so design intent and build never drift apart.

- Pair this with `browser_mini_game_playtest_qa` for verification and `game-art-2d` for visuals; this skill owns rules and player experience, not rendering or test procedure.

## Define the core loop in one sentence

- State the repeatable action the player does moment to moment, what it earns, and what it unlocks, in one sentence before listing features. Examples from our games: explore the island and recover lanterns to light the shrine (金毛小島); recover five bronze tokens across Chang'an and relight the star map (長安星圖); place towers to stop waves reaching the lunch stall (曼谷午餐保衛戰); fight golems and recover gears to restart the steam heart (齒輪與咒文).

- Cut any feature that does not serve that loop in a small game; scope is the main quality lever when one agent builds everything.

- Design the full cycle up front: start screen or opening goal, play, win or lose state, and replay. A game without a reachable ending and a restart path is a demo, not a game.

## Set goals the player can always read

- Give one primary goal visible from the first screen, stated in the HUD or opening text, with progress the player can check at any time (for example 3/5 lanterns).

- Layer optional goals under the primary one: bonus collectibles, a timer with a best record, a second map. Optional goals reward exploration without blocking completion.

- Place the goal location so the route to it teaches the map: a shrine at the island's centre, an armillary sphere at the north end of the avenue, a dragon bridge across the town. The player should be able to guess the direction before being told.

- Make every required objective reachable without optional content, and check reachability in data and in the preview image, not only by generous interaction radius.

## Tune difficulty as a curve, not a wall

- Start forgiving: the first collectible, wave or enemy teaches the verb (move, place, swing) with no punishment for learning it.

- Raise pressure by distance, count, speed or enemy mix, one variable at a time, so the player can tell what got harder. Tower defense waves add enemy types before they add raw numbers; exploration maps spread later collectibles further from the start and behind light obstacles.

- Keep failure cheap in a small game: respawn at a gate or checkpoint with progress kept, rather than restarting the whole run, unless the genre is built on runs.

- Playtest the curve with real input before calling it balanced; simulated completion proves reachability, not difficulty feel.

## Reward every verb, immediately

- Every pickup, kill, placement and discovery gives instant feedback: visual change, sound, counter increment and a short message that matches the state change exactly.

- Use two reward tiers: required items that advance the goal, and bonus items that only add score or a victory-screen tally (mangoes, coconuts, 胡餅). Bonus items must never be required to finish, and the victory screen reports both tiers separately.

- End with a payoff proportional to the effort: fireworks, a lit star map, a dragon breathing fire, a time-and-tally card. Let the payoff play for a few seconds before the victory card covers it.

- A timer and best record stored in the browser turn a finished game into a replayable one and give two players something to compare; add them when the loop is short.

## Define failure states before they happen

- List every way the player can fail or get stuck: health reaching zero, enemies reaching the base, falling out of the world, a required item becoming unreachable, dialogue or UI trapping input.

- For each one, define what the player loses, where they resume, and what progress survives. Write it in the GDD; do not improvise it in code.

- Prefer soft failure in exploration games (no death, only time) and clear failure in defense or action games (lives or health shown in the HUD, defeat screen with restart).

- Never let a bug look like a rule: if a counter does not move, an item does not disappear, or a character walks by itself after a window switch, that is a defect to fix, not difficulty.

## Classify every object by lifecycle

- Tag every interactable at design time as consumable or permanent, and record the tag in the object list in the GDD.

- Consumable objects disappear when used: collectibles, pickups, and a treasure chest once looted — the chest itself goes, it does not stay as an empty interactable or keep blocking the path. The drawing, glow and collision of a consumed object all turn off together, driven by the same `got` flag.

- Permanent scenery stays after interaction: cabinets, tables, chairs, wells, lanterns, trees, stalls, NPCs, the goal structure. Permanent objects can be re-examined or re-talked to, and keep their collision.

- Audit the whole object list against this rule before delivery; the player reads a leftover empty chest as unfinished, and a vanished well as broken.

## Write dialogue as a state machine

- One press (E key or the on-screen interact button) starts dialogue, each further press advances one line, and the press after the last line closes it. Dialogue can be replayed by talking again.

- Pause player movement while dialogue is open, and clear held keys and joystick state when it closes so the character does not lurch.

- A tap or click on the map never triggers interaction by itself; interaction needs the explicit key or button, so touch players exploring the screen do not open dialogue or chests by accident. The joystick area and the interact button are separate targets.

- Give NPCs a job: each one teaches a rule, points to an objective, or carries story. Three lines is enough for a small game; clues must match where things actually are.

## Keep counting to one source of truth

- List every collectible and reward in the GDD, including ones inside chests, dialogue or bonus spots, and derive every displayed total from that list. Never type a total separately in the HUD, a message and the victory screen.

- One counter per tier, read by HUD, pickup message and victory screen alike. A chest item increments the same counter as a loose item; if the chest mango does not count, the player thinks they miscounted.

- Read every in-game message against the state change it claims before shipping; a message saying an item was gained while the counter stays still reads as a lost item.

## GDD one-pager template

```markdown
# <Game title> — GDD

- Genre / viewpoint:
- Core loop (one sentence):
- Primary goal:
- Optional goals:
- Player verbs (move / interact / attack / place):
- Difficulty curve:
- Failure states (lose what, resume where, progress kept):
- Rewards (required tier / bonus tier / ending payoff):
- Object list (name — consumable or permanent — location — counts toward):
- NPCs (name — job — lines):
- Controls (keyboard / touch):
- Win screen shows:
- Out of scope:
```

- Keep it to one page; if it does not fit, the game is too big for one build pass and should be split into a first version plus expansions.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
