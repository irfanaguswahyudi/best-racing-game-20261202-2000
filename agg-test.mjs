// Aggregate race health across seeds: finish counts, lap-1 gaps, winners.
import { buildCircuitGeometry, trackDef, TRACK_DEFS } from './game/src/tracks.js';
import { createRace, advanceRace, PHASE } from './game/src/race.js';
import { CARS, DRIVERS, MODES, FIXED_DT } from './game/src/config.js';

for (const def of TRACK_DEFS) {
  const geo = buildCircuitGeometry(def);
  const line = [];
  for (const seed of [42, 7, 123]) {
    const carDefs = [CARS[0], CARS[1], CARS[2], CARS[3], CARS[4], CARS[5], CARS[1], CARS[2], CARS[3], CARS[4], CARS[5], CARS[0]];
    const race = createRace(geo, carDefs, ['YOU', ...DRIVERS.slice(0, 11)], MODES.QUICK, { seed });
    let steps = 0;
    let gap1 = null;
    while (race.phase !== PHASE.FINISHED && steps < 36000) {
      advanceRace(race, FIXED_DT, null, true);
      steps++;
      if (gap1 === null && race.cars.some((c) => c.lap >= 2)) {
        const s = race.cars.map((c) => c.progress).sort((a, b) => b - a);
        gap1 = ((s[0] - s[9]) / 62).toFixed(1);
      }
    }
    const p = race.cars[0];
    line.push(`s${seed}: fin${race.finishedCount}/12 gap1=${gap1}s win=${race.winner?.driver.name}@${race.winner?.finishTime.toFixed(0)}s YOU=P${p.position}${p.finished ? '' : '(DNF)'}`);
  }
  console.log(`${def.id}: ${line.join(' | ')}`);
}
