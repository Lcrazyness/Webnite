# Changelog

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
