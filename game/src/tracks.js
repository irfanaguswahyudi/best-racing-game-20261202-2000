// EMBERLINE GP — track definitions + circuit geometry compilation.
// Definitions are small coordinate tables; buildCircuitGeometry turns one into
// the resampled ribbon the physics, AI, race logic and renderer share.

// Closed Catmull-Rom spline through control points, sampled by arc length.
function catmullRomClosed(points, subdiv) {
  const n = points.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < subdiv; j++) {
      const t = j / subdiv;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  return out;
}

function resampleByArc(points, step) {
  // Cumulative chord lengths, then walk at fixed arc steps.
  const cum = [0];
  for (let i = 1; i <= points.length; i++) {
    const a = points[i - 1];
    const b = points[i % points.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1];
  const count = Math.max(64, Math.round(total / step));
  const out = [];
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const target = (k / count) * total;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
    const a = points[seg % points.length];
    const b = points[(seg + 1) % points.length];
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = (target - cum[seg]) / span;
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return { samples: out, length: total };
}

export const TRACK_DEFS = [
  {
    id: 'grand-ember', name: 'GRAND EMBER', theme: 'sunset', width: 62, grip: 1.0,
    weather: 'Clear dusk', laps: 3,
    blurb: 'Hero circuit. One hairpin, one long finish straight.',
    points: [[320, 100], [560, 92], [760, 115], [875, 190], [855, 305], [760, 365], [700, 440], [555, 458], [385, 425], [300, 335], [175, 335], [115, 245], [140, 160]],
  },
  {
    id: 'ember-ring', name: 'EMBER RING', theme: 'grass', width: 60, grip: 1.0,
    weather: 'Clear noon', laps: 3,
    blurb: 'High-speed oval. Flat out, inches apart.',
    points: [[250, 130], [500, 105], [750, 130], [880, 260], [750, 390], [500, 415], [250, 390], [120, 260]],
  },
  {
    id: 'neon-docks', name: 'NEON DOCKS', theme: 'street', width: 56, grip: 0.97,
    weather: 'Rain', rain: true, laps: 3,
    blurb: 'Street circuit. Walls, chicanes, zero runoff.',
    points: [[150, 110], [850, 110], [860, 200], [700, 200], [700, 300], [860, 300], [860, 420], [150, 420], [140, 300], [300, 300], [300, 200], [140, 200]],
  },
  {
    id: 'hairpin-ridge', name: 'HAIRPIN RIDGE', theme: 'mountain', width: 54, grip: 0.94,
    weather: 'Clear dusk', laps: 3,
    blurb: 'Mountain switchbacks. Brake early or pay for it.',
    points: [[150, 120], [850, 120], [880, 220], [600, 220], [600, 300], [880, 300], [880, 400], [150, 400], [120, 300], [400, 300], [400, 220], [120, 220]],
  },
  {
    id: 'coral-bay', name: 'CORAL BAY', theme: 'coast', width: 60, grip: 1.0,
    weather: 'Clear noon', laps: 3,
    blurb: 'Coastal sweepers. Fast, flowing, unforgiving kerbs.',
    points: [[180, 140], [450, 90], [720, 110], [890, 200], [860, 330], [640, 420], [380, 440], [170, 380], [110, 260]],
  },
  {
    id: 'floodlight-park', name: 'FLOODLIGHT PARK', theme: 'night', width: 56, grip: 0.98,
    weather: 'Clear night', laps: 3,
    blurb: 'Technical night circuit under the lights.',
    points: [[180, 120], [500, 95], [780, 140], [880, 260], [760, 380], [640, 395], [560, 450], [300, 450], [150, 370], [120, 240]],
  },
  {
    id: 'dune-rush', name: 'DUNE RUSH', theme: 'desert', width: 66, grip: 0.96,
    weather: 'Hot dusk', laps: 3,
    blurb: 'Desert triangle. Long straights, dusty braking zones.',
    points: [[150, 120], [850, 110], [880, 300], [600, 430], [300, 420], [120, 300]],
  },
  {
    id: 'glacier-pass', name: 'GLACIER PASS', theme: 'snow', width: 62, grip: 0.88,
    weather: 'Light snow', laps: 3,
    blurb: 'Snow sweepers. Low grip, long slides, brave entries.',
    points: [[200, 160], [480, 90], [760, 130], [880, 250], [800, 400], [520, 440], [260, 400], [130, 300]],
  },
];

export function trackDef(id) {
  return TRACK_DEFS.find((t) => t.id === id) || TRACK_DEFS[0];
}

// Compile a track definition into race-ready geometry.
// Returns samples with tangents/curvature, lap length, checkpoint gates,
// grid spots, nitro pads, and a per-sample AI speed envelope.
export function buildCircuitGeometry(def) {
  const smooth = catmullRomClosed(def.points, 24);
  const { samples, length } = resampleByArc(smooth, 4);
  const n = samples.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = samples[(i - 1 + n) % n];
    const b = samples[(i + 1) % n];
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    pts.push({ x: samples[i][0], y: samples[i][1], tx, ty, s: (i / n) * length });
  }
  // Curvature from heading change between neighbours (rad per unit length).
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    const dAng = Math.atan2(next.ty, next.tx) - Math.atan2(prev.ty, prev.tx);
    const wrapped = Math.atan2(Math.sin(dAng), Math.cos(dAng));
    pts[i].curv = wrapped / ((2 * length) / n);
  }
  // AI speed envelope: lateral-accel limit AND steering limit (a car cannot
  // turn faster than its steering authority allows), then backward braking.
  const latAccel = 48;
  const brakeDecel = 88;
  const ds = length / n;
  const vmax = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const c = Math.abs(pts[i].curv);
    if (c < 1e-5) { vmax[i] = 104; continue; }
    const vGrip = Math.sqrt(latAccel / c);
    // Steering limit: v * steerRate(v) >= v^2 * c  =>  v(34+v) = 79.9/c.
    const vSteer = (-34 + Math.sqrt(34 * 34 + 4 * 79.9 / c)) / 2;
    vmax[i] = Math.max(24, Math.min(104, vGrip, vSteer));
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = n - 1; i >= 0; i--) {
      const nxt = vmax[(i + 1) % n];
      const allowed = Math.sqrt(nxt * nxt + 2 * brakeDecel * ds);
      if (vmax[i] > allowed) vmax[i] = allowed;
    }
  }
  // Checkpoint gates: finish at s=0, then quarters. Gate = point + normal.
  const gates = [0, 0.25, 0.5, 0.75].map((f) => {
    const idx = Math.floor(f * n) % n;
    const p = pts[idx];
    return { s: f * length, x: p.x, y: p.y, tx: p.tx, ty: p.ty, nx: -p.ty, ny: p.tx, idx };
  });
  // Grid: 6 rows x 2, behind the finish line, staggered. Rows 34 apart:
  // a car is 30 long, so neighbours never spawn overlapped.
  const grid = [];
  for (let row = 0; row < 6; row++) {
    for (let side = 0; side < 2; side++) {
      const back = 30 + row * 34;
      const idx = ((Math.round(((length - back) / length) * n)) % n + n) % n;
      const p = pts[idx];
      const lat = (side === 0 ? -1 : 1) * 15;
      grid.push({ x: p.x - p.ty * lat, y: p.y + p.tx * lat, angle: Math.atan2(p.ty, p.tx), s: length - back });
    }
  }
  // Nitro pads: cyan chevrons at fixed lap fractions, alternating sides.
  const pads = [0.18, 0.42, 0.66, 0.88].map((f, k) => {
    const idx = Math.floor(f * n) % n;
    const p = pts[idx];
    const lat = (k % 2 === 0 ? -1 : 1) * def.width * 0.22;
    return { x: p.x - p.ty * lat, y: p.y + p.tx * lat, angle: Math.atan2(p.ty, p.tx), s: f * length, taken: {} };
  });
  return { def, pts, n, length, ds, vmax, gates, grid, pads, width: def.width };
}

// Nearest-sample search in a bounded window around a previous index.
// Returns { idx, dist, lateral } where lateral is signed distance from centerline.
export function projectToCircuit(geo, x, y, prevIdx, window = 80) {
  let best = -1;
  let bestD2 = Infinity;
  for (let k = -window; k <= window; k++) {
    const idx = (((prevIdx + k) % geo.n) + geo.n) % geo.n;
    const p = geo.pts[idx];
    const dx = x - p.x;
    const dy = y - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = idx; }
  }
  const p = geo.pts[best];
  const lateral = (x - p.x) * -p.ty + (y - p.y) * p.tx;
  return { idx: best, dist: Math.sqrt(bestD2), lateral };
}

// Signed forward crossing of a gate line: the car's projection along the
// gate tangent moves from behind the gate to past it, while it stays
// within the road's width laterally. Moving backwards cannot count.
export function crossedGate(gate, halfWidth, px, py, cx, cy) {
  const tPrev = (px - gate.x) * gate.tx + (py - gate.y) * gate.ty;
  const tCur = (cx - gate.x) * gate.tx + (cy - gate.y) * gate.ty;
  if (!(tPrev < 0 && tCur >= 0)) return false;
  const lat = (cx - gate.x) * gate.nx + (cy - gate.y) * gate.ny;
  return Math.abs(lat) <= halfWidth + 10;
}
