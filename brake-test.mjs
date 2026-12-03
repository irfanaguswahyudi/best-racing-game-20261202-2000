// Braking + car/track interaction evidence (Node, no DOM).
// Two questions the design must answer with numbers, not adjectives:
//   A. Does braking early win? Same car/track/seed. The "early" driver
//      brakes when the AI asks; the "late" driver has every brake input
//      delayed by 0.5 s after onset — the physical act of braking late.
//      A traction circle in the physics (braking while turning costs
//      braking force and lateral grip) is what makes the late line pay.
//   B. Do cars and tracks play differently? KOBRA R (drift) vs FALCON S
//      (balanced) best laps on a switchback track vs a flat oval.
import { buildCircuitGeometry, trackDef } from './game/src/tracks.js';
import { createRace, advanceRace, PHASE } from './game/src/race.js';
import { aiControls } from './game/src/ai.js';
import { CARS, DRIVERS, MODES, FIXED_DT } from './game/src/config.js';

function makeRace(trackId, seed, playerCar) {
  const geo = buildCircuitGeometry(trackDef(trackId));
  const carDefs = [playerCar, CARS[1], CARS[2], CARS[3], CARS[4], CARS[5], CARS[1], CARS[2], CARS[3], CARS[4], CARS[5], CARS[0]];
  const race = createRace(geo, carDefs, ['YOU', ...DRIVERS.slice(0, 11)], MODES.QUICK, { seed });
  for (const c of race.cars) c.driver.skill = 0.9;
  return race;
}

// Run with the player driven by the AI, optionally delaying every brake
// input by `brakeDelay` seconds after onset.
function runRace(trackId, seed, playerCar, brakeDelay = 0) {
  const race = makeRace(trackId, seed, playerCar);
  const geo = race.geo;
  const player = race.cars[0];
  let steps = 0;
  let braking = false;
  let delayLeft = 0;
  while (race.phase !== PHASE.FINISHED && steps < 600 / FIXED_DT) {
    const input = aiControls(player.driver, player, geo, race, race.cars, FIXED_DT, race.rng);
    if (brakeDelay > 0) {
      if (input.brake > 0 && !braking) { braking = true; delayLeft = brakeDelay; }
      if (input.brake <= 0) braking = false;
      if (delayLeft > 0) {
        input.brake = 0;
        input.throttle = 0;
        delayLeft -= FIXED_DT;
      }
    }
    advanceRace(race, FIXED_DT, input, false);
    steps++;
  }
  const p = race.cars[0];
  return { bestLap: p.bestLap, pos: p.position, drift: Math.floor(p.vehicle.driftScore) };
}

let failures = 0;
function check(name, cond, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!cond) failures++;
}

// A. Early braking on Grand Ember, FALCON S, seed 42.
const early = runRace('grand-ember', 42, CARS[0], 0);
const late = runRace('grand-ember', 42, CARS[0], 0.5);
console.log(`  early braking best lap: ${early.bestLap.toFixed(2)}s (P${early.pos})`);
console.log(`  late braking (0.5s delay) best lap: ${late.bestLap.toFixed(2)}s (P${late.pos})`);
check('A early braking beats late braking', early.bestLap < late.bestLap, `delta=${(late.bestLap - early.bestLap).toFixed(2)}s`);

// B. Car/track interaction: KOBRA vs FALCON best laps.
const kobraHair = runRace('hairpin-ridge', 42, CARS[1]);
const falconHair = runRace('hairpin-ridge', 42, CARS[0]);
const kobraOval = runRace('ember-ring', 42, CARS[1]);
const falconOval = runRace('ember-ring', 42, CARS[0]);
console.log(`  hairpin-ridge: KOBRA ${kobraHair.bestLap.toFixed(2)}s (drift ${kobraHair.drift}) vs FALCON ${falconHair.bestLap.toFixed(2)}s (drift ${falconHair.drift})`);
console.log(`  ember-ring:    KOBRA ${kobraOval.bestLap.toFixed(2)}s vs FALCON ${falconOval.bestLap.toFixed(2)}s`);
// The claim is not "KOBRA always wins" — it is that the track changes the
// outcome: the KOBRA–FALCON gap swings between circuits.
const gapHair = falconHair.bestLap - kobraHair.bestLap;
const gapOval = falconOval.bestLap - kobraOval.bestLap;
check('B drift car faster on switchbacks', kobraHair.bestLap < falconHair.bestLap, `delta=${gapHair.toFixed(2)}s`);
check('B track changes the car gap by >0.5s', Math.abs(gapHair - gapOval) > 0.5, `hairpin gap=${gapHair.toFixed(2)}s oval gap=${gapOval.toFixed(2)}s`);

console.log(failures === 0 ? 'ALL BRAKE CHECKS PASSED' : `${failures} FAILURES`);
process.exit(failures ? 1 : 0);
