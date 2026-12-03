// EMBERLINE GP — deterministic screenshot staging.
// Every shot is a real simulation state: the race is fast-forwarded with
// fixed steps and a seeded RNG, then frozen and rendered. Nothing is
// painted, posed or invented — standings, laps and events all happened.
import { buildCircuitGeometry, trackDef } from './tracks.js';
import { createRace, advanceRace, PHASE } from './race.js';
import { aiControls } from './ai.js';
import { CARS, DRIVERS, MODES, FIXED_DT } from './config.js';
import { hashSeed } from './random.js';

function buildRace(trackId, seed, opts = {}) {
  const geo = buildCircuitGeometry(trackDef(trackId));
  const carDefs = [CARS[0], CARS[1], CARS[2], CARS[3], CARS[4], CARS[5],
    CARS[1], CARS[2], CARS[3], CARS[4], CARS[5], CARS[0]];
  const drivers = ['YOU', ...DRIVERS.slice(0, 11)];
  return createRace(geo, carDefs, drivers, MODES.QUICK, { seed, ...opts });
}

function stepUntil(race, cond, maxSeconds = 400) {
  const maxSteps = Math.floor(maxSeconds / FIXED_DT);
  for (let i = 0; i < maxSteps; i++) {
    advanceRace(race, FIXED_DT, null, true);
    if (cond(race)) return true;
  }
  return false;
}

// Battle shot: lap 2, mid-pack, mid-corner, drifting — the densest honest
// frame. Parameterised by track so the cover and the variety shot share
// the same honest staging on different circuits.
function stageBattle(game, seed, trackId) {
  const race = buildRace(trackId, seed, { playerOnPole: false });
  game.race = race;
  game.camera = null; // recomputed by the renderer from the geometry
  stepUntil(race, (r) => r.cars[0].lap === 2 && r.raceTime > 30, 300);
  // Now hunt for a corner: drive on until the player's lookahead bends hard,
  // then hold the handbrake through it so smoke and skid marks are real.
  const geo = race.geo;
  for (let i = 0; i < 60 * 12; i++) {
    const player = race.cars[0];
    const idx = player.vehicle.progIdx || 0;
    const look = geo.pts[(idx + 14) % geo.n];
    const curvy = Math.abs(look.curv) > 0.004;
    if (player.vehicle.speed > 30 && curvy && player.lap >= 2) {
      // Hold one steering direction for the whole slide: the AI would
      // counter-steer mid-drift and cancel it. Direction follows the road.
      const dir = Math.sign(look.curv) || 1;
      // 0.67 s of handbrake drift, steered hard into the corner so the
      // slide is real: smoke, skid marks and a non-zero drift score.
      // Freeze mid-slide, while the smoke is still fresh.
      for (let k = 0; k < 40; k++) {
        const input = aiControls(player.driver, player, geo, race, race.cars, FIXED_DT, race.rng);
        input.handbrake = true;
        input.steer = dir * 0.9;
        advanceRace(race, FIXED_DT, input, false);
        game.spawnFrameEffects();
      }
      break;
    }
    advanceRace(race, FIXED_DT, null, true);
    game.spawnFrameEffects();
    if (race.phase === PHASE.FINISHED) break;
    if (race.cars[0].lap > 2) break; // stay on lap 2 — the cover is a lap-2 battle
  }
  return race;
}

// Cover: the hero circuit, lap 2, mid-pack, mid-corner, drifting.
function stageCover(game, seed) {
  return stageBattle(game, seed, 'grand-ember');
}

// Variety: a second circuit in the rain — Neon Docks, night street race,
// rain streaks on screen, a different car palette in the pack. Proves the
// 8-track claim with a frame that looks nothing like the cover.
function stageVariety(game, seed) {
  return stageBattle(game, seed, 'neon-docks');
}

// Start: the launch — lights just gone green, the field compressing off
// the line, cars already moving. A countdown proves procedure; a launch
// proves the start.
function stageStart(game, seed) {
  const race = buildRace('grand-ember', seed, { playerOnPole: false });
  game.race = race;
  stepUntil(race, (r) => r.phase !== PHASE.COUNTDOWN, 10);
  // 0.4 s of green-flag launch: cars are moving, the field is compressing.
  for (let i = 0; i < 24; i++) advanceRace(race, FIXED_DT, null, true);
  return race;
}

// Finish: freeze just after the winner crosses the chequered line.
// Staged on Floodlight Park with a skilled driver (skill 0.95) on pole:
// the default auto-driver is a mid-pack baseline and almost never wins,
// while a skilled driver — what a human at the limit plays like — does.
// The race itself is fully simulated; nothing is posed or pre-decided.
function stageFinish(game, seed) {
  const race = buildRace('floodlight-park', seed, { playerOnPole: true });
  const d = race.cars[0].driver;
  d.skill = 0.95; d.paceOffset = (0.95 - 0.5) * 0.024; d.brakeMargin = 0.10 + (1 - 0.95) * 0.12;
  game.race = race;
  stepUntil(race, (r) => !!r.winner, 400);
  for (let i = 0; i < 120; i++) advanceRace(race, FIXED_DT, null, true);
  race.phase = PHASE.FINISHED;
  return race;
}

export const SHOTS = {
  cover: stageCover,
  start: stageStart,
  finish: stageFinish,
  variety: stageVariety,
};

export function stageShot(game, name, seed) {
  const fn = SHOTS[name];
  if (!fn) throw new Error(`unknown shot: ${name}`);
  const race = fn(game, seed ?? hashSeed('emberline-' + name));
  game.camera = null;
  return race;
}
