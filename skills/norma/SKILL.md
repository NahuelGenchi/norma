---
name: norma
description: Interface design, UX and front-end craft for web apps, static HTML, visual reports, browser game screens, GTK4 and Libadwaita apps, and GNOME Shell extensions, in English and Spanish. Load before planning, building, restyling or reviewing any screen, widget, layout, CSS, typography, theme, component or interface text. Not for backend logic.
---

# Norma

## Start here
- Look at the project first: its screens, components, colors, tokens and written design rules. They win over this skill every time; when the two disagree, follow the project.
- Size the job. A one-line fix, such as a wrong label, a color value or a spacing tweak, gets a one-line change: no redesign and no extra process. A new screen, a new visible component or a restyle gets the full process below.
- Open only the reference that fits. There is one per kind of project; read only the one or two that match the job, not the rest.

| The job | Open |
| :--- | :--- |
| A website or a web app | [references/web.md](references/web.md) |
| A GTK or Libadwaita program, or a GNOME Shell extension | [references/gtk-gnome.md](references/gtk-gnome.md) |
| Menus, pause, settings or on-screen information in a game | [references/games.md](references/games.md) |
| A report, a table or a chart | [references/reports.md](references/reports.md) |

## Decide before you draw
For new screens and restyles, before writing markup or CSS, answer in five short lines:
- Audience and task: who uses this screen and what they came to finish.
- Surface and density: what kind of surface it is (tool, settings, report, shop, game HUD, showcase) and how much should fit on one screen.
- Mood in concrete words from the subject: "civic archive", "warm workshop bench", "cold flight deck". Clean, modern, sleek and minimal describe every template, so they do not count.
- Color source: the brand, a material, or the content itself (a map, a photo set, game art).
- Type: which families and sizes carry headings, body and numbers, and why they fit the subject.

Then test the plan: would the same five answers fit an unrelated product? If yes, change the part that is generic. If the owner gave a direction, follow it exactly.

## Rules

### One memorable element
- Give each screen one element that carries the idea, taken from the subject: the product itself, one strong image, one chart, one figure that matters, one field of color.
- Keep controls around it quiet: neutral color, regular size, no competing animation, no second hero.

Not when: the screen is a settings form or a dense tool where people work all day. There the task leads: the thing they act on most stands out by size and place, not by decoration.

### Richness matched to the place
- Tools, settings, admin panels and reports stay plain: no decorative gradients, glows, textures or background images.
- A game screen or a showcase page may carry one rich texture, gradient or image, chosen on purpose for the subject and used once.
- Rich means one deliberate surface, not a pattern repeated on every card.

Not when: the project's brand already uses rich surfaces on its utility screens; match how its existing screens do it instead of stripping them bare.

### The generic look comes as a bundle
- These defaults travel together: purple or indigo gradients, soft glows, three equal icon cards, a small capital label over every heading, glass blur, vague slogans, a cream background with a serif headline and a clay accent, near-black with one acid accent.
- Two or more together with no reason from the subject: rethink the design.
- Swapping one default for another is not a fix; it only changes which template shows.

Not when: the subject genuinely calls for the look and you can name the reason from the product in one sentence. One borrowed element that serves the content is fine; a bundle is not.

### Native desktop conventions
- In GTK4 and Libadwaita apps, build with the platform's widgets: header bars, toolbars, preference rows, view switchers, toasts, sidebars.
- Follow the GNOME Human Interface Guidelines for spacing, window controls and naming. Their steps of 6 and 12 replace the steps of 4 below. Header bar buttons are action verbs ("Add", "Open"); dialogs use the platform button order.
- In GNOME Shell extensions, use St widgets and the shell's theme classes so the popup matches the panel and the system theme.
- Never put a web page or custom-drawn window chrome inside a desktop window.

Not when: the project is a game, kiosk or deliberately drawn canvas where standard widgets would break the experience; even then keep keyboard shortcuts, focus and window controls working.

### Group with space first
- Group related controls with space before borders. Use spacing steps of 4 (4, 8, 12, 16, 24, 32, 48).
- Inside a group, 4 to 12px between related items; between groups, 24px or more (32 to 48px is common).
- Add a border or card only when space alone cannot show where a group ends. Never put a box inside a box or around every field.

Not when: the content is a data table, list row or overlay over media, where an edge, divider or rounded corner marks hit areas or separates content from the image; use one edge, not a frame around every cell.

### A clear type scale
- Pick a small scale and keep to it: for example 12, 14, 16, 20, 28 and 40px, or a ratio near 1.25.
- Use two weights in most screens (regular 400, semibold 600) and let size and color do the rest.
- Keep reading text near 60 to 75 characters per line and body text at 16px or more on the web.

Not when: a game screen, poster-like page or compact data table needs display or dense sizes of its own; keep the count small there too and add at most one extra family.

### Color with a job
- Give each color a role: one accent for the main action and the current selection, neutrals for surfaces and text, and red, amber or green only for error, warning and success.
- Never let color alone carry meaning; pair it with text, an icon, a shape or a pattern.
- If you cannot name a color's job on the screen, remove it.

Not when: color is the content, as in a game, map, team schedule or heat map; keep categories distinguishable in grayscale or by pattern too, and add labels or a legend.

### Plain words
- Buttons name the action: "Save changes", "Delete 3 files", "Create account". Not "Submit", not "Get started".
- Use one name per thing: if the navigation says "Workspace", the button does not say "Project".
- Cut hype such as "revolutionary", "seamlessly" or "unlock your potential". Do not invent numbers, customers, quotes or logos. Mark placeholder content visibly, such as "Sample report" or "Example Company".

Not when: the project has an established voice or the owner supplied the copy; use their words. Game dialogue can be stylized, but menus and settings stay plain.

### Decoration must carry information
- Every badge, dot, icon, sparkline or background shape shows something real: a count, a status, a trend from actual data, a live connection state.
- A "New" badge needs a real release behind it; a status dot maps to a named status. Tiny charts show real values.
- If a mark would say the same with the data removed, delete it.

Not when: a game, illustration or empty-state artwork is the content itself; imagery there can be purely expressive because it is what the person came for.

### Room for Spanish
- Spanish runs about 30% longer than English. Let labels, buttons and headings grow: no fixed widths or heights on labels or text containers, no truncation on labels, wrap instead.
- Use correct punctuation and accents: ¿Qué es esto?, ¡Listo!, Configuración, Año. Never ship unaccented Spanish.
- Format numbers, currency and dates for the language: 1.234,56 and 31/12/2026 in es-AR, not the English forms.
- Translate the whole screen, including validation messages, empty states, tooltips, accessible names and dialog buttons. No half-translated screens; keep one form of address (tú, vos or usted) across the whole product.

Not when: the interface ships only in a language other than Spanish, or the owner asked for English only; even then avoid fixed text widths and keep number and date formats right for that language.

## When you change an existing screen
- Before editing, list every link, button, form field, keyboard shortcut, event handler and accessible name (label, aria-label, alt text) on the screen; that list is your checklist.
- Do not remove a feature, link or state because the layout looks tidier without it; if something looks wrong, keep it working and mention it in your report.
- Change the source of a text, never a copy: edit the template, string table or translation file, not rendered text or a duplicated literal.
- After the change, confirm every item on the checklist still works, is reachable and kept its accessible name.

## Every screen is finished when
- Empty, loading, error and full states exist wherever they can happen: no blank box while data loads, no empty table without a word of explanation.
- The keyboard reaches every control in a logical order, and the focused element shows a visible focus mark (a 2px outline with at least 3:1 contrast against its background).
- Text contrast is at least 4.5:1 against its background. Large text (from about 24px regular or 19px bold), control edges, icons and focus marks are at least 3:1.
- Targets are big enough to hit: at least 44 by 44px on touch, 24 by 24px with space between neighbors on desktop.
- Reduced motion is respected: honor prefers-reduced-motion in CSS or the platform setting, and keep the meaning when motion is off.
- No overflow, clipped text or sideways scroll at the narrowest and widest sizes the product supports, tested with the longest real text.

## Look at it
- Run the app or open the page and look at the rendered result yourself: narrow and wide, light and dark when both exist, with the longest real text you can find (a long name, a long error, the Spanish string).
- Take one thing away: remove whatever does not help the person, such as the busiest decoration, an extra border or a repeated label, then look again.
- If you cannot run it, say so plainly in your report and do not claim it looks right.
- Never open windows on the person's live desktop for this without their agreement; use a headless browser, an off-screen render, or ask first.

## Hand-offs
- When you hand visual work to a sub-agent, tell it to load norma first.
- If the tool has a dedicated chart skill and the job includes charts, that skill leads on charts; Norma covers the layout, type, color and interface around them.
