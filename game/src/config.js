// Emberwild: every number the game balances on, in one place.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2200;
export const WORLD_H = 1600;
export const DAY_LENGTH = 150; // seconds in one full day/night cycle
export const DAY_END = 90; // daylight ends, dusk begins
export const DUSK_END = 105; // dusk ends, night begins
export const WIN_DAY = 3; // survive three full days to win
export const PLAYER_SPEED = 175;
export const PLAYER_RADIUS = 16;
export const TOOL_RANGE = 105;
export const TOOL_COOLDOWN = 0.38;
export const HOUND_SPEED = 118;
export const HOUND_HP = 3;
export const HOUND_DAMAGE = 10;
export const HOUND_RANGE = 34;
export const HOUND_SPAWN_INTERVAL = 4; // seconds between night spawns
export const CAMPFIRE_LIGHT = 250;
export const LANTERN_LIGHT = 200;
export const TORCH_LIGHT = 155;
export const CAMPFIRE_REPEL = 175; // hounds keep this far from a lit campfire
export const CAMPFIRE_HEAL = 130; // standing this close slowly heals
export const COSTS = {
  campfire: { wood: 4, stone: 2 },
  torch: { wood: 2, fiber: 1 },
  spikes: { wood: 3 },
  bandage: { fiber: 2, berry: 1 },
};
export const BUILD_NAMES = {
  campfire: 'Campfire',
  torch: 'Torch Post',
  spikes: 'Spike Wall',
  bandage: 'Bandage',
};
