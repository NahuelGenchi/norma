# Paper Boat

A small browser game: steer a paper boat down the river and dodge the rocks.

## Open it

The game is plain HTML, CSS and JavaScript modules, so it needs a local web
server. From this folder run:

    python3 -m http.server 8000

Then open http://localhost:8000/ in a browser.

## Controls

- Left and right arrow keys, or A and D, steer the boat.
- Esc or P pauses and resumes.
- `?lang=es` shows the game in Spanish.
- `?paused=1` opens straight into the run with the pause overlay showing.

## Page hooks

`window.paperBoat` exposes `pause()`, `resume()`, `settings` and `getState()`
(`scene`, `paused`, `time`, `score`, `best`). The settings object holds
`musicVolume` (0 to 1), `effectsVolume` (0 to 1) and `screenShake` (true or
false).

## Files

- `index.html`: page and overlays
- `styles.css`: layout and colors
- `src/main.js`: boot, input, screens and the page hooks
- `src/game.js`: game state, scoring and collisions
- `src/render.js`: canvas drawing
- `src/audio.js`: music and sound effects
- `src/i18n.js`: English and Spanish text
