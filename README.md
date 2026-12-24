# WEBNITE

A battle royale for the browser. You and 99 bots drop from an airship onto an island almost 2 kilometres across, loot, build, drive and fight until one team is left. Alone, it is all against bots and runs fully on your computer. Up to four friends can also play battle royale and duels online in a room.

- **Play now:** open `playable/WEBNITE.html`, or https://lcrazyness.github.io/Webnite/
- **Modes:** Solo, Duos, Trios, Squads and Ranked Solo, each with a No build switch. Duels, custom duels with teams you build yourself, and free practice are there too.
- **Progress:** levels, ranks, quests, a pass, a shop and a locker, saved in your browser. Everything is earned by playing.

## Run it

Needs Node 22.12 or a later 22.x release, or Node 24.

```
npm install
npm run dev
```

Open the address it prints. `npm run build` writes static files to `dist/`. `npm run build:single` writes `playable/WEBNITE.html`, one file that runs when you double-click it.

## Play with friends

Press Friends in the lobby. One of you makes a room and gets a five-character code; up to three others type it on the same website. Then pick battle royale (one squad together, or squad against squad, with bots filling the island) or a duel (choose sides, add bots), or search for another team. Enter opens the chat during a match and B your emotes. Any mix of Chromebooks and PCs works, with nothing to install. The faster computer should make the room, and slow ones should turn on Low detail there.

The room server introduces the players and passes their messages along. It sleeps after 15 quiet minutes, so the first room of the day can take about a minute.

### Put the room server online (once, free)

`server/` runs on Render's free plan. `render.yaml` holds the settings.

1. Sign up at https://render.com with GitHub. Do not add a card: without one, going over the free limits pauses the server instead of costing money.
2. Open https://render.com/deploy?repo=https://github.com/Lcrazyness/Webnite and approve it. Or choose New, Web Service, this repository, with root directory `server`, build command `npm install --omit=dev`, start command `npm start` and the Free plan.
   After an update that changes `server/`, press Manual Deploy on the service's page. Until then the game says that the room server is still the old version.
3. Compare the address it gets with `server` in `config/online.json`. If they differ, change the file (keep `wss://` in front and `/online` at the end).

`npm run dev` runs a room server by itself, so nothing is needed while developing.

## On a phone or tablet

Open the page and hold the device sideways. The left thumb moves (push far to sprint), the right thumb looks around, and tapping a prompt or an item slot uses it. Settings has a Touch tab for look speed, button size, aim help and automatic fire.

## If it lags

Turn on Low detail mode in Settings, under Video. Keep Culling on; it skips scenery you cannot see. High detail mode needs a strong graphics card.

## Test it

```
npm test                          # rules, driving, bots and whole matches
npx playwright install chromium   # once
npm run test:browser              # loads the game in a real browser
```

Set `CHROMIUM_PATH` to use a browser you already have.

## Where things are

| Folder | Holds |
|---|---|
| `shared/` | Game rules, collision and level data. No rendering, so a server can run it |
| `server/` | The room server for online play |
| `src/net/` | Rooms, chat, the connection between players, online duels and online battle royale |
| `src/` | Rendering, input, camera and menus |
| `config/` | Every tuning number for movement, combat, bots, ranks and the camera |
| `tools/blender/` | Python scripts that build the character models |
| `tests/` | Unit and browser tests |

`node tools/royale-lab.mjs 1 solo 0.35` plays a whole match without a screen. `tools/skill-lab.mjs` measures bots by skill, and `tools/drive-lab.mjs` tests driving.

To rebuild the characters, install `bpy==5.0.1` for Python 3.11 and run `PYTHON=python3.11 tools/build-models.sh`. While the dev server is running, `/viewer.html?who=odile&turn=30` shows a model alone.
