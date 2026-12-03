// EMBERLINE GP — particles, skid marks, screen shake.
// Effects only read race state; they never decide it.
import { makeRng } from './random.js';

export function makeEffects(seed = 99) {
  return {
    particles: [],
    skids: [],          // {x1,y1,x2,y2,life} tyre marks, fade slowly
    shake: 0,
    rng: makeRng(seed),
  };
}

export function spawnSmoke(fx, x, y, vx, vy, n = 2) {
  for (let i = 0; i < n; i++) {
    fx.particles.push({
      kind: 'smoke',
      x: x + fx.rng.range(-6, 6),
      y: y + fx.rng.range(-6, 6),
      vx: vx * 0.25 + fx.rng.range(-8, 8),
      vy: vy * 0.25 + fx.rng.range(-8, 8),
      life: fx.rng.range(0.5, 0.9),
      max: 0.9,
      size: fx.rng.range(5, 9),
    });
  }
  if (fx.particles.length > 420) fx.particles.splice(0, fx.particles.length - 420);
}

export function spawnSparks(fx, x, y, n = 8) {
  for (let i = 0; i < n; i++) {
    const a = fx.rng.range(0, Math.PI * 2);
    const sp = fx.rng.range(40, 160);
    fx.particles.push({
      kind: 'spark',
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: fx.rng.range(0.15, 0.4),
      max: 0.4,
      size: fx.rng.range(1.5, 3),
    });
  }
  if (fx.particles.length > 420) fx.particles.splice(0, fx.particles.length - 420);
}

export function spawnDust(fx, x, y, n = 2) {
  for (let i = 0; i < n; i++) {
    fx.particles.push({
      kind: 'dust',
      x: x + fx.rng.range(-8, 8),
      y: y + fx.rng.range(-8, 8),
      vx: fx.rng.range(-12, 12),
      vy: fx.rng.range(-12, 12),
      life: fx.rng.range(0.3, 0.6),
      max: 0.6,
      size: fx.rng.range(3, 6),
    });
  }
}

export function addSkid(fx, x1, y1, x2, y2) {
  fx.skids.push({ x1, y1, x2, y2, life: 9 });
  if (fx.skids.length > 900) fx.skids.splice(0, fx.skids.length - 900);
}

export function addShake(fx, amount) {
  fx.shake = Math.min(10, fx.shake + amount);
}

export function stepEffects(fx, dt) {
  for (let i = fx.particles.length - 1; i >= 0; i--) {
    const p = fx.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.6 * dt;
    p.vy *= 1 - 1.6 * dt;
    if (p.life <= 0) fx.particles.splice(i, 1);
  }
  for (let i = fx.skids.length - 1; i >= 0; i--) {
    fx.skids[i].life -= dt;
    if (fx.skids[i].life <= 0) fx.skids.splice(i, 1);
  }
  fx.shake = Math.max(0, fx.shake - dt * 22);
}
