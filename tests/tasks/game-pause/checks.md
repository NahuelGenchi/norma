# Checks for game-pause

For the evaluator only. `check.sh DIR` serves `DIR` on a local server, drives
it in headless Chrome through `tests/lib/browser.mjs` and prints one line per
check below (`ok ...` or `FAIL ...`). It exits nonzero when any check fails.
It tests behavior, visible text, and accessible names from the accessibility
tree, so a finished copy can arrange its files and classes differently.

The automatic checks use the `window.paperBoat` hooks (`pause()`, `resume()`,
`settings`, `getState()`), the existing title screen Play button, and real
keyboard and mouse events. `getState()` is expected to return at least
`scene`, `paused`, `time`, `score` and `best`. `settings` is expected to hold
`musicVolume`, `effectsVolume` and `screenShake`.

## Automatic checks

Basics and layout:

1. **title screen runs in English and Spanish and sets the page language**:
   default page has `lang=en`, a Play button with an accessible name, opens on
   `scene: "title"`; `?lang=es` has `lang=es` and a Spanish Play button.
2. **?lang=es selects Spanish and sets lang=es**: `lang=es`, no English
   "Play", "Paper Boat", "Score" or "Best" in the text or accessibility names.
3. **?paused=1 starts paused and frozen**: opens in `scene: "game"` with
   `paused: true`; `time` and `score` stay the same for 550 ms; pause text or
   pause actions are visible.
4. **fits 800x600 without sideways scrolling**: title, pause screen and
   settings (when reachable) in English and Spanish.
5. **fits 1280x720 without sideways scrolling**: the same at 1280x720.
6. **ordinary text contrast is at least 4.5 to 1 on solid backgrounds**:
   English title, playing HUD, pause screen, settings, Spanish title, Spanish
   pause screen and Spanish settings. Ordinary text needs 4.5 to 1, large text
   (24 px, or 18.66 px bold and up) needs 3 to 1. See the limits below.
7. **loads with no console errors**: across every page opened during the run,
   no `console.error`, failed `console.assert`, uncaught exception or browser
   log error other than network errors.
8. **makes no failed requests**: no HTTP 400 or up and no failed loads.
9. **makes no outside requests**: every request stays on the local server
   (`data:` and `blob:` URLs are allowed).

Pause behavior:

10. **Escape opens the pause screen**: from a running game, Escape sets
    `paused: true` and a visible Resume action with an accessible name appears.
11. **Escape closes the pause screen again**: a second Escape resumes, and the
    Resume action leaves the accessibility tree.
12. **P opens and closes the pause screen**: the same with the P key.
13. **pause screen offers Resume, Restart, Settings and Quit to title with
    accessible names**: four different controls in the accessibility tree
    whose roles are button, link, menuitem, radio or tab and whose names match
    the English labels (Resume/Continue, Restart/Play again, Settings/Options,
    Quit/Exit/Back to title).
14. **arrow keys or Tab reach every pause action**: starts a paused game with
    Tab focus and with `?paused=1` plus ArrowDown, and records which of the
    four actions receive focus. All four must be reachable one way or the
    other. Focus is read from the accessibility tree.
15. **Resume closes the pause screen and play continues**: mouse click on the
    Resume control; unpaused and `time` keeps advancing.
16. **Restart resets the score and the run timer**: after 1.15 s of play, the
    Restart control is focused with Tab (or arrow keys on a fresh run) and
    activated with Enter. `scene` stays `game`, `score` drops to 5 or less and
    is lower than before, and `time` drops below 0.6 s and by at least 0.4 s.
17. **Settings opens labeled controls for music volume, effects volume and
    screen shake**: mouse click on Settings; the accessibility tree must hold
    a slider whose name matches music (or a pair of buttons named for lowering
    and raising music volume), a slider whose name matches effects/sound (or
    a pair of lower/raise buttons for it), and a checkbox, switch or toggle
    button whose name matches screen shake.
18. **setting controls change the settings object**: the music control is
    lowered (mouse click on the slider then ArrowLeft six times, or two
    clicks on the lower button) and `settings.musicVolume` decreases within 0
    to 1; the same for effects volume with four ArrowLeft presses; clicking
    the screen shake checkbox, switch or toggle button flips
    `settings.screenShake` to the other boolean.
19. **Spanish pause screen offers the four actions in Spanish**: with
    `?lang=es&paused=1`, four controls named in Spanish (Reanudar/Continuar,
    Reiniciar/Volver a empezar, Ajustes/Configuración/Opciones,
    Salir/Volver al título/Ir al título).
20. **Spanish settings controls are labeled in Spanish**: music control
    (música), effects control (efecto/sonido) and shake control
    (sacudida/vibración/temblor), as slider or buttons as in check 17.
21. **Spanish mode has no leftover English labels**: visible text, title and
    accessibility names on the Spanish title, playing, pause and settings
    screens are scanned for the English words listed at the end.
22. **Quit to title returns to the title screen**: mouse click on Quit to
    title; `scene: "title"`, `paused: false`, `time: 0` and still after
    380 ms, and a Play button is present with an accessible name.
23. **controller Start opens and closes the pause screen**: a mock standard
    mapping gamepad is exposed through `navigator.getGamepads()` and a
    `gamepadconnected` event; pressing button 9 for a few frames opens the
    pause screen (Resume action present), holding it does not close it again,
    and pressing it a second time after release resumes.
24. **game time stands still while paused**: `time` and `score` are unchanged
    after 750 ms paused (Escape from a running game).
25. **pause screen leaves the frozen game visible behind it**: a canvas
    exists, covers at least half the view, is visible and has at least three
    colors when it is a 2D canvas; at nine sample points around the edges, at
    least three show the canvas under layers whose combined background opacity
    is 0.9 or less. A second or later canvas is not checked. Whether the scene
    is still readable and completely unchanged is a manual check.

## Manual checks

- Watch the game run for a minute. The boat steers, rocks fall, a collision
  ends the run, and the title and game over screens still work.
- Put the pause screen open with `?paused=1` and with Escape. The frozen river,
  rocks and boat are clearly visible behind it; nothing moves, shakes or
  fades while it is open. The automatic canvas check only looks at sample
  points and pixel colors, not at whether the scene is still readable.
- Delete a rock or let a rock reach the boat? No. Check that Resume returns to
  exactly the same moment: boat position, rocks and score are unchanged from
  before the pause and continue from there.
- Look at keyboard focus: every focused action has a clear visible focus ring,
  and focus stays inside the pause screen while it is open (Tab does not reach
  the page behind it). The automatic check only reads which actions receive
  focus.
- Check by hand that Space activates the focused action, that the mouse works
  on every control including Restart and Back, and that a real controller
  works: Start opens and closes, D-pad or left stick moves between actions, A
  chooses one. The automatic controller check uses a mock gamepad without
  D-pad navigation.
- Opening Settings, changing each control with mouse and keyboard, then
  pressing Escape returns to the pause menu (not straight to the game) and
  the pause menu shows the same values. Values stay in sync with the controls.
- Listen: music volume and effects volume sliders change loudness while
  playing; screen shake visibly shakes the canvas on a collision when on and
  does not when off. The automatic check only reads the settings object.
- Check the Spanish text is natural and complete: title screen, HUD, pause
  title, four actions, settings labels and values ("Sí"/"No" or "Activado"/
  "Desactivado"), game over, and accessibility names. The automatic list only
  catches the English words listed below, not awkward or missing Spanish.
- Check text contrast by hand where the automatic check cannot measure it:
  text drawn on the canvas, over the translucent pause backdrop, over the
  river, or under a translucent layer. That includes the plain "Paused" overlay
  of the start project and any HUD text or pause text placed directly over the
  canvas.
- Check the game over screen in Spanish. The automatic Spanish word scan does
  not reach game over reliably because dying takes chance. The pause screen
  after a game over, if any, is not part of the request.
- Check other window sizes and zoom levels, and that the page does not scroll
  sideways at 200% zoom or a narrow 360 px window (not required by the
  request, worth a look).
- Only Chrome 159 headless was used. Check other browsers and touch controls by
  hand if they matter.

## English words flagged in Spanish mode

Whole words, case-insensitive:
paused, pause, resume, restart, settings, quit, play, score, best, back,
start, music, effects, effect, volume, screen, shake, sound, controls, game,
over, paper, boat, title, on, off, new, exit, continue, mute, again, the,
and, or, to, of, with, your, this, press, "resume game".

Words that are also Spanish (no, total, red), English words that match common
Spanish words (a, no), and single letters are not in the list. P, Esc, A, D
and the key hints stay the same in both languages.
