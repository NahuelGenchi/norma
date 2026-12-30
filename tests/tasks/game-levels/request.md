# Lantern Moth: add a real level choice screen

This folder holds Lantern Moth, a small browser game where a moth flies through a dark garden toward a lantern and avoids webs, drawn on a canvas with simple shapes. The level choice is only a plain list of level names. I want a real level choice screen.

## What I need

The level choice screen should open from the title screen and show all eight levels. Each level entry needs its number, its name, its stars earned out of three, and its best time when one has been set, all in text that assistive technology can read. Locked levels need a clear lock mark and must say what opens them. Choosing an open or finished level starts that level. A locked level must not start. The screen must show the total stars earned out of 24 and have a way back to the title screen.

It must work with keyboard, mouse, and a standard-mapping controller. With the keyboard, Tab or the arrow keys move between level entries and the back control, Enter or Space chooses the focused open level, and Escape goes back to the title screen. The mouse clicks entries and the back control. On a controller, the D-pad or left stick moves, A chooses, and B goes back.

With `?screen=levels` the page must open straight on the level choice. With `?lang=es` the whole page must be in Spanish: the title screen, the level choice, labels, lock text, controls, the back action, and all level names from `src/levels.js`. English is the default. The level and progress data in `src/levels.js` must keep its values.

## Keep these working

- The game itself: open levels start and run, game time advances, the canvas draws the garden, moth, lantern and webs, and the page hooks work. `window.lanternMoth` exposes `getState()` (`scene`, `level`, `time`), `progress()`, `openLevels()` and `startLevel(n)`. `openLevels()` shows the level choice with `scene: "levels"`, and `startLevel(n)` starts an open or finished level and refuses a locked one.
- Plain HTML, CSS and JavaScript modules: no packages, no build step, and nothing loaded from outside this folder. It must work from a local web server.
- The page should fit 800x600 and 1280x720 windows without sideways scrolling, and text should have at least 4.5 to 1 contrast against its background.
