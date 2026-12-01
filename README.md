# Emberwild — Survive the Ashen Vale

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/yandreload/survival-game-20261201/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/yandreload/survival-game-20261201/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Emberwild is an original top-down 2D survival game that runs offline in a desktop browser from its own files. You are the Warden of the Ashen Vale, a lone forager with one lantern, three days to live through, and a night full of ash hounds.

Gather wood, stone, berries and flax by day. Raise a campfire before dusk — its light is the only thing the hounds fear. Eat to stay fed, bandage your wounds, and hold the fire until the dawn of day four.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome and click to begin. No build step, no network request, no dependencies: `game/` is plain static files.

## How to play

- **WASD / arrow keys** — move
- **Mouse** — aim; **click / Space** — chop, mine, pick and fight with your axe
- **1** — build a campfire (4 wood, 2 stone): light, warmth, and hounds keep their distance
- **2** — build a torch post (2 wood, 1 fiber)
- **3** — build a spike wall (3 wood): blocks hounds until they break it
- **4** — craft a bandage (2 fiber, 1 berry): +35 HP
- **E** — eat a berry (+30 hunger, +6 HP)
- **P** — pause · **R** — restart · **M** — mute

Survive three full days. Hunger drains faster at night and in the rain; standing near a lit campfire slowly heals you. Slain ash hounds drop ember shards.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library. Screenshots are real renders of this game's own code, staged deterministically from `shots.json` (`?shot=gather|night|build|dawn&seed=7`):

- `1-gather.jpg` — a bright first morning of chopping and picking
- `2-night.jpg` — night by the campfire, ash hounds at the edge of the light
- `3-build.jpg` — campfire, torch post and spike wall in late golden light
- `4-dawn.jpg` — the dawn of day two, after surviving the first night

---

<sub>Entered on [make.fun](https://make.fun/?ref=yandreload&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
