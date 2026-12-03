// EMBERLINE GP — keyboard + mouse input.
// Keys: arrows/WASD drive, Space nitro, Shift handbrake, R reset, P pause,
// M mute, Esc back. Mouse clicks hit-test canvas buttons (menus) via the
// callback the game registers per screen.
export function makeInput() {
  return {
    keys: new Set(),
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
    clickHandler: null,
    pressed: new Set(), // edge-triggered keys, consumed once per frame
  };
}

export function bindInput(input, canvas) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!e.repeat) input.pressed.add(e.key.toLowerCase());
    input.keys.add(e.key.toLowerCase());
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.key.toLowerCase());
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.clickX = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.clickY = (e.clientY - r.top) * (canvas.height / r.height);
    input.mouse.clicked = true;
  });
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const t = e.touches[0];
    input.mouse.clickX = (t.clientX - r.left) * (canvas.width / r.width);
    input.mouse.clickY = (t.clientY - r.top) * (canvas.height / r.height);
    input.mouse.clicked = true;
  }, { passive: false });
}

// Driving controls from the current key set. Returns null outside a race.
export function drivingInput(input) {
  const k = input.keys;
  const up = k.has('arrowup') || k.has('w');
  const down = k.has('arrowdown') || k.has('s');
  const left = k.has('arrowleft') || k.has('a');
  const right = k.has('arrowright') || k.has('d');
  return {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    handbrake: k.has('shift'),
    nitro: k.has(' '),
  };
}

export function wasPressed(input, key) {
  if (input.pressed.has(key)) {
    input.pressed.delete(key);
    return true;
  }
  return false;
}

export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}

// Hit-test a canvas button rect against this frame's click.
export function clickedRect(input, x, y, w, h) {
  return input.mouse.clicked
    && input.mouse.clickX >= x && input.mouse.clickX <= x + w
    && input.mouse.clickY >= y && input.mouse.clickY <= y + h;
}

export function hoverRect(input, x, y, w, h) {
  return input.mouse.x >= x && input.mouse.x <= x + w
    && input.mouse.y >= y && input.mouse.y <= y + h;
}
