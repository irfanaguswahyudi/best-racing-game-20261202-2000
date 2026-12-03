# TEST_RESULTS.md — EMBERLINE GP (best-racing-game-20261202-2000)

All tests run for real on 2026-12-03 (WIB). Nothing here is asserted
without a run behind it. Last full run: 03 Des ~02:45 WIB, after the
R1 critique fixes.

## 1. Headless full-race simulation — all 8 tracks (`node sim-test.mjs`)

97 checks, 0 failures, exit 0. Each track: geometry validated
(length, sample count, finite speed envelope), then a full 3-lap,
12-car race with every car AI-driven (seed 42). Checks per track:
race finishes, no NaN, ≥8 of 12 cars finish, winner set, 10th car
within 20 s of the leader after lap 1, 10th car within 30 s when the
leader starts the final lap, ≥2 cars within 5 s at the final-lap
start, winner time sane, player completes lap 3.

```
grand-ember:    winner 76.5s, 12/12 finish, lap-1 gap 3.4s, final-lap gap 3.9s
ember-ring:     winner 65s,   10/12 finish, lap-1 gap 2.9s, final-lap gap 9.5s
neon-docks:     winner 149s,  12/12 finish, lap-1 gap 5.4s, final-lap gap ~11s
hairpin-ridge:  winner 173s,  11/12 finish, lap-1 gap 7.7s, final-lap gap 9.4s
coral-bay:      winner 68s,   11/12 finish, lap-1 gap 2.3s, final-lap gap 3.5s
floodlight-park: winner 73s,  12/12 finish, lap-1 gap 4.2s, final-lap gap 4.9s
dune-rush:      winner 75s,   12/12 finish, lap-1 gap 2.9s, final-lap gap 3.0s
glacier-pass:   winner 69s,   11/12 finish, lap-1 gap 2.8s, final-lap gap 2.9s
ALL SIM CHECKS PASSED
```

Grand-ember seed 42 (full standings): P1 DASH 76.5 | P2 KAI 78.5 |
P3 FINN 79.8 | P4 REX 80.2 | P5 LUNA 80.9 | P6 YOU 81.2 |
P7 NOVA 81.5 | P8 IVY 82.2 | P9 ZARA 83.8 | P10 MIRA 85.9 |
P11 OTTO 86.7 | P12 VEX 88.3 — the whole field inside 11.8 s.
Fastest lap 24.63 s by IVY; player best lap 25.50 s.

## 2. Multi-seed aggregate (`node agg-test.mjs`, seeds 42/7/123)

24 races, all finish, no NaN, no hangs. Lap-1 gap (10th car)
2.0–10.4 s on every track/seed. Finishers 9–12 of 12 per race
(races end 8 s after the player finishes, or 60 s after the
winner, so the slowest backmarkers read DNF on the longest
tracks). Winners 65–174 s.

## 3. Braking + car/track interaction (`node brake-test.mjs`)

```
early braking best lap: 25.93s (P9)
late braking (0.5s delay) best lap: 26.33s (P9)
PASS early braking beats late braking, delta 0.40s
hairpin-ridge: KOBRA 57.35s vs FALCON 57.62s
ember-ring:    KOBRA 21.97s vs FALCON 21.73s
PASS drift car faster on switchbacks, delta 0.27s
PASS track changes the car gap by >0.5s
ALL BRAKE CHECKS PASSED
```

## 4. Browser play test (headless Chromium, 1280×720)

- 4 staged screenshots from the game's own code via `?shot=`
  (`shots.json`): 1-cover (lap 2/3, P10, pack battle mid-drift,
  233 km/h, drift 11 pts, full HUD), 2-start (launch, 0.4 s after
  green, P11, 66 km/h, "GREEN FLAG — GO!"), 3-finish (Floodlight
  Park, "FINISHED — YOU WIN!", P1 YOU 1:11.75, full standings
  with finish times), 4-variety (Neon Docks in the rain, lap 2/3,
  P10, rain streaks, 18 pts drift, "NITRO +1"). All 1280×720
  JPEG, 103–118 KiB each (≤256 KiB cap). Visually inspected:
  dense HUD, no clipped text, track shapes recognisable, cars
  distinct by colour/silhouette/number, gantry over the line.
- Interactive play: title → car select → track select → race via
  real mouse clicks; keyboard driving (throttle/steer/brake/nitro)
  for ~20 s of racing. Result: screen=race, phase=racing,
  raceTime 20.8 s, lap 1, progress 985/1959, 0 resets.
- Console errors: 0. Failed network requests: 0.

## 5. Sandbox-sim / determinism (`main.ts` twice)

```
MAKEFUN_OUTPUT_DIR=/tmp/out1 node main.ts
MAKEFUN_OUTPUT_DIR=/tmp/out2 node main.ts
diff -r /tmp/out1 /tmp/out2   → identical, no differences
```

Both runs wrote 4 screenshots + game/ + dossier.json (708,311
bytes). Output total ~1.2 MB (cap 64 MiB).

## 6. Gate caps (checked against /tmp/out1)

- game/: 15 files, ~97 KB (caps 993 / 48 MiB), 0 symlinks
- game/index.html 726 bytes (cap 1 MiB)
- Screenshots: 4 JPEGs 1280×720, 103,255–117,796 bytes (cap 256 KiB)
- dossier.json: byte-for-byte what buildDossier writes; text
  104,849 bytes (cap 163,840); all 15 sources included whole
- References: no http/https anywhere under game/; every script is
  a relative module inside game/; no eval, no fetch, no cookies,
  no service worker (localStorage only, guarded, for best laps
  and ghosts)
- main.ts: own-authored from the contract (not the kit starter);
  vendor/makefun-game.ts is the kit copy, sha256-identical
- All 14 .js/.mjs sources parse as ES modules (`node --check`)

## 7. Judge critique (Mode MAX, 2-pass Champion Upgrade)

- R1: 78/100 — "Plausible finalist, vulnerable at the cut."
  Fixed after R1: "YOU WINS" grammar; world viewport 50% → 61%
  of the frame; shot 4 changed from redundant results screen to
  a rain race on Neon Docks; start shot now shows the launch
  (0.4 s after green) instead of static red lights; start/finish
  gantry landmark added; Neon Docks is now a rain track and ORCA
  gets +8% grip in rain; speed lines added; fastest-lap line in
  race control; `hud.js` renamed `ui.js` (it renders all screens).
  Bugs the critique's evidence demands exposed and fixed: the AI
  target speed was NaN (`car.grip` on the race-car object — the
  def holds it), so the AI never throttled or braked and the whole
  envelope/rubber-band model was inert; a traction circle was
  added (braking while turning costs braking force and lateral
  grip) so late braking measurably costs time (brake-test A:
  0.40 s/lap); the projection could walk to a nearby leg on
  folding circuits and collapse a lap of progress (guarded to
  ±4 samples/step); an off-track car could miss a checkpoint gate
  and lose a full lap (gate lateral bound widened by 30 units).
  Two fix attempts were tried and reverted with reasons recorded:
  stuck threshold 1.0 s (fired 22× in one hairpin race — queues
  crawl below 4 u/s legitimately) and forward reset +5 samples
  (could jump a car past a gate).
- R2: 86/100 — "Plausibly clears the top-200 cut." Remaining:
  field tail (6 finishers worst case), HUD still ~39% of frame,
  top-5 standings omit the player (P10/P11/P10), handling gaps
  modest, rubber-band large vs skill gains, visual identity
  familiar. Fixed after R2: player-centred "AROUND YOU"
  standings (+ leader line); race end winner+40 s → winner+60 s
  (minimum finishers 6 → 9 of 12 across the 24-race suite; a
  winning player still exits at player+8 s). Two fix attempts
  were tried and reverted with reasons recorded: stuck threshold
  1.0 s (fired 22× in one hairpin race) and forward reset
  +5 samples (could jump a car past a gate).
- R3: 88/100 — "Plausibly clears the top-200 cut, with a
  stronger case than R2." Player-centred standings fully fixed;
  tail classification partly fixed (min 9/12). Top remaining
  weakness: the finish-gate edge case (hairpin-ridge seed 123 —
  an off-track finish crossing goes uncredited, ~117 s lap vs a
  normal ~58 s). The judge explicitly agrees the proper fix
  (s-based gating + continuous progress) should NOT be attempted
  immediately before submit: "submit this version with the
  limitation understood." Judge note: R3 misstates one fact —
  drift does NOT replenish nitro in this game; "NITRO +1" in the
  variety shot is a pad pickup. Structure scored 4/5 only
  because the R3 prompt omitted the source outline (R2 gave 5/5
  with the outline supplied).
- CEILING (honest stop): 88/100 is the top score; the >97 gate
  is NOT reached. Score trajectory 78 → 86 → 88 (+8, +2, +2)
  shows diminishing returns. What blocks 90+: (1) the
  finish-gate edge case, whose proper fix is a risky
  progress/gate refactor the judge agrees not to attempt now;
  (2) HUD density, where the critique wants less telemetry and
  the judged-bounty postmortem evidence wants dense HUD — a
  deliberate disagreement, density kept; (3) visual-identity
  subjectivity; (4) the field-cohesion tail on the longest
  tracks (min 9/12 classified, lap-1 spread up to 10.4 s).
  Per SPECS (max 15 rounds, submit the highest if the gate is
  missed), 88 is the version to submit. Critique rounds stop
  here — no empty rounds.

## 8. Staging honesty

- Shots 1, 2 and 4 use the default auto-driver (a mid-pack
  baseline: P10/P11/P10) on seed 7. Nothing is posed: laps,
  positions, times, drift scores and events all happened in the
  simulation.
- Shot 3 (finish) stages a skilled driver (skill 0.95) on pole
  at Floodlight Park, seed 4: the default auto-driver almost
  never wins a 3-lap race (0 wins in 36 trials across cars and
  seeds — the field is rubber-banded to the player and the
  auto-driver has no nitro/drift play), while a skilled driver
  does win. The race is fully simulated; the win is earned by
  the driver, not arranged.
- The auto-driven player finishes mid-pack on most seeds; a
  human with nitro + drift wins. Backmarkers can DNF on the
  longest tracks when the race ends 8 s after the player
  finishes; the results screen shows them honestly as LAP 3.

## 9. Known gaps (honest)

- No live demo URL yet: deployment needs the GitHub repo, which
  the parent session creates at submit time.
- Neon-docks lap-1 gap runs 5.4–10.4 s (widest spread of the 8
  tracks) and hairpin-ridge seed 123 leaves the player DNF; the
  longest tracks spread more than the short ones.
- Finish-gate edge case (hairpin-ridge seed 123, diagnosed):
  crossing the finish line more than ~57 units off the road
  centreline does not count the lap; the car must loop around
  again (~117 s lap vs ~58 s normal). Rare (one auto-driver
  seed in 24 races), but a human crossing the line sideways or
  through the grass could hit it. Proper fix (s-based gating +
  continuous progress) deferred as too risky before submit.
- Camera zoom with speed was dropped deliberately: zooming would
  crop the whole-track view the judge needs to read the circuit.
- Drift/nitro balance is demonstrated only by the auto-driver,
  which does not exploit drift; a human's nitro/drift play is
  unmeasured. The 0/36 auto-driver wins is not a human
  difficulty measurement.
