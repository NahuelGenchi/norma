# Lantern Moth

A small browser game: guide a moth through a dark garden to a lantern while
avoiding webs. The moth, lantern, garden and webs are drawn on a canvas with
simple shapes.

## Open it

The game is plain HTML, CSS and JavaScript modules, so it needs a local web
server. From this folder run:

    python3 -m http.server 8000

Then open http://localhost:8000/ in a browser.

## Controls

- Arrow keys or W A S D move the moth.
- On the title screen, Play starts the next open level and Levels opens the
  level list.
- `?lang=es` is reserved for Spanish.

## Page hooks

`window.lanternMoth` exposes:

- `getState()`: returns `{ scene, level, time }` plus a few extra fields.
  `scene` is `"title"`, `"levels"` or `"game"`; `level` is the current level
  number or `null`.
- `progress()`: returns a copy of the eight saved progress entries:
  `{ number, status, stars, bestTime }`, where `status` is `"finished"`,
  `"open"` or `"locked"`.
- `openLevels()`: opens the level choice (`scene: "levels"`) and returns true.
- `startLevel(number)`: starts an open or finished level (`scene: "game"`),
  returning true, or returns false without starting for a locked level.

## Files

- `index.html`: page, title screen and level list
- `styles.css`: layout and colors
- `src/levels.js`: the eight levels with names in English and Spanish, unlock
  text for locked levels, and the saved progress
- `src/game.js`: game state, progress, level start and update
- `src/render.js`: canvas drawing
- `src/main.js`: boot, input, screens and the page hooks
