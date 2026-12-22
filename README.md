# WEBNITE

An original third-person arena game for the browser. Brinewick, an old harbor city, is sinking under a rising tide, and pairs of salvagers race for the lantern at the top of its lighthouse.

**Status: milestone 3 of 11.** You can fight casual or ranked duels against bots, or explore a movement test room and a harbor for swinging and diving. There are four playable salvagers. There is no tide or full match yet.

## Run it

Needs Node 22.12 or a later 22.x release, or Node 24.

```
npm install
npm run dev
```

Open the address it prints. `npm run build` writes static files to `dist/`. `npm run build:single` writes `playable/WEBNITE.html`, one file that runs when you double-click it.

## Test it

```
npm test                          # movement, combat, ranks and bot duels
npx playwright install chromium   # once
npm run test:browser              # loads the game in a real browser
```

Set `CHROMIUM_PATH` to use a browser you already have.

## Where things are

| Folder | Holds |
|---|---|
| `shared/` | Game rules, collision and level data. No rendering, so a server can run it |
| `src/` | Rendering, input, camera and menus |
| `config/` | Every tuning number for movement, combat, bots, ranks and the camera |
| `tools/blender/` | Python scripts that build the character models |
| `tests/` | Unit and browser tests |

To rebuild the characters, install `bpy==5.0.1` for Python 3.11 and run `PYTHON=python3.11 tools/build-models.sh`. While the dev server is running, `/viewer.html?who=odile&turn=30` shows a model alone.
