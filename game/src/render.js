// EMBERLINE GP — canvas renderer: the world, the cars, the minimap.
// Draws the track, its scenery, every car by silhouette, tyre marks and
// particles. HUD panels live in ui.js; this file only draws the world.
import { VIEWPORT, CAR, UI } from './config.js';
import { hashSeed, makeRng } from './random.js';

const THEMES = {
  grass:   { ground: '#3f7d3a', ground2: '#356b31', asphalt: '#3a3f46', edge: '#e8e8e8', kerbA: '#d7263d', kerbB: '#f4f1de', tree: '#2c5d27', sand: '#c9a86a' },
  sunset:  { ground: '#7a4a2b', ground2: '#6b3f24', asphalt: '#34383f', edge: '#f4f1de', kerbA: '#ffb703', kerbB: '#14213d', tree: '#4a3520', sand: '#c98f4e' },
  street:  { ground: '#4a4e57', ground2: '#41454e', asphalt: '#2f333a', edge: '#f4f1de', kerbA: '#e63946', kerbB: '#f4f1de', tree: '#3a3f46', sand: '#6b7280' },
  mountain:{ ground: '#5d6b4a', ground2: '#4f5c3e', asphalt: '#3a3f46', edge: '#e8e8e8', kerbA: '#d7263d', kerbB: '#f4f1de', tree: '#33471f', sand: '#8a7d5a' },
  coast:   { ground: '#c2a878', ground2: '#b39a6a', asphalt: '#3a3f46', edge: '#ffffff', kerbA: '#2a9d8f', kerbB: '#f4f1de', tree: '#2f6b3a', sand: '#e8d5a0' },
  night:   { ground: '#1d2436', ground2: '#171d2c', asphalt: '#2b2f38', edge: '#ffd60a', kerbA: '#4cc9f0', kerbB: '#f4f1de', tree: '#14213d', sand: '#2b3a55' },
  desert:  { ground: '#c89b62', ground2: '#bb8d55', asphalt: '#3a3f46', edge: '#f4f1de', kerbA: '#e63946', kerbB: '#f4f1de', tree: '#7a5a30', sand: '#e0b878' },
  snow:    { ground: '#dfe9f2', ground2: '#cfdce9', asphalt: '#3d434e', edge: '#e63946', kerbA: '#4361ee', kerbB: '#f4f1de', tree: '#2c5d54', sand: '#c8d6e2' },
};

// Camera that fits the whole circuit inside the world viewport, with the
// circuit's shoulders at least 32px inside the viewport edges.
export function computeCamera(geo) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of geo.pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const pad = geo.width / 2 + 34;
  minX -= pad; maxX += pad; minY -= pad; maxY += pad;
  const scale = Math.min(VIEWPORT.width / (maxX - minX), VIEWPORT.height / (maxY - minY));
  const ox = VIEWPORT.x + (VIEWPORT.width - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = VIEWPORT.y + (VIEWPORT.height - (maxY - minY) * scale) / 2 - minY * scale;
  return { scale, ox, oy };
}

function toScreen(cam, x, y) {
  return [x * cam.scale + cam.ox, y * cam.scale + cam.oy];
}

// Seeded scenery for a track: trees, grandstands, tyre stacks. Cached per id.
const decorCache = {};
function decorFor(geo) {
  if (decorCache[geo.def.id]) return decorCache[geo.def.id];
  const rng = makeRng(hashSeed('decor-' + geo.def.id));
  const trees = [];
  const stands = [];
  const tyres = [];
  for (let i = 0; i < 260; i++) {
    const x = rng.range(30, 970);
    const y = rng.range(30, 490);
    // Keep scenery off the asphalt: distance to the nearest sample.
    let near = Infinity;
    for (let k = 0; k < geo.n; k += 6) {
      const p = geo.pts[k];
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < near) near = d;
    }
    if (near < geo.width / 2 + 26) continue;
    const r = rng.next();
    if (r < 0.62) trees.push({ x, y, s: rng.range(7, 13) });
    else if (r < 0.72 && near < geo.width / 2 + 90) stands.push({ x, y, a: rng.range(0, Math.PI * 2), w: rng.range(46, 80) });
    else if (r < 0.82) tyres.push({ x, y });
  }
  const decor = { trees, stands, tyres };
  decorCache[geo.def.id] = decor;
  return decor;
}

export function drawWorld(ctx, game) {
  const race = game.race;
  const geo = race.geo;
  const theme = THEMES[geo.def.theme] || THEMES.grass;
  const cam = game.camera;
  ctx.save();
  // Viewport clip: the world never bleeds into the HUD rails.
  ctx.beginPath();
  ctx.rect(VIEWPORT.x, VIEWPORT.y, VIEWPORT.width, VIEWPORT.height);
  ctx.clip();
  // Screen shake around the player.
  const sh = game.effects.shake;
  if (sh > 0.2) ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  // Ground with a subtle two-tone checker of mown grass / terrain.
  ctx.fillStyle = theme.ground;
  ctx.fillRect(VIEWPORT.x - 10, VIEWPORT.y - 10, VIEWPORT.width + 20, VIEWPORT.height + 20);
  ctx.fillStyle = theme.ground2;
  const gs = 46 * cam.scale;
  for (let gy = VIEWPORT.y; gy < VIEWPORT.y + VIEWPORT.height + gs; gy += gs) {
    for (let gx = VIEWPORT.x + ((Math.floor(gy / gs) % 2) ? gs / 2 : 0); gx < VIEWPORT.x + VIEWPORT.width + gs; gx += gs) {
      ctx.fillRect(gx, gy, gs / 2, gs / 2);
    }
  }
  const decor = decorFor(geo);
  // Grandstands first (behind the track edge), then the track, then trees.
  for (const st of decor.stands) {
    const [sx, sy] = toScreen(cam, st.x, st.y);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(st.a);
    ctx.fillStyle = 'rgba(20,24,36,0.9)';
    ctx.fillRect(-st.w * cam.scale / 2, -7 * cam.scale, st.w * cam.scale, 14 * cam.scale);
    ctx.fillStyle = '#ffb703';
    for (let i = 0; i < 5; i++) {
      ctx.fillRect((-st.w / 2 + 4 + i * (st.w - 8) / 5) * cam.scale, -5 * cam.scale, 2.4 * cam.scale, 10 * cam.scale);
    }
    ctx.restore();
  }
  drawTrack(ctx, geo, theme, cam);
  drawNitroPads(ctx, geo, cam, race);
  // Skid marks.
  ctx.strokeStyle = 'rgba(12,12,14,0.4)';
  ctx.lineCap = 'round';
  for (const s of game.effects.skids) {
    ctx.globalAlpha = Math.min(0.55, s.life / 9 * 0.55);
    ctx.lineWidth = 3.4 * cam.scale;
    const [x1, y1] = toScreen(cam, s.x1, s.y1);
    const [x2, y2] = toScreen(cam, s.x2, s.y2);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Ghost car (time trial).
  if (race.mode === 'trial' && race.ghostBest) drawGhost(ctx, game, cam);
  // Cars, sorted so the leader draws last (on top).
  const cars = [...race.cars].sort((a, b) => a.position - b.position);
  for (const car of cars) drawCar(ctx, car, theme, cam, game);
  drawParticles(ctx, game, cam);
  drawSpeedLines(ctx, game);
  if (game.race.geo.def.rain) drawRain(ctx, game);
  // Countdown lights, big and centred on the world.
  if (race.phase === 'countdown') drawCountdown(ctx, race);
  ctx.restore();
}

function drawTrack(ctx, geo, theme, cam) {
  const n = geo.n;
  const path = new Path2D();
  const [sx0, sy0] = toScreen(cam, geo.pts[0].x, geo.pts[0].y);
  path.moveTo(sx0, sy0);
  for (let i = 1; i <= n; i++) {
    const p = geo.pts[i % n];
    const [sx, sy] = toScreen(cam, p.x, p.y);
    path.lineTo(sx, sy);
  }
  path.closePath();
  // Asphalt ribbon.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = theme.asphalt;
  ctx.lineWidth = geo.width * cam.scale;
  ctx.stroke(path);
  // Centre dashed line.
  ctx.strokeStyle = 'rgba(244,241,222,0.55)';
  ctx.lineWidth = Math.max(1.5, 2.2 * cam.scale);
  ctx.setLineDash([14 * cam.scale, 18 * cam.scale]);
  ctx.stroke(path);
  ctx.setLineDash([]);
  // Kerbs on the tight corners: red/white dashes on both edges.
  ctx.lineWidth = 5 * cam.scale;
  for (let i = 0; i < n; i += 2) {
    const p = geo.pts[i];
    if (Math.abs(p.curv) < 0.0035) continue;
    const side = Math.sign(p.curv);
    const [ex, ey] = toScreen(cam, p.x - p.ty * side * geo.width / 2, p.y + p.tx * side * geo.width / 2);
    ctx.fillStyle = (Math.floor(i / 2) % 2 === 0) ? theme.kerbA : theme.kerbB;
    ctx.beginPath();
    ctx.arc(ex, ey, 3.2 * cam.scale, 0, Math.PI * 2);
    ctx.fill();
  }
  // Start / finish: chequered band across the road at s=0.
  const g0 = geo.gates[0];
  const [fx, fy] = toScreen(cam, g0.x, g0.y);
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(Math.atan2(g0.ty, g0.tx));
  const w = geo.width * cam.scale;
  const rows = 2;
  const cols = 8;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f4f1de';
      ctx.fillRect(-7 * cam.scale + r * 7 * cam.scale, -w / 2 + c * (w / cols), 7 * cam.scale, w / cols);
    }
  }
  ctx.restore();
  // Start/finish gantry: a bar across the road just before the line,
  // with posts at the edges and the event name on it. The landmark
  // that is in every shot that shows the line.
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(Math.atan2(g0.ty, g0.tx));
  const gx = -16 * cam.scale;
  ctx.strokeStyle = '#14213d';
  ctx.lineWidth = 9 * cam.scale;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(gx, -w / 2 - 6 * cam.scale); ctx.lineTo(gx, w / 2 + 6 * cam.scale); ctx.stroke();
  ctx.fillStyle = '#e9c46a';
  ctx.beginPath(); ctx.arc(gx, -w / 2 - 6 * cam.scale, 3 * cam.scale, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(gx, w / 2 + 6 * cam.scale, 3 * cam.scale, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f8f9fa';
  ctx.font = `bold ${Math.max(7, 7 * cam.scale)}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(gx, 0);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('EMBERLINE GP', 0, 0);
  ctx.restore();
  ctx.restore();
}

function drawNitroPads(ctx, geo, cam, race) {
  for (const pad of geo.pads) {
    const [px, py] = toScreen(cam, pad.x, pad.y);
    const taken = pad.taken[0] === race.cars[0].lap; // player view: dim when used
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pad.angle);
    ctx.globalAlpha = taken ? 0.25 : 0.9;
    ctx.fillStyle = '#4cc9f0';
    ctx.beginPath();
    ctx.moveTo(-12 * cam.scale, -9 * cam.scale);
    ctx.lineTo(2 * cam.scale, 0);
    ctx.lineTo(-12 * cam.scale, 9 * cam.scale);
    ctx.lineTo(-6 * cam.scale, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, game, cam) {
  const race = game.race;
  const ghost = race.ghostBest;
  if (!ghost || !ghost.length) return;
  // Ghost position by race time, interpolated between recorded samples.
  const t = race.raceTime;
  let g = null;
  for (let i = 0; i < ghost.length - 1; i++) {
    if (ghost[i].t <= t && ghost[i + 1].t >= t) { g = ghost[i]; break; }
  }
  if (!g) g = ghost[ghost.length - 1];
  const [gx, gy] = toScreen(cam, g.x, g.y);
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.translate(gx, gy);
  ctx.fillStyle = '#4cc9f0';
  ctx.beginPath();
  ctx.ellipse(0, 0, 15 * cam.scale, 8 * cam.scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCar(ctx, car, theme, cam, game) {
  const v = car.vehicle;
  const [cx, cy] = toScreen(cam, v.x, v.y);
  const len = CAR.length * cam.scale;
  const wid = CAR.width * cam.scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(v.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(1.5, 2.5, len / 2, wid / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Nitro flame.
  if (v.nitroBurning) {
    ctx.fillStyle = '#4cc9f0';
    ctx.beginPath();
    ctx.moveTo(-len / 2, -wid * 0.28);
    ctx.lineTo(-len / 2 - 16 * cam.scale, 0);
    ctx.lineTo(-len / 2, wid * 0.28);
    ctx.closePath();
    ctx.fill();
  }
  drawBody(ctx, car.carDef.body, len, wid, car.carDef.color, car.carDef.color2);
  // Driver number on the roof, readable at contact-sheet scale.
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(9, 11 * cam.scale)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.position), 0, 0);
  // Player marker: a white ring so the eye finds your car instantly.
  if (car.isPlayer) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, len / 2 + 3, wid / 2 + 3, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Small arrow above the player car.
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.moveTo(0, -wid / 2 - 12);
    ctx.lineTo(-5, -wid / 2 - 4);
    ctx.lineTo(5, -wid / 2 - 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Six silhouettes, told apart by shape before colour is even read.
function drawBody(ctx, body, len, wid, color, color2) {
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (body === 'f1') {
    // Open-wheeler: narrow body, wide wings, exposed wheels.
    ctx.rect(-len / 2, -wid * 0.32, len, wid * 0.64);
    ctx.fill();
    ctx.fillRect(len / 2 - 2, -wid / 2, 5, wid);
    ctx.fillRect(-len / 2 - 2, -wid / 2, 5, wid);
  } else if (body === 'muscle') {
    ctx.moveTo(-len / 2, -wid * 0.42);
    ctx.lineTo(len * 0.28, -wid * 0.5);
    ctx.lineTo(len / 2, -wid * 0.34);
    ctx.lineTo(len / 2, wid * 0.34);
    ctx.lineTo(len * 0.28, wid * 0.5);
    ctx.lineTo(-len / 2, wid * 0.42);
    ctx.closePath();
    ctx.fill();
  } else if (body === 'proto') {
    // Prototype: long nose, rear fin.
    ctx.moveTo(-len / 2, -wid * 0.3);
    ctx.lineTo(len * 0.1, -wid * 0.5);
    ctx.lineTo(len / 2, -wid * 0.22);
    ctx.lineTo(len / 2, wid * 0.22);
    ctx.lineTo(len * 0.1, wid * 0.5);
    ctx.lineTo(-len / 2, wid * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-len / 2 - 1, -wid * 0.42, 3, wid * 0.84);
  } else if (body === 'hatch') {
    ctx.beginPath();
    ctx.roundRect(-len / 2, -wid / 2, len * 0.92, wid, wid * 0.32);
    ctx.fill();
  } else {
    // coupe / gt: classic rounded grand tourer.
    ctx.beginPath();
    ctx.roundRect(-len / 2, -wid / 2, len, wid, wid * 0.42);
    ctx.fill();
  }
  ctx.stroke();
  // Cabin / windshield in the secondary livery colour.
  ctx.fillStyle = color2;
  const cw = len * (body === 'f1' ? 0.22 : 0.34);
  ctx.beginPath();
  ctx.roundRect(-cw / 2 + len * 0.05, -wid * 0.3, cw, wid * 0.6, wid * 0.18);
  ctx.fill();
  // Headlights.
  ctx.fillStyle = '#fff8d6';
  ctx.fillRect(len / 2 - 2, -wid * 0.36, 2, wid * 0.16);
  ctx.fillRect(len / 2 - 2, wid * 0.2, 2, wid * 0.16);
}

function drawParticles(ctx, game, cam) {
  for (const p of game.effects.particles) {
    const [px, py] = toScreen(cam, p.x, p.y);
    const a = Math.max(0, p.life / p.max);
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(220,220,220,${0.5 * a})`;
      ctx.beginPath();
      ctx.arc(px, py, p.size * cam.scale * (1 + (1 - a) * 1.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255,183,3,${a})`;
      ctx.beginPath();
      ctx.arc(px, py, p.size * cam.scale, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(180,160,120,${0.45 * a})`;
      ctx.beginPath();
      ctx.arc(px, py, p.size * cam.scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawSpeedLines(ctx, game) {
  // Speed you can see: short streaks at the viewport edges, along the
  // player's velocity, fading in with speed. Screen space, inside the clip.
  const v = game.race.cars[0].vehicle;
  const sp = Math.abs(v.speed);
  if (sp < 55 || game.race.phase !== 'racing') return;
  const n = Math.min(9, Math.floor((sp - 55) / 6));
  const ang = Math.atan2(v.vy, v.vx);
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const t = game.race.raceTime;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    // Pseudo-random but stable per frame: the streaks stream past.
    const r1 = fract(Math.sin(i * 127.1 + Math.floor(t * 9) * 0.7) * 43758.5);
    const r2 = fract(Math.sin(i * 311.7 + Math.floor(t * 9) * 1.3) * 12543.2);
    // Start on a viewport edge, streak inward along the velocity.
    const edge = i % 4;
    let x, y;
    if (edge === 0) { x = VIEWPORT.x + 6 + r1 * 60; y = VIEWPORT.y + r2 * VIEWPORT.height; }
    else if (edge === 1) { x = VIEWPORT.x + VIEWPORT.width - 6 - r1 * 60; y = VIEWPORT.y + r2 * VIEWPORT.height; }
    else if (edge === 2) { x = VIEWPORT.x + r1 * VIEWPORT.width; y = VIEWPORT.y + 6 + r2 * 60; }
    else { x = VIEWPORT.x + r1 * VIEWPORT.width; y = VIEWPORT.y + VIEWPORT.height - 6 - r2 * 60; }
    const len = 16 + r2 * 22;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - dx * len, y - dy * len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRain(ctx, game) {
  // Diagonal rain streaks across the world viewport, animated with the
  // race clock. Only on rain tracks (Neon Docks) — the weather you can see.
  const t = game.race.raceTime;
  ctx.save();
  ctx.strokeStyle = 'rgba(174, 194, 224, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 42; i++) {
    const r1 = fract(Math.sin(i * 91.7 + 13.1) * 24634.6);
    const r2 = fract(Math.sin(i * 47.3 + 7.7) * 16547.9);
    const x = VIEWPORT.x + r1 * VIEWPORT.width;
    const y = VIEWPORT.y + ((r2 * VIEWPORT.height + t * 520) % VIEWPORT.height);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 5, y + 14);
    ctx.stroke();
  }
  ctx.restore();
}

function fract(x) { return x - Math.floor(x); }

function drawCountdown(ctx, race) {
  const cx = VIEWPORT.x + VIEWPORT.width / 2;
  const cy = VIEWPORT.y + VIEWPORT.height / 2 - 40;
  const lights = race.lights;
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,24,0.75)';
  ctx.beginPath();
  ctx.roundRect(cx - 150, cy - 44, 300, 88, 12);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(cx - 84 + i * 84, cy, 30, 0, Math.PI * 2);
    ctx.fillStyle = i < lights ? '#e63946' : 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

// Minimap in the right rail: the whole route, 12 dots, player as a diamond.
export function drawMinimap(ctx, x, y, w, h, geo, cars) {
  ctx.save();
  ctx.fillStyle = UI.panel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = UI.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of geo.pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const pad = 14;
  const sc = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxY - minY));
  const ox = x + (w - (maxX - minX) * sc) / 2 - minX * sc;
  const oy = y + (h - (maxY - minY) * sc) / 2 - minY * sc;
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  geo.pts.forEach((p, i) => {
    const sx = p.x * sc + ox;
    const sy = p.y * sc + oy;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#3a3f46';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  for (const car of cars) {
    const v = car.vehicle;
    const sx = v.x * sc + ox;
    const sy = v.y * sc + oy;
    if (car.isPlayer) {
      ctx.fillStyle = '#ffb703';
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-4.5, -4.5, 9, 9);
      ctx.restore();
    } else {
      ctx.fillStyle = car.carDef.color;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.restore();
}
