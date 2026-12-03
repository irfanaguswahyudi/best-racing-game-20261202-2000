// EMBERLINE GP — tuning numbers, car roster, points table.
// One file, one job: every magic number the rest of the game shares lives here.

export const WORLD = { width: 1000, height: 520 };
export const CANVAS = { width: 1280, height: 720 };
export const VIEWPORT = { x: 24, y: 88, width: 1032, height: 548 };
export const LAPS = 3;
export const GRID_SIZE = 12;
export const FIXED_DT = 1 / 60;

// Car physics (world units: 1 unit ~ 1 m; car is 30 x 16 units).
export const CAR = { length: 30, width: 16, radius: 13 };
export const PHYS = {
  drag: 0.0016,        // quadratic drag coefficient on forward speed
  rolling: 6,          // rolling resistance (units/s^2)
  maxSteer: 2.35,      // rad/s at low speed
  steerFalloff: 34,    // steering authority fades with speed (rad/s ~ maxSteer * falloff/(falloff+speed))
  lateralGrip: 11.0,   // lateral velocity decay per second on asphalt
  driftGrip: 3.2,      // lateral grip while handbraking
  offTrackGrip: 4.5,   // lateral grip off the asphalt
  offTrackDrag: 26,    // extra decel off-track (units/s^2)
  wallBounce: 0.35,    // speed kept after a wall scrape
  collideLoss: 0.82,   // speed kept after a car-to-car hit
  nitroAccel: 46,      // extra accel while nitro burns
  nitroDrain: 1.15,    // charges per second of nitro
  nitroTopBonus: 12,   // extra top speed while nitro burns
};

// Six selectable cars. Same physics for player and AI; the numbers are the difference.
export const CARS = [
  { id: 'falcon', name: 'FALCON S', body: 'coupe', color: '#e63946', color2: '#f4f1de', topSpeed: 96, accel: 52, brake: 88, grip: 1.0, drift: 0.85, blurb: 'Balanced coupe. Forgiving everywhere.' },
  { id: 'kobra', name: 'KOBRA R', body: 'gt', color: '#ffb703', color2: '#14213d', topSpeed: 101, accel: 54, brake: 82, grip: 0.86, drift: 1.25, blurb: 'Drift king. Loose tail, huge top end.' },
  { id: 'titan', name: 'TITAN X', body: 'muscle', color: '#2a9d8f', color2: '#e9c46a', topSpeed: 90, accel: 62, brake: 80, grip: 0.95, drift: 0.9, blurb: 'Muscle launch. Rocket off the line.' },
  { id: 'nimbus', name: 'NIMBUS E', body: 'f1', color: '#4361ee', color2: '#4cc9f0', topSpeed: 93, accel: 58, brake: 95, grip: 1.12, drift: 0.7, blurb: 'Electric grip. Corners like it is glued.' },
  { id: 'orca', name: 'ORCA W', body: 'hatch', color: '#7209b7', color2: '#f72585', topSpeed: 94, accel: 55, brake: 86, grip: 1.05, drift: 0.95, blurb: 'Wet-weather specialist. +8% grip in the rain.' },
  { id: 'comet', name: 'COMET Z', body: 'proto', color: '#f8f9fa', color2: '#e63946', topSpeed: 106, accel: 47, brake: 84, grip: 0.92, drift: 1.0, blurb: 'Prototype rocket. Fastest straight, slowest launch.' },
];

// AI driver names (11 rivals; the player picks one of the 6 cars above).
export const DRIVERS = [
  'VEX', 'MIRA', 'DASH', 'NOVA', 'KAI', 'LUNA', 'REX', 'IVY', 'OTTO', 'ZARA', 'FINN',
];

// Championship points: 1st..10th.
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

// Track roster order (championship runs them in this order).
export const TRACK_ORDER = [
  'grand-ember', 'ember-ring', 'neon-docks', 'hairpin-ridge',
  'coral-bay', 'floodlight-park', 'dune-rush', 'glacier-pass',
];

export const MODES = {
  QUICK: 'quick',
  CHAMPIONSHIP: 'champ',
  TIME_TRIAL: 'trial',
};

// HUD palette.
export const UI = {
  panel: 'rgba(10, 14, 24, 0.82)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  text: '#f4f1de',
  dim: '#9aa5b1',
  accent: '#ffb703',
  good: '#2a9d8f',
  bad: '#e63946',
  nitro: '#4cc9f0',
};
