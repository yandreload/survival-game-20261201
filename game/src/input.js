// Keyboard and mouse input: one object, read fresh every frame by the game loop.
// Edge-triggered actions (eat, build, bandage, pause, restart, mute) queue up in
// `pressed` and are consumed once, so holding a key never repeats the action.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: [],
    mouse: { x: 0, y: 0, down: false },
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyE: 'eat',
    Digit1: 'build-campfire', Digit2: 'build-torch', Digit3: 'build-spikes',
    Digit4: 'bandage',
    KeyP: 'pause',
    KeyR: 'restart',
    KeyM: 'mute',
    Space: 'swing',
    Enter: 'start',
  };

  window.addEventListener('keydown', (event) => {
    const action = KEYMAP[event.code];
    if (action === undefined) return;
    if (action === 'swing' || action === 'start') event.preventDefault();
    if (!event.repeat) {
      input.keys.add(action);
      input.pressed.push(action);
    }
  });
  window.addEventListener('keyup', (event) => {
    const action = KEYMAP[event.code];
    if (action !== undefined) input.keys.delete(action);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouse.down = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      input.mouse.down = true;
      input.pressed.push('swing');
    }
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // Movement vector from held keys, -1..1 on each axis, normalised.
  input.move = function () {
    let x = 0;
    let y = 0;
    if (input.keys.has('left')) x -= 1;
    if (input.keys.has('right')) x += 1;
    if (input.keys.has('up')) y -= 1;
    if (input.keys.has('down')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= 0.7071;
      y *= 0.7071;
    }
    return { x, y };
  };

  // Actions pressed since the last frame; clears the queue.
  input.takePressed = function () {
    const out = input.pressed;
    input.pressed = [];
    return out;
  };

  input.swingHeld = function () {
    return input.mouse.down || input.keys.has('swing');
  };

  return input;
}
