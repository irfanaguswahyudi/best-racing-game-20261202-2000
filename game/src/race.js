// EMBERLINE GP — race state machine: countdown, laps, positions, finish.
// Owns checkpoints, laps, standings, events and the clock. Physics lives in
// physics.js, driving in ai.js; this file only advances the race.
import { LAPS, POINTS, GRID_SIZE } from './config.js';
import { makeVehicle, stepVehiclePhysics, collideCars, constrainToRoad } from './physics.js';
import { makeDriver, aiControls, updatePaceCorrection, gapToPlayerSeconds } from './ai.js';
import { projectToCircuit, crossedGate } from './tracks.js';
import { makeRng } from './random.js';

export const PHASE = { COUNTDOWN: 'countdown', RACING: 'racing', FINISHED: 'finished' };

export function createRace(geo, carDefs, drivers, mode, opts = {}) {
  const rng = makeRng(opts.seed ?? 1337);
  const cars = [];
  for (let i = 0; i < GRID_SIZE; i++) {
    const spot = geo.grid[i];
    const def = carDefs[i % carDefs.length];
    const vehicle = makeVehicle(def, spot.x, spot.y, spot.angle);
    vehicle.progIdx = Math.floor(((geo.length - 30 - Math.floor(i / 2) * 34) / geo.length) * geo.n) % geo.n;
    // Driver skill: a tight arcade field (0.60–0.93). A 0.35–0.92 spread
    // meant backmarkers fell 40+ s behind on the 200 s tracks once the
    // AI drove at the limit; real grids spread a few percent, not 40%.
    const driver = makeDriver(drivers[i], 0.70 + rng.range(-0.10, 0.15) + (i < 3 ? 0.08 : 0), rng);
    cars.push({
      id: i,
      driver,
      vehicle,
      carDef: def,
      isPlayer: i === 0,
      progress: -30 - Math.floor(i / 2) * 34, // unwrapped: behind the line
      lap: 1,
      nextGate: 1,           // gates[1..3] then finish gate 0
      prevX: spot.x, prevY: spot.y,
      position: i + 1,
      finished: false,
      finishTime: 0,
      bestLap: 0,
      lastLap: 0,
      lapStart: 0,
      sector: 0,
      sectors: [0, 0, 0],
      sectorStart: 0,
      wrongWay: 0,
      stuck: 0,
      resets: 0,
      overtakeFlash: 0,
    });
  }
  // Player is the fastest qualifier on pole in staged runs; in real play the
  // player starts last (P12) and fights up — the honest arcade climb.
  // Swap with the back marker so nobody shares a grid slot.
  if (!opts.playerOnPole) {
    const player = cars[0];
    const last = cars[GRID_SIZE - 1];
    const pSpot = { x: player.vehicle.x, y: player.vehicle.y, angle: player.vehicle.angle, progIdx: player.vehicle.progIdx, progress: player.progress };
    player.vehicle.x = last.vehicle.x; player.vehicle.y = last.vehicle.y; player.vehicle.angle = last.vehicle.angle;
    player.vehicle.progIdx = last.vehicle.progIdx;
    player.progress = last.progress;
    player.prevX = last.vehicle.x; player.prevY = last.vehicle.y;
    last.vehicle.x = pSpot.x; last.vehicle.y = pSpot.y; last.vehicle.angle = pSpot.angle;
    last.vehicle.progIdx = pSpot.progIdx;
    last.progress = pSpot.progress;
    last.prevX = pSpot.x; last.prevY = pSpot.y;
  }
  // Positions at the start reflect the grid (progress order), not the
  // creation order — otherwise the countdown shows the wrong P-number.
  [...cars].sort((a, b) => b.progress - a.progress).forEach((car, i) => { car.position = i + 1; });
  return {
    geo,
    mode,
    cars,
    phase: PHASE.COUNTDOWN,
    countdown: 3.2,          // 3 lights, then GO
    lights: 0,
    time: 0,
    raceTime: 0,
    leaderProgress: 0,
    events: [],              // {time, text} — HUD shows the latest
    finishedCount: 0,
    winner: null,
    fastestLap: { time: 0, driver: '' },
    ghost: [],               // time-trial player trail {t,x,y,s}
    ghostBest: opts.ghostBest || null,
    rng,
    seed: opts.seed ?? 1337,
    trackId: geo.def.id,
    champRound: opts.champRound || 0,
  };
}

function logEvent(race, text) {
  race.events.push({ time: race.raceTime, text });
  if (race.events.length > 40) race.events.shift();
}

// One fixed step. playerInput: {throttle, brake, steer, handbrake, nitro}
// or null (auto-drive). autoDrive forces the AI for every car (staging).
export function advanceRace(race, dt, playerInput, autoDrive = false) {
  const geo = race.geo;
  if (race.phase === PHASE.COUNTDOWN) {
    race.countdown -= dt;
    race.lights = race.countdown > 2.2 ? 1 : race.countdown > 1.2 ? 2 : race.countdown > 0.2 ? 3 : 0;
    if (race.countdown <= 0) {
      race.phase = PHASE.RACING;
      race.lights = 0;
      logEvent(race, 'GREEN FLAG — GO!');
    }
    return;
  }
  if (race.phase !== PHASE.RACING) return;
  race.time += dt;
  race.raceTime += dt;

  const player = race.cars[0];
  const refSpeed = 62;
  // Rubber-band fades to zero over the last quarter of the final lap.
  const leaderFrac = race.leaderProgress / geo.length - (LAPS - 1);
  const finalLapFade = leaderFrac < 0 ? 1 : Math.max(0, 1 - leaderFrac * 4);

  for (const car of race.cars) {
    const v = car.vehicle;
    let input;
    if (car.isPlayer && !autoDrive) {
      input = playerInput || { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
    } else {
      // Rubber-band: gap to the player, in seconds of legal progress.
      const gap = gapToPlayerSeconds(car.driver, car.progress, player.progress, refSpeed);
      updatePaceCorrection(car.driver, car.isPlayer ? 0 : gap, dt, finalLapFade);
      input = aiControls(car.driver, car, geo, race, race.cars, dt, race.rng);
    }
    car.prevX = v.x;
    car.prevY = v.y;
    const surface = surfaceAt(geo, v);
    stepVehiclePhysics(v, input, surface, dt);
    constrainToRoad(v, geo);
    // Progress: local projection, then unwrap against the previous value.
    // The window is deliberately tight (±8 samples ≈ ±32 units): a car
    // moves <2 units per step, so a wide window only lets the projection
    // jump to a NEARBY LEG on folding circuits (neon-docks legs pass
    // 90 units apart) and collapse a lap of progress. Found 03 Des.
    // Guard: the projection may only advance a few samples per step.
    // A car off-track in the infield can sit closer to the WRONG leg
    // (neon-docks: the final corner runs 90 units from the start
    // straight), and the projection walks there a few samples at a time
    // until a lap of progress vanishes. Reject any jump the car could
    // not have driven in one step and keep the old projection instead.
    const proj = projectToCircuit(geo, v.x, v.y, v.progIdx || 0, 8);
    let dIdx = (proj.idx - (v.progIdx || 0) + geo.n) % geo.n;
    if (dIdx > geo.n / 2) dIdx -= geo.n;
    if (dIdx >= -2 && dIdx <= 4) {
      v.progIdx = proj.idx;
      car.lateral = proj.lateral;
    } else {
      const p0 = geo.pts[v.progIdx || 0];
      car.lateral = (v.x - p0.x) * -p0.ty + (v.y - p0.y) * p0.tx;
    }
    const sampleS = geo.pts[v.progIdx].s;
    let sNow = sampleS;
    const prevS = ((car.progress % geo.length) + geo.length) % geo.length;
    if (prevS > geo.length * 0.75 && sNow < geo.length * 0.25) sNow += geo.length;
    if (prevS < geo.length * 0.25 && sNow > geo.length * 0.75) sNow -= geo.length;
    const lapBase = (car.lap - 1) * geo.length;
    car.progress = lapBase + sNow;
    // Wrong-way: velocity against the route tangent, sustained.
    // The tangent comes from the guarded projection, not the raw one.
    const p = geo.pts[v.progIdx];
    const align = (v.vx * p.tx + v.vy * p.ty) / Math.max(8, Math.abs(v.speed));
    if (align < -0.3 && Math.abs(v.speed) > 5) {
      const wasBelow = car.wrongWay <= 0.8;
      car.wrongWay += dt;
      if (car.wrongWay > 0.8 && wasBelow && car.isPlayer) logEvent(race, 'WRONG WAY!');
    } else {
      car.wrongWay = 0;
    }
    // Stuck detection: a car that cannot move for 2.5 s is reset to its last
    // checkpoint. Without this, one bad corner ends a car's race. (A 1.0 s
    // threshold was tried 03 Des and reverted: in a hairpin queue cars
    // legitimately crawl below 4 u/s for over a second, and the resets
    // fired 22 times in one race — worse than the pin they were fixing.)
    if (Math.abs(v.speed) < 4 && race.raceTime > 8) {
      car.stuck += dt;
      if (car.stuck > 2.5) {
        resetCarToTrack(race, car);
        car.stuck = 0;
      }
    } else {
      car.stuck = 0;
    }
    // Checkpoint gates in order; the finish gate only counts after all three.
    // Finished cars keep cruising but stop counting laps.
    // The gate's lateral bound is the road half-width + 30: a car that
    // runs wide through the grass at a gate still triggers it. With the
    // bound at exactly the road edge, a car off-track at a gate missed
    // the checkpoint, crossed the line uncounted, and lost a FULL LAP
    // re-driving it (neon-docks, OTTO, 03 Des). The +30 stays inside
    // the 70-unit fold gap (hairpin-ridge), so a car on a nearby leg
    // cannot false-trigger a gate.
    const gate = geo.gates[car.nextGate];
    if (!car.finished && crossedGate(gate, geo.width / 2 + 30, car.prevX, car.prevY, v.x, v.y)) {
      if (car.nextGate === 0) {
        completeLap(race, car);
      } else {
        car.sector = car.nextGate;
        car.sectors[car.nextGate - 1] = race.raceTime - car.sectorStart;
        car.sectorStart = race.raceTime;
        car.nextGate = car.nextGate + 1 > 3 ? 0 : car.nextGate + 1;
      }
    }
    // Nitro pads: crossing one banks a charge (max 3). Per car, per lap.
    for (const pad of geo.pads) {
      if (pad.taken[car.id] === car.lap) continue;
      if (Math.abs(car.progress - pad.s - (car.lap - 1) * geo.length) > 14) continue;
      if (Math.hypot(v.x - pad.x, v.y - pad.y) < 30) {
        pad.taken[car.id] = car.lap;
        if (v.nitro < 3) v.nitro += 1;
        if (car.isPlayer) logEvent(race, 'NITRO +1');
      }
    }
    // Time-trial ghost trail for the player.
    if (race.mode === 'trial' && car.isPlayer) {
      race.ghost.push({ t: race.raceTime, x: v.x, y: v.y, s: car.progress });
    }
  }

  // Car-to-car collisions after everyone moved.
  const hits = collideCars(race.cars);
  for (const h of hits) {
    if (h.a.isPlayer || h.b.isPlayer) logEvent(race, 'CONTACT!');
  }

  // Positions from legal progress (finished cars keep their finish order).
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((car, i) => {
    const old = car.position;
    car.position = i + 1;
    if (car.isPlayer && car.position < old && race.phase === PHASE.RACING) {
      logEvent(race, `OVERTAKE P${old} → P${car.position}`);
      car.overtakeFlash = 1.2;
    }
  });
  race.leaderProgress = Math.max(...race.cars.map((c) => c.progress));

  // Finish: when the player finishes (+8 s so the cars just behind also
  // get a classified result), when the winner has waited 60 s for
  // stragglers, or when everyone is home. (Was winner+40 s: on the
  // 170 s tracks a slow tail car could be 40+ s behind the winner and
  // DNF through no fault of its own — the worst-case field tail. 60 s
  // costs the winner nothing — a winning player still ends the race at
  // player+8 s — and lets the tail classify. 03 Des, R2 fix.)
  if (player.finished && race.raceTime - player.finishTime > 8) {
    race.phase = PHASE.FINISHED;
    return;
  }
  if (race.winner && race.raceTime - race.winner.finishTime > 60) {
    race.phase = PHASE.FINISHED;
    return;
  }
  if (race.finishedCount === GRID_SIZE) race.phase = PHASE.FINISHED;
}

function completeLap(race, car) {
  const lapTime = race.raceTime - car.lapStart;
  car.lastLap = lapTime;
  if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
  if (!race.fastestLap.time || lapTime < race.fastestLap.time) {
    race.fastestLap = { time: lapTime, driver: car.driver.name };
    if (car.isPlayer) logEvent(race, `FASTEST LAP ${formatTime(lapTime)}`);
  }
  car.lap++;
  car.lapStart = race.raceTime;
  car.sectorStart = race.raceTime;
  car.nextGate = 1;
  if (car.lap > LAPS) {
    car.finished = true;
    car.finishTime = race.raceTime;
    race.finishedCount++;
    if (!race.winner) {
      race.winner = car;
      logEvent(race, car.isPlayer ? 'YOU WIN!' : `${car.driver.name} WINS — ${formatTime(car.finishTime)}`);
    }
  } else if (car.lap === LAPS && car.isPlayer) {
    logEvent(race, 'FINAL LAP');
  }
}

function surfaceAt(geo, v) {
  const proj = projectToCircuit(geo, v.x, v.y, v.progIdx || 0, 10);
  const half = geo.width / 2;
  const offTrack = Math.abs(proj.lateral) > half;
  // ORCA W is the wet-weather specialist: +8% grip when it rains.
  const rainBonus = geo.def.rain && v.car.id === 'orca' ? 1.08 : 1;
  return { grip: geo.def.grip * (offTrack ? 0.55 : 1) * rainBonus, offTrack };
}

export function formatTime(t) {
  if (!t || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function raceStandings(race) {
  return [...race.cars].sort((a, b) => a.position - b.position).map((c) => ({
    pos: c.position,
    driver: c.driver.name,
    car: c.carDef.name,
    color: c.carDef.color,
    lap: Math.min(c.lap, LAPS),
    bestLap: c.bestLap,
    finished: c.finished,
    finishTime: c.finishTime,
    isPlayer: c.isPlayer,
  }));
}

// Reset a car onto the road at its own last projection: it loses its speed
// but never its progress — a reset is a recovery, not a time penalty lap.
// (A +5-sample forward placement was tried 03 Des and reverted: it could
// jump a car past a checkpoint gate, so the finish stopped counting and
// the victim had to re-drive a lap. Reset exactly in place.)
export function resetCarToTrack(race, car) {
  const v = car.vehicle;
  const p = race.geo.pts[v.progIdx || 0];
  v.x = p.x; v.y = p.y;
  v.angle = Math.atan2(p.ty, p.tx);
  v.vx = 0; v.vy = 0; v.speed = 0;
  car.prevX = v.x; car.prevY = v.y;
  car.resets++;
}

// Reset a stuck or wrong-way player to the last checkpoint gate.
export function resetPlayerToTrack(race) {
  resetCarToTrack(race, race.cars[0]);
  logEvent(race, 'RESET TO TRACK');
}
