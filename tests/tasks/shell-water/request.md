# Popup menu for Water Break

Water Break is a GNOME Shell 50 extension that tracks glasses of water in the top bar. The tracker in `water.js` already works (glasses today, daily goal, drink, undo, last glass time, reminders) and the top bar shows the count like "3/8", but the popup menu is empty. Please build the popup menu.

## What the popup needs

- Today's glasses against the goal, easy to read at a glance, for example "3 of 8 glasses" ("3 de 8 vasos"), and a visible mark of progress toward the goal (dots, a bar or similar) that updates.
- A main button "Drink a glass" that adds one glass and updates the count, the progress mark and the last glass time.
- An "Undo" button that takes the last glass back. At zero it cannot be used (disabled or hidden).
- The time of the last glass, for example "Last glass: 10:40" ("Último vaso: 10:40"). With no glasses yet it says "No glasses yet" ("Aún no hay vasos").
- A choice of goal of 6, 8 or 10 glasses, shown as three options directly in the popup, not in a submenu. The chosen goal is clearly marked; choosing one changes the count against the goal. The starting goal is 8.
- A "Reminders" switch, on by default, that turns reminders on and off through `water.js`.
- A clear message "Goal reached!" ("¡Meta alcanzada!") once the glasses reach the goal, not before.
- When the popup first opens it shows 3 of 8 glasses and the last glass at 10:40, from the starting state in `water.js`, and the top bar shows "3/8". The top bar keeps showing the current count against the goal, like "4/8" or "3/6", and updates after drinking, undoing or changing the goal.

## Languages

All text must be in English and Spanish, chosen when the extension starts from `LANG`: anything starting with `es` is Spanish, everything else is English. Use a simple table in the code, and use these labels:

| English | Spanish |
| :--- | :--- |
| 3 of 8 glasses (the numbers change) | 3 de 8 vasos (los números cambian) |
| Drink a glass | Beber un vaso |
| Undo | Deshacer |
| Last glass: 10:40 (the time changes) | Último vaso: 10:40 (la hora cambia) |
| No glasses yet | Aún no hay vasos |
| 6 glasses | 6 vasos |
| 8 glasses | 8 vasos |
| 10 glasses | 10 vasos |
| Reminders | Recordatorios |
| Goal reached! | ¡Meta alcanzada! |

## Constraints

- Keep the extension working with GNOME Shell 50 using ES modules, with no build step, and keep the files in this folder (`metadata.json`, `extension.js`, `water.js`). Extra files such as a stylesheet are fine.
- Keep `water.js` as the tracker and use its API (documented in `README.md`) instead of a second copy of the state in the UI.
- Keep the uuid `water-break@example.com` and keep everything inside the standard GNOME Shell popup menu; no separate windows.
- Controls should work with the keyboard and pointer, and text should stay readable in light and dark GNOME Shell styles.
