// Emberwild: the world and its rules. One job: hold the game state and step it
// forward. Everything here is deterministic given the seed and the inputs, so a
// staged screenshot always shows the same game.
import {
  WORLD_W, WORLD_H, DAY_LENGTH, DAY_END, DUSK_END, WIN_DAY, PLAYER_SPEED,
  PLAYER_RADIUS, TOOL_RANGE, TOOL_COOLDOWN, HOUND_SPEED, HOUND_HP,
  HOUND_DAMAGE, HOUND_RANGE, HOUND_SPAWN_INTERVAL, CAMPFIRE_REPEL, CAMPFIRE_HEAL, COSTS,
} from './config.js';
import { mulberry32, range, int, pick, clamp, dist, angleTo } from './random.js';

export const NODE_TREE = 'tree';
export const NODE_ROCK = 'rock';
export const NODE_BUSH = 'bush';
export const NODE_GRASS = 'grass';

const NODE_HP = { tree: 3, rock: 4, bush: 1, grass: 1 };
const NODE_YIELD = { tree: 'wood', rock: 'stone', bush: 'berry', grass: 'fiber' };
const NODE_REGROW = { tree: 120, rock: 150, bush: 75, grass: 45 };
const NODE_RADIUS = { tree: 26, rock: 24, bush: 20, grass: 14 };

function scatter(rng, count, margin, avoid) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard < count * 40) {
    guard += 1;
    const x = range(rng, margin, WORLD_W - margin);
    const y = range(rng, margin, WORLD_H - margin);
    let ok = true;
    for (const a of avoid) {
      if (dist(x, y, a.x, a.y) < a.r) { ok = false; break; }
    }
    if (!ok) continue;
    for (const o of out) {
      if (dist(x, y, o.x, o.y) < 70) { ok = false; break; }
    }
    if (ok) out.push({ x, y });
  }
  return out;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const pond = { x: WORLD_W * 0.72, y: WORLD_H * 0.3, rx: 230, ry: 150 };
  const spawn = { x: WORLD_W / 2, y: WORLD_H / 2 + 260 };
  const avoid = [
    { x: pond.x, y: pond.y, r: 280 },
    { x: spawn.x, y: spawn.y, r: 200 },
  ];
  const nodes = [];
  for (const p of scatter(rng, 26, 90, avoid)) {
    nodes.push({ kind: NODE_TREE, x: p.x, y: p.y, hp: NODE_HP.tree, max: NODE_HP.tree, respawn: 0, lean: range(rng, -0.12, 0.12), size: range(rng, 0.85, 1.25), hue: pick(rng, [0, 1, 2]) });
  }
  for (const p of scatter(rng, 18, 90, avoid)) {
    nodes.push({ kind: NODE_ROCK, x: p.x, y: p.y, hp: NODE_HP.rock, max: NODE_HP.rock, respawn: 0, lean: 0, size: range(rng, 0.8, 1.3), hue: 0 });
  }
  for (const p of scatter(rng, 16, 90, avoid)) {
    nodes.push({ kind: NODE_BUSH, x: p.x, y: p.y, hp: NODE_HP.bush, max: NODE_HP.bush, respawn: 0, lean: 0, size: range(rng, 0.9, 1.2), hue: 0 });
  }
  for (const p of scatter(rng, 22, 70, avoid)) {
    nodes.push({ kind: NODE_GRASS, x: p.x, y: p.y, hp: NODE_HP.grass, max: NODE_HP.grass, respawn: 0, lean: range(rng, -0.2, 0.2), size: range(rng, 0.8, 1.3), hue: 0 });
  }
  const decor = [];
  for (let i = 0; i < 260; i += 1) {
    decor.push({ kind: 'tuft', x: range(rng, 40, WORLD_W - 40), y: range(rng, 40, WORLD_H - 40), s: range(rng, 0.6, 1.4) });
  }
  for (let i = 0; i < 46; i += 1) {
    decor.push({ kind: 'flower', x: range(rng, 60, WORLD_W - 60), y: range(rng, 60, WORLD_H - 60), s: range(rng, 0.7, 1.2), c: pick(rng, ['#e86a92', '#f2c14e', '#c9a7eb', '#f6f0e6']) });
  }
  for (let i = 0; i < 30; i += 1) {
    decor.push({ kind: 'pebble', x: range(rng, 60, WORLD_W - 60), y: range(rng, 60, WORLD_H - 60), s: range(rng, 0.6, 1.4) });
  }
  const clouds = [];
  for (let i = 0; i < 7; i += 1) {
    clouds.push({ x: range(rng, 0, WORLD_W), y: range(rng, 0, WORLD_H), s: range(rng, 120, 260), v: range(rng, 4, 9) });
  }
  const fireflies = [];
  for (let i = 0; i < 40; i += 1) {
    fireflies.push({ x: range(rng, 0, WORLD_W), y: range(rng, 0, WORLD_H), ph: range(rng, 0, Math.PI * 2) });
  }
  return {
    seed, rng, pond,
    time: 8, day: 1,
    player: { x: spawn.x, y: spawn.y, hp: 100, hunger: 100, face: -Math.PI / 2, swing: 0, swingCd: 0, hurt: 0, moving: false },
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, shard: 0 },
    nodes, decor, clouds, fireflies,
    structures: [], hounds: [], floats: [], parts: [], events: [],
    rain: 0, rainTarget: 0, rainAt: -1, rainedToday: false,
    score: 0, kills: 0, gathered: 0, built: 0,
    over: false, won: false, cause: '',
    log: ['Gather wood and stone before dark.', 'Press 1 to build a campfire.'],
    spawnT: 2, shake: 0, nightAnnounced: false,
  };
}

// What part of the cycle are we in, and how dark is it (0 = noon, 1 = deep night)?
export function dayPhase(state) {
  const t = state.time;
  if (t < DAY_END) return { name: 'day', darkness: 0 };
  if (t < DUSK_END) return { name: 'dusk', darkness: (t - DAY_END) / (DUSK_END - DAY_END) * 0.55 };
  return { name: 'night', darkness: 0.85 };
}

export function canAfford(inv, cost) {
  for (const k of Object.keys(cost)) {
    if ((inv[k] || 0) < cost[k]) return false;
  }
  return true;
}

function payCost(inv, cost) {
  for (const k of Object.keys(cost)) inv[k] -= cost[k];
}

function addFloat(state, x, y, text, color) {
  state.floats.push({ x, y, text, life: 1.1, max: 1.1, color: color || '#fff' });
}

function addLog(state, text) {
  state.log.push(text);
  if (state.log.length > 4) state.log.shift();
}

function burst(state, x, y, color, n) {
  for (let i = 0; i < n; i += 1) {
    const a = state.rng() * Math.PI * 2;
    const sp = range(state.rng, 40, 160);
    state.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: range(state.rng, 0.3, 0.7), max: 0.7, color, size: range(state.rng, 2, 4) });
  }
}

function nearestNode(state, kinds) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const n of state.nodes) {
    if (n.respawn > 0) continue;
    if (kinds !== undefined && kinds.indexOf(n.kind) === -1) continue;
    const d = dist(p.x, p.y, n.x, n.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best === null ? null : { node: best, d: bestD };
}

export function nearestHound(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const h of state.hounds) {
    const d = dist(p.x, p.y, h.x, h.y);
    if (d < bestD) { bestD = d; best = h; }
  }
  return best === null ? null : { hound: best, d: bestD };
}

function nearestStructure(state, kind) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const s of state.structures) {
    if (kind !== undefined && s.kind !== kind) continue;
    const d = dist(p.x, p.y, s.x, s.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best === null ? null : { structure: best, d: bestD };
}

// Resolve one axe swing: hounds first, then the nearest resource in the arc.
function resolveSwing(state) {
  const p = state.player;
  const aim = p.face;
  const inArc = (x, y, rangeLimit) => {
    const d = dist(p.x, p.y, x, y);
    if (d > rangeLimit) return -1;
    let da = angleTo(p.x, p.y, x, y) - aim;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    return Math.abs(da) < 1.25 ? d : -1;
  };
  let targetHound = null;
  let targetD = Infinity;
  for (const h of state.hounds) {
    const d = inArc(h.x, h.y, TOOL_RANGE + 10);
    if (d >= 0 && d < targetD) { targetD = d; targetHound = h; }
  }
  if (targetHound !== null) {
    targetHound.hp -= 1;
    targetHound.flash = 0.15;
    const a = angleTo(p.x, p.y, targetHound.x, targetHound.y);
    targetHound.x += Math.cos(a) * 26;
    targetHound.y += Math.sin(a) * 26;
    burst(state, targetHound.x, targetHound.y, '#ffb347', 6);
    if (targetHound.hp <= 0) {
      targetHound.dead = true;
      state.inv.shard += 1;
      state.kills += 1;
      state.score += 25;
      addFloat(state, targetHound.x, targetHound.y - 20, '+1 Ember Shard', '#ffb347');
      addLog(state, 'Ash hound down — +1 ember shard.');
      state.events.push('hound-die');
      burst(state, targetHound.x, targetHound.y, '#ff7b2f', 14);
    } else {
      state.events.push('chop');
    }
    return;
  }
  let targetNode = null;
  targetD = Infinity;
  for (const n of state.nodes) {
    if (n.respawn > 0) continue;
    const d = inArc(n.x, n.y, TOOL_RANGE);
    if (d >= 0 && d < targetD) { targetD = d; targetNode = n; }
  }
  if (targetNode === null) return;
  targetNode.hp -= 1;
  targetNode.shake = 0.18;
  const kind = targetNode.kind;
  const gain = NODE_YIELD[kind];
  state.inv[gain] += gain === 'berry' ? 3 : 1;
  state.gathered += 1;
  state.score += 2;
  addFloat(state, targetNode.x, targetNode.y - 30, gain === 'berry' ? '+3 Berries' : '+1 ' + gain[0].toUpperCase() + gain.slice(1), '#e8f5c8');
  burst(state, targetNode.x, targetNode.y, kind === 'tree' ? '#8a5a2b' : '#9aa0a6', 5);
  state.events.push(kind === 'bush' || kind === 'grass' ? 'pickup' : 'chop');
  if (targetNode.hp <= 0) {
    if (kind === 'tree') { state.inv.wood += 2; addFloat(state, targetNode.x, targetNode.y - 52, '+2 Wood', '#e8f5c8'); }
    if (kind === 'rock') { state.inv.stone += 2; addFloat(state, targetNode.x, targetNode.y - 52, '+2 Stone', '#e8f5c8'); }
    state.score += 5;
    targetNode.respawn = NODE_REGROW[kind];
    targetNode.hp = NODE_HP[kind];
  }
}

function tryBuild(state, kind) {
  const cost = COSTS[kind];
  if (cost === undefined) return;
  if (!canAfford(state.inv, cost)) {
    addLog(state, 'Not enough materials for that.');
    return;
  }
  const p = state.player;
  const x = clamp(p.x + Math.cos(p.face) * 72, 60, WORLD_W - 60);
  const y = clamp(p.y + Math.sin(p.face) * 72, 60, WORLD_H - 60);
  for (const n of state.nodes) {
    if (n.respawn <= 0 && dist(x, y, n.x, n.y) < 52) { addLog(state, 'Too close to that — pick a clearer spot.'); return; }
  }
  for (const s of state.structures) {
    if (dist(x, y, s.x, s.y) < 64) { addLog(state, 'Too close to another structure.'); return; }
  }
  payCost(state.inv, cost);
  state.structures.push({ kind, x, y, hp: kind === 'spikes' ? 4 : 999, lit: true, flick: state.rng() * 10 });
  state.built += 1;
  state.score += 15;
  addFloat(state, x, y - 30, kind === 'campfire' ? 'Campfire built!' : kind === 'torch' ? 'Torch lit!' : 'Spikes raised!', '#ffd27a');
  addLog(state, kind === 'campfire' ? 'Campfire built — its light keeps hounds away.' : kind === 'torch' ? 'Torch post lit.' : 'Spike wall raised.');
  state.events.push('build');
  burst(state, x, y, '#ffd27a', 8);
}

function updateHounds(state, dt, phase) {
  const p = state.player;
  if (phase.name === 'night') {
    state.spawnT -= dt;
    const cap = Math.min(2 + state.day, 5);
    if (state.spawnT <= 0 && state.hounds.length < cap) {
      state.spawnT = HOUND_SPAWN_INTERVAL;
      const edge = int(state.rng, 0, 3);
      let x = 0;
      let y = 0;
      if (edge === 0) { x = range(state.rng, 100, WORLD_W - 100); y = 80; }
      else if (edge === 1) { x = range(state.rng, 100, WORLD_W - 100); y = WORLD_H - 80; }
      else if (edge === 2) { x = 80; y = range(state.rng, 100, WORLD_H - 100); }
      else { x = WORLD_W - 80; y = range(state.rng, 100, WORLD_H - 100); }
      if (dist(x, y, p.x, p.y) > 480) {
        state.hounds.push({ x, y, hp: HOUND_HP, attackCd: 0, flash: 0, dead: false, howl: 0 });
      }
    }
  }
  for (const h of state.hounds) {
    if (h.dead) continue;
    h.flash = Math.max(0, h.flash - dt);
    h.attackCd = Math.max(0, h.attackCd - dt);
    const d = dist(h.x, h.y, p.x, p.y);
    let vx = 0;
    let vy = 0;
    if (phase.name !== 'night') {
      // Dawn: hounds flee the light and melt away.
      const a = angleTo(p.x, p.y, h.x, h.y);
      vx = Math.cos(a);
      vy = Math.sin(a);
      h.x += vx * HOUND_SPEED * 1.4 * dt;
      h.y += vy * HOUND_SPEED * 1.4 * dt;
      if (h.x < 20 || h.x > WORLD_W - 20 || h.y < 20 || h.y > WORLD_H - 20) h.dead = true;
      continue;
    }
    // Keep clear of lit campfires.
    let repelX = 0;
    let repelY = 0;
    for (const s of state.structures) {
      if (s.kind !== 'campfire') continue;
      const sd = dist(h.x, h.y, s.x, s.y);
      if (sd < CAMPFIRE_REPEL) {
        const a = angleTo(s.x, s.y, h.x, h.y);
        repelX += Math.cos(a) * (CAMPFIRE_REPEL - sd);
        repelY += Math.sin(a) * (CAMPFIRE_REPEL - sd);
      }
    }
    if (repelX !== 0 || repelY !== 0) {
      const len = Math.sqrt(repelX * repelX + repelY * repelY);
      vx = repelX / len;
      vy = repelY / len;
    } else {
      const a = angleTo(h.x, h.y, p.x, p.y);
      vx = Math.cos(a);
      vy = Math.sin(a);
    }
    // Spikes block and get mauled.
    let blocked = false;
    for (const s of state.structures) {
      if (s.kind !== 'spikes') continue;
      if (dist(h.x + vx * HOUND_SPEED * dt, h.y + vy * HOUND_SPEED * dt, s.x, s.y) < 30) {
        blocked = true;
        s.hp -= dt * 0.6;
        if (s.hp <= 0) {
          s.broken = true;
          addLog(state, 'A spike wall broke!');
          burst(state, s.x, s.y, '#a9804f', 8);
        }
        break;
      }
    }
    if (!blocked) {
      h.x += vx * HOUND_SPEED * dt;
      h.y += vy * HOUND_SPEED * dt;
    }
    h.x = clamp(h.x, 24, WORLD_W - 24);
    h.y = clamp(h.y, 24, WORLD_H - 24);
    if (d < HOUND_RANGE && h.attackCd <= 0) {
      h.attackCd = 0.9;
      p.hp -= HOUND_DAMAGE;
      p.hurt = 0.5;
      state.shake = 0.35;
      state.events.push('hurt');
      addFloat(state, p.x, p.y - 30, '-' + HOUND_DAMAGE + ' HP', '#ff6b5e');
      addLog(state, 'An ash hound bit you!');
      if (p.hp <= 0) {
        p.hp = 0;
        state.over = true;
        state.cause = 'Torn apart by ash hounds on night ' + state.day + '.';
        state.events.push('lose');
      }
    }
  }
  state.hounds = state.hounds.filter((h) => !h.dead);
  state.structures = state.structures.filter((s) => !s.broken);
}

// One fixed step of the game. `act` carries the frame's input:
// { mx, my, aimX, aimY, swing, eat, build, bandage }.
export function stepWorld(state, act, dt) {
  state.events = [];
  if (state.over || state.won) {
    updateParticles(state, dt);
    return;
  }
  const p = state.player;
  const prevPhase = dayPhase(state).name;

  // Clock.
  state.time += dt;
  if (state.time >= DAY_LENGTH) {
    state.time -= DAY_LENGTH;
    state.day += 1;
    state.nightAnnounced = false;
    state.rainedToday = false;
    if (state.day > WIN_DAY) {
      state.won = true;
      state.score += 500;
      state.cause = 'You survived three days in the Ashen Vale.';
      state.events.push('win');
      addLog(state, 'Dawn of day four — you survived!');
      return;
    }
    addLog(state, 'Day ' + state.day + ' begins — keep gathering.');
  }
  const phase = dayPhase(state);
  if (phase.name === 'night' && !state.nightAnnounced) {
    state.nightAnnounced = true;
    addLog(state, 'Night falls — ash hounds are coming. Stay near fire!');
    state.events.push('night');
  }
  if (phase.name === 'day' && prevPhase === 'night') {
    addLog(state, 'Dawn breaks. The hounds flee the light.');
  }

  // Weather: one rain shower on some days.
  if (!state.rainedToday && phase.name === 'day' && state.time > 25 && state.rng() < 0.004) {
    state.rainedToday = true;
    state.rainTarget = 1;
    state.rainAt = state.time;
    addLog(state, 'Rain rolls in — hunger drains faster.');
  }
  if (state.rainTarget === 1 && state.time - state.rainAt > 30) state.rainTarget = 0;
  state.rain += (state.rainTarget - state.rain) * Math.min(1, dt * 0.5);

  // Hunger and health.
  let drain = 100 / 260;
  if (phase.name === 'night') drain *= 1.15;
  if (state.rain > 0.4) drain *= 1.25;
  p.hunger -= drain * dt;
  if (p.hunger <= 0) {
    p.hunger = 0;
    p.hp -= 2 * dt;
    if (p.hp <= 0) {
      p.hp = 0;
      state.over = true;
      state.cause = 'Starved in the Ashen Vale on day ' + state.day + '.';
      state.events.push('lose');
      return;
    }
  }
  p.hurt = Math.max(0, p.hurt - dt);
  p.swing = Math.max(0, p.swing - dt);
  p.swingCd = Math.max(0, p.swingCd - dt);
  state.shake = Math.max(0, state.shake - dt);

  // Movement with circle push-out against trees, rocks and structures.
  const mx = act.mx || 0;
  const my = act.my || 0;
  p.moving = mx !== 0 || my !== 0;
  let nx = p.x + mx * PLAYER_SPEED * dt;
  let ny = p.y + my * PLAYER_SPEED * dt;
  nx = clamp(nx, PLAYER_RADIUS + 8, WORLD_W - PLAYER_RADIUS - 8);
  ny = clamp(ny, PLAYER_RADIUS + 8, WORLD_H - PLAYER_RADIUS - 8);
  const solids = [];
  for (const n of state.nodes) {
    if (n.respawn > 0 || n.kind === NODE_GRASS || n.kind === NODE_BUSH) continue;
    solids.push({ x: n.x, y: n.y, r: NODE_RADIUS[n.kind] });
  }
  for (const s of state.structures) {
    solids.push({ x: s.x, y: s.y, r: s.kind === 'spikes' ? 26 : 20 });
  }
  for (const s of solids) {
    const d = dist(nx, ny, s.x, s.y);
    const min = PLAYER_RADIUS + s.r - 6;
    if (d < min && d > 0.01) {
      nx = s.x + ((nx - s.x) / d) * min;
      ny = s.y + ((ny - s.y) / d) * min;
    }
  }
  p.x = nx;
  p.y = ny;
  if (act.aimX !== undefined && act.aimY !== undefined) {
    p.face = angleTo(p.x, p.y, act.aimX, act.aimY);
  }

  // Tool use.
  if (act.swing && p.swingCd <= 0) {
    p.swingCd = TOOL_COOLDOWN;
    p.swing = 0.25;
    resolveSwing(state);
  }

  // Eating and crafting.
  if (act.eat) {
    if (state.inv.berry > 0 && (p.hunger < 100 || p.hp < 100)) {
      state.inv.berry -= 1;
      p.hunger = Math.min(100, p.hunger + 30);
      p.hp = Math.min(100, p.hp + 6);
      addFloat(state, p.x, p.y - 30, '+30 Hunger', '#ffb347');
      state.events.push('eat');
    } else if (state.inv.berry <= 0) {
      addLog(state, 'No berries — pick some from a bush.');
    }
  }
  if (act.build) tryBuild(state, act.build);
  if (act.bandage) {
    if (canAfford(state.inv, COSTS.bandage)) {
      payCost(state.inv, COSTS.bandage);
      p.hp = Math.min(100, p.hp + 35);
      addFloat(state, p.x, p.y - 30, '+35 HP', '#7ddc8a');
      state.events.push('craft');
    } else {
      addLog(state, 'Bandage needs 2 fiber and 1 berry.');
    }
  }

  // Campfire warmth.
  const fire = nearestStructure(state, 'campfire');
  if (fire !== null && fire.d < CAMPFIRE_HEAL) {
    p.hp = Math.min(100, p.hp + 2 * dt);
  }

  // Nodes regrow.
  for (const n of state.nodes) {
    n.shake = Math.max(0, (n.shake || 0) - dt);
    if (n.respawn > 0) {
      n.respawn -= dt;
      if (n.respawn <= 0) { n.respawn = 0; n.hp = NODE_HP[n.kind]; }
    }
  }
  for (const s of state.structures) s.flick += dt;

  updateHounds(state, dt, phase);

  // Ambient motion.
  for (const c of state.clouds) {
    c.x += c.v * dt;
    if (c.x - c.s > WORLD_W) c.x = -c.s;
  }
  for (const f of state.fireflies) {
    f.ph += dt;
    f.x += Math.sin(f.ph * 0.7) * 12 * dt;
    f.y += Math.cos(f.ph * 0.5) * 10 * dt;
  }
  updateParticles(state, dt);
}

function updateParticles(state, dt) {
  for (const pt of state.parts) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 30 * dt;
    pt.life -= dt;
  }
  state.parts = state.parts.filter((pt) => pt.life > 0);
  for (const f of state.floats) {
    f.y -= 28 * dt;
    f.life -= dt;
  }
  state.floats = state.floats.filter((f) => f.life > 0);
}

// Helpers the screenshot autopilot uses.
export function helpers(state) {
  return {
    nearestNode: (kinds) => nearestNode(state, kinds),
    nearestHound: () => nearestHound(state),
    nearestStructure: (kind) => nearestStructure(state, kind),
    canBuild: (kind) => canAfford(state.inv, COSTS[kind]),
  };
}
