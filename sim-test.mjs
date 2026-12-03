// Headless race simulation test (Node, no DOM): full 3-lap race, all AI.
import { buildCircuitGeometry, trackDef, TRACK_DEFS } from './game/src/tracks.js';
import { createRace, advanceRace, raceStandings, PHASE } from './game/src/race.js';
import { CARS, DRIVERS, MODES, FIXED_DT } from './game/src/config.js';

let failures = 0;
function check(name, cond, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!cond) failures++;
}

for (const def of TRACK_DEFS) {
  const geo = buildCircuitGeometry(def);
  check(`${def.id} geometry: length>1500`, geo.length > 1500, `len=${geo.length.toFixed(0)}`);
  check(`${def.id} geometry: samples`, geo.n > 300, `n=${geo.n}`);
  check(`${def.id} envelope finite`, [...geo.vmax].every((v) => isFinite(v) && v >= 24 && v <= 104));
  const carDefs = [CARS[0], CARS[1], CARS[2], CARS[3], CARS[4], CARS[5], CARS[1], CARS[2], CARS[3], CARS[4], CARS[5], CARS[0]];
  const race = createRace(geo, carDefs, ['YOU', ...DRIVERS.slice(0, 11)], MODES.QUICK, { seed: 42 });
  let steps = 0;
  const maxSteps = Math.floor(600 / FIXED_DT);
  let nanSeen = false;
  let maxSpreadLap1 = 0;
  let lap1Done = false;
  let finalLapGap10 = null;
  let finalLapClose = 0;
  let finalLapSeen = false;
  while (race.phase !== PHASE.FINISHED && steps < maxSteps) {
    advanceRace(race, FIXED_DT, null, true);
    steps++;
    for (const c of race.cars) {
      const v = c.vehicle;
      if (!isFinite(v.x) || !isFinite(v.y) || !isFinite(v.speed) || !isFinite(c.progress)) nanSeen = true;
    }
    if (!lap1Done && race.cars.some((c) => c.lap >= 2)) {
      lap1Done = true;
      // Gap from the leader to the 10th car when the leader finishes lap 1.
      const sorted = race.cars.map((c) => c.progress).sort((a, b) => b - a);
      maxSpreadLap1 = (sorted[0] - sorted[9]) / 62;
    }
    if (!finalLapSeen && race.cars.some((c) => c.lap >= 3)) {
      finalLapSeen = true;
      // Field closeness when the leader starts the final lap — the
      // "stays close for a whole race" evidence, not just lap 1.
      const sorted = race.cars.map((c) => c.progress).sort((a, b) => b - a);
      finalLapGap10 = (sorted[0] - sorted[9]) / 62;
      finalLapClose = race.cars.filter((c) => sorted[0] - c.progress < 5 * 62).length;
    }
  }
  const st = raceStandings(race);
  check(`${def.id} race finishes`, race.phase === PHASE.FINISHED, `steps=${steps} time=${race.raceTime.toFixed(1)}s`);
  check(`${def.id} no NaN`, !nanSeen);
  check(`${def.id} most cars finish (player+4s rule)`, race.finishedCount >= 8, `finished=${race.finishedCount}`);
  check(`${def.id} winner set`, !!race.winner, race.winner ? race.winner.driver.name : '');
  check(`${def.id} field close after lap 1 (10th car)`, maxSpreadLap1 < 20, `gap=${maxSpreadLap1.toFixed(1)}s`);
  check(`${def.id} field close at final-lap start (10th car)`, finalLapGap10 !== null && finalLapGap10 < 30, `gap=${finalLapGap10 !== null ? finalLapGap10.toFixed(1) : '?'}s`);
  check(`${def.id} ≥2 cars within 5s at final-lap start`, finalLapClose >= 2, `close=${finalLapClose}`);
  check(`${def.id} winner time sane`, race.winner && race.winner.finishTime > 60 && race.winner.finishTime < 420, race.winner ? `${race.winner.finishTime.toFixed(1)}s` : '');
  const p = race.cars[0];
  check(`${def.id} player finished lap 3`, p.lap > 3, `lap=${p.lap} pos=P${p.position}`);
  if (def.id === 'grand-ember') {
    console.log('  grand-ember standings:', st.map((r) => `P${r.pos} ${r.driver} ${r.finished ? r.finishTime.toFixed(1) : 'DNF'}`).join(' | '));
    console.log(`  grand-ember fastest lap: ${race.fastestLap.time.toFixed(2)}s by ${race.fastestLap.driver}`);
    console.log(`  grand-ember player: P${p.position}, best lap ${p.bestLap.toFixed(2)}s, drift ${Math.floor(p.vehicle.driftScore)}`);
  }
}
console.log(failures === 0 ? 'ALL SIM CHECKS PASSED' : `${failures} FAILURES`);
process.exit(failures ? 1 : 0);
