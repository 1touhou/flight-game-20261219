[![Bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![Rank](https://make.fun/badge/best-flight-game-20261219-1200/1touhou/flight-game-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard)
[![Reward](https://make.fun/badge/best-flight-game-20261219-1200/1touhou/flight-game-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard)

# Amber Skylark — Courier of the Vale

A complete little flight game in plain Canvas 2D: you fly the Amber Skylark,
a hand-drawn courier plane, over a patchwork valley of fields, a winding
river, a lake and coast, pine hills, the town of Millbrook and snow-capped
peaks — with a lit instrument panel, compass, speed/altitude tapes and a
chart of the vale on the HUD.

## Sorties

1. **Ring Courier** — thread 8 glowing courier rings at dawn, then land on runway 36.
2. **Cargo Drops** — drop supply crates by parachute into three lit zones; low, slow and accurate scores best.
3. **Dusk Landing** — a crosswind final approach at dusk: gear, flaps, and a touchdown in the lit zone.
4. **Free Flight** — take off from runway 36 and wander; land whenever you like.

Every sortie is a set of decisions: throttle against speed, bank against
stall, fuel burn against the route home, and a hull that remembers heavy
arrivals, gear-up landings and mountainsides.

## How to play

| Key | Action |
|---|---|
| W / ↑ | climb |
| S / ↓ | descend |
| A D / ← → | bank & turn |
| SHIFT / CTRL (or mouse wheel) | throttle up / down |
| hold mouse | steer toward the pointer |
| SPACE | drop a cargo crate |
| G | landing gear |
| F | flaps (0 → 1 → 2) |
| C | chase / cockpit camera |
| P | pause |
| R | restart the sortie |
| M | mute |
| 1–4 / click | pick a sortie on the title screen |

Watch the stall warning: slow down in a steep bank and the nose drops
itself. Land gently, aligned, gear down — sink rate, touchdown zone, fuel
and hull all feed the score. Engine and wind sound are synthesized with
WebAudio (no audio files) and start on your first key press or click.

## How to run

No build step, no network, no libraries. Serve the `game/` folder with any
static server and open it in a desktop browser, for example:

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

`main.ts` at the repository root is the make.fun entry program: it copies
`game/` and `screenshots/` to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes
`dossier.json` with the vendored library in `vendor/makefun-game.ts`.

## Source layout

- `game/js/config.js` — constants, skies, mission data, control list
- `game/js/terrain.js` — the seeded Vale: fields, river, lake, town, peaks
- `game/js/camera.js` — chase/cockpit camera and perspective projection
- `game/js/aircraft.js` — flight model (throttle, stall, fuel, damage) and the drawn Skylark
- `game/js/missions.js` — objectives, crate physics, scoring
- `game/js/render.js` — sky, terrain tiles, runway, rings, objects
- `game/js/hud.js` — instrument panel, tapes, compass, minimap, warnings
- `game/js/input.js`, `game/js/audio.js` — keyboard/mouse and synthesized sound
- `game/js/main.js` — state machine, screens, main loop
