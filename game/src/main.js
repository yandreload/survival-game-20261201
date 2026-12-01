// Emberwild: boot, the frame loop and the screens (title, play, paused, over,
// win). In ?shot= mode it stages one deterministic scene instead and tells the
// screenshot runner the frame is ready.
import { createWorld, stepWorld } from './world.js';
import { drawWorld, drawHUD, drawOverlay, cameraFor } from './render.js';
import { createInput } from './input.js';
import { ensureAudio, playSound, setMuted, isMuted } from './sound.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '7') || 7;

function fitCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const input = createInput(canvas);

if (params.has('shot')) {
  // Screenshot mode: no loop, no audio, one staged frame.
  const world = stageShot(params.get('shot') || 'gather', seed);
  const view = { w: canvas.width, h: canvas.height };
  const cam = cameraFor(world, view);
  drawWorld(ctx, world, cam, view, 12);
  drawHUD(ctx, world, view);
  window.__shotReady = true;
} else {
  // Live game.
  let world = createWorld(seed);
  let screen = 'title';
  let last = performance.now();
  let started = false;

  function startGame() {
    if (started) return;
    started = true;
    ensureAudio();
    screen = 'play';
  }

  function restart() {
    world = createWorld(seed);
    screen = 'play';
    started = true;
  }

  canvas.addEventListener('mousedown', startGame);
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Enter') startGame();
  });

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const view = { w: canvas.width, h: canvas.height };
    const pressed = input.takePressed();
    if (screen === 'play') {
      if (pressed.includes('pause')) {
        screen = 'paused';
      } else {
        const move = input.move();
        const cam = cameraFor(world, view);
        const act = {
          mx: move.x,
          my: move.y,
          aimX: input.mouse.x + cam.x,
          aimY: input.mouse.y + cam.y,
          swing: input.swingHeld(),
          eat: pressed.includes('eat'),
          build: pressed.includes('build-campfire')
            ? 'campfire'
            : pressed.includes('build-torch')
              ? 'torch'
              : pressed.includes('build-spikes')
                ? 'spikes'
                : null,
          bandage: pressed.includes('bandage'),
        };
        stepWorld(world, act, dt);
        for (const event of world.events) playSound(event);
        if (world.over) screen = 'over';
        if (world.won) screen = 'win';
      }
    } else if (screen === 'paused') {
      if (pressed.includes('pause')) screen = 'play';
    }
    if (pressed.includes('restart') && screen !== 'title') restart();
    if (pressed.includes('mute')) setMuted(!isMuted());

    const cam = cameraFor(world, view);
    const time = now / 1000;
    ctx.save();
    if (world.shake > 0) {
      ctx.translate((Math.random() - 0.5) * world.shake * 14, (Math.random() - 0.5) * world.shake * 14);
    }
    drawWorld(ctx, world, cam, view, time);
    drawHUD(ctx, world, view);
    ctx.restore();
    if (screen !== 'play') drawOverlay(ctx, screen, world, view);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
