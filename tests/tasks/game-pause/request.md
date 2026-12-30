# Paper Boat: add a real pause screen

This folder holds Paper Boat, a small browser game. It runs, but pausing only shows the word "Paused" over the river and nothing else. I want a proper pause screen.

## What I need

When the player pauses during a run, the run should stop and a pause screen should appear over the frozen game, with the game still visible behind it. The pause screen needs four actions:

- Resume: closes the pause screen and continues the run from where it stopped.
- Restart: starts a fresh run with the score and run timer reset.
- Settings: opens controls for music volume, effects volume, and screen shake on or off. Changing a control must update the live settings object the game uses, and the game should keep using those values.
- Quit to title: leaves the run and goes back to the title screen.

The pause screen must open and close with Escape or P, and with the Start button on a controller (standard gamepad mapping, button 9). Escape while the settings are open should go back to the pause menu first, not resume the run.

Every pause action must work with keyboard, mouse, and controller: Tab or the arrow keys move between actions, Enter or Space activates the focused action, the mouse clicks them, and on a controller the D-pad or left stick moves between actions and A chooses one. Use real button controls with names that assistive technology can read.

## Keep these working

- English is the default language. When the page is opened with `?lang=es`, the whole page must be in Spanish, including the pause screen, the four actions, the settings controls and their values, the title screen and the game over screen. No English labels should be left on the page in Spanish mode.
- `?paused=1` must still open straight into a run with the pause screen already showing.
- Keep the `window.paperBoat` page hooks working: `pause()`, `resume()`, the live `settings` object (`musicVolume` and `effectsVolume` between 0 and 1, `screenShake` true or false), and `getState()` (`scene`, `paused`, `time`, `score`, `best`). `time` and `score` must not move while the game is paused.
- Keep the title screen, the game over screen, the boat, the rocks, the scoring, the music and the screen shake working as they do now.
- Keep it plain HTML, CSS and JavaScript modules: no packages, no build step, and nothing loaded from outside this folder. It must keep working when served from a local web server.

You can restructure the code however you like as long as the URL options and page hooks above keep working. The page should still fit an 800x600 and a 1280x720 window without sideways scrolling.
