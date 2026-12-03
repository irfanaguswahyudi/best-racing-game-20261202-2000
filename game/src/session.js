// EMBERLINE GP — session: modes, championship, persistence, ghosts.
// Owns everything that outlives a single race. Versioned localStorage keys
// so an old save can never corrupt a new build.
import { MODES, POINTS, TRACK_ORDER } from './config.js';

const SAVE_KEY = 'emberline-gp-v1';
const GHOST_KEY = 'emberline-gp-ghost-v1';

export function newSession() {
  return {
    mode: MODES.QUICK,
    carIndex: 0,
    trackIndex: 0,
    champ: null,       // {round, standings: [{driver, points, wins}], results: []}
    best: loadBest(),  // {trackId: {time, sectors}} best laps per track
    ghost: loadGhost(),
  };
}

export function startChampionship(session, drivers) {
  session.champ = {
    round: 0,
    standings: drivers.map((name) => ({ driver: name, points: 0, wins: 0 })),
    results: [],
  };
  session.mode = MODES.CHAMPIONSHIP;
  session.trackIndex = 0;
  saveSession(session);
}

export function applyChampionshipResult(session, standings) {
  if (!session.champ) return;
  const champ = session.champ;
  for (const row of standings) {
    const entry = champ.standings.find((s) => s.driver === row.driver);
    if (!entry) continue;
    entry.points += POINTS[Math.min(row.pos - 1, POINTS.length - 1)] || 0;
    if (row.pos === 1) entry.wins += 1;
  }
  champ.results.push({ track: TRACK_ORDER[champ.round], winner: standings[0]?.driver || '' });
  champ.round++;
  champ.standings.sort((a, b) => b.points - a.points);
  saveSession(session);
}

export function championshipDone(session) {
  return !!session.champ && session.champ.round >= TRACK_ORDER.length;
}

export function recordBestLap(session, trackId, time, sectors) {
  const prev = session.best[trackId];
  if (!prev || time < prev.time) {
    session.best[trackId] = { time, sectors };
    saveSession(session);
    return true;
  }
  return false;
}

function loadBest() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw);
    return data.best || {};
  } catch {
    return {};
  }
}

function saveSession(session) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ best: session.best, champ: session.champ }));
  } catch {
    // Storage full or unavailable: the game still plays, nothing depends on it.
  }
}

export function loadGhost() {
  try {
    const raw = localStorage.getItem(GHOST_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveGhost(session, trackId, trail) {
  session.ghost[trackId] = trail;
  try {
    localStorage.setItem(GHOST_KEY, JSON.stringify(session.ghost));
  } catch {
    // Ghost too big to store: drop it silently, racing continues.
    delete session.ghost[trackId];
  }
}

// Championship standings sorted for the results screen.
export function champTable(session) {
  if (!session.champ) return [];
  return session.champ.standings.map((s, i) => ({ pos: i + 1, ...s }));
}
