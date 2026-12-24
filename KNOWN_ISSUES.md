# Known issues

## Not tested
- **Frame rate on real graphics hardware.** Development used software rendering, which says nothing about real speed.
- **Difficulty against people.** Bot aim was measured against a simulated target, not a person.
- **Feel.** Speeds, heights and timings match the plan in tests. Whether they feel right needs a person playing.
- **Controllers.** The code is written, but no controller was available.
- **Real phones and tablets.** Touch play was tested in Chromium imitating a phone, not on a device. Speed, heat and Safari on iPhone are unknown. iPhones may not allow full screen; adding the page to the home screen avoids the browser bars.
- **Firefox, Edge and Safari.** Only Chromium was tested.

- **High detail mode on real hardware.** It was checked in pictures drawn by software, so its speed is unknown. It is off unless you turn it on.

- **Online duels over a real internet connection.** Version 0.12.0 ran on Render. The four-player rooms, bots, search and chat of 0.13.0 were tested with four browsers on one computer, and in simulation with a 60 ms delay each way, but not yet on Render, a school network or a real Chromebook.

## Short of the plan
- Characters have 8,850 to 9,536 triangles; the target is about 8,000. They have no lower levels of detail yet.
- Characters use painted vertex colors, not a texture sheet.
- Each salvager has one idle pose with small variations. Knocked players have no crawling pose.
- The three walkers in Explore follow fixed rounds and do not fight. Only duel bots do.
- Bots do not drive. Early in a match they often miss each other on purpose, so the match lasts.
- Online play is duels only. Friends cannot join a battle royale yet.
- Finding another team needs another pair searching at the same moment, with the same version. With few players that can take long, and there is no matching by skill.
- Chat has no word filter. Only people with your room code can type to you.

## Small flaws
- An online duel trusts every computer in it, so a player who changes the game's code can cheat. The host's computer decides close calls, which gives the host a small edge. Play with friends.
- If the host closes the page or loses connection for more than 25 seconds, the online duel ends without a result.
- Level and rank are stored in the browser, so clearing its data resets them and they can be edited.
- Outlines on the smallest details can break up at a distance.
- Hands and gear can pass slightly through coats in extreme poses.
