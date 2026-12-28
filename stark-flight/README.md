# STARK FLIGHT

A playable, story-driven 3D browser game inspired by **Iron Man (2008)** — built with Three.js.
You don't watch the movie. You *live* it: get captured, build the arc reactor, forge the Mark I in a cave,
escape, build the Mark II and Mark III in your Malibu workshop, save Gulmira village, and bring down the Iron Monger.

> Fan-made interactive story project. Original dialogue, code and synthesized sound. Suit reference photos in
> `public/reference-suits/` were supplied by the project author.

## ▶ Play it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # preview the production build
```

Requires Node 18+. A desktop browser with mouse + keyboard is recommended.

## 🎮 Controls

| Action | Key |
|---|---|
| Move | WASD |
| Look / camera | Mouse (click the game) |
| Jump / take off · fly up | SPACE |
| Descend | CTRL or C |
| Boost | SHIFT |
| Fire (repulsor / pistol / flamethrower) | Left Mouse |
| Missile | Right Mouse |
| Target lock | Q |
| Melee strike | F |
| Chest pulse | V |
| Interact / advance dialogue | E |
| Tactical map | M (or click the minimap) |
| Pause | ESC |

## 📖 The campaign (12 missions)

1. **The Demonstration** — convoy, Jericho live-fire… and the ambush.
2. **Wake Up in the Cave** — a car battery, an electromagnet, and Dr. Yinsen.
3. **Build the Arc Reactor** — an interactive component-by-component crafting sequence.
4. **Forge the Mark I** — Raza comes to "inspect the weapon" while you finish real armor behind his back.
5. **Escape the Cave** — flamethrowers, Yinsen's sacrifice, a burning stockpile, and a rocket-powered exit.
6. **Return Home** — Malibu, Pepper, Rhodey… and shutting down the weapons division.
7. **Build the Mark II** — frame, repulsors, stabilizers, suit-up.
8. **First Flight** — six rings, then the stratosphere… and the icing problem.
9. **The Mark III** — gold-titanium, hot-rod red, weapons test at the desert range.
10. **Gulmira** — fly to Yinsen's village. Tank, Jericho stockpile, civilians to protect.
11. **Follow the Money** — Pepper digs up Obadiah's signature. The reactor is stolen.
12. **The Iron Monger** — a three-phase boss fight: brawl, stratosphere lure, reactor overload. *"I am Iron Man."*

Finishing the campaign unlocks **Free Roam** in the Mark III.

## 🗺 Advanced tactical minimap

- The circular **minimap** (bottom-right) tracks you, enemies, NPCs and your objective in real time.
- **Click it (or press M)** to widen it into the full **Stark Tactical Map**.
- **Scroll to zoom** — the farther you zoom in, the more the flat map tilts into a **3D terrain view**
  with extruded buildings, just like Google Earth. **Drag** to pan anywhere.
- Pick a destination from the sidebar (or click a marker) and hit **TRAVEL** to fast-travel to any
  place the story has unlocked: convoy road, the cave, the test range, Gulmira, the mansion, Stark HQ…

## 🛠 Systems

- **Suits** — Mark I (heavy, flamethrowers, rocket jump), Mark II (silver, first flight, ices up high),
  Mark III (red & gold, full weapons), Iron Monger boss (giant, phased AI).
- **Flight** — physics-based thrust, boost, hover, banking, landing; helmet HUD with armor/reactor,
  speed, altitude, lock-on reticle and compass.
- **Cinematics** — directed camera shots with letterbox bars, subtitles and skippable sequences for
  suit-ups, inspections, the cave escape and the finale — gameplay always resumes in your hands.
- **Combat** — repulsors, chest pulse, homing missiles with Q lock-on, melee, flamethrower cone,
  tanks, drones, enemy AI, explosive barrels and chain reactions.
- **World** — one open map: Afghan desert & mountains, cave interior, Gulmira village,
  Malibu mansion with living room + underground workshop, Stark Industries HQ and its arc reactor.
- **Save system** — real `localStorage` saves: campaign progress, mission unlocks, settings
  (graphics quality, bloom, volume, sensitivity, subtitles). Continue & Mission Select included.
- **Audio** — fully synthesized Web Audio SFX: repulsors, thrusters, welding, explosions, reactor hum.

## 📁 Structure

```
index.html          UI shell: menus, HUD, minimap, tactical map, dialogue, crafting
src/main.js         Game loop, missions, combat, flight, cinematics, HUD, maps, saves
src/world.js        Terrain, locations, cave/mansion/workshop/HQ interiors, props
src/models.js       Procedural humans & suits (Mark I/II/III, Iron Monger), vehicles
src/audio.js        Synthesized sound engine (Web Audio, no audio files)
src/style.css       Stark-tech HUD / menu styling
public/reference-suits/  Mark I · II · III · Iron Monger reference photos
```

Everything is procedural — no model or texture files to download at runtime. Graphics settings let
you trade bloom/shadows/resolution for performance on weaker machines.
