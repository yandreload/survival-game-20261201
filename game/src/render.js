// Emberwild: everything the player sees. One job: draw the world, its night
// lighting and the HUD on a 2D canvas. No images, no fonts, no network — every
// shape is drawn from the state.
import {
  WORLD_W, WORLD_H, CAMPFIRE_LIGHT, LANTERN_LIGHT, TORCH_LIGHT,
  DAY_LENGTH, DAY_END, DUSK_END, WIN_DAY, COSTS,
} from './config.js';
import { dayPhase } from './world.js';
import { clamp } from './random.js';

let lightCanvas = null;

function skyColors(darkness, phaseName) {
  if (phaseName === 'night') return { ground: '#2c3a2e', ground2: '#243326', tint: 'rgba(10,14,40,0.25)' };
  if (phaseName === 'dusk') return { ground: '#8a7a4a', ground2: '#77693f', tint: 'rgba(214,120,60,0.10)' };
  return { ground: '#79a856', ground2: '#6b9a4c', tint: 'rgba(255,244,180,0.05)' };
}

function drawGround(ctx, state, cam, view, phase) {
  const c = skyColors(phase.darkness, phase.name);
  const grad = ctx.createLinearGradient(0, 0, 0, view.h);
  grad.addColorStop(0, c.ground);
  grad.addColorStop(1, c.ground2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);
  // Mown checker: faint alternating tiles, so the ground reads as a field.
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  const T = 110;
  const x0 = Math.floor(cam.x / T) * T;
  const y0 = Math.floor(cam.y / T) * T;
  for (let x = x0; x < cam.x + view.w + T; x += T) {
    for (let y = y0; y < cam.y + view.h + T; y += T) {
      if (((x / T) + (y / T)) % 2 === 0) ctx.fillRect(x - cam.x, y - cam.y, T, T);
    }
  }
  // Pond.
  const p = state.pond;
  ctx.fillStyle = phase.name === 'night' ? '#1d3a52' : '#3f7fa8';
  ctx.beginPath();
  ctx.ellipse(p.x - cam.x, p.y - cam.y, p.rx, p.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(p.x - cam.x, p.y - cam.y, p.rx - 14, p.ry - 10, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Decor: tufts, flowers, pebbles.
  for (const d of state.decor) {
    const sx = d.x - cam.x;
    const sy = d.y - cam.y;
    if (sx < -30 || sx > view.w + 30 || sy < -30 || sy > view.h + 30) continue;
    if (d.kind === 'tuft') {
      ctx.strokeStyle = 'rgba(30,70,25,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - 5 * d.s, sy);
      ctx.lineTo(sx - 7 * d.s, sy - 9 * d.s);
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - 11 * d.s);
      ctx.moveTo(sx + 5 * d.s, sy);
      ctx.lineTo(sx + 7 * d.s, sy - 9 * d.s);
      ctx.stroke();
    } else if (d.kind === 'flower') {
      ctx.fillStyle = d.c;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5 * d.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff8d6';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.5 * d.s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(120,120,110,0.7)';
      ctx.beginPath();
      ctx.arc(sx, sy, 3 * d.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = c.tint;
  ctx.fillRect(0, 0, view.w, view.h);
}

function drawNode(ctx, n, cam, time) {
  const sx = n.x - cam.x;
  const sy = n.y - cam.y;
  const shake = (n.shake || 0) > 0 ? Math.sin(time * 40) * 3 * n.shake : 0;
  ctx.save();
  ctx.translate(sx + shake, sy);
  if (n.kind === 'tree') {
    if (n.respawn > 0) {
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(-5, -8, 10, 8);
      ctx.fillStyle = '#7dc383';
      ctx.beginPath();
      ctx.arc(0, -12, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.fillStyle = '#6b4a2a';
    ctx.fillRect(-5 * n.size, -26 * n.size, 10 * n.size, 26 * n.size);
    const greens = ['#3f7a34', '#c96a2e', '#a83a2e'];
    ctx.fillStyle = greens[n.hue] || greens[0];
    ctx.beginPath();
    ctx.arc(-12 * n.size, -30 * n.size, 15 * n.size, 0, Math.PI * 2);
    ctx.arc(12 * n.size, -30 * n.size, 15 * n.size, 0, Math.PI * 2);
    ctx.arc(0, -44 * n.size, 18 * n.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(-6 * n.size, -48 * n.size, 8 * n.size, 0, Math.PI * 2);
    ctx.fill();
  } else if (n.kind === 'rock') {
    if (n.respawn > 0) {
      ctx.fillStyle = '#8b8f94';
      ctx.beginPath();
      ctx.arc(0, -4, 8 * n.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.fillStyle = '#8b8f94';
    ctx.beginPath();
    ctx.moveTo(-20 * n.size, 0);
    ctx.lineTo(-12 * n.size, -20 * n.size);
    ctx.lineTo(6 * n.size, -24 * n.size);
    ctx.lineTo(20 * n.size, -4);
    ctx.lineTo(14 * n.size, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a9adb2';
    ctx.beginPath();
    ctx.moveTo(-12 * n.size, -20 * n.size);
    ctx.lineTo(6 * n.size, -24 * n.size);
    ctx.lineTo(10 * n.size, -12 * n.size);
    ctx.lineTo(-6 * n.size, -10 * n.size);
    ctx.closePath();
    ctx.fill();
  } else if (n.kind === 'bush') {
    if (n.respawn > 0) {
      ctx.fillStyle = '#4a6b35';
      ctx.beginPath();
      ctx.arc(0, -6, 10 * n.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.fillStyle = '#3d6b2f';
    ctx.beginPath();
    ctx.arc(-10 * n.size, -8 * n.size, 11 * n.size, 0, Math.PI * 2);
    ctx.arc(10 * n.size, -8 * n.size, 11 * n.size, 0, Math.PI * 2);
    ctx.arc(0, -14 * n.size, 13 * n.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e84a5f';
    for (const [bx, by] of [[-8, -12], [6, -16], [12, -6], [-2, -8]]) {
      ctx.beginPath();
      ctx.arc(bx * n.size, by * n.size, 3 * n.size, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-8 * n.size, 0);
    ctx.quadraticCurveTo(-10 * n.size, -14 * n.size, -4 * n.size, -18 * n.size);
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-1 * n.size, -16 * n.size, 3 * n.size, -20 * n.size);
    ctx.moveTo(8 * n.size, 0);
    ctx.quadraticCurveTo(10 * n.size, -12 * n.size, 5 * n.size, -17 * n.size);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStructure(ctx, s, cam) {
  const sx = s.x - cam.x;
  const sy = s.y - cam.y;
  if (s.kind === 'campfire') {
    ctx.fillStyle = '#7d7468';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * 20, sy + Math.sin(a) * 8, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#5a3d22';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy + 2);
    ctx.lineTo(sx + 12, sy - 4);
    ctx.moveTo(sx - 12, sy - 4);
    ctx.lineTo(sx + 12, sy + 2);
    ctx.stroke();
    const fl = 1 + Math.sin(s.flick * 9) * 0.18;
    ctx.fillStyle = '#ff7b2f';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 26 * fl);
    ctx.quadraticCurveTo(sx + 11, sy - 6, sx, sy + 2);
    ctx.quadraticCurveTo(sx - 11, sy - 6, sx, sy - 26 * fl);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 16 * fl);
    ctx.quadraticCurveTo(sx + 6, sy - 2, sx, sy + 2);
    ctx.quadraticCurveTo(sx - 6, sy - 2, sx, sy - 16 * fl);
    ctx.fill();
  } else if (s.kind === 'torch') {
    ctx.fillStyle = '#5a3d22';
    ctx.fillRect(sx - 3, sy - 30, 6, 30);
    const fl = 1 + Math.sin(s.flick * 11) * 0.2;
    ctx.fillStyle = '#ff9a3d';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 44 * fl);
    ctx.quadraticCurveTo(sx + 7, sy - 32, sx, sy - 28);
    ctx.quadraticCurveTo(sx - 7, sy - 32, sx, sy - 44 * fl);
    ctx.fill();
  } else {
    ctx.fillStyle = '#a9804f';
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 14 - 7, sy + 6);
      ctx.lineTo(sx + i * 14, sy - 26);
      ctx.lineTo(sx + i * 14 + 7, sy + 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(sx - 22, sy + 4, 44, 4);
  }
}

function drawHound(ctx, h, cam, time) {
  const sx = h.x - cam.x;
  const sy = h.y - cam.y;
  const bob = Math.sin(time * 10 + h.x * 0.05) * 2;
  ctx.save();
  ctx.translate(sx, sy + bob);
  ctx.fillStyle = h.flash > 0 ? '#e8e8e8' : '#23232e';
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(16, -8, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(10, -14);
  ctx.lineTo(13, -24);
  ctx.lineTo(17, -14);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18, -15);
  ctx.lineTo(21, -25);
  ctx.lineTo(24, -14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(19, -9, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = h.flash > 0 ? '#e8e8e8' : '#23232e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-14, 4);
  ctx.lineTo(-22, 10 + Math.sin(time * 12) * 4);
  ctx.stroke();
  ctx.restore();
}

function drawPlayer(ctx, state, cam, time) {
  const p = state.player;
  const sx = p.x - cam.x;
  const sy = p.y - cam.y;
  const walk = p.moving ? Math.sin(time * 12) * 3 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 14, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(sx, sy + walk * 0.4);
  if (p.hurt > 0) {
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 40);
  }
  // Cloak.
  ctx.fillStyle = '#2e6f6a';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.quadraticCurveTo(14, -6, 12, 12);
  ctx.quadraticCurveTo(0, 16, -12, 12);
  ctx.quadraticCurveTo(-14, -6, 0, -20);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#245954';
  ctx.beginPath();
  ctx.arc(0, -14, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath();
  ctx.arc(Math.cos(p.face) * 3, -14 + Math.sin(p.face) * 3, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Lantern in hand.
  const lx = Math.cos(p.face) * 16;
  const ly = -2 + Math.sin(p.face) * 10;
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(lx, ly, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Axe swing arc.
  if (p.swing > 0) {
    const a0 = p.face - 1.1;
    const a1 = p.face + 1.1;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sx, sy, 34, a0, a1);
    ctx.stroke();
    ctx.fillStyle = '#c9d4dc';
    const tip = p.face + 0.6;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(tip) * 34, sy + Math.sin(tip) * 34, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.hp < 30) {
    ctx.fillStyle = 'rgba(255,40,30,0.10)';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
}

function drawLighting(ctx, state, cam, view, phase, time) {
  if (phase.darkness <= 0.01) return;
  if (lightCanvas === null || lightCanvas.width !== view.w || lightCanvas.height !== view.h) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = view.w;
    lightCanvas.height = view.h;
  }
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, view.w, view.h);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = 'rgba(5,8,28,' + (phase.darkness * 0.88).toFixed(3) + ')';
  lctx.fillRect(0, 0, view.w, view.h);
  lctx.globalCompositeOperation = 'destination-out';
  const punch = (x, y, r, strength) => {
    const g = lctx.createRadialGradient(x, y, 8, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(x, y, r, 0, Math.PI * 2);
    lctx.fill();
  };
  const p = state.player;
  punch(p.x - cam.x, p.y - cam.y, LANTERN_LIGHT * (1 + Math.sin(time * 3) * 0.04), 0.95);
  for (const s of state.structures) {
    if (s.kind === 'campfire') punch(s.x - cam.x, s.y - cam.y, CAMPFIRE_LIGHT * (1 + Math.sin(s.flick * 9) * 0.06), 0.95);
    if (s.kind === 'torch') punch(s.x - cam.x, s.y - cam.y, TORCH_LIGHT, 0.9);
  }
  ctx.drawImage(lightCanvas, 0, 0);
  // Fireflies glow through the dark.
  if (phase.name === 'night') {
    for (const f of state.fireflies) {
      const sx = f.x - cam.x;
      const sy = f.y - cam.y;
      if (sx < 0 || sx > view.w || sy < 0 || sy > view.h) continue;
      const a = 0.35 + 0.35 * Math.sin(f.ph * 2);
      ctx.fillStyle = 'rgba(190,255,120,' + a.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRain(ctx, state, view) {
  if (state.rain < 0.05) return;
  ctx.strokeStyle = 'rgba(180,200,230,' + (0.35 * state.rain).toFixed(2) + ')';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 70; i += 1) {
    const x = ((i * 173 + state.time * 900) % (view.w + 40)) - 20;
    const y = ((i * 97 + state.time * 1400) % (view.h + 40)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + 16);
  }
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#222';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, w * clamp(frac, 0, 1)), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 6, y + h / 2);
  ctx.textAlign = 'left';
}

export function drawWorld(ctx, state, cam, view, time) {
  const phase = dayPhase(state);
  drawGround(ctx, state, cam, view, phase);
  // Cloud shadows drift over the field.
  ctx.fillStyle = 'rgba(20,30,20,0.10)';
  for (const c of state.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x - cam.x, c.y - cam.y, c.s, c.s * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const drawables = [];
  for (const n of state.nodes) drawables.push({ y: n.y, kind: 'node', obj: n });
  for (const s of state.structures) drawables.push({ y: s.y, kind: 'structure', obj: s });
  for (const h of state.hounds) drawables.push({ y: h.y, kind: 'hound', obj: h });
  drawables.push({ y: state.player.y, kind: 'player', obj: null });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) {
    if (d.kind === 'node') drawNode(ctx, d.obj, cam, time);
    else if (d.kind === 'structure') drawStructure(ctx, d.obj, cam);
    else if (d.kind === 'hound') drawHound(ctx, d.obj, cam, time);
    else drawPlayer(ctx, state, cam, time);
  }
  // Particles and floating pickups.
  for (const pt of state.parts) {
    ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floats) {
    ctx.globalAlpha = clamp(f.life / f.max, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
  }
  ctx.globalAlpha = 1;
  drawLighting(ctx, state, cam, view, phase, time);
  drawRain(ctx, state, view);
}

export function drawHUD(ctx, state, view) {
  const p = state.player;
  const phase = dayPhase(state);
  ctx.textBaseline = 'middle';
  // Health and hunger.
  bar(ctx, 16, 16, 230, 20, p.hp / 100, '#d84a3a', 'HP', Math.ceil(p.hp) + '');
  bar(ctx, 16, 42, 230, 20, p.hunger / 100, '#e8963c', 'HUNGER', Math.ceil(p.hunger) + '');
  // Day and time dial, top centre.
  const cx = view.w / 2;
  const cy = 30;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.stroke();
  const frac = state.time / DAY_LENGTH;
  const ang = -Math.PI / 2 + frac * Math.PI * 2;
  const sunX = cx + Math.cos(ang) * 16;
  const sunY = cy + Math.sin(ang) * 16;
  ctx.fillStyle = phase.name === 'night' ? '#e8e4c9' : '#ffd23e';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  // Day label sits just under the dial; the objective line below it is kept
  // well clear (label bottom ~74, objective top ~85) so the two never collide.
  ctx.fillText('Day ' + state.day + ' / ' + WIN_DAY + '  ·  ' + phase.name.toUpperCase(), cx, cy + 36);
  // Score, top right.
  ctx.textAlign = 'right';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText('Score ' + state.score, view.w - 16, 24);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Hounds down ' + state.kills + '  ·  Gathered ' + state.gathered, view.w - 16, 46);
  ctx.textAlign = 'left';
  // Objective line under the dial.
  ctx.textAlign = 'center';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const objective = phase.name === 'night'
    ? 'Night ' + state.day + ' — stay in the firelight, drive the hounds off!'
    : state.day === 1 && state.time < 60
      ? 'Gather wood, stone and berries — build a campfire before dark.'
      : 'Survive day ' + state.day + ' — gather, build, stay fed.';
  ctx.fillText(objective, cx, 92);
  // Inventory slots, bottom centre.
  const items = [
    { key: 'wood', label: 'Wood', color: '#a9804f' },
    { key: 'stone', label: 'Stone', color: '#9aa0a6' },
    { key: 'berry', label: 'Berry', color: '#e84a5f' },
    { key: 'fiber', label: 'Fiber', color: '#c9a86a' },
    { key: 'shard', label: 'Shard', color: '#ffb347' },
  ];
  const slotW = 86;
  const totalW = items.length * slotW;
  let sx = cx - totalW / 2;
  const sy = view.h - 64;
  ctx.font = 'bold 13px system-ui, sans-serif';
  for (const it of items) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(sx, sy, slotW - 6, 44);
    ctx.fillStyle = it.color;
    ctx.beginPath();
    ctx.arc(sx + 16, sy + 22, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.fillText(it.label, sx + 28, sy + 15);
    ctx.fillText('x' + state.inv[it.key], sx + 28, sy + 32);
    sx += slotW;
  }
  // Build bar under the inventory.
  ctx.textAlign = 'center';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('1 Campfire (4 wood, 2 stone)   2 Torch (2 wood, 1 fiber)   3 Spikes (3 wood)   4 Bandage (2 fiber, 1 berry)   E Eat berry', cx, view.h - 8);
  // Log, bottom left.
  ctx.textAlign = 'left';
  ctx.font = '13px system-ui, sans-serif';
  const lines = state.log.slice(-3);
  lines.forEach((line, i) => {
    ctx.fillStyle = 'rgba(255,255,255,' + (0.95 - (lines.length - 1 - i) * 0.25).toFixed(2) + ')';
    ctx.fillText(line, 16, view.h - 96 + i * 18);
  });
  if (state.rain > 0.4) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#bcd6f5';
    ctx.fillText('Rain — hunger drains faster', view.w - 16, view.h - 96);
    ctx.textAlign = 'left';
  }
  ctx.textAlign = 'left';
}

export function drawOverlay(ctx, screen, state, view) {
  ctx.fillStyle = 'rgba(8,10,22,0.72)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 54px Georgia, serif';
  if (screen === 'title') {
    ctx.fillText('EMBERWILD', view.w / 2, view.h / 2 - 110);
    ctx.fillStyle = '#f6ead2';
    ctx.font = '20px Georgia, serif';
    ctx.fillText('Survive the Ashen Vale', view.w / 2, view.h / 2 - 72);
    ctx.fillStyle = '#fff';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Three days. One lantern. Gather by day, build by dusk, hold the fire at night.', view.w / 2, view.h / 2 - 30);
    ctx.fillText('WASD / arrows — move      Mouse — aim, click — chop, mine, pick, fight', view.w / 2, view.h / 2 + 6);
    ctx.fillText('1 Campfire   2 Torch   3 Spikes   4 Bandage   E Eat berry   P Pause   M Sound', view.w / 2, view.h / 2 + 32);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Click or press Enter to begin', view.w / 2, view.h / 2 + 84);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('An original game — no borrowed art, names or music.', view.w / 2, view.h / 2 + 116);
  } else if (screen === 'paused') {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText('Paused', view.w / 2, view.h / 2 - 10);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Press P to carry on, R to start over.', view.w / 2, view.h / 2 + 28);
  } else if (screen === 'over' || screen === 'win') {
    ctx.fillStyle = screen === 'win' ? '#ffd23e' : '#ff6b5e';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText(screen === 'win' ? 'You Survived!' : 'The Vale Claims You', view.w / 2, view.h / 2 - 70);
    ctx.fillStyle = '#fff';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(state.cause, view.w / 2, view.h / 2 - 28);
    ctx.fillText('Days survived: ' + Math.min(state.day, WIN_DAY) + '    Hounds down: ' + state.kills + '    Gathered: ' + state.gathered, view.w / 2, view.h / 2 + 6);
    ctx.fillText('Score: ' + state.score, view.w / 2, view.h / 2 + 34);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press R to try again', view.w / 2, view.h / 2 + 78);
  }
  ctx.textAlign = 'left';
}

export function cameraFor(state, view) {
  const p = state.player;
  const x = clamp(p.x - view.w / 2, 0, Math.max(0, WORLD_W - view.w));
  const y = clamp(p.y - view.h / 2, 0, Math.max(0, WORLD_H - view.h));
  return { x, y };
}
