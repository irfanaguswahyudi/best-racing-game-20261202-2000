// EMBERLINE GP — HUD rails, menus and results screens, all canvas-drawn.
// Layout: three compact rails around one large world viewport (61% of the
// frame), nothing floating over the road, nothing clipped at edges.
import { VIEWPORT, UI, LAPS, CARS, MODES, TRACK_ORDER } from './config.js';
import { TRACK_DEFS } from './tracks.js';
import { formatTime, raceStandings } from './race.js';
import { drawMinimap } from './render.js';
import { champTable } from './session.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = UI.panel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = UI.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 13, color = UI.dim) {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function big(ctx, text, x, y, size = 40, color = UI.text) {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

// Top rail: LAP | POSITION | SPEED | RACE TIMER | identity.
export function drawTopRail(ctx, game) {
  const race = game.race;
  const player = race.cars[0];
  const y = 20, h = 56;
  // LAP
  panel(ctx, 24, y, 176, h);
  label(ctx, 'LAP', 40, y + 18);
  big(ctx, `${Math.min(player.lap, LAPS)}/${LAPS}`, 40, y + 46, 30);
  // POSITION
  panel(ctx, 216, y, 184, h);
  label(ctx, 'POSITION', 232, y + 18);
  const posColor = player.position <= 3 ? '#2a9d8f' : UI.text;
  big(ctx, `P${player.position}/12`, 232, y + 46, 30, posColor);
  // SPEED
  panel(ctx, 416, y, 280, h);
  label(ctx, 'SPEED', 432, y + 18);
  const kmh = Math.round(Math.abs(player.vehicle.speed) * 3.6);
  big(ctx, `${kmh}`, 432, y + 46, 34);
  label(ctx, 'km/h', 540, y + 46, 18);
  // RACE TIMER
  panel(ctx, 712, y, 272, h);
  label(ctx, 'RACE TIME', 728, y + 18);
  big(ctx, race.raceTime > 0 ? formatTime(race.raceTime).slice(0, 7) : '0:00.00', 728, y + 46, 30);
  // IDENTITY
  panel(ctx, 1000, y, 256, h);
  label(ctx, 'EMBERLINE GP', 1016, y + 22, 14, UI.accent);
  label(ctx, race.geo.def.name, 1016, y + 44, 17, UI.text);
}

// Right rail: minimap, live top five, race-control status.
export function drawRightRail(ctx, game) {
  const race = game.race;
  drawMinimap(ctx, 1072, 88, 184, 190, race.geo, race.cars);
  // Player-centred standings: the five cars around YOU (two ahead, you,
  // two behind), so the rail shows the fight you are actually in. The
  // old top-5 spent the rail on leaders while YOU were P10–P12 in three
  // showcase frames and the viewer could not tell who you were chasing.
  // (R2 fix, 03 Des.) The leader keeps a compact reference line above.
  panel(ctx, 1072, 294, 184, 216);
  const st = raceStandings(race);
  const youIdx = st.findIndex((r) => r.isPlayer);
  const leader = st[0];
  label(ctx, 'AROUND YOU', 1088, 316, 12, UI.accent);
  if (youIdx > 2) {
    ctx.fillStyle = UI.dim;
    ctx.font = '12px sans-serif';
    ctx.fillText(`LEADER P1 ${leader.driver} · LAP ${leader.lap}`, 1088, 334);
  }
  let lo = Math.max(0, youIdx - 2);
  let hi = Math.min(st.length, lo + 5);
  lo = Math.max(0, hi - 5);
  const window = st.slice(lo, hi);
  window.forEach((row, i) => {
    const ry = 358 + i * 32;
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(1096, ry - 5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = row.isPlayer ? UI.accent : UI.text;
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`P${row.pos} ${row.driver}`, 1108, ry);
    ctx.fillStyle = UI.dim;
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(row.finished ? formatTime(row.finishTime).slice(0, 7) : `LAP ${row.lap}`, 1240, ry);
    ctx.textAlign = 'left';
  });
  // Race-control status + fastest lap.
  panel(ctx, 1072, 526, 184, 110);
  const status = raceStatusText(race);
  const lines = status.text.split(' — ');
  label(ctx, lines[0], 1088, 552, 15, status.color);
  if (lines[1]) label(ctx, lines[1], 1088, 574, 15, status.color);
  const fast = fastestLapOf(race);
  label(ctx, 'FASTEST LAP', 1088, 602, 11, UI.dim);
  ctx.fillStyle = UI.text;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(fast ? `${formatTime(fast.time).slice(0, 7)} ${fast.driver}` : '--', 1088, 622);
}

function fastestLapOf(race) {
  let best = null;
  for (const c of race.cars) {
    if (c.bestLap > 0 && (!best || c.bestLap < best.time)) best = { time: c.bestLap, driver: c.driver.name };
  }
  return best;
}

function raceStatusText(race) {
  if (race.phase === 'countdown') return { text: race.lights > 0 ? `LIGHTS ${race.lights}/3` : 'GET READY…', color: UI.accent };
  if (race.phase === 'finished') return { text: race.winner ? (race.winner.isPlayer ? 'FINISHED — YOU WIN!' : `FINISHED — ${race.winner.driver.name} WINS`) : 'FINISHED', color: '#2a9d8f' };
  const player = race.cars[0];
  if (player.lap >= LAPS) return { text: 'FINAL LAP', color: '#e63946' };
  if (player.wrongWay > 0.8) return { text: 'WRONG WAY — TURN AROUND', color: '#e63946' };
  return { text: 'GREEN FLAG — RACING', color: '#2a9d8f' };
}

// Bottom rail: nitro, best/last lap, sectors, drift + latest event.
export function drawBottomRail(ctx, game) {
  const race = game.race;
  const player = race.cars[0];
  const v = player.vehicle;
  const y = 648, h = 56;
  // NITRO — three charge blocks.
  panel(ctx, 24, y, 336, h);
  label(ctx, 'NITRO  [SPACE]', 40, y + 18);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < v.nitro ? UI.nitro : 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(40 + i * 58, y + 26, 50, 20, 4);
    ctx.fill();
  }
  // BEST / LAST LAP — two columns, one row each.
  panel(ctx, 376, y, 336, h);
  label(ctx, 'BEST LAP', 392, y + 18, 13);
  ctx.fillStyle = UI.text;
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(formatTime(player.bestLap), 392, y + 44);
  label(ctx, 'LAST LAP', 560, y + 18, 13);
  ctx.fillStyle = UI.text;
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(formatTime(player.lastLap), 560, y + 44);
  // SECTOR TIMES
  panel(ctx, 728, y, 272, h);
  label(ctx, 'SECTORS', 744, y + 18);
  const secs = player.sectors.map((s) => (s > 0 ? s.toFixed(1) : '--.-'));
  ctx.fillStyle = UI.text;
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`S1 ${secs[0]}   S2 ${secs[1]}   S3 ${secs[2]}`, 744, y + 44);
  // DRIFT + LATEST EVENT
  panel(ctx, 1016, y, 240, h);
  label(ctx, 'DRIFT SCORE', 1032, y + 18);
  const last = race.events[race.events.length - 1];
  ctx.fillStyle = UI.accent;
  ctx.font = 'bold 16px sans-serif';
  const evt = last ? ` · ${last.text.slice(0, 22)}` : '';
  ctx.fillText(`${Math.floor(player.vehicle.driftScore)} pts${evt}`, 1032, y + 44);
}

export function drawHUD(ctx, game) {
  drawTopRail(ctx, game);
  drawRightRail(ctx, game);
  drawBottomRail(ctx, game);
}

// ---------- Menus ----------

function button(ctx, x, y, w, h, text, active, hover) {
  ctx.fillStyle = active ? UI.accent : hover ? 'rgba(255,183,3,0.25)' : 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = active ? UI.accent : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = active ? '#14213d' : UI.text;
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export function drawTitle(ctx, game, input) {
  ctx.fillStyle = '#0a0e18';
  ctx.fillRect(0, 0, 1280, 720);
  // Ember gradient banner.
  const g = ctx.createLinearGradient(0, 0, 1280, 0);
  g.addColorStop(0, '#e63946');
  g.addColorStop(0.5, '#ffb703');
  g.addColorStop(1, '#e63946');
  ctx.fillStyle = g;
  ctx.fillRect(0, 148, 1280, 4);
  ctx.fillStyle = UI.text;
  ctx.font = 'bold 84px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBERLINE GP', 640, 140);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillStyle = UI.accent;
  ctx.fillText('6 CARS  •  8 TRACKS  •  3 MODES  •  12-CAR GRIDS', 640, 196);
  ctx.fillStyle = UI.dim;
  ctx.font = '18px sans-serif';
  ctx.fillText('A top-down arcade circuit racer. Brake early, drift late, own the line.', 640, 232);
  ctx.textAlign = 'left';
  const modes = [
    { id: MODES.QUICK, label: 'QUICK RACE', sub: '3 laps, 12 cars, one track' },
    { id: MODES.CHAMPIONSHIP, label: 'CHAMPIONSHIP', sub: '8 races, points, one champion' },
    { id: MODES.TIME_TRIAL, label: 'TIME TRIAL', sub: 'Beat your ghost, chase the sectors' },
  ];
  game.menuButtons = [];
  modes.forEach((m, i) => {
    const x = 290 + i * 240;
    const hover = input.mouse.x >= x && input.mouse.x <= x + 220 && input.mouse.y >= 300 && input.mouse.y <= 420;
    button(ctx, x, 300, 220, 120, m.label, false, hover);
    ctx.fillStyle = UI.dim;
    ctx.font = '15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(m.sub, x + 110, 452);
    ctx.textAlign = 'left';
    game.menuButtons.push({ id: m.id, x, y: 300, w: 220, h: 120 });
  });
  ctx.fillStyle = UI.dim;
  ctx.font = '16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Drive: WASD / Arrows  •  Nitro: Space  •  Drift: Shift  •  Reset: R  •  Pause: P  •  Mute: M', 640, 540);
  ctx.fillText('Click a mode to start. Pick your car and track on the next screens.', 640, 570);
  ctx.textAlign = 'left';
}

export function drawCarSelect(ctx, game, input) {
  ctx.fillStyle = '#0a0e18';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = UI.text;
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PICK YOUR CAR', 640, 90);
  ctx.textAlign = 'left';
  game.menuButtons = [];
  CARS.forEach((car, i) => {
    const x = 90 + (i % 3) * 390;
    const y = 140 + Math.floor(i / 3) * 250;
    const hover = input.mouse.x >= x && input.mouse.x <= x + 360 && input.mouse.y >= y && input.mouse.y <= y + 210;
    const active = game.session.carIndex === i;
    ctx.fillStyle = active ? 'rgba(255,183,3,0.16)' : 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.roundRect(x, y, 360, 210, 10);
    ctx.fill();
    ctx.strokeStyle = active ? UI.accent : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = active ? 2.5 : 1.5;
    ctx.stroke();
    // Car swatch: silhouette bar in livery colours.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(x + 24, y + 26, 120, 44, 10);
    ctx.fill();
    ctx.fillStyle = car.color2;
    ctx.beginPath();
    ctx.roundRect(x + 54, y + 38, 60, 20, 5);
    ctx.fill();
    ctx.fillStyle = UI.text;
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(car.name, x + 160, y + 56);
    ctx.fillStyle = UI.dim;
    ctx.font = '15px sans-serif';
    ctx.fillText(car.blurb, x + 24, y + 100);
    ctx.fillStyle = UI.text;
    ctx.font = '17px sans-serif';
    ctx.fillText(`TOP ${Math.round(car.topSpeed * 3.6)} km/h   ACCEL ${car.accel}   GRIP ${car.grip.toFixed(2)}`, x + 24, y + 136);
    ctx.fillText(`DRIFT ${car.drift.toFixed(2)}   BRAKE ${car.brake}`, x + 24, y + 164);
    game.menuButtons.push({ id: i, x, y, w: 360, h: 210 });
  });
  button(ctx, 490, 640, 300, 48, 'CONTINUE →', false, false);
  game.menuButtons.push({ id: 'continue', x: 490, y: 640, w: 300, h: 48 });
}

export function drawTrackSelect(ctx, game, input) {
  ctx.fillStyle = '#0a0e18';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = UI.text;
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(game.session.mode === MODES.CHAMPIONSHIP ? 'CHAMPIONSHIP — 8 ROUNDS' : 'PICK YOUR TRACK', 640, 90);
  ctx.textAlign = 'left';
  game.menuButtons = [];
  TRACK_DEFS.forEach((t, i) => {
    const x = 90 + (i % 4) * 290;
    const y = 130 + Math.floor(i / 4) * 240;
    const active = game.session.trackIndex === i;
    ctx.fillStyle = active ? 'rgba(255,183,3,0.16)' : 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.roundRect(x, y, 260, 200, 10);
    ctx.fill();
    ctx.strokeStyle = active ? UI.accent : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = active ? 2.5 : 1.5;
    ctx.stroke();
    // Mini route sketch from the track's own control points.
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    t.points.forEach((p, k) => {
      const sx = x + 30 + (p[0] / 1000) * 200;
      const sy = y + 26 + (p[1] / 520) * 110;
      if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = UI.text;
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(t.name, x + 18, y + 168);
    ctx.fillStyle = UI.dim;
    ctx.font = '14px sans-serif';
    ctx.fillText(`${t.weather}  •  grip ${t.grip.toFixed(2)}`, x + 18, y + 190);
    game.menuButtons.push({ id: i, x, y, w: 260, h: 200 });
  });
  const label2 = game.session.mode === MODES.CHAMPIONSHIP ? 'START ROUND 1 →' : 'START RACE →';
  button(ctx, 490, 640, 300, 48, label2, false, false);
  game.menuButtons.push({ id: 'continue', x: 490, y: 640, w: 300, h: 48 });
}

// Results: full standings, fastest lap, drift score, championship table.
export function drawResults(ctx, game, input) {
  const race = game.race;
  ctx.fillStyle = 'rgba(10,14,24,0.92)';
  ctx.fillRect(0, 0, 1280, 720);
  const player = race.cars[0];
  ctx.fillStyle = UI.text;
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(player.position === 1 ? 'VICTORY!' : `P${player.position} — RACE COMPLETE`, 640, 96);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = UI.accent;
  ctx.fillText(`${race.geo.def.name}  •  Fastest lap ${formatTime(race.fastestLap.time)} by ${race.fastestLap.driver}  •  Your drift score ${Math.floor(player.vehicle.driftScore)} pts`, 640, 132);
  ctx.textAlign = 'left';
  const rows = raceStandings(race);
  rows.forEach((row, i) => {
    const y = 168 + i * 36;
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fillRect(280, y - 24, 720, 36);
    }
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(304, y - 6, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = row.isPlayer ? UI.accent : UI.text;
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(`P${row.pos}`, 326, y);
    ctx.fillText(row.driver, 386, y);
    ctx.fillStyle = UI.dim;
    ctx.font = '17px sans-serif';
    ctx.fillText(row.car, 560, y);
    ctx.textAlign = 'right';
    ctx.fillText(row.finished ? formatTime(row.finishTime) : `LAP ${row.lap}`, 980, y);
    ctx.textAlign = 'left';
  });
  if (game.session.mode === MODES.CHAMPIONSHIP && game.session.champ) {
    ctx.fillStyle = UI.accent;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('CHAMPIONSHIP STANDINGS', 280, 640);
    const table = champTable(game.session);
    // Compact: one line, comma-separated.
    ctx.fillStyle = UI.text;
    ctx.font = '17px sans-serif';
    ctx.fillText(table.map((s) => `${s.pos}. ${s.driver} ${s.points}pts`).join('   '), 280, 668);
  }
  game.menuButtons = [
    { id: 'again', x: 340, y: 640, w: 220, h: 48 },
    { id: 'menu', x: 600, y: 640, w: 220, h: 48 },
  ];
  button(ctx, 340, 640, 220, 48, 'RACE AGAIN', false, false);
  button(ctx, 600, 640, 220, 48, 'MAIN MENU', false, false);
}
