# Games: menus, screens and overlays

Read this with `SKILL.md` when the job is the menus, pause or settings screens, prompts, HUD or controller focus of a game, above all a browser game. A game with ordinary HTML menus inside a website needs only the parts on reading over a picture, settings and HUD density; skip the controller, pixel and canvas sections. The game's own art, fonts and existing screens win over anything here.

## What finished looks like

A game screen should look like part of the game, not like a web form on top of it.

- **Material.** Panels, buttons and icons use the game's own colors, shapes and objects. Take two or three things the player sees while playing and use them: the player's figure as the marker on the chosen item, an obstacle or a prize as an icon, the ground or the sky as the panel's color.
- **A title with weight.** 40 to 64px in the game's bright color, with room around it.
- **Large items.** Buttons at least 48px high and 260px wide, the main one filled with the bright color, the others in a deeper tone of the panel. The chosen one has a ring, a marker and a lighter fill.
- **Context that helps.** Under the title, one line with what matters now, such as score, time or place. At the bottom, one line with the keys or buttons that work here, drawn as small key caps.
- **Choice screens**, such as characters or items, use large tiles in a grid, each with its own small picture drawn from the game, its name, and its state. Tiles that are not available yet look different in shape and say why.
- **The scene stays.** The game's world is visible behind, still or slowly moving, so the screen never floats on a flat color.

Not when: the game has a style guide or finished menus; copy those.

## Reading over a moving picture
- Long text belongs on a solid backing plate, not directly on gameplay. Subtitles, tutorial lines and dialogs use `background: rgb(0 0 0 / .75)` with `padding: 8px 16px` and the corner radius the game already uses for panels. That plate still gives white text about 10:1 contrast over pure white, so it holds on the brightest frame.
- Short labels over the action (a counter, an item name, a prompt) can skip the plate when the scene behind them stays dark or calm. Otherwise they need a hard dark outline 1 or 2px thick on four or eight sides: `text-shadow` offsets with 0 blur, or the game's engine equivalent. A wide soft glow adds haze without raising contrast much and smears over motion.
- Shadows and outlines stop working when the layer behind changes from black to white inside one word: snow, explosions, a bright sky, a white flash. Anything longer than a few words, or anything a player must read while moving, gets a plate or a dimmed layer instead.
- Between gameplay and any menu, a dim layer of 55 to 75% black keeps the scene recognizable and drops the brightest frame enough for white text to stay above 4.5:1: 4.74:1 at 55% over pure white, 10.37:1 at 75%. Put the dim on an overlay element, never on the canvas through `opacity`, so the menu on top stays fully opaque.
- A blurred layer does not replace the plate for long text: blur a still frame once (see Speed), and still give subtitles and dialogs a solid or nearly solid plate of their own, because blurred bright areas continue to lower contrast behind thin glyphs.
- Size text for the smallest window the game supports and for the real viewing distance. At 1080p, 16px is the floor at desk distance; subtitles and anything read from a couch are 24px or more, and main menu entries 20px or more. Test the smallest window, the longest line and the farthest intended seat, not only the developer's monitor.
- When text sits on a still title image or slow footage rather than gameplay, a gradient scrim from the text side replaces the plate; on a dark even image, an outline alone is fine.

## The pause screen
- Put the items in the order players reach for them: a title ("Pausa"), Resume first, then at most five more: Reiniciar nivel, Ajustes, Controles, Salir al título, and Salir al escritorio on desktop builds. Save and Load appear only when the game has manual saves. Leave out credits, news and store links; those belong to the title screen.
- Show the player's current state quietly if it helps them decide: level name, score, time. It is one line of context, not a selectable item, and it does not compete with Resume.
- Freeze time and sound: game clock, physics, timers, enemy logic, particles, cutscenes and running tweens. Suspend the game's `AudioContext` or pause every music and loop source, and resume audio from the key press or button press that resumes play, since autoplay rules keep audio suspended until a user gesture. If menu blips share that context, route them through a second context that stays running, or lower only the music and loop gains.
- Keep the game visible: draw the frozen last frame under the dim and the menu. Do not cut to black, to a different background or to a live blur. A game already showing a results or title screen can use its own full-screen layout, because there is no play moment to keep.
- Resume is selected every time the pause screen opens, so Enter, Space or gamepad A (Cross) continues play at once. Resume is never disabled and never asks for confirmation.
- Escape and P open pause from play. Escape goes back one level from a sub-screen to the pause list, with selection on the row that opened the sub-screen, and resumes from the list. P toggles pause from play and resumes from any pause screen or sub-screen. Gamepad Start or Menu (`pad.buttons[9]` in the standard mapping) does what P does, and B (Circle) goes back one level like Escape. On touch devices, give the pause button a fixed corner inside the safe area instead of hiding it in a gesture.
- With pointer lock or fullscreen, the browser takes Escape to leave that mode, so the press may not reach the page's `keydown` handler. Also pause on `pointerlockchange` when `document.pointerLockElement` becomes `null` and on `fullscreenchange` when `document.fullscreenElement` does, and keep P as the key that always works.
- Confirm only what loses progress. Reiniciar nivel, Salir al título and Salir al escritorio ask first when play has moved past the last save or checkpoint; the question names what is lost ("Perderás el avance desde el último punto de guardado. ¿Salir al título de todos modos?"), selects Cancelar by default, leaves Reanudar one press away, and treats Escape or B as Cancelar. With no progress at risk, act at once. Online multiplayer does not pause; a quit warning there is its own case.
- Pause single-player games when the tab is hidden (`visibilitychange` to `hidden`) and when the window loses focus, unless the game is online or a pause cannot stop another player.

```html
<dialog id="pause" aria-labelledby="pause-title">
  <h2 id="pause-title">Pausa</h2>
  <button type="button" autofocus>Reanudar</button>
  <button type="button">Ajustes</button>
</dialog>
<script>
  const pause = document.querySelector('#pause');
  // Open with pause.showModal(): Reanudar gets focus and the page behind becomes inert.
  pause.addEventListener('cancel', (event) => { event.preventDefault(); resume(); }); // Esc resumes
</script>
```

## Focus with a controller and keyboard
- Keyboard, gamepad and mouse share one selected item, and its mark is always visible. The mark changes shape as well as color: a ring around the item plus a leading marker or a filled plate. A color change alone can disappear for colorblind players and on a washed-out projector.
- Style `:focus` for game menus, not only `:focus-visible`. After a mouse click selects one item, `focus()` called from script on the next item does not match `:focus-visible` in Chrome, so the ring vanishes exactly when a controller moves the selection.
- Hover is the same selection: moving the pointer over an item focuses it, and the one ring follows. Clicking activates the focused item. Never let hover paint a second highlight next to the controller's.
- Stop at the ends or wrap, and use the same rule in every list. Stopping suits long settings lists; wrapping suits a short pause menu and must send Up from the first item to the last, never into a side column. Left and Right change a value or move between columns, not both in the same row.
- A stick needs a dead zone of about 0.3 per axis before it moves selection, so a resting thumb or a worn stick does not scroll the menu. After the first move, wait 400ms, then repeat every 120ms. D-pad buttons (`buttons[12]` up, `[13]` down, `[14]` left, `[15]` right) act like arrow keys with no dead zone. Read every button by its edge, pressed now and not in the previous frame, so holding A confirms once and holding Start does not flicker pause.
- Selection returns to where it came from: closing Ajustes, Controles or a confirmation puts it back on the row that opened it. Reopening pause selects Resume again. Hiding a menu with `hidden` or removing it in script drops focus to `<body>`, so restore focus explicitly on close.
- Switching devices keeps the selection. A pointer move focuses the item under the pointer; then a stick or d-pad press continues from there. Keep the pointer visible while the mouse has moved recently, and hide it only during play or after the player asks. Scroll a focused row into view with `scrollIntoView({ block: 'nearest' })` instead of letting the mark leave the panel.
- Button hints match the device of the last real input: "A · Elegir  B · Volver  Start · Pausa" on a pad, "Enter · Elegir  Esc · Volver  P · Pausa" on a keyboard. A key press or pointer click switches to keyboard hints; a button press or a stick past its dead zone switches to pad hints. Never print "A o Enter" together. `pad.id` is free text, so match brand names loosely ("Xbox", "DualSense") and fall back to action words without letters when the pad is unknown rather than showing the wrong glyphs.
- Not when: a touch-only game with no keyboard or controller. Skip focus rings, stick handling and button hints there, keep touch controls at least 48px across, and keep them away from screen edges where system gestures start.

```css
.menu button { position: relative; }
.menu button:focus {
  outline: 3px solid #fff;
  outline-offset: 3px;
  box-shadow: 0 0 0 6px #111;
}
.menu button:focus::after {
  content: "▶" / ""; /* the empty text keeps the arrow out of the button's name */
  position: absolute;
  left: -1.4em;
  top: 0.15em;
}
```

- Each frame while a menu is open, read `navigator.getGamepads()` again and take the first pad that is present. Some browsers expose a pad only after its first button press, so also listen for `gamepadconnected`. The helpers below return the direction to move selection this frame, or an empty string.

```js
const DEAD = 0.3, FIRST = 400, NEXT = 120; let held = '', nextAt = 0;
const stickDir = (pad) => {
  const [x = 0, y = 0] = pad.axes;
  if (Math.max(Math.abs(x), Math.abs(y)) < DEAD) return '';
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
};
function repeat(dir, now) {
  if (!dir) { held = ''; return ''; }
  if (dir !== held) { held = dir; nextAt = now + FIRST; return dir; }
  if (now < nextAt) return '';
  nextAt = now + NEXT; return dir;
}
```

## Settings
- Group settings by what players came to change: sound, screen, language, controls, then Restore defaults. Keep each row to one line: name on the left, current value or control on the right.
- Sound: Master, Music and Effects from 0 to 100, with the value visible as a number, adjusted in steps of 5 with Left and Right or by slider. Play a test sound at the new level on every change so it is heard while the menu is open. Mute is 0 and remembers the previous level.
- Language: list each language in its own language ("Español", "English", "Português"), not a flag alone. Applying it retranslates the open screen at once, keeps selection on the same row, and saves. No restart.
- Screen: Screen shake (on/off or strength) and Reduced flashing (on/off). Reduced flashing removes full-screen flashes, color inversions and rapid flicker, and the game keeps any remaining flashes at three or fewer per second. Both start reduced when the `prefers-reduced-motion` media query matches, and the player can override. Larger text or a UI scale offers three steps such as 100%, 125% and 150%, scales HUD, subtitles and menus together, and is checked at 150% in the smallest window for wrapped or clipped text. The effect of a change is visible or audible at once, not after a restart.
- Controls: invert Y and stick sensitivity where relevant, and remapping when the game has more than a couple of actions. List actions by name with primary and secondary bindings; picking a row listens for the next key or button, Escape cancels listening without closing the menu, a clash names the action already using that input and offers to swap, and "Restablecer valores predeterminados" restores the default layout. Do not let Ctrl+W, Ctrl+T or Ctrl+N be chosen, because the browser keeps them. A one-button or fixed-control game leaves remapping out.
- Apply every change to the running game at once, while the menu is open, and save immediately: no Apply button and no unsaved-changes warning. Write to `localStorage` under a versioned key such as `game.settings.v1`, save a dragged slider on `change`, wrap reads and writes in `try`/`catch` because storage can be blocked, and fall back to defaults on malformed data. Restore defaults asks once, since it discards the player's setup. Load and apply settings before the first frame so the first sound is not at default volume and the first frame does not flash at full strength.
- Not when: a server-owned setting in an online game. Language and some controls may live on the account, but volume, shake, flashing and text size stay local and apply at once.

## Information during play
- Keep only what changes a decision: health, ammo, timer, objective, score or combo, and a minimap when navigation needs it. A permanent reminder of a control the player has used for an hour is clutter. A value that never changes a choice moves to the pause screen or goes away.
- Put each group at an edge or a corner and keep it in the same place in every level and mode. Leave the center and the area around the player, aim or cursor clear. Top-left for health and status, top-right for objective, bottom-right for weapon or resources, bottom-center for subtitles and prompts is one workable layout; the exact corners matter less than never moving them.
- Keep HUD content inside a safe area 5% in from each edge, which covers overscan on older TVs. In mobile browsers add `viewport-fit=cover` to the viewport meta and take `env(safe-area-inset-*)` into account so notches and home indicators do not cover it. The prompt bar and subtitles use the same inset as the rest.
- Numbers must not push their neighbors around. Use tabular figures (`font-variant-numeric: tabular-nums`), a minimum width wide enough for the largest value, and right alignment. Reserve room before it is needed, so "9" to "10" or "99" to "100" never shifts an icon or wraps a label. Pad times with zeros ("03:07") if the style allows. Hide the HUD in cutscenes, pause and menus, and keep HUD animation short so it does not pull the eye from play.
- Not when: strategy, management and simulation games, where the dense numbers are the decisions. There the information panel can be rich, as long as it groups values in labeled sections, keeps its place and covers as little of the map as it can.

```css
.hud {
  position: absolute; pointer-events: none;
  inset: max(5%, env(safe-area-inset-top)) max(5%, env(safe-area-inset-right))
         max(5%, env(safe-area-inset-bottom)) max(5%, env(safe-area-inset-left));
}
.hud__score { display: inline-block; font-variant-numeric: tabular-nums; min-width: 6ch; text-align: right; }
.hud__label { text-shadow: 1px 0 0 #000, -1px 0 0 #000, 0 1px 0 #000, 0 -1px 0 #000; }
```

## Style: menus from the game's world
- Menus borrow from the game's own world: its panel sprites or frame corners, type, palette, icons, sounds and vocabulary. A forest platformer can build its pause plate from the wood and leaf colors of its own tiles and the border of its own dialog boxes; it should not fall back to browser-default buttons and system sans. Do not introduce a second visual language for menus.
- One rich texture, gradient or illustration is welcome once on a menu: a painted map behind the title, a single vertical gradient behind pause, a textured header on results. Controls on top stay plain: solid or nearly solid plates with one clear edge and the same text size on every item. When the panel and each button both carry texture or glow, the labels lose contrast and the selected item gets hard to find. The rich layer sets the mood; the plain controls carry the choice.
- Pixel games scale in whole numbers. Draw the canvas at its internal size, such as 320 by 180, and show it at an integer multiple, 960 by 540 at 3x, with `image-rendering: pixelated`. Fractional scaling makes some pixels wider than others. When the window cannot hold the next whole multiple, letterbox with the game's own dark color instead of stretching to fit.
- Choose a pixel font that contains `¿ ¡ ñ Ñ á é í ó ú ü` and render `¿¡ÑñÁÉÍÓÚÜü!?.,;:` at every size the game uses. If a glyph shows as a box or switches to another font, pick a font that has it or draw the missing glyphs in the same style. Set pixel text at whole multiples of its native grid, such as 8, 16 and 24px for a font drawn on an 8px grid.
- Not when: a high-resolution 3D or vector game with crisp UI rendered by the engine. Whole-number pixel scaling and pixel fonts do not apply there; using the game's own materials and keeping controls plainer than the backdrop still does.

## Canvas or HTML
- Draw play in the canvas; build menus, pause, settings, dialogs and any text-heavy screen as HTML over it. HTML gives real text wrapping for long Spanish labels, native focus and keyboard order, screen readers, text fields with input methods, and no redraw cost while a menu sits open.
- Draw a menu in the canvas only when it lives inside the game world (a terminal, a shop board, something the player character can see), when the whole game shares one pixel grid and an immediate-mode UI, or when the same UI code ships on several platforms. Even then, keep an HTML layer for accessibility in browsers.
- When a menu is drawn on the canvas, give every drawn item a real `<button type="button">` in the DOM, with its label as text or `aria-label`. Make the buttons transparent and place them over the drawn items so pointer hits and screen readers both work, or keep them visually hidden and move focus from the controller code. A DOM `focus` listener redraws the highlight and ring on the canvas item, and Enter, Space and clicks run the same action as a pad press. For a drawn slider use a real `<input type="range">` or mirror `role="slider"`, `aria-valuenow`, `aria-valuemin` and `aria-valuemax`; for a toggle mirror `aria-checked`. Give the canvas a name if it carries content by itself, or hide it with `aria-hidden="true"` when the DOM already holds all the text. When the menu closes, hide the DOM layer and remove its buttons from the tab order so a keyboard player cannot tab into an invisible menu mid-game.
- With an HTML menu, decide who owns input: while a menu or modal dialog is open, the game loop ignores movement and action keys, and the menu handles them. A modal `<dialog>` opened with `showModal()` already makes the rest of the page inert. When a menu closes, hand focus and input back to the canvas or the pause button.

```html
<div class="stage">
  <canvas width="320" height="180"></canvas>
  <nav class="menu" aria-label="Pausa">
    <button type="button">Reanudar</button>
    <button type="button">Ajustes</button>
  </nav>
</div>
<style>
  .stage { position: relative; width: 960px; aspect-ratio: 16 / 9; }
  .stage canvas { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
  .menu { position: absolute; inset: 0; display: grid; place-content: center; gap: 8px; }
</style>
```

- The game loop keeps rendering while paused with a clamped step, so the frozen scene stays behind the menu and resuming never jumps game time forward.

```js
let last = 0, paused = false;
function frame(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 0; // no jump after a stall, pause or first frame
  last = now;
  if (!paused) update(dt);
  draw(); // redraw the frozen scene under the pause menu
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

## Speed
- A menu must not lower the frame rate. Large live effects are the usual cause: `backdrop-filter: blur()` over an animating canvas, `filter: blur()` on a large element, animated full-screen gradients, large box-shadows and `mix-blend-mode` over big areas. Each makes the browser redo a large region every frame on top of the game's own frame.
- The cheapest pause freezes both: stop updates, keep drawing the frozen frame or copy it once into a still image, and cover it with a plain dim layer and the menu. If the game keeps moving behind the menu (an attract mode under the title screen, an inventory over live play), use a dim and a solid panel instead of a live blur. If a blurred backdrop is really wanted, blur a downscaled copy of one still frame once when the menu opens.
- Move menus with `transform` and `opacity` only. Avoid animating `width`, `height`, `top`, `left`, `box-shadow` and `filter`. Keep transitions between 120 and 200ms. Under `prefers-reduced-motion: reduce`, make them instant or a short fade and keep selection where it was.
- Measure: record a few seconds with the pause or title menu open and compare with the same scene without it. If frame time grows when the menu appears, remove the expensive effect before shipping.

## Before you finish
1. Is the longest subtitle readable on the brightest frame behind it, from the intended viewing distance, with the plate, scrim or outline it needs?
2. Does pause stop the game clock, timers, music and loops, keep the frozen scene visible under a dim, and open with Resume selected?
3. Do Escape, P and gamepad Start each open and close pause as described, including going back one level from sub-screens, and does only an action that loses progress ask for confirmation with Cancelar selected?
4. Can every control be reached with keyboard and controller alone, with one visible focus mark that is not a color change only, and does selection return to the row that opened a sub-screen?
5. After clicking an item with the mouse and then moving with the keyboard or a controller, is there still exactly one visible focus mark?
6. Do the button hints at the bottom match the last device used, with no "or" between keyboard and pad names?
7. Does every setting take effect in the open menu and after a reload, including volume heard during the change, language without a restart, screen shake, reduced flashing and larger text at the smallest window?
8. Is the HUD limited to values that change a decision, inside the 5% safe area, with counters whose neighbors do not move from "9" to "10" or "99" to "100"?
9. In a pixel game, are canvas and text scales whole numbers, and does "¿¡ÑñÁÉÍÓÚÜü!?.,;:" render in the game's own pixel font at every text size?
10. With the pause or title menu open, is the frame time no worse than the same scene without it?
