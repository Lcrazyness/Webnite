# WEBNITE

A battle royale for the browser. Pick Solo, Duos, Trios or Squads and press Play: you are matched online with other players, bots fill every match to 100, and an airship drops you onto an island almost 2 kilometres across to loot, build, drive and fight until one team is left. Bring a party of up to four, or play offline against bots only.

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

## Play online

Pick a mode and press Play. The search lasts about 20 seconds, puts everyone who presses Play for that mode in one match, and fills it with bots to 100. If nobody else is searching, or the server cannot be reached, you play the same mode against bots. Ranked is always against bots.

To play with friends, press a plus sign or Party in the lobby and make a party. Send the invite link or the five-character code; up to three others can join. The leader picks the mode, everyone presses Ready, and the leader presses Play. A party always lands on one team, except in Solo. Parties can also play duels with their own sides and bots.

Friends can type to each other (Enter); strangers can only send ready-made phrases and emotes (B). Any mix of Chromebooks and PCs works, with nothing to install.

The server introduces the players and passes their messages along. One player's computer runs each match, the fastest one if possible, and another takes over if it leaves. The server sleeps after 15 quiet minutes, so the first search of the day can take about a minute.

### Put the room server online (once, free)

`server/` runs on Render's free plan. `render.yaml` holds the settings.

1. Sign up at https://render.com with GitHub. Do not add a card: without one, going over the free limits pauses the server instead of costing money.
2. Open https://render.com/deploy?repo=https://github.com/Lcrazyness/Webnite and approve it. Or choose New, Web Service, this repository, with root directory `server`, build command `npm install --omit=dev`, start command `npm start` and the Free plan.
   After an update that changes `server/`, press Manual Deploy on the service's page. Until then the game says that the server is still the old version.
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
| `src/net/` | Parties, matchmaking, chat, the connection between players, online duels and online battle royale |
| `src/` | Rendering, input, camera and menus |
| `config/` | Every tuning number for movement, combat, bots, ranks and the camera |
| `tools/blender/` | Python scripts that build the character models |
| `tests/` | Unit and browser tests |

`node tools/royale-lab.mjs 1 solo 0.35` plays a whole match without a screen. `tools/skill-lab.mjs` measures bots by skill, and `tools/drive-lab.mjs` tests driving.

To rebuild the characters, install `bpy==5.0.1` for Python 3.11 and run `PYTHON=python3.11 tools/build-models.sh`. While the dev server is running, `/viewer.html?who=odile&turn=30` shows a model alone.
