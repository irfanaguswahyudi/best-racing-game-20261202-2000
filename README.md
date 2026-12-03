# EMBERLINE GP — 6 Cars, 8 Tracks, 3 Race Modes

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/irfanaguswahyudi/best-racing-game-20261202-2000/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/irfanaguswahyudi/best-racing-game-20261202-2000/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

An original top-down arcade circuit racer: 12 cars on the grid, 6 selectable
cars with different handling, 8 hand-built tracks, and 3 modes — Quick Race,
8-round Championship, and Time Trial with a ghost. Runs offline in desktop
Chrome from static files — no network requests, no build step, no libraries.

What makes it a racing game and not just a driving demo:

- **Corners reward braking early.** Every track is compiled into a
  curvature speed envelope with backward braking propagation, so the
  braking point is real physics, not a suggestion. Brake late and you
  sail wide onto the grass; brake early and you own the exit.
- **Cars and tracks play differently.** Six cars trade top speed, launch,
  grip and drift (a loose KOBRA R slides, a grippy NIMBUS E corners flat),
  and eight tracks span a dusk hero circuit, a night street circuit, a
  mountain switchback, a snow pass at 0.88 grip and a desert triangle.
- **A field that stays close.** Eleven AI rivals share your physics and
  your grip model, brake on the same envelope, make seeded mistakes, and
  get a bounded rubber-band (deadband ±1.5 s, capped +7%/−3%) that fades
  out on the final lap — so the pack fights for a whole race.
- **Drift is a skill, not a button.** The slide model rotates the heading
  under an inertial velocity vector: handbrake at speed and the tail
  steps out, tyre smoke and skid marks follow, and the drift score pays
  for sideways speed at pace.
- **Nitro, slipstream, pads.** Cyan pads bank nitro charges (Space to
  burn), the racing line is drawn, and the minimap, live standings,
  sectors and event log keep the whole race readable at a glance.

## Play

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Open http://localhost:8080, pick a mode, a car and a track, and race.
**WASD / Arrows** drive, **Space** nitro, **Shift** handbrake/drift,
**R** reset to track, **P** pause, **M** mute, **Esc** menu.

## Modes

- **Quick Race** — 3 laps, 12 cars, one track. Start P12, fight up.
- **Championship** — all 8 tracks in order, 25–18–15–12–10–8–6–4–2–1
  points, standings persist between rounds.
- **Time Trial** — solo against your own ghost; best lap and sectors
  saved per track.

## Files

- `game/index.html` — the game shell (canvas 1280×720, no external refs)
- `game/src/config.js` — tuning numbers, car roster, points table
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/tracks.js` — 8 track definitions + circuit geometry compiler
  (`buildCircuitGeometry`: resampling, curvature, speed envelope, gates)
- `game/src/physics.js` — vehicle physics (`stepVehiclePhysics`), car
  collisions, road constraint
- `game/src/ai.js` — AI driving: braking envelope, traffic, driver
  traits, bounded rubber-band pace correction
- `game/src/race.js` — race state machine (`advanceRace`): countdown,
  checkpoint gates, laps, positions, finish
- `game/src/session.js` — modes, championship, persistence, ghosts
- `game/src/render.js` — canvas renderer: track, cars, minimap
- `game/src/ui.js` — HUD rails, menus, results screens
- `game/src/effects.js` — particles, skid marks, screen shake
- `game/src/audio.js` — procedural WebAudio (engine, drift, impacts)
- `game/src/input.js` — keyboard + mouse input
- `game/src/shots.js` — deterministic screenshot staging
- `game/src/main.js` — boot, fixed-step loop, screens, shot mode
- `main.ts` — entrypoint: copies game/ + screenshots/ to /output and
  writes dossier.json via vendor/makefun-game.ts
- `screenshots/` — 4 real renders of the game's own code (see shots.json)
- `TEST_RESULTS.md` — real test output (sim + browser + gate caps)

## Test

```sh
node sim-test.mjs        # headless full-race sim, all 8 tracks (Node, no DOM)
node agg-test.mjs        # same race across 3 seeds per track
```

See TEST_RESULTS.md for the outputs.
