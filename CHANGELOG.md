# Changelog

## 0.15.0 (2026-12-22): Matchmaking and parties

The server changed too. After this version goes live, press Manual Deploy on Render once. Until then, Play uses bots only.

### Added
- Solo, Duos, Trios and Squads are online. Pick one and press Play to be matched with other players; bots fill every match to 100.
- Parties of up to four. Make one from the plus signs in the lobby, invite with a link or a code, see your friends standing next to you, and ready up. The party stays together after a match.
- Small parties and solo players are put together into full teams.
- If the player whose computer runs the match leaves, another computer takes over and the match goes on.
- If the party leader leaves, the next member leads.

### Changed
- If nobody else is searching, or the server cannot be reached, the same mode starts against bots. Ranked is always against bots.

### Removed
- The battle royale room of 0.14.0, with its squad picker, island size and bot skill settings.

## 0.14.0 (2026-12-24): Battle royale with friends

The room server changed too. After this version goes live, press Manual Deploy on Render once. Until then, rooms refuse to open.

### Added
- Online battle royale for up to four friends in a room, with bots filling the rest of the island.
- Squad against squad: split the room into two squads, bots fill each up to four, and more bots are on the island too. Or play all together in one squad.
- Modes to pick as host: Solo, Duos, Trios and Squads, building on or off, 100, 60 or 30 players, and easy, normal or hard bots.
- Find another squad: your room, with one to four people, searches for another one. They see no names and can only send ready-made phrases and emotes.
- Chat, emotes and map pings reach the others during the match. If someone leaves, a bot plays on for them.
- Online battle royale counts for XP, quests and the career like any other match.

### Changed
- New rooms open on battle royale. Duels are one click away on the same page.

## 0.13.0 (2026-12-24): Bigger online duels

The room server changed too. After this version goes live, press Manual Deploy on Render once.

### Added
- Rooms for up to four friends. Everyone can pick a side, and the host can add bots with a character and a skill: 2 v 2, 2 v 1, you and a friend against bots, or anything up to 4 v 4.
- Find another team: two friends can search for another pair for a 2 v 2. The other team never sees your names, and never gets your network address.
- First to 10 rounds, online and in custom duels.
- Chat in the room and during online duels (Enter), with ready-made phrases and your equipped emotes (B). Friends can type. The other team in a found match only gets the phrases and emotes. Chat can be switched off in the settings.
- If one player of a team leaves, a bot plays on for them.

### Changed
- Rematches start when everyone who is still in the room agrees.

## 0.12.0 (2026-12-22): Duel a friend

### Added
- Online duels against a real person. Friends in the lobby makes a room with a five-character code, or joins one. The host picks the weapon and the rounds.
- Your own movement and shots never wait for the internet. The host's computer keeps health, rounds and score, and refuses hits the weapon could not have made.
- Position updates go straight between the two computers where the network allows it, and through the room server where it does not.
- Short connection drops are repaired during the match. A hidden tab keeps the match running, and the menu no longer stops it.
- Rematches when both agree, and online duels in the career page. They give XP but never change rank.
- `server/`, a small room server for Render's free plan, and `render.yaml` to set it up. The dev server runs it by itself.

## 0.11.0 (2026-12-24): First-person viewmodels and Skip Plantain

### Added
- First person now has proper viewmodels: your character's own arms holding the gun, pickaxe or heal, drawn over the world so they never poke into walls. They sway, bob, kick, reload, swap, lower while sprinting and line the sights up with the crosshair when you aim. Swimming, climbing, gliding, diving and grappling have their own hands.
- Skip Plantain, a half-peeled banana who runs a ferry. An original WEBNITE character.
- The Skip Plantain Bundle, 5,000 Cogs, always at the top of the item shop: outfit, Bunch Breaker pickaxe, Ship's Stores back bling, Banana Boat glider, Peel Out contrail, Banana Wobble emote, Banana Skin wrap, Ripe banner and Golden Harbor loading screen. Each can also be bought alone.
- Items inside any shop bundle can be clicked to preview them.

### Fixed
- Arms and guns were missing from the picture in first person.

## 0.10.0 (2026-12-24): Wren Calloway, first person and render distance

### Added
- Wren Calloway, a storm chaser and the first of a finer kind of character: a sculpted face, combed two-tone hair, a coat with swinging tails, layered armour, and soft shade in the folds. She is an original WEBNITE character and is in every locker for free.
- Wren can be picked as a duel opponent. Battle royale bots do not wear her, to keep big matches quick.
- `tools/blender/hero.py`, for building more characters this way.
- Toggle first-person view with P by default in matches, or choose another key in Settings > Controls. First-person renders the chosen character's own skinned arms and hands with the equipped weapon held by the same animated rig; the full character remains intact in third-person. Ping now defaults to the middle mouse button.
- Five render-distance levels in Video settings, from Very low to Epic. Level 5 is the default. The setting scales island scenery and player models; simulation and distant-player hit testing continue independently of what is drawn.

## 0.9.0 (2026-12-23): More island, sharper bots, your own duel teams

### Added
- 22 new places, 40 more lone houses and 120 small finds on an island two thirds larger, now 56 places on 2.9 square kilometres. There is a blossom region too. More vehicles to cross it.
- Custom duels: build both teams, up to 24 a side, and choose every bot's character, skill and weapon. You also set the rounds and their length.
- High detail mode in Settings: smooth light, surfaces with relief and shine, a real sky, waves with reflections, shading in corners, glow and finer shadows.
- Culling in Settings, on from the start: scenery behind hills and small things far away are skipped, and distant trees are simpler. Players are never hidden.
- A crosshair for each kind of gun.
- An icon for each game mode.
- Damage numbers in duels.
- A career page for every mode: totals, headshots, wins, accuracy and recent matches, sorted as you like.
- Loot from fallen players shows the time it has left and goes after two minutes.

### Changed
- Bots follow a list of priorities: an enemy close by, a teammate who is down, loot at their feet, the storm, then everything else. They look around, use their pickaxe when they have no gun, and leave loot that lies in the storm.
- Bot teammates hand over spare guns, ammo and heals, and aim better.
- Stairs stand in a back corner of each house, away from the doors, with treads and a rail. Houses have a second room, furniture, porches, chimneys and corner posts.
- Snow lies on roofs, trees and rocks in the cold region, with icicles, drifts and new snowmen.
- Scoped snipers hit exactly where the sight points.

### Fixed
- Bullets no longer pass through rocks, leaves and trim that you can see.
- Each game step spent most of its time in the physics engine looking for soft bodies, which this game does not have. Steps now take about a sixth of the time.


## 0.8.0 (2026-12-23): Low detail mode

### Added
- Low detail mode in Settings, under Video. It removes grass, flowers, clouds, painted textures, shadows, ink outlines and wall trim, simplifies trees, rocks, water and the storm wall, shortens the view distance and caps the resolution. It can be switched during a match.

## 0.7.0 (2026-12-23): Phones and tablets

### Added
- Touch controls: a stick for moving that sprints when pushed far, dragging to look, and buttons for shooting, aiming, jumping, crouching, reloading, building, editing, the inventory, emotes and pings. Item slots, materials, the minimap and prompts can be tapped.
- A Touch tab in Settings: look speed, button size, aim help and automatic fire.
- Graphics detail and automatic resolution in Settings. Phones start with lighter graphics.
- The match pauses while a phone is held upright, and asks for it to be turned.

### Changed
- Menus and the match display fit small screens.
- On phones the game asks for the full screen and keeps the screen awake during a match, where the browser allows it.

### Fixed
- Leaving the airship no longer opens the glider in the same press, so you can skydive first.

## 0.6.0 (2026-12-23): Bigger island, new models, longer matches

### Added
- An island three times larger again, with 34 places. New ones include Brass Colosseum, Crown Keep, Steamworks, Frostpeak Lodge and Dusty Gulch. There are snow, desert and autumn regions.
- Painted surfaces for grass, dirt, sand, rock, paving, planks, brick, metal, shingles, leaves, bark and plaster, plus moving grass and flowers around the player.
- New models for all 12 guns and for every pickaxe, heal, back bling, glider, ammo type and material.
- Bot teammates jump and land with you, escort you, call out enemies, help with whoever you are fighting, go where you ping, drop heals you need, revive you and fetch your reboot card.
- Red markers for enemies a teammate has spotted.

### Changed
- Matches last about 15 minutes instead of about 7. Bots land further apart, miss each other more early on and back out of fights when hurt, and the storm runs longer.
- Place names on the island map no longer cover each other.
- Knocked players crouch.

### Fixed
- The game's font not showing in the published version. Squeezing the stylesheet had broken the rule that chose it.

## 0.5.0 (2026-12-22): Playtest fixes

### Added
- An island about 2.5 times larger, with ten new places.
- New models for the buggy, hauler, skiff, parked cars, chests, ammo boxes and supply drops. Wheels roll and steer.
- A No build switch for every battle royale mode.
- One Shield Tonic for everyone still in, 30 seconds after the airship leaves.
- Bots build walls, ramps and boxes, cut windows to shoot through, gather materials, take cover and use high ground, more often and better as skill rises.

### Changed
- Every heal now reaches 100 health or 100 shield.
- Beginner bots miss far more and react later.
- Bots notice and fight each other at any point in the match.

### Fixed
- On slow graphics, unfinished frames piled up until the game froze or ran out of memory. No more than two now wait at once.
- Cars getting stuck in walls, climbing them, bouncing off light touches and shaking while driving.
- Graphics memory left behind after each match.

## 0.4.0 (2026-12-22): Battle royale

- 100-player matches with looting, building, storm, vehicles, teams, reviving and reboots.
- New lobby, shop, locker, pass, quests, career, settings, sound and controller support.

## 0.3.0 (2026-12-22): Milestone 3, one weapon and one bot

### Added
- Duels: first to two rounds against a bot in a new walled yard, with a countdown, 90-second rounds, a results card and Play again.
- The rivet gun: 30 rounds, reload, spread, kick, falloff and headshots. The crosshair shows spread and turns red when scenery blocks the shot.
- Health, three armor plates, damage from long falls and from drowning.
- A bot for each salvager with its own personality. Odile darts and slides, Bartholomew holds long angles, Juno charges, Tobin works around to your side.
- Bots see only what is in view, react after a delay and aim with human-like error. They play through the same commands as a person.
- Levels and ranks, saved in the browser. Casual bots improve with your level. Ranked bots improve with your rank and are always a step harder.
- Leaving or closing a ranked duel early counts as a loss.
- Gun model, two-handed poses, reload, knockout, tracers, sparks, hit marks and arrows showing where damage came from.
- `node tools/duel-lab.mjs`, which plays bot duels without a screen to check balance.

### Changed
- R reloads. Back to the start moved to T and works only when exploring.
- The test room and harbor are now under Explore.
- The grapple moved to the left arm, because the right hand holds the gun.

## 0.2.0 (2026-12-22): Milestone 2, grapple and swimming

### Added
- Grapple on Q: a hook with 28 m reach that catches solid scenery but not sky, water or glass. Swing, reel in, then leap off with Space.
- Slight aim help (up to 5 degrees). The center dot turns amber when the hook will hold.
- Swimming, diving, 12 seconds of breath, wading, and climbing out of the water.
- A harbor beside the test room with a timed swing course and a timed dive course. Best times are saved.
- Water, splashes, an underwater view, rope, wrist launcher, and swimming and hanging animation.
- A choice of starting place on the title screen.
- `npm run build:single`, which packs the game into one file that opens without a server.

## 0.1.0 (2026-12-22): Milestone 1, test room with character and camera

### Added
- Fixed 60-step simulation with a shared event system and seeded random numbers. It runs without a screen.
- Movement: walk, run, sprint, crouch, slide, jump, late and early jump forgiveness, mantling, slopes, stairs and landings.
- Shoulder camera with wall avoidance, shoulder swap, aim zoom and character fade.
- Four salvagers modeled in Blender by script: Odile Varga, Bartholomew Kest, Juno Amadi and Tobin Lund. They share one 49-bone skeleton.
- Code-driven animation with planted feet, hands that hold ledges, and swinging coats, braids and satchels.
- Three salvagers walking rounds in the test room, using the same models and movement rules that bots will use.
- Toon shading in three bands, ink outlines and paper grain.
- Keyboard, mouse and controller input, a title and pause menu, saved settings and an F3 debug panel.

### Changed from the plan
- Characters moved up from milestone 8, because the player and the bots should look good from the start.
- Players use our own collision sweep instead of Rapier's character controller, which lost speed on slopes and jerked on stairs. Rapier still does the underlying shape tests.
- The README no longer describes the project as a fan-made version of another game.
