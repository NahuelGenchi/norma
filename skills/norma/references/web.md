# Websites and web apps

Open this with `SKILL.md` when the job is a website or a web app. It starts with what a finished page and a finished working screen look like, then adds browser detail on layout, CSS, forms, tables, states, native controls, motion and two languages. The project's tokens, components, and brand come first.

## What finished looks like

### A page for visitors
A page that presents a project, a place, a service or an event reads as a stack of full-width bands, each with its own surface. A good default order, using only sections the content really has:

1. **Header and opening band**, on the main color or a strong tint of it. Name or logo mark and the language or menu controls on top. Below, two columns: on the left the title (44 to 64px), one line that says what it is, a short text, and the main button; on the right the large picture, about 40 to 50% of the width and at least 320px high.
2. **Key facts** on a light tint: cards with an icon each, or figures set large with small labels.
3. **How it works or what is offered**: numbered steps or cards on a different tint, each with a small drawing in the same style as the large picture.
4. **Details in two columns**: needs, hours or a list with check marks on one side, and on the other a panel filled with the main color that repeats the main action.
5. **An honest note**, such as "No reviews yet", in its own tinted panel with an icon.
6. **Questions** as cards or `<details>` rows in two columns.
7. **A footer band** in the darkest color of the page, with the name and the main link.

Give each band 64 to 96px of padding above and below on a desktop and 40 to 56px on a phone. No two neighboring bands share a background.

```css
.band { padding-block: clamp(2.5rem, 6vw, 6rem); }
.band--main { background: var(--main); color: var(--on-main); }
.band--tint { background: var(--tint-1); }
.band--second { background: var(--tint-2); }
.opening { display: grid; gap: 2.5rem; align-items: center; }
@media (min-width: 56rem) { .opening { grid-template-columns: 1.1fr 1fr; } }
.opening svg { width: 100%; height: auto; min-height: 20rem; }
.card { background: var(--surface); border-radius: var(--radius); padding: 1.5rem; }
```

### A working screen
A list of loans, tickets, repairs or rooms that people work with all day:

1. **A header band** in the main color with the name of the place, the screen's title, today's date, and a small drawing or mark from the trade.
2. **Counts as large tiles or tabs** that also filter: number at 28 to 36px, label, and the status color with its icon. The selected one is filled.
3. **One toolbar row**: search with an icon and its shortcut key shown, filters, sort.
4. **The list** as rows or cards, 56 to 88px high. The status is the first thing in each row: a filled label or block with an icon and a word. Then the name in bold with the person below it, then the date with how late or how soon it is, then the actions, with the likely next one filled and the others outlined.
5. Late rows carry a tint across the whole row, and finished ones step back. A row is never only gray text on white.

### Drawing the picture
You can draw it yourself in inline SVG, and it should look made, not sketched:

- Pick one object or small scene from the subject: a stack of folders with letters coming out, a bicycle on a repair stand, a wall of tools, a map of the block.
- Build it from filled shapes in four to six colors of the page: a large base shape, two or three objects that overlap it, and small details such as labels, stamps, handles or screws. Add one darker shade per object for depth.
- Use one style everywhere: same corner rounding, same line weight if there are lines, same light side. Icons in cards are small relatives of the large picture, 40 to 56px, on a tinted tile.
- Give it a `viewBox`, let it scale, use the page's custom properties for its colors so dark mode follows, and give it a short text alternative or hide it from screen readers if the text already says it.
- Look at it at full size. If you cannot tell what it is in one second, simplify the shapes and draw it bigger.

Not when: the project has real photos, screenshots or an illustrator's work. Use those, large.

## Page width and layout

- Use one shared page width everywhere: `--page: 74rem` (1184px) and `width: min(100% - 2rem, var(--page)); margin-inline: auto;` on a `.page` wrapper. Full-bleed bands keep their background across the viewport; their inner content uses the same wrapper. Do not give each section its own max-width.
- Cap running text at `max-inline-size: 68ch`, which lands near 45 to 80 characters a line in common text faces. On a 360px phone, 16px side margins and 16px text leave about 40 to 45 characters; that is expected, so do not shrink body text below 16px to chase the count.
- Build fluidly with `grid` and `repeat(auto-fill, minmax(min(16rem, 100%), 1fr))`, `flex-wrap: wrap` for chip and button groups, `clamp()` for display headings, and `min()` or `max()` instead of breakpoint jumps. Let content decide card columns; use media queries for page-level structure, print, and user preferences, and container queries for components.
- Use a container query when one component sits in both a narrow sidebar and a wide main column: set `container-type: inline-size` on its wrapper, then `@container (min-width: 40rem) { ... }` for its inner layout. Name containers with `container-name` when queries would otherwise match the wrong ancestor.
- Give the children of a grid or a flex row `min-width: 0`. Without it, a table or a long word inside pushes the whole page wider than the phone.
- At 360px: keep 16px side padding, one column, figure tiles two to a row, no element wider than its parent, and put wide tables and code blocks in their own scroll wrapper. Add `overflow-wrap: anywhere` to places that receive user text such as names, slugs, and file paths. Use `width: 100%`, not `100vw`, so the vertical scrollbar does not cause sideways scroll.
- On a phone, keep the large picture at a smaller size, below the title, and drop duplicate navigation and secondary metadata. Move primary navigation into a menu button or bottom bar, filters into a labeled disclosure or sheet, and secondary row actions into a menu. Keep the primary action and search visible. Move useful content below rather than hiding it.
- Not when: the product is an explicitly desktop-only console. Then set a minimum supported width, keep the layout usable above it, and show a short message below it instead of a broken grid.

```css
:root { --page: 74rem; --measure: 68ch; }
.page { width: min(100% - 2rem, var(--page)); margin-inline: auto; }
.prose { max-inline-size: var(--measure); }
.cards {
  display: grid; gap: 1rem;
  grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr));
}
.hero-title { font-size: clamp(2rem, 1.5rem + 2vw, 3.5rem); }
.panel { container-type: inline-size; }
.panel-grid { display: grid; gap: 1rem; }
@container (min-width: 40rem) { .panel-grid { grid-template-columns: 1fr 1fr; } }
```

## Type and color in CSS

- Name a small type scale as custom properties on `:root`, for example `--text-sm: 0.875rem; --text-base: 1rem; --text-lg: 1.25rem; --text-xl: 2rem; --text-title: clamp(2.5rem, 1.8rem + 3vw, 4rem)`. Components use the step names, never one-off sizes. Set line-height around 1.5 for body copy and 1.15 to 1.25 for headings.
- Define color roles once: `--bg`, `--surface`, `--main` and `--on-main`, `--second`, `--tint-1` and `--tint-2` for bands, `--text`, `--muted`, `--border`, `--danger`, and `--focus`. Light and dark mode change the values behind those same names, never the names.
- Set `color-scheme: light dark` on `:root` and use `light-dark(light, dark)` for values so native controls, scrollbars, and form fields follow the theme too. For a manual switch, add `:root[data-theme="light"] { color-scheme: light; }` and `:root[data-theme="dark"] { color-scheme: dark; }`; every `light-dark()` value and native control follows the chosen scheme.
- Start with a system stack such as `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; it loads instantly and matches the operating system. For one brand face, self-host WOFF2 with `@font-face`, `font-display: swap` (or `optional` for decorative faces), a matching fallback stack, and only the weights in use (usually 400 and 600). Subset Latin plus Spanish accents and preload only the face used above the fold.
- Check contrast on the final rendered colors in both themes, against the limits in `SKILL.md`: read the computed pair with the browser inspector or a contrast calculator, after compositing transparent colors over their real background. For text over an image, sample the lightest and darkest pixels behind the text and add a solid or gradient scrim if the ratio fails. Check placeholder text, muted metadata, disabled controls, links in visited and hover states, error text on its tinted background, and the focus ring.
- Not when: the brand ships a single theme. Set `color-scheme` to that one theme. A dark-only page needs `color-scheme: dark`, or its scrollbars and form fields stay light.

```css
:root {
  color-scheme: light dark;
  --bg: light-dark(#ffffff, #101114);
  --text: light-dark(#1a1c20, #eceef2);
  --accent: light-dark(#0b57d0, #9ec1ff);
  --text-sm: 0.875rem; --text-base: 1rem; --text-lg: 1.25rem; --text-xl: 2rem;
}
body { margin: 0; background: var(--bg); color: var(--text); font-size: var(--text-base); line-height: 1.5; }
```

The sample pairs measure 17.1:1 and 6.4:1 in light mode, and 16.3:1 and 10.4:1 in dark mode. Recheck them if you change a value.

## Forms

- Every field gets a visible `<label for="...">`; a placeholder is an example, not a label. Put hints and errors below the field and connect them with `aria-describedby`. Mark required fields in the label text, not with a lone asterisk. Put radio groups and related checkboxes in `<fieldset>` with a `<legend>`.
- Choose the right `type` and `autocomplete`: `email` with `autocomplete="email"`, `tel` with `autocomplete="tel"`, `name`, `given-name`, `family-name`, `street-address`, `postal-code`, `organization`, `cc-number`, `cc-exp`, `cc-csc`, `current-password`, `new-password`, `one-time-code`. Use `type="tel"` for phone numbers and `type="text"` with `inputmode="numeric"` for postal and card numbers, so leading zeros and pasted spaces survive; use `inputmode="decimal"` for money. Do not use `type="number"` for identifiers, phone numbers, or card numbers.
- Show an error after the person leaves a field with an invalid value, or on submit, never while they are still typing a partial value. On submit, put a summary at the top linking to each invalid field or move focus to the first one. Put the message beside that field, set `aria-invalid="true"`, keep the message in text and not only in red, and say how to fix it.
- Keep everything the person typed after a failed submit, on the client and after a server round trip (echo the value back, escaped). Never reset the form on error. Clear a field only after success, and preserve unrelated fields and filters.
- Prefer an enabled submit button that validates on click. If an action must look disabled, use `aria-disabled="true"`, keep the button focusable, and show a visible sentence or click feedback explaining what is missing, or keep native `disabled` only when the action is truly unavailable; a disabled button is skipped by keyboard and gives no feedback. While submitting, set `aria-busy="true"` and change the label to "Guardando..." to block double submits.
- Not when: search-as-you-type should run on input, debounced, and cancel older requests. Do not announce "no results" until typing pauses, and keep the last result visible until the next one arrives.

```html
<label for="email">Correo electrónico</label>
<input id="email" name="email" type="email" autocomplete="email"
       required aria-describedby="email-hint email-error">
<p id="email-hint">Lo usamos para avisarte cuando respondan tu pedido.</p>
<p id="email-error" role="alert">El correo está incompleto. Ejemplo: nombre@example.com.</p>
```

Render the error paragraph only when the field is invalid and has been left. At the same time set `aria-invalid="true"` on the input and include `email-error` in `aria-describedby`.

## Tables and long lists

- Use a real `<table>` with a `<caption>`, `<th scope="col">` for column headers, and `<th scope="row">` for row names. Right-align numeric columns with `text-align: end` and set `font-variant-numeric: tabular-nums` so digits line up vertically. Put units in the header, not in every cell. Text columns stay left-aligned.
- At 360px, either wrap the table in `overflow-x: auto` with a focusable, labeled region (`tabindex="0" role="region" aria-label="Tabla de pedidos"`) and optionally a sticky first column, or turn each row into a stacked block with labels from `data-label` and `::before`. Never drop columns that hold data people need. The page itself must not scroll sideways.
- For a whole-row link, put the `<a href>` on the row title and stretch its `::after` over the row with `tr { position: relative }` and `inset: 0`. Give buttons, checkboxes, and menus in that row `position: relative; z-index: 1` so they stay clickable above the link. Never nest controls inside the link, and keep the link on the title so it can be opened in a new tab or copied.
- Long names must wrap: allow `overflow-wrap: anywhere` and give the name column a `min-width` of about 12rem. Do not put `white-space: nowrap` on names. Truncate only secondary text, with an ellipsis plus the full value in a `title` or expandable row. Use one consistent placeholder for empty cells, such as "Sin datos".
- Lists use `<ul>` or `<ol>` for unordered or ordered items, and `<dl>` for term and definition pairs. Row actions are real buttons or links with accessible names, not click handlers on the row. Virtualize only when a list has thousands of rows; below that, plain markup is faster to scan and easier to keep accessible.
- Not when: the data is a small comparison of two or three values. A simple definition list or figures with labels reads better than a table.

```css
.table-wrap { overflow-x: auto; }
th.num, td.num { text-align: end; font-variant-numeric: tabular-nums; }
tr.row { position: relative; }
tr.row a.row-link::after { content: ""; position: absolute; inset: 0; }
tr.row button, tr.row input, tr.row select { position: relative; z-index: 1; }
```

## Loading, empty and error states

- Reserve space before data arrives: skeleton rows with the same height and columns as real rows, or a container `min-height` based on typical content, so nothing jumps when data lands. Keep the header, navigation, and filters in place; replace only the region that is loading.
- Set `aria-busy="true"` on the loading region and give the spinner visible text such as "Cargando pedidos...". Delay a spinner by about 200ms so fast responses do not flash, but show the reserved space immediately. Do not replace the whole page with a centered spinner unless nothing else exists.
- Empty states say what would be here and what to do next. Separate first-use empty ("Todavía no hay pedidos. Cuando llegue uno, aparece acá.") from no matches ("Ningún pedido coincide con estos filtros." with a "Borrar filtros" button). Keep the active filters visible so people can see why the list is empty.
- Error states appear in the same region as the failed content, say what failed in plain words, and offer a retry button. Keep filters, sort order, selected tab, and typed form values. Use `role="alert"` for an error that appears after an action; do not make people hunt for it.
- Put tabs, filters, sort order, and page number in the address, for example `?estado=abierto&pagina=2&orden=fecha` or `#facturacion`. Read them on load and apply them. Update with `history.pushState` when a filter or tab changes and `replaceState` for debounced keystrokes, and listen for `popstate` to restore state on Back and Forward. Refreshing or sharing the address must bring back the same view.
- Tabs and filters work as links or a GET form first (`<a href="?vista=..." aria-current="page">`), then JavaScript enhances them. Do not sync transient interface details such as an open menu or scroll position.
- Not when: the view is a live dashboard where polling refreshes in place. Keep the old numbers visible during refresh, show a small status line, and do not swap the region back to a skeleton on every poll.

## Native elements and focus

- Use `<button type="button">` for actions and `<a href>` for navigation. Buttons activate with Enter and Space; links support open in new tab, copy address, and status preview. Never attach click handlers to `<div>` or `<span>` when a native element fits. Use `type="submit"` for the button that submits a form.
- Use `<dialog>` with `showModal()` for modal dialogs. It handles the backdrop, Escape, and focus containment natively. Close it with `<form method="dialog">` or `dialog.close()`. Focus the first useful control on open, or the heading with `tabindex="-1"` for long content. Closing returns focus to the opener; when you remove or replace the dialog yourself, call `opener.focus()` explicitly.
- Use `<details><summary>` for disclosures, FAQ items, and optional filters. It opens with keyboard and mouse with no script; keep the content readable if JavaScript fails. Style `summary` with `cursor: pointer` and a visible marker.
- Style focus with `:focus-visible`, not `:focus` alone, so a mouse click on a button does not leave a ring while Tab does. Keep a 2px outline with 2px offset in both themes; never remove the outline without a replacement of equal contrast. Put a "Saltar al contenido" link first in the tab order, visible when focused, pointing to `<main id="main" tabindex="-1">`.
- Not when: canvas or game screens draw their own controls. Give the canvas a label and keyboard instructions, keep Escape and Tab working, and provide a keyboard path for every action that a pointer can do.

## Motion

- Animate `transform` and `opacity` for movement, fades, and pressed states; those run on the compositor without layout work. Color and background-color are fine for small state changes. Avoid animating `width`, `height`, `top`, `left`, `margin`, `font-size`, or `box-shadow` because each triggers layout or paints a large area every frame.
- Keep durations short: 100 to 200ms for hover, press, tooltip, and toast; 200 to 300ms for drawers, dialogs, and page-level transitions. Use ease-out for entering, ease-in for leaving, and linear only for indefinite progress bars. One thing moves at a time. Do not delay reading with staged page-load animations or autoplay carousels; if a carousel must exist, add a pause control.
- Opt into motion with `@media (prefers-reduced-motion: no-preference)` around transitions and animations, and make the reduced state complete: a drawer appears instantly, a spinner keeps a text label, smooth scrolling becomes instant, parallax and zoom stop. The state change must still be clear with motion off.
- Not when: a game or expressive showcase uses motion as part of the experience. Keep controls, focus, and reading content still, and still honor reduced motion for decorative loops, parallax, and large movement.

```css
@media (prefers-reduced-motion: no-preference) {
  .toast { transition: transform 150ms ease-out, opacity 150ms ease-out; }
}
.toast.is-leaving { transform: translateY(0.5rem); opacity: 0; }
```

## Two languages

- Set `<html lang="es-AR">` (or `es` if the region is not specific). When the language switches, update `document.documentElement.lang` to match. Mark inline words in another language with `lang="en"` so screen readers pronounce them and hyphenation uses the right rules.
- Give each language a shareable address, such as `?lang=en` or an `/en/` path. On load, read the address first, then the stored choice (localStorage), then the browser language. Switching navigates to or updates the address with `pushState`, saves the choice, and changes `lang`; refresh, Back, and shared links keep the language. Label the switch in each language's own words ("English", "Español") and mark the current one with `aria-current="true"`. Do not auto-redirect a shared link based on the browser language; suggest the other language instead.
- Format numbers, currency, dates, relative times, lists, and plurals with `Intl.NumberFormat`, `Intl.DateTimeFormat`, `Intl.RelativeTimeFormat`, `Intl.ListFormat`, and `Intl.PluralRules`, created with the current locale. Pass a timeZone when the date belongs to a place. Never hand-build `dd/mm/yyyy` or concatenate currency symbols. Reuse formatter objects instead of creating one per row.
- Spanish runs about 30% longer than English. Test every button, tab, nav item, table header, toast, and error message with real Spanish strings ("Configuración", "Autenticación", "Restablecer contraseña"). Use `min-height` instead of `height`, let labels wrap, never truncate button or field labels, and let navigation collapse earlier when Spanish is active. Check the result at 360px in both languages.
- Not when: the product ships in one language only. Still mark its `lang` correctly, format numbers and dates for that locale, and leave room for translation.
- Not when: a brand name or product term is fixed. Keep it unchanged and mark its language if it differs from the page.

```js
const locale = document.documentElement.lang;
const price = new Intl.NumberFormat(locale, { style: "currency", currency: "ARS" });
price.format(1234.56); // "$ 1.234,56" in es-AR
const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "America/Argentina/Buenos_Aires" });
date.format(new Date("2026-12-31T12:00:00Z")); // "31 de diciembre de 2026"
```

## Landing and project pages

- Say what the thing is in the first line, in plain nouns: "Facturación y cobros para talleres mecánicos", not "La plataforma definitiva". A product name alone is not enough; follow it with one sentence about who it is for and what it does, and the main action.
- Show the real product when there is one: a screenshot, a short recording or a live demo with example data marked "Datos de ejemplo". When there is no picture of it, draw what it works with, as described at the top of this file. Never leave the opening as text alone.
- Do not invent proof: no made-up customer logos, testimonials, star ratings, user counts, awards or "trusted by" rows. Use real figures with a date and source, or say plainly that there are none yet.
- Order the sections by what a visitor needs to decide: what it is, see it, cost or needs, how to start. Repeat the main action once near the end.
- Not when: a campaign or a story page needs its own order. Keep the first line plain and the picture early.

## Before you finish

Answer yes or no for each by looking at the rendered page, not at the code alone:

1. Is there no sideways scroll at 360px and at the widest supported width, with the longest real text in both languages?
2. Does one shared wrapper set the page width, and is running text capped near 68ch (45 to 80 characters) wherever the screen allows?
3. Do light and dark mode use the same variable names, set `color-scheme`, and pass contrast on the final colors, including text over images?
4. Does every form field have a visible label and the right `type` and `autocomplete`, and does an invalid submit keep what was typed and show a text error tied to the field?
5. Do number columns align with `tabular-nums`, stay readable at 360px, and keep row buttons clickable under a stretched row link?
6. Do loading, empty, and error states hold their space and explain what happened, and does refreshing keep the active tab and filters from the address?
7. Can every action be reached and used by keyboard with native elements, a visible `:focus-visible` ring, and a dialog that closes on Escape and returns focus to its opener?
8. Do animations use `transform` or `opacity` in 300ms or less and disappear under reduced motion while the state change stays clear?
9. Does the language switch survive refresh, Back, and shared links, set `lang`, and format numbers and dates with `Intl`?
10. Does a visitor page say what it is in the first line, show a large picture from the subject, and contain no invented proof?
11. In a thumbnail of the whole page, can you see the picture, at least three different surfaces, and cards or rows with icons, numbers or status colors?
