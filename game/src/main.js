// EMBERLINE GP — boot, fixed-step loop, screens, shot mode.
// main.js only wires the modules together: it initialises, steps, renders
// and handles lifecycle. The race lives in race.js, the driving in ai.js.
import { CANVAS, CARS, DRIVERS, MODES, FIXED_DT, TRACK_ORDER } from './config.js';
import { buildCircuitGeometry, trackDef } from './tracks.js';
import { createRace, advanceRace, resetPlayerToTrack, raceStandings, PHASE } from './race.js';
import { drawWorld, computeCamera } from './render.js';
import { drawHUD, drawTitle, drawCarSelect, drawTrackSelect, drawResults } from './ui.js';
import { makeEffects, stepEffects, spawnSmoke, spawnSparks, spawnDust, addSkid, addShake } from './effects.js';
import { makeAudio, initAudio, updateEngineSound, playCountdownBeep, playThud, playWinJingle, toggleMute } from './audio.js';
import { makeInput, bindInput, drivingInput, wasPressed, endFrame, clickedRect } from './input.js';
import { newSession, startChampionship, applyChampionshipResult, championshipDone, recordBestLap, saveGhost } from './session.js';
import { stageShot } from './shots.js';
import { hashSeed } from './random.js';

const SCREENS = { TITLE: 'title', CAR: 'car', TRACK: 'track', RACE: 'race', RESULTS: 'results' };

export function createGame(canvas) {
  const game = {
    canvas,
    ctx: canvas.getContext('2d'),
    session: newSession(),
    race: null,
    camera: null,
    effects: makeEffects(99),
    audio: makeAudio(),
    input: makeInput(),
    screen: SCREENS.TITLE,
    menuButtons: [],
    paused: false,
    acc: 0,
    last: 0,
    lastLights: 0,
    shotMode: null,
    shotDone: false,
  };
  bindInput(game.input, canvas);
  return game;
}

function carDefsFor(session) {
  const picked = CARS[session.carIndex];
  const defs = [picked];
  for (let i = 0; i < 11; i++) defs.push(CARS[(session.carIndex + 1 + i) % CARS.length]);
  return defs;
}

function startRace(game) {
  const session = game.session;
  const trackId = session.mode === MODES.CHAMPIONSHIP
    ? TRACK_ORDER[session.champ.round]
    : TRACK_ORDER[session.trackIndex];
  const geo = buildCircuitGeometry(trackDef(trackId));
  const drivers = ['YOU', ...DRIVERS.slice(0, 11)];
  game.race = createRace(geo, carDefsFor(session), drivers, session.mode, {
    seed: hashSeed('race-' + trackId + '-' + Date.now() % 100000),
    ghostBest: session.mode === MODES.TIME_TRIAL ? session.ghost[trackId] || null : null,
  });
  game.camera = computeCamera(geo);
  game.effects = makeEffects(99);
  game.screen = SCREENS.RACE;
  game.paused = false;
  game.lastLights = 0;
}

function finishRace(game) {
  const race = game.race;
  const session = game.session;
  const player = race.cars[0];
  if (session.mode === MODES.CHAMPIONSHIP) {
    applyChampionshipResult(session, raceStandings(race));
  }
  if (player.bestLap) recordBestLap(session, race.trackId, player.bestLap, player.sectors);
  if (session.mode === MODES.TIME_TRIAL && race.ghost.length > 0) {
    const trail = race.ghost.filter((_, i) => i % 9 === 0);
    saveGhost(session, race.trackId, trail);
  }
  if (player.position === 1) playWinJingle(game.audio);
  game.screen = SCREENS.RESULTS;
}

// Particles + skid marks + shake from this frame's car states.
function spawnFrameEffects(game) {
  const race = game.race;
  if (!race) return;
  for (const car of race.cars) {
    const v = car.vehicle;
    const fx = Math.cos(v.angle);
    const fy = Math.sin(v.angle);
    const rx = v.x - fx * 12;
    const ry = v.y - fy * 12;
    if (v.drifting && Math.abs(v.speed) > 26) {
      spawnSmoke(game.effects, rx, ry, -v.vx * 0.2, -v.vy * 0.2, car.isPlayer ? 3 : 1);
      addSkid(game.effects, car.prevX - fx * 12, car.prevY - fy * 12, rx, ry);
    }
    if (v.offTrack && Math.abs(v.speed) > 20) spawnDust(game.effects, v.x, v.y, 1);
    if (v.spark) {
      spawnSparks(game.effects, v.x, v.y, car.isPlayer ? 10 : 5);
      if (car.isPlayer) { playThud(game.audio); addShake(game.effects, 5); }
      v.spark = false;
    }
  }
}

function stepGame(game, dt) {
  const race = game.race;
  if (!race || game.screen !== SCREENS.RACE) return;
  if (game.paused) return;
  const input = drivingInput(game.input);
  advanceRace(race, dt, input, false);
  spawnFrameEffects(game);
  stepEffects(game.effects, dt);
  const player = race.cars[0];
  updateEngineSound(game.audio, Math.abs(player.vehicle.speed), player.carDef.topSpeed, player.vehicle.drifting, race.phase === PHASE.RACING);
  if (race.lights !== game.lastLights) {
    if (race.phase === PHASE.COUNTDOWN && race.lights > 0) playCountdownBeep(game.audio, false);
    game.lastLights = race.lights;
  }
  if (race.phase === PHASE.RACING && game.lastLights !== 0) {
    playCountdownBeep(game.audio, true);
    game.lastLights = 0;
  }
  if (race.phase === PHASE.FINISHED && game.screen === SCREENS.RACE) finishRace(game);
}

function handleMenuClicks(game) {
  const input = game.input;
  if (!input.mouse.clicked) return;
  for (const b of game.menuButtons || []) {
    if (!clickedRect(input, b.x, b.y, b.w, b.h)) continue;
    initAudio(game.audio);
    if (game.screen === SCREENS.TITLE) {
      game.session.mode = b.id;
      game.screen = SCREENS.CAR;
    } else if (game.screen === SCREENS.CAR) {
      if (b.id === 'continue') {
        game.screen = SCREENS.TRACK;
        if (game.session.mode === MODES.CHAMPIONSHIP) {
          startChampionship(game.session, ['YOU', ...DRIVERS.slice(0, 11)]);
        }
      } else {
        game.session.carIndex = b.id;
      }
    } else if (game.screen === SCREENS.TRACK) {
      if (b.id === 'continue') {
        startRace(game);
      } else {
        game.session.trackIndex = b.id;
      }
    } else if (game.screen === SCREENS.RESULTS) {
      if (b.id === 'again') {
        if (game.session.mode === MODES.CHAMPIONSHIP && !championshipDone(game.session)) {
          game.session.trackIndex = game.session.champ.round;
          startRace(game);
        } else if (game.session.mode === MODES.CHAMPIONSHIP) {
          game.screen = SCREENS.TITLE;
        } else {
          startRace(game);
        }
      } else if (b.id === 'menu') {
        game.screen = SCREENS.TITLE;
      }
    }
    break;
  }
}

function handleKeys(game) {
  const input = game.input;
  if (wasPressed(input, 'm')) toggleMute(game.audio);
  if (game.screen === SCREENS.RACE) {
    if (wasPressed(input, 'p')) game.paused = !game.paused;
    if (wasPressed(input, 'r')) resetPlayerToTrack(game.race);
    if (wasPressed(input, 'escape')) game.screen = SCREENS.TITLE;
  } else if (wasPressed(input, 'escape') || wasPressed(input, 'enter')) {
    if (game.screen === SCREENS.CAR || game.screen === SCREENS.TRACK) game.screen = SCREENS.TITLE;
  }
  if (wasPressed(input, ' ') || wasPressed(input, 'enter')) initAudio(game.audio);
}

function render(game) {
  const ctx = game.ctx;
  ctx.clearRect(0, 0, CANVAS.width, CANVAS.height);
  if (game.screen === SCREENS.TITLE) drawTitle(ctx, game, game.input);
  else if (game.screen === SCREENS.CAR) drawCarSelect(ctx, game, game.input);
  else if (game.screen === SCREENS.TRACK) drawTrackSelect(ctx, game, game.input);
  else if (game.screen === SCREENS.RACE || game.screen === SCREENS.RESULTS) {
    if (game.screen === SCREENS.RACE) {
      if (game.race) {
        if (!game.camera) game.camera = computeCamera(game.race.geo);
        drawWorld(ctx, game);
        drawHUD(ctx, game);
        if (game.paused) {
          ctx.fillStyle = 'rgba(10,14,24,0.6)';
          ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
          ctx.fillStyle = '#f4f1de';
          ctx.font = 'bold 56px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('PAUSED', 640, 360);
          ctx.font = '20px sans-serif';
          ctx.fillText('P to resume  •  R to reset to track  •  Esc for menu', 640, 400);
          ctx.textAlign = 'left';
        }
      }
    } else {
      drawResults(ctx, game, game.input);
    }
  }
}

function frame(game, now) {
  const dtMs = Math.min(100, now - (game.last || now));
  game.last = now;
  game.acc += dtMs / 1000;
  let steps = 0;
  while (game.acc >= FIXED_DT && steps < 5) {
    stepGame(game, FIXED_DT);
    game.acc -= FIXED_DT;
    steps++;
  }
  if (steps === 5) game.acc = 0;
  handleKeys(game);
  handleMenuClicks(game);
  render(game);
  endFrame(game.input);
  requestAnimationFrame((t) => frame(game, t));
}

export function boot(canvas) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = params.get('seed') ? Number(params.get('seed')) : undefined;
  const game = createGame(canvas);
  game.spawnFrameEffects = () => spawnFrameEffects(game);
  window.__game = game; // test/debug handle; the game never reads it back
  if (shot) {
    // Shot mode: stage the deterministic state, render once, signal ready.
    game.shotMode = shot;
    game.screen = SCREENS.RACE;
    stageShot(game, shot, seed);
    if (game.race) game.camera = computeCamera(game.race.geo);
    render(game);
    render(game);
    window.__shotReady = true;
    game.shotDone = true;
    return game;
  }
  requestAnimationFrame((t) => frame(game, t));
  return game;
}
