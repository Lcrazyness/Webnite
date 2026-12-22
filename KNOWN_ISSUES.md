# Known issues

## Not tested
- **Frame rate on real graphics hardware.** Development used software rendering, which says nothing about real speed.
- **Feel.** Speeds, heights and timings match the plan in tests. Whether they feel right needs a person playing.
- **Controllers.** The code is written, but no controller was available.
- **Firefox, Edge and Safari.** Only Chromium was tested.

## Short of the plan
- Characters have 8,850 to 9,536 triangles; the target is about 8,000. They have no lower levels of detail yet.
- Characters use painted vertex colors, not a texture sheet.
- Each salvager has one idle pose with small variations. The other idles, emotes and victory poses come with milestone 8.
- The three walkers follow fixed rounds. They do not think or fight; that starts in milestone 3.
- Falls over 8 m are detected and reported but do no damage, because health arrives in milestone 3.
- Aiming is an empty-handed stance until the first weapon arrives.
- There is no sound, key remapping or controller menu navigation yet. These are planned for milestone 9.

- Running out of breath sends you to the surface but does no damage, because health arrives in milestone 3.
- The other salvagers do not grapple or swim yet.
- Nothing marks the edge of the open water. R returns you to the start.

## Small flaws
- Outlines on the smallest details can break up at a distance.
- Hands and gear can pass slightly through coats in extreme poses.
