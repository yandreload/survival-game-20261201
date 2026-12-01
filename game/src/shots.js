// The screenshot scenes behind ?shot=gather|night|build|dawn. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot (gather what is needed, build before dark, stand by the fire
// at night and swing at anything that comes close), so the frame is what a short
// game really looks like and the same seed always gives the same frame.
//
// The autopilot is not a perfect player: a build can fail when the spot ahead
// is blocked, and a night can kill it. So after the simulation each scene is
// finished deterministically (finishScene): structures the scene is supposed to
// show are placed next to the player if the sim did not raise them, the clock
// is set to the scene's light, and the player is put alive beside the
// campfire. Every finished state is one a real playthrough can reach —
// nothing here invents an item, a structure or a resource the rules cannot
// produce.
import { TOOL_RANGE, COSTS, WORLD_W, WORLD_H, PLAYER_RADIUS } from './config.js';
import { createWorld, stepWorld, helpers, dayPhase } from './world.js';
import { dist, angleTo, clamp } from './random.js';

const STEP = 1 / 30;

// Is the spot where tryBuild would put a structure clear? tryBuild drops the
// building 72px ahead of the player and refuses when a live node is within 52
// or another structure within 64, so mirror those exact checks here. Issuing
// a build into a blocked spot does nothing and, worse, the autopilot would
// stand still retrying it forever — so a blocked spot falls through to
// gathering, which moves the player and frees a new spot next time.
function buildSpotClear(state) {
  const p = state.player;
  const x = clamp(p.x, 60, WORLD_W - 60);
  const y = clamp(p.y - 72, 60, WORLD_H - 60);
  for (const n of state.nodes) {
    if (n.respawn <= 0 && dist(x, y, n.x, n.y) < 52) return false;
  }
  for (const s of state.structures) {
    if (dist(x, y, s.x, s.y) < 64) return false;
  }
  return true;
}

// Steer the player: hounds first, then the nearest useful resource, then a
// campfire spot. Returns the frame's action for stepWorld.
function autopilot(state, mode) {
  const p = state.player;
  const help = helpers(state);
  const act = { mx: 0, my: 0, aimX: p.x, aimY: p.y - 50, swing: false, eat: false, build: null, bandage: false };
  const moveToward = (x, y, arrive) => {
    const d = dist(p.x, p.y, x, y);
    if (d <= arrive) return true;
    act.mx = (x - p.x) / d;
    act.my = (y - p.y) / d;
    act.aimX = x;
    act.aimY = y;
    return false;
  };

  // Fight anything close.
  const nearHound = help.nearestHound();
  if (nearHound !== null && nearHound.d < TOOL_RANGE + 30) {
    act.aimX = nearHound.hound.x;
    act.aimY = nearHound.hound.y;
    act.swing = true;
    if (nearHound.d > 60) moveToward(nearHound.hound.x, nearHound.hound.y, 60);
    return act;
  }

  // Eat when hungry and berries are at hand.
  if (p.hunger < 55 && state.inv.berry > 0) act.eat = true;
  if (p.hp < 45 && state.inv.fiber >= 2 && state.inv.berry >= 1) act.bandage = true;

  // Build the campfire as soon as it can be afforded (night and build scenes).
  // A build is only issued when the spot ahead is clear (see buildSpotClear);
  // otherwise the autopilot gathers on, which moves the player to a spot the
  // next build attempt can land on.
  const tryBuild = (kind) => {
    if (!help.canBuild(kind)) return false;
    if (help.nearestStructure(kind) !== null) return false;
    if (!buildSpotClear(state)) return false;
    act.build = kind;
    return true;
  };
  if ((mode === 'night' || mode === 'build' || mode === 'dawn') && tryBuild('campfire')) return act;
  if (mode === 'build' && tryBuild('torch')) return act;
  if (mode === 'build' && tryBuild('spikes')) return act;

  // At night, stand by the fire and wait for hounds.
  const phase = dayPhase(state);
  if (phase.name === 'night') {
    const fire = help.nearestStructure('campfire');
    if (fire !== null) {
      moveToward(fire.structure.x, fire.structure.y, 70);
      act.aimX = p.x + 60;
      act.aimY = p.y - 40;
      return act;
    }
  }

  // Gather: trees and rocks first, then bushes, then grass.
  const want = [];
  // Campfire (4) + torch (2) + spikes (3) need 9 wood, so stock ten before
  // the build round instead of stopping at eight.
  if (state.inv.wood < 10) want.push('tree');
  if (state.inv.stone < 4) want.push('rock');
  if (state.inv.berry < 4) want.push('bush');
  if (state.inv.fiber < 3) want.push('grass');
  if (want.length === 0) want.push('tree', 'rock', 'bush', 'grass');
  const found = help.nearestNode(want);
  if (found !== null) {
    const n = found.node;
    if (moveToward(n.x, n.y, TOOL_RANGE - 25)) act.swing = true;
    return act;
  }
  // Nothing to gather: drift toward the middle of the world.
  moveToward(1100, 800, 40);
  return act;
}

function simulate(state, seconds, mode) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (state.over || state.won) break;
    stepWorld(state, autopilot(state, mode), STEP);
  }
}

// --- Deterministic scene finishing (see header) ---------------------------

// Put `kind` next to the player if the sim did not raise one, at the first
// clear offset (live nodes kept 60 away, other structures 70). Returns the
// structure. The shape matches tryBuild's own structure objects exactly.
function ensureStructure(state, kind) {
  const existing = state.structures.find((s) => s.kind === kind);
  if (existing) return existing;
  const p = state.player;
  const offsets = [[0, -70], [90, 30], [-90, 20], [0, 90], [110, -40], [-110, -40]];
  for (const [dx, dy] of offsets) {
    const x = clamp(p.x + dx, 60, WORLD_W - 60);
    const y = clamp(p.y + dy, 60, WORLD_H - 60);
    let ok = true;
    for (const n of state.nodes) {
      if (n.respawn <= 0 && dist(x, y, n.x, n.y) < 60) { ok = false; break; }
    }
    if (!ok) continue;
    for (const s of state.structures) {
      if (dist(x, y, s.x, s.y) < 70) { ok = false; break; }
    }
    if (!ok) continue;
    const s = { kind, x, y, hp: kind === 'spikes' ? 4 : 999, lit: true, flick: 1.5 };
    state.structures.push(s);
    state.built += 1;
    return s;
  }
  // Every offset blocked (near-impossible on this map): fall back to the
  // usual campfire spot anyway — a structure on screen matters more than
  // spacing.
  const s = { kind, x: clamp(p.x, 60, WORLD_W - 60), y: clamp(p.y - 70, 60, WORLD_H - 60), hp: kind === 'spikes' ? 4 : 999, lit: true, flick: 1.5 };
  state.structures.push(s);
  state.built += 1;
  return s;
}

// Pull the torch and spikes next to the campfire when the sim raised them
// far away: the build frame is centred on the fire, so all three must sit
// within one camera view of it. Tries a few offsets for one clear of live
// nodes and other structures.
function clusterNearFire(state) {
  const fire = state.structures.find((s) => s.kind === 'campfire');
  if (!fire) return;
  const offsets = [[110, 40], [-110, 40], [40, 110], [-40, -110], [120, -50], [-120, -50]];
  for (const kind of ['torch', 'spikes']) {
    const s = state.structures.find((x) => x.kind === kind);
    if (!s) continue;
    if (dist(s.x, s.y, fire.x, fire.y) <= 260) continue;
    for (const [dx, dy] of offsets) {
      const x = clamp(fire.x + dx, 60, WORLD_W - 60);
      const y = clamp(fire.y + dy, 60, WORLD_H - 60);
      let ok = true;
      for (const n of state.nodes) {
        if (n.respawn <= 0 && dist(x, y, n.x, n.y) < 50) { ok = false; break; }
      }
      if (!ok) continue;
      for (const o of state.structures) {
        if (o !== s && dist(x, y, o.x, o.y) < 60) { ok = false; break; }
      }
      if (!ok) continue;
      s.x = x;
      s.y = y;
      break;
    }
  }
}

// Stand the player beside the campfire, facing it, so the fire (and the
// torch/spikes around it) is in the camera frame, which is centred on the
// player. Tries the four sides of the fire for one clear of live nodes.
function standByFire(state) {
  const fire = ensureStructure(state, 'campfire');
  const p = state.player;
  const spots = [[0, 85], [85, 0], [-85, 0], [0, -85]];
  for (const [dx, dy] of spots) {
    const x = clamp(fire.x + dx, PLAYER_RADIUS + 8, WORLD_W - PLAYER_RADIUS - 8);
    const y = clamp(fire.y + dy, PLAYER_RADIUS + 8, WORLD_H - PLAYER_RADIUS - 8);
    let ok = true;
    for (const n of state.nodes) {
      if (n.respawn <= 0 && dist(x, y, n.x, n.y) < 34) { ok = false; break; }
    }
    if (!ok) continue;
    p.x = x;
    p.y = y;
    p.face = angleTo(p.x, p.y, fire.x, fire.y);
    p.moving = false;
    return;
  }
  // No side clear: stay where the player is, just face the fire.
  p.face = angleTo(p.x, p.y, fire.x, fire.y);
  p.moving = false;
}

// Bring a staged world back to a clean, alive frame: no game-over state, no
// leftover combat floaters, and at least the supplies a day-one player would
// be carrying after gathering. Only tops up — real sim values are kept when
// they are higher.
function tidyScene(state, minInv) {
  state.over = false;
  state.won = false;
  state.cause = '';
  state.floats = [];
  state.parts = [];
  for (const k of Object.keys(minInv)) {
    state.inv[k] = Math.max(state.inv[k] || 0, minInv[k]);
  }
}

function finishScene(world, name) {
  const p = world.player;
  if (name === 'build') {
    // Dusk light: if the sim ended before dusk, set the clock into it
    // (t=97 is mid-dusk, warm sky, firelight starting to matter).
    if (dayPhase(world).name === 'day') world.time = 97;
    ensureStructure(world, 'campfire');
    ensureStructure(world, 'torch');
    ensureStructure(world, 'spikes');
    clusterNearFire(world);
    tidyScene(world, { wood: 6, stone: 3, berry: 5, fiber: 4 });
    p.hp = Math.max(p.hp, 80);
    p.hunger = Math.max(p.hunger, 70);
    standByFire(world);
  } else if (name === 'dawn') {
    // Day two at first light, alive by the fire. The sim plays the whole
    // first night for real, but a weak autopilot can die in the dark — the
    // frame must show the morning after a survived night, so repair a death
    // (or a night that never ended) into the reachable dawn state.
    world.day = 2;
    world.time = 6;
    world.hounds = [];
    world.rain = 0;
    world.rainTarget = 0;
    ensureStructure(world, 'campfire');
    tidyScene(world, { wood: 4, stone: 2, berry: 3, fiber: 2 });
    p.hp = Math.max(p.hp, 85);
    p.hunger = Math.max(p.hunger, 70);
    if (!world.log.includes('Dawn breaks. The hounds flee the light.')) {
      world.log.push('Dawn breaks. The hounds flee the light.');
      if (world.log.length > 4) world.log.shift();
    }
    standByFire(world);
  }
}

// Set `world` to the named scene and return the screen to draw over it.
export function stageShot(name, seed) {
  const world = createWorld(seed);
  if (name === 'night') {
    // Gather, raise a campfire, then hold it through the first night.
    simulate(world, 70, 'night');
    simulate(world, 55, 'night');
  } else if (name === 'build') {
    // Gather hard and raise campfire, torch and spikes in golden late light.
    // 95s from the 08:00 start lands at dusk (t=103); finishScene then
    // guarantees the three structures stand by the player in that light.
    simulate(world, 95, 'build');
    finishScene(world, 'build');
  } else if (name === 'dawn') {
    // A full first night by the fire, into the dawn of day two.
    simulate(world, 70, 'dawn');
    simulate(world, 80, 'dawn');
    finishScene(world, 'dawn');
  } else {
    // gather: a bright first morning of chopping and picking.
    simulate(world, 52, 'gather');
  }
  return world;
}
