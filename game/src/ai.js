// EMBERLINE GP — AI drivers: braking envelope, traffic, traits, pace.
// AI cars run the same physics as the player. Pace differences come from
// how closely each driver approaches the car's limits, never from cheating.
import { makeRng } from './random.js';

// One driver: persistent identity, a preferred line, a mistake clock.
export function makeDriver(name, skill, rng) {
  return {
    name,
    skill,                    // 0..1, 1 = fastest
    paceOffset: (skill - 0.5) * 0.024,  // -1.2% .. +1.2% nominal pace
    brakeMargin: 0.10 + (1 - skill) * 0.12, // seconds of early braking
    line: rng.range(-0.35, 0.35),   // preferred lateral line (-1..1 of half width)
    lineTarget: 0,
    mistakeIn: rng.range(40, 170), // seconds until the next seeded mistake
    mistakeLeft: 0,
    gapSmooth: 0,
    paceCorrection: 0,
    overtake: null,           // {side, until} committed overtake
    overtakeCooldown: 0,
  };
}

// Signed time gap to the player from legal unwrapped progress.
// Positive = this driver is behind the player.
export function gapToPlayerSeconds(driver, myProgress, playerProgress, refSpeed) {
  const gapDist = playerProgress - myProgress;
  return gapDist / Math.max(20, refSpeed);
}

// Bounded rubber-band: a deadband, then 1.5pp of pace per excess second,
// capped at +9% (behind) / -4% (ahead), smoothed at 0.5pp per second.
// Fades to zero over the last quarter of the final lap.
// (Retuned 03 Des: the old +7%/-3% caps could not hold a 12-car field
// together over a 200 s race once the AI actually drove at the limit —
// neon-docks spread to 47 s at the final lap. The caps stay modest so
// the band is felt as close racing, not as cars teleporting.)
export function updatePaceCorrection(driver, gapSeconds, dt, finalLapFade) {
  const dead = 1.0;
  let target = 0;
  if (Math.abs(gapSeconds) > dead) {
    const excess = Math.abs(gapSeconds) - dead;
    const mag = Math.min(gapSeconds > 0 ? 0.09 : 0.04, excess * 0.015);
    target = gapSeconds > 0 ? mag : -mag;
  }
  target *= finalLapFade;
  driver.gapSmooth += (gapSeconds - driver.gapSmooth) * Math.min(1, dt / 2);
  const maxStep = 0.005 * dt;
  const diff = target - driver.paceCorrection;
  driver.paceCorrection += Math.max(-maxStep, Math.min(maxStep, diff));
  return driver.paceCorrection;
}

// AI controls for one step. Returns {throttle, brake, steer, handbrake, nitro}.
export function aiControls(driver, car, geo, race, others, dt, rng) {
  const v = car.vehicle;
  const idx = v.progIdx || 0;
  const speed = Math.abs(v.speed);
  // Lookahead grows with speed; the braking envelope already accounts for
  // corners ahead, so the lookahead point is a steering target, not a brake.
  const lookDist = 26 + speed * 0.55;
  const lookIdx = (idx + Math.round(lookDist / geo.ds)) % geo.n;
  const look = geo.pts[lookIdx];
  // Off-track recovery: aim at the road itself, not the racing line, and
  // slow down — a car in the grass that chases its lookahead never returns.
  const offTrack = car.vehicle.offTrack;
  let targetSpeed;
  let lateral;
  if (offTrack) {
    const near = geo.pts[(idx + 8) % geo.n];
    const wantAngle = Math.atan2(near.y - v.y, near.x - v.x);
    let dAng = wantAngle - v.angle;
    dAng = Math.atan2(Math.sin(dAng), Math.cos(dAng));
    const steer = Math.max(-1, Math.min(1, dAng * 2.4));
    return {
      throttle: speed < 26 ? 1 : 0.4,
      brake: speed > 30 ? 0.6 : 0,
      steer,
      handbrake: false,
      nitro: false,
    };
  }

  // Mistakes: a seeded lift or wide line, never a spin. Only where plausible.
  driver.mistakeIn -= dt;
  if (driver.mistakeIn <= 0 && driver.mistakeLeft <= 0 && speed > 30) {
    driver.mistakeLeft = rng.range(0.5, 1.4);
    driver.mistakeIn = rng.range(50, 300) / (0.1 + driver.skill * 0.25) / 10;
  }
  let lifting = false;
  if (driver.mistakeLeft > 0) {
    driver.mistakeLeft -= dt;
    lifting = true;
  }

  // Target speed from the envelope at the lookahead, scaled by identity.
  // The factor is close to the limit on purpose: the AI must actually
  // USE its brakes (not just coast down on drag), so the braking point
  // is a real decision and braking late costs time through the corner.
  const envelope = geo.vmax[lookIdx];
  const pace = 1 + driver.paceOffset + driver.paceCorrection;
  targetSpeed = envelope * 0.96 * pace;
  // Grip differentiates the cars: a low-grip car must corner slower, a
  // high-grip car can carry more speed — cars that play differently.
  // (Was car.grip — the race-car object has no .grip; the def does.
  // That made targetSpeed NaN, so the AI never throttled or braked and
  // the whole envelope/rubber-band model was inert. Fixed 03 Des.)
  targetSpeed *= Math.sqrt(car.carDef.grip);
  // Brake a touch early: the envelope is a limit, skill is how close we run it.
  targetSpeed *= 1 - driver.brakeMargin * 0.55;
  if (lifting) targetSpeed *= 0.82;

  // Traffic: a car 2-3 lengths ahead on a similar line gets an overtake.
  driver.overtakeCooldown -= dt;
  lateral = driver.line;
  const ahead = nearestCarAhead(car, others, geo, 3);
  if (ahead && driver.overtakeCooldown <= 0 && !driver.overtake) {
    driver.overtake = { side: ahead.lateral > 0 ? -1 : 1, until: 1.0 };
  }
  if (driver.overtake) {
    driver.overtake.until -= dt;
    lateral = Math.max(-0.6, Math.min(0.6, driver.overtake.side * 0.55));
    if (driver.overtake.until <= 0) { driver.overtake = null; driver.overtakeCooldown = 1.5; }
  } else if (ahead) {
    // Ease off the line rather than sitting in a slipstream slot forever.
    lateral = driver.line * 0.5 + (ahead.lateral > 0 ? -0.4 : 0.4);
  }
  if (lifting) lateral = driver.line * 1.6; // wide line costs time
  driver.lineTarget += (lateral - driver.lineTarget) * Math.min(1, dt * 1.6);

  const lat = driver.lineTarget * (geo.width / 2 - 14);
  const tx = look.x - look.ty * lat;
  const ty = look.y + look.tx * lat;
  const wantAngle = Math.atan2(ty - v.y, tx - v.x);
  let dAng = wantAngle - v.angle;
  dAng = Math.atan2(Math.sin(dAng), Math.cos(dAng));
  const steer = Math.max(-1, Math.min(1, dAng * 2.4));

  // Throttle / brake from the speed gap. No handbrake for AI: the drift
  // model is a player skill, and AI pace comes from the envelope instead.
  let throttle = 0;
  let brake = 0;
  if (speed < targetSpeed) throttle = 1;
  else if (speed > targetSpeed + 2) brake = Math.min(1, (speed - targetSpeed) / 18);
  else throttle = 0.35;

  // Nitro on long straights when a charge is banked and the field is close.
  const nitro = v.nitro > 0 && speed > 55 && geo.vmax[lookIdx] > 95 && Math.abs(dAng) < 0.12;

  return { throttle, brake, steer, handbrake: false, nitro };
}

// The nearest other car ahead within `lengths` car lengths, by progress.
function nearestCarAhead(car, others, geo, lengths) {
  const myS = car.progress;
  let best = null;
  let bestGap = Infinity;
  for (const o of others) {
    if (o === car) continue;
    const gap = o.progress - myS;
    if (gap > 4 && gap < lengths * 32 && gap < bestGap) {
      bestGap = gap;
      best = o;
    }
  }
  if (!best) return null;
  const v = best.vehicle;
  const p = geo.pts[v.progIdx || 0];
  return { car: best, lateral: (v.x - p.x) * -p.ty + (v.y - p.y) * p.tx };
}

// Auto-driver for the player in staged screenshots and attract mode:
// same AI, but with the top car's pace so the run is genuinely fast.
export function autoPlayerControls(race, dt, rng) {
  const player = race.cars[0];
  return aiControls(player.driver, player, race.geo, race, race.cars, dt, rng);
}
