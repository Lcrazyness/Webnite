# Known issues

## Not tested
- **Frame rate on real graphics hardware.** Development used software rendering, which says nothing about real speed.
- **Difficulty against people.** Bot aim was measured against a simulated target, not a person.
- **Feel.** Speeds, heights and timings match the plan in tests. Whether they feel right needs a person playing.
- **Controllers.** The code is written, but no controller was available.
- **Real phones and tablets.** Touch play was tested in Chromium imitating a phone, not on a device. Speed, heat and Safari on iPhone are unknown. iPhones may not allow full screen; adding the page to the home screen avoids the browser bars.
- **Firefox, Edge and Safari.** Only Chromium was tested.

- **High detail mode on real hardware.** It was checked in pictures drawn by software, so its speed is unknown. It is off unless you turn it on.

- **Online play over a real internet connection.** Duels ran on Render in version 0.12.0. Everything since, including matchmaking and parties (0.15.0), was tested with several browsers on one computer and in simulation with delay, but not yet on Render, a school network or a real Chromebook.

## Short of the plan
- Characters have 8,850 to 9,536 triangles; the target is about 8,000. They have no lower levels of detail yet.
- Characters use painted vertex colors, not a texture sheet.
- Each salvager has one idle pose with small variations. Knocked players have no crawling pose.
- The three walkers in Explore follow fixed rounds and do not fight. Only duel bots do.
- Bots do not drive. Early in a match they often miss each other on purpose, so the match lasts.
- An online battle royale has at most 16 real players; the other places are bots. One player's computer runs the bots and feeds everyone else through a free server, and more people would overload both.
- Finding another team needs another pair searching at the same moment, with the same version. With few players that can take long, and there is no matching by skill.
- Chat has no word filter. Only people in your party can type to you.

## Small flaws
- An online match trusts every computer in it, so a player who changes the game's code can cheat. The computer that runs the match decides close calls, which gives its player a small edge.
- If the player whose computer runs a battle royale leaves, another one takes over. When the connection drops instead, the bots can stand still for several seconds first. An online duel still ends when its host leaves.
- Level and rank are stored in the browser, so clearing its data resets them and they can be edited.
- Outlines on the smallest details can break up at a distance.
- Hands and gear can pass slightly through coats in extreme poses.
