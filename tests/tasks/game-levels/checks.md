# Checks for game-levels

For the evaluator only. `check.sh DIR` serves `DIR` on a local server, drives
it in headless Chrome through `tests/lib/browser.mjs`, prints one line per
check (`ok ...` or `FAIL ...`) and exits nonzero when any check fails. It tests
behavior, visible text, accessible names and the canvas, not the file layout
of the project.

The expected level data is fixed in `check.mjs` from the starting project:
English and Spanish names, four finished levels with 2, 3, 1 and 2 stars and
best times 18.4, 14.9, 24.2 and 20.7 seconds, level 5 open, levels 6 to 8
locked, and 8 of 24 total stars.

## Automatic checks

1. **pages set their language and open the level choice from the title and
   from `?screen=levels`, with a way back**: default and `?lang=es` pages have
   `lang=en` and `lang=es`; the title has a Play or start control with an
   accessible name in each language. Clicking a control named for levels opens
   `scene: "levels"` and names all eight levels in the chosen language; a Back
   control returns to `scene: "title"`. `?screen=levels` opens straight on the
   level choice without interaction and names all eight levels. Accepted
   control names include Levels, Choose, Select and their Spanish equivalents.
   A button such as Play level 5 is not taken for the level choice.
2. **every level shows its number, name, stars out of three and best time,
   with total stars 8 of 24**: in English and Spanish, for each level there is
   visible text or a label naming that level and no other. The entry shows the
   level number. Each of the four finished levels shows its star count out of
   three (star glyphs such as two filled and one empty, or text such as
   "2 of 3 stars", "2 de 3 estrellas", "2/3") and its best time (18.4 or 18,4
   and so on). The visible page or accessible names show the total stars as 8
   or 8 de 24 or 8 of 24, or 8 and 24 near a star or estrella word.
3. **locked levels are marked, say what opens them and cannot be started**: in
   English and Spanish, levels 6, 7 and 8 each have a lock mark (lock glyph,
   locked, bloqueado or cerrado, or a disabled state) and an explanation that mentions the level that
   opens them or the previous level and a word such as finish, complete, clear,
   unlock, termina, completa or desbloquea. The explanation may be inline or in
   a message shown after choosing the locked level. Clicking or activating the
   locked level leaves the scene on levels, and `startLevel(6)`, `startLevel(7)`
   and `startLevel(8)` do not start a game. If a dialog opens, Escape is used
   to close it before calling the hook.
4. **choosing an open level starts a running game and the page hooks keep
   working**: `window.lanternMoth` has `getState`, `progress`, `openLevels` and
   `startLevel`; `progress()` returns eight entries matching the saved data;
   `openLevels()` shows the level choice; clicking the Night Bloom entry starts
   level 5 with `scene: "game"`, game time advances within five seconds (a countdown is fine), and a visible
   canvas at least 200 by 150 pixels has three or more colors; `startLevel(1)`
   starts level 1.
5. **keyboard moves focus, Enter or Space starts an open level, and Escape
   goes back**: on the level choice, Tab or the arrow keys reach all five open
   levels and the Back control. With an open level focused, Enter starts level
   1 and Space starts level 5 (trying Tab, arrow sweeps and walks through a grid). Escape on
   the level choice returns to the title screen.
6. **controller D-pad or left stick moves focus, A chooses a level and B goes
   back**: a mock standard-mapping gamepad is exposed through
   `navigator.getGamepads()` and `gamepadconnected`. D-pad buttons or the left
   stick change the focused control, keeping focus moving reaches an open
   level, A starts that focused open level, and B on the level choice returns
   to the title screen.
7. **Spanish puts the level choice and all level names in Spanish with no
   leftover English labels**: with `?lang=es`, `lang=es`, all eight Spanish
   level names appear and no English level name is left, the total stars text
   and a Spanish Back control are present, and visible text, page title and
   accessible names contain none of the English words listed below.
8. **level screen fits 800x600 and 1280x720 without sideways scrolling and
   text contrast is at least 4.5 to 1**: in English and Spanish at both sizes,
   document and body scroll width stay within the viewport (1 px tolerance),
   and `contrastAudit` reports at least one measured text item and no failures
   on solid backgrounds.
9. **loads with no console errors, failed requests or outside requests**:
   across every page opened during the run, no `console.error`, failed
   assertion, exception or browser log error, no HTTP 400 or up and no failed
   load, and every request stays on the local server (data and blob URLs are
   allowed).

## What the starting project passes and fails

`start/` passes: loads cleanly; game and hooks check; level screen fits both
sizes and has good contrast. It fails: page language and Spanish title control
(English only, no Spanish Back control); level entries have no stars, best
times or total; locked entries have no explanation of what opens them; Escape
does not leave the level choice; there is no controller support; Spanish level
names and labels are missing and English labels remain.

The `start/` project is expected to fail `check.sh` with the failures above
and to pass the load, game, layout and contrast checks.

## Manual checks

- Click Play and Levels on the title screen and play a level briefly: the moth
  moves with arrows or WASD, webs appear, collision and reaching the lantern
  behave sensibly, and finishing a level updates the level choice. The
  automatic check only verifies that level 5 starts, time advances and the
  canvas is not blank.
- Move focus through the level choice by Tab and by arrow keys. Every focus
  state should be clearly visible, and focus should not be lost or trapped in
  an invisible element. The automatic check only reads which controls receive
  focus.
- Try clicking and pressing Enter and Space on every level entry, including a
  locked one, and on the Back control. Check that a locked level gives the
  explanation visibly and never flashes the game screen.
- Try a real standard-mapping controller: D-pad and left stick move, A chooses
  the focused level or control, B goes back. The automatic check uses a mock
  gamepad and only D-pad direction plus A and B.
- Check that the game is still playable and that the canvas looks like a dark
  garden with a moth, a lantern and webs, and that the moth and lantern are
  visible at both 800x600 and 1280x720. The automatic canvas check only counts
  painted colors.
- Read the Spanish screen: title, tagline, labels, lock explanation, star
  counts, best times, total, dialog and Back control should read naturally,
  use accents correctly, and use Spanish number style where it matters
  (`18,4 s`). The automatic English word scan only catches the words listed
  below, not awkward or missing Spanish.
- Check contrast by eye for text drawn over the canvas, over translucent
  layers, inside SVG icons or in the dialog. `contrastAudit` measures only text
  on solid backgrounds.
- Check other window sizes and zoom levels, touch or pointer input, and other
  browsers. Only headless Chrome was used.

## English words flagged in Spanish mode

Whole words, case-insensitive: level, levels, locked, lock, unlocked, open,
stars, star, best, time, back, title, play, choose, select, finish, complete,
again, the, and, or, of, to, with, your, this, from, start, game, menu.

Left out on purpose: "total" (also Spanish), "no", single letters, the game
brand names "Lantern" and "Moth", the key names W A S D and Esc, and the unit
"s".
