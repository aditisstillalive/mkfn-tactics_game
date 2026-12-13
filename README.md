# Tidebreak: a turn-based tactics game

[![bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/aditisstillalive/mkfn-tactics_game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/aditisstillalive/mkfn-tactics_game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

An entry for the make.fun bounty "Make the best turn-based tactics game".

![A Harpooner's move and strike previewed: path, hit chance, kill, every modifier](screenshots/1-cover.jpg)

The Lanternwake keep the lamps of a drowned coast lit. The Brineborn climb out of the tide to put them out.
Lead four Lanternwake through a three-battle campaign on a 14×10 grid: Saltmarsh Ford, Lantern Steps and the
Drowned Causeway, where the Reeve of the Deep waits.

- **Turn order:** every unit acts once a round, fastest first. The strip at the top shows who acts next and where the next round starts.
- **Preview before you commit:** hover a red-ringed foe and the forecast shows the path, the hit chance as base accuracy plus every named modifier, the damage, the HP left and the counterattack. Click once to lock, again to strike.
- **Terrain changes the plan:** reeds give cover (−20% to be hit), high ground gives +15% and +1 range, shallows slow and expose, rock blocks line of sight, and tideflats flood to shallows when the tide rises on a set round.
- **Abilities combine:** the Warden shoves and the Harpooner drags foes into deep water, where they are swept away. The Tidecaller's Brine Mark sets up the next hit (+25%, +2). The Runner strikes and slips away. Two units on either side of a foe catch it in a pincer (+20%, +1).
- **A miss says why:** "MISS · Reeds cover −20%", with the roll in the combat log.

## Play

Serve `game/` with any static server (`node serve.ts`, then open http://localhost:8080). Everything is drawn in
code and the sounds are synthesised, so it makes no network request.

Mouse: click a blue tile to move, click a red-ringed foe to preview, click again to commit. Keys: arrows move
the cursor, Enter selects, 1 attack, 2 skill, 3 wait, Z undo the move, Tab next foe, T shows enemy threat.
`?seed=N` fixes the dice and `?map=0|1|2` picks the battle.

## Source

`game/src/`: `terrain.js`, `units.js`, `maps.js` (data); `grid.js`, `combat.js`, `skills.js`, `turns.js`,
`battle.js`, `ai.js` (rules, pure and testable in Node); `controller.js`, `input.js` (play); `render*.js`,
`fx.js`, `audio.js`, `layout.js` (presentation); `shots.js` (the screenshot scenes, staged from real seeded
battles via `?shot=cover|combo|miss|victory`). `main.ts` hands the game in with the kit's dossier builder.

MIT licensed.
