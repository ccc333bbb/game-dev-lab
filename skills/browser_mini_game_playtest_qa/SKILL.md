# Browser Mini-Game Playtest QA

## When this applies

- Apply this check when building or expanding a small browser game, whether it ships as a single HTML file, a Space or a chat attachment.

- Apply it again after fixing feedback on a shared version, before sending the fixed version on.

## Check counts and messages agree

- List every collectible and reward the game mentions, including ones inside containers, dialogue or bonus spots, and confirm each one increments the same counter the HUD, pickup message and win screen read.

- Set the displayed total from that same list rather than typing it separately in each place, so adding a collectible cannot leave a stale total behind.

- Read every in-game message against the state change it claims, since a message that says an item was gained while the counter stays still reads to the player as a lost item.

## Check input state and visual reachability

- Clear held keyboard keys and any touch joystick state when the window loses focus or the page is hidden, so the character does not keep moving after the player switches away and back.

- Check each goal and collectible in the preview image as well as in the collision data, since a target that looks stranded in water or behind a wall creates hesitation even when its coordinates are reachable.

- Move or visually ground a target whose logical position is reachable but whose placement looks unreachable, instead of relying on a generous collection radius to rescue it.

## Play the loop, not only the checks

- Treat syntax checks, reachability searches and preview images as logic verification only, and say so when reporting what was verified.

- Play the full loop from start to the win condition with each supported input method, keyboard and touch where both ship, before calling movement, collision feel or controls verified. A simulated run verifies logic, not feel.

- Name the remaining gap plainly when only code reading, simulation or a preview was possible, and invite concrete playtest feedback on sticking points rather than presenting review comments as playtest results.

## Deliver one current version

- Check the built file size against the delivery channel limit early, while assets can still be compressed, rather than after the game is assembled.

- Confirm which version is current before asking the user to approve sending a fixed build, and withdraw an approval request for a version a newer fix has already superseded.

- Send the newest build once with the fixes it contains, instead of sending successive partial fixes that leave the recipient unsure which file to open.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.

## Alternatives for better results

- Ask a second reader to review the build script and preview before sharing, since count and input state bugs are easier to spot in code than in a short play session.
