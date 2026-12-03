// EMBERLINE GP — vehicle physics: one car, one step.
// Arcade bicycle model: forward speed + heading + lateral slide. The same
// step drives the player and every AI car, so nobody cheats the grip model.
import { CAR, PHYS } from './config.js';

export function makeVehicle(carDef, x, y, angle) {
  return {
    car: carDef,
    x, y,
    angle,
    vx: 0, vy: 0,
    speed: 0,          // signed forward speed (units/s)
    steer: 0,
    drifting: false,
    driftScore: 0,
    offTrack: false,
    nitro: 3,          // charges banked
    nitroBurning: false,
    nitroTime: 0,
    crashed: 0,        // seconds of crash slowdown remaining
    spark: false,
  };
}

// Step one vehicle. controls: {throttle 0..1, brake 0..1, steer -1..1,
// handbrake bool, nitro bool}. surface: {grip 0..1, offTrack bool}.
// Returns events the race layer turns into particles, sound and score.
export function stepVehiclePhysics(v, controls, surface, dt) {
  const car = v.car;
  const events = { drift: false, driftGain: 0, scrape: false, nitro: false };
  const fx = Math.cos(v.angle);
  const fy = Math.sin(v.angle);
  // Decompose velocity into forward and lateral parts.
  let vf = v.vx * fx + v.vy * fy;
  let vl = v.vx * -fy + v.vy * fx;

  const topSpeed = car.topSpeed * surface.grip + (v.nitroBurning ? PHYS.nitroTopBonus : 0);
  const accel = car.accel * surface.grip;
  const braking = car.brake;

  // Nitro: burns one charge per ~0.87s, only while moving forward.
  v.nitroBurning = false;
  if (controls.nitro && v.nitro > 0 && vf > 12) {
    v.nitroBurning = true;
    v.nitroTime += dt;
    if (v.nitroTime >= 1 / PHYS.nitroDrain) { v.nitro -= 1; v.nitroTime = 0; }
    events.nitro = true;
  } else if (!controls.nitro) {
    v.nitroTime = 0;
  }

  // Longitudinal: throttle, brake/reverse, drag, rolling resistance.
  // Traction circle: braking while turning costs both braking force and
  // lateral grip. A driver who brakes early does it in a straight line
  // and turns at full grip; a late braker scrubs speed through the
  // corner. This is what makes braking early faster than braking late.
  const steerAbs = Math.abs(controls.steer);
  const brakeWhileTurning = controls.brake > 0 ? 1 - 0.45 * steerAbs : 1;
  if (controls.throttle > 0) vf += accel * controls.throttle * dt;
  if (v.nitroBurning) vf += PHYS.nitroAccel * dt;
  if (controls.brake > 0) {
    if (vf > 4) vf -= braking * controls.brake * brakeWhileTurning * dt;
    else vf -= 26 * controls.brake * dt; // reverse up to a crawl
    if (vf < -14) vf = -14;
  }
  vf -= PHYS.drag * vf * Math.abs(vf) * dt;
  vf -= Math.sign(vf) * PHYS.rolling * dt;
  if (Math.abs(vf) < 0.6 && controls.throttle === 0) vf = 0;
  if (vf > topSpeed) vf = topSpeed;
  if (v.crashed > 0) v.crashed -= dt; // crash flash timer only; the impulse already cut speed

  // Off-track: extra drag and a speed ceiling on the grass/gravel.
  if (surface.offTrack) {
    vf -= PHYS.offTrackDrag * dt;
    const cap = topSpeed * 0.55;
    if (vf > cap) vf = cap;
  }

  // Steering: authority fades with speed; drifting adds yaw, costs grip.
  const speedAbs = Math.abs(vf);
  const steerRate = PHYS.maxSteer * (PHYS.steerFalloff / (PHYS.steerFalloff + speedAbs));
  const drift = controls.handbrake && speedAbs > 22;
  v.drifting = drift;
  const yaw = controls.steer * steerRate * (drift ? 1.45 : 1) * (vf >= 0 ? 1 : -1);
  const dAng = yaw * dt;
  v.angle += dAng;
  v.steer += (controls.steer - v.steer) * Math.min(1, 10 * dt);

  // The slide: rotating the heading under an inertial velocity vector puts
  // part of the old forward speed sideways. Rotate (vf, vl) into the new
  // heading frame — this is what makes a drift a drift.
  const cosD = Math.cos(dAng);
  const sinD = Math.sin(dAng);
  const vfR = vf * cosD + vl * sinD;
  const vlR = -vf * sinD + vl * cosD;
  vf = vfR;
  vl = vlR;

  // Lateral slide: grip bleeds lateral velocity; handbrake keeps it alive.
  // Braking while turning also eats lateral grip (traction circle) — and
  // the penalty scales with how hard you brake, so a light lift on a
  // sweeper costs nothing and a hard late brake costs a lot.
  const grip = (drift ? PHYS.driftGrip : PHYS.lateralGrip) * car.grip * surface.grip
    * (controls.brake > 0 ? 1 - 0.35 * steerAbs * controls.brake : 1);
  vl *= Math.exp(-grip * dt);

  // Recompose velocity in the new heading frame.
  const nfx = Math.cos(v.angle);
  const nfy = Math.sin(v.angle);
  v.vx = nfx * vf - nfy * vl;
  v.vy = nfy * vf + nfx * vl;
  v.x += v.vx * dt;
  v.y += v.vy * dt;
  v.speed = vf;
  v.offTrack = surface.offTrack;

  // Drift scoring: sideways speed at pace pays; straight-line smoke does not.
  if (drift && speedAbs > 26 && Math.abs(vl) > 4) {
    const gain = Math.abs(vl) * speedAbs * dt * 0.03;
    v.driftScore += gain;
    events.drift = true;
    events.driftGain = gain;
  }
  return events;
}

// Circle-vs-circle car collisions: push apart, trade speed, spark once.
export function collideCars(cars) {
  const hits = [];
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i].vehicle;
      const b = cars[j].vehicle;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR.radius * 2 - 2;
      if (d > 0.01 && d < min) {
        const nx = dx / d;
        const ny = dy / d;
        const push = (min - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        // Exchange the closing velocity along the normal, with loss.
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const imp = -rel * 0.5 * PHYS.collideLoss;
          a.vx -= nx * imp; a.vy -= ny * imp;
          b.vx += nx * imp; b.vy += ny * imp;
          a.crashed = 0.12; b.crashed = 0.12;
          a.spark = true; b.spark = true;
          hits.push({ a: cars[i], b: cars[j], x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
  }
  return hits;
}

// Keep a car inside the road ribbon: if it runs past the shoulder, push it
// back toward the centerline and bleed speed (a wall scrape, not a teleport).
export function constrainToRoad(v, geo) {
  const half = geo.width / 2;
  const shoulder = half + 26;
  const proj = { idx: v.progIdx || 0 };
  // Local projection around the car's last known sample. The window is
  // tight (±10 samples): on folding circuits a wide window lets the
  // constraint push the car toward a NEARBY LEG instead of its own road.
  let best = proj.idx;
  let bestD2 = Infinity;
  for (let k = -10; k <= 10; k++) {
    const idx = (((proj.idx + k) % geo.n) + geo.n) % geo.n;
    const p = geo.pts[idx];
    const dx = v.x - p.x;
    const dy = v.y - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = idx; }
  }
  const p = geo.pts[best];
  const dx = v.x - p.x;
  const dy = v.y - p.y;
  const lateral = dx * -p.ty + dy * p.tx;
  const dist = Math.abs(lateral);
  if (dist > shoulder) {
    const excess = dist - shoulder;
    const sign = Math.sign(lateral);
    // Push back along the road normal and kill outward velocity.
    v.x -= -p.ty * sign * excess;
    v.y -= p.tx * sign * excess;
    const outward = v.vx * -p.ty * sign + v.vy * p.tx * sign;
    if (outward > 0) {
      v.vx -= -p.ty * sign * outward * (1 - PHYS.wallBounce);
      v.vy -= p.tx * sign * outward * (1 - PHYS.wallBounce);
    }
    v.spark = true;
    return { scraped: true, offTrack: true };
  }
  return { scraped: false, offTrack: dist > half };
}
