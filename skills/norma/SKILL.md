---
name: norma
description: Interface design, UX and front-end craft for web apps, static HTML, visual reports, browser game screens, GTK4 and Libadwaita apps, and GNOME Shell extensions, in English and Spanish. Load before planning, building, restyling or reviewing any screen, widget, layout, CSS, typography, theme, component or interface text. Not for backend logic.
---

# Norma

The goal is a screen that looks finished: full, colorful where the subject allows it, easy to scan, and clearly made for this one product. A bare page of text and thin lines is a failure, even when nothing in it is wrong.

## Start here
- Look at the project first: its screens, components, colors, tokens and written design rules. They win over this skill every time; when the two disagree, follow the project.
- Size the job. A one-line fix, such as a wrong label, a color value or a spacing tweak, gets a one-line change: no redesign and no extra process. A new screen, a new visible component or a restyle gets the full process below.
- Open only the reference that fits, and read its first section, "What finished looks like", before you write any code. Read only the one or two that match the job.

| The job | Open |
| :--- | :--- |
| A website or a web app | [references/web.md](references/web.md) |
| A GTK or Libadwaita program, or a GNOME Shell extension | [references/gtk-gnome.md](references/gtk-gnome.md) |
| Menus, pause, settings or on-screen information in a game | [references/games.md](references/games.md) |
| A report, a table or a chart | [references/reports.md](references/reports.md) |

## Decide before you draw
For new screens and restyles, answer in six short lines before writing markup or CSS:
- Task: who uses this screen, what they came to do, and what they look at first.
- World: five real things from the subject, such as objects, tools, materials, places or papers. A letter sorter has envelopes, stamps, folders and a letter opener. These give you the pictures, icons and colors.
- Picture: the one large visual, made from that world or from the real data, and where it goes.
- Color: one strong main color with a reason from that world, one second color that contrasts with it, and two or three surface tints made from them. Write down two possible main colors from different families, such as a brick red and a sky blue, and take the one that says more about this subject. Deep green or teal with amber is what comes out when nobody chooses, so use it only when the subject points there.
- Shapes: how repeated things look here, such as ticket cards, tool rows or figure tiles, each with its own icon, number or status.
- Type: the family and sizes for the title, headings, text and numbers.

If the owner gave a direction, follow it exactly.

## Rules

### Fill the screen with the subject
- Give every visitor page and every main screen one large picture from the subject: a drawing in SVG or CSS, the product itself, a chart of the real data, or the game's own art. On a wide screen it takes about 40% of the first view, not a corner.
- Draw it with solid shapes in the page's colors, with three or more layers and some overlap. A few thin outlines or one small icon do not count as a picture.
- Look at each section and ask what is there besides text. Add what the content already offers: an icon per item, a number, a small drawing, a progress mark, a tinted panel.

Not when: the job is a dialog, a settings page or a small popup. There the platform's rows, icons and one clear main button are enough.

### Use color as surface
- The main color covers real areas, such as a page header, a band, a panel or the selected card, and not only a button.
- Change the background between neighboring sections, using the tints you chose, so the page has a rhythm when you zoom out. Two sections in a row on the same plain background is the limit.
- Do the same in dark mode with deep tints of the same colors, not one flat gray.
- Small text in a bright color needs a darker shade of it: amber, gold, orange and light green are not readable as text on white.
- Give status its own colors, always with a word or an icon beside them: late, due soon, done, missing. Use a filled mark or a tinted row, so it is seen from a distance.

Not when: the platform sets the surfaces, as in GTK, GNOME Shell and an existing design system. Use its accent and its cards there.

### Things of the same kind share a shape
- When there are three or more alike, such as facts, steps, offers or key figures, put each in a card, tile or full row of the same build: icon or number, short title, text.
- Cards sit on a surface of a different tint, with 16 to 24px of padding, one corner radius for the whole project and equal heights in a row. Fill the row: five items make three and two wide ones, not three and a hole.
- Plain lists with thin lines between them are for long data, not for the main content of a page.

Not when: the items are long running text or rows of a data table.

### Use the width
- On a wide screen, put things side by side: text with a picture, a chart with its explanation, a table with its notes. Text lines stay under about 75 characters, and the rest of the row holds something else.
- Main columns are 1100 to 1240px wide on the web. A dialog is 480 to 560px wide, so its title, buttons and fields have room.
- Never squeeze a title between two buttons, or leave half a row empty by accident.

Not when: the screen is a phone. There, one column at full width, with the picture kept but smaller, short figures two to a row, and wide tables scrolling inside their own box.

### Show what helps right now
- Add small useful facts the person would ask for, from data that already exists: the count on each filter, the score and time on a pause screen, "2 days late" beside a date, the keys that work here, how far along something is.
- Mark the chosen or focused item with more than color: a marker, a filled background and an outline.

Not when: the fact would be invented. Never make up numbers, reviews, customers, quotes or logos. Mark sample content as a sample.

### Specific, not generic
- Avoid the look that fits any product: purple or indigo gradients, glass blur, glowing badges, emoji used as icons, vague slogans, abstract blobs.
- Fix it by making the part specific, not by deleting it. Swap a generic icon for one from the subject's world, and a slogan for what the product does. An empty space is not a better design than a common one.

Not when: the owner or the brand asks for one of these.

### Clear type
- Make the levels easy to tell apart: on a web page a title of 44 to 64px, section headings of 28 to 36px, card titles of 18 to 20px, text of 16 to 18px. Use heavy weight for titles and figures and regular for text.
- Show a key figure large, 32px or more, with its label small beside or below it.
- Use one or two families. A serif or a rounded face for titles is a good way to give character when it fits the subject.

Not when: the platform or the game already sets its type; use its title and heading styles.

### Space that groups
- Use steps of 4 (4, 8, 12, 16, 24, 32, 48, 64, 96). Related items sit 8 to 16px apart, groups 24 to 48px, and page sections have 64 to 96px of padding inside their band.
- Space separates things; it does not replace them. If a gap looks like something is missing, fill it or close it.

Not when: a tool is used all day on one screen. Keep rows about 56 to 72px high and gaps small, so more fits.

### Native desktop conventions
- In GTK4 and Libadwaita apps, build with the platform's widgets: header bars, preference rows, view switchers, toasts, sidebars. Follow the GNOME Human Interface Guidelines, with steps of 6 and 12.
- In GNOME Shell extensions, use St widgets and the shell's theme classes so the popup matches the panel and the system theme.
- Never put a web page or custom-drawn window chrome inside a desktop window.

Not when: the project is a game, a kiosk or a deliberately drawn canvas; keep keyboard shortcuts, focus and window controls working even then.

### Plain words
- Buttons name the action: "Save changes", "Delete 3 files", "Create account". Not "Submit", not "Get started".
- Use one name per thing across the whole product, and no hype such as "seamlessly" or "unlock your potential".

Not when: the project has its own voice or the owner supplied the copy; use their words as written.

### Room for Spanish
- Spanish runs about 30% longer than English. Let labels, buttons and headings grow and wrap: no fixed widths or heights on text, no cut labels.
- Use correct punctuation and accents: ¿Qué es esto?, ¡Listo!, Configuración, Año. Format numbers and dates for the language: 1.234,56 and 31/12/2026 in es-AR.
- Translate the whole screen, with its errors, empty states, tooltips and accessible names, in one form of address.

Not when: the owner asked for one language only; even then avoid fixed text widths.

## When you change an existing screen
- Before editing, list every link, button, field, keyboard shortcut, event handler and accessible name on the screen; that list is your checklist.
- Do not remove a feature, link or state because the layout looks tidier without it.
- Change the source of a text, never a copy: edit the template, string table or translation file.
- After the change, confirm every item on the checklist still works, is reachable and kept its accessible name.

## Every screen is finished when
- Empty, loading, error and full states exist wherever they can happen, each with an icon or a drawing, a sentence and the next step.
- The keyboard reaches every control in a logical order, and the focused one shows a visible mark (a 2px outline with at least 3:1 contrast).
- Text contrast is at least 4.5:1, and 3:1 for large text, control edges and icons. Check it on every tint and in dark mode too.
- Targets are at least 44 by 44px on touch and 24 by 24px on desktop.
- Reduced motion is respected, and nothing overflows, clips or scrolls sideways at the narrowest and widest sizes, with the longest real text.

## Look at it
- Open the result and take pictures of the whole screen: wide and narrow, light and dark, with the longest real text and the Spanish. Use a headless browser or an off-screen render; never open windows on the person's live desktop without their agreement.
- Shrink the wide picture to a thumbnail and look again. You should see a clear first thing, a picture, blocks of color and a rhythm. If you see mostly text on one background, it is not finished.
- Find the emptiest and plainest part and improve it with something from the subject. Then find the most crowded part and give it room. Take the pictures again.
- If you cannot run it, say so plainly and do not claim it looks right.

## Hand-offs
- When you hand visual work to a sub-agent, tell it to load norma first.
- If the tool has a dedicated chart skill and the job includes charts, that skill leads on how a chart is built; Norma covers the layout, type, color and interface around it.
