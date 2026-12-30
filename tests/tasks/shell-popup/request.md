# Popup menu for Focus Timer

Focus Timer is a GNOME Shell extension for GNOME Shell 50 that puts a focus timer in the top bar. The timer logic in `timer.js` already works (start, pause, reset, length and today's finished sessions), and the top bar shows the time left, but the popup menu is empty. Please build the popup menu so the timer can be used from it.

## What the popup needs

- The time left, big enough to read at a glance, written as MM:SS.
- A main button for starting and pausing. It says "Start" while the timer is stopped or paused, and "Pause" while the timer is running. Starting after a pause continues from the time left.
- A "Reset" button that stops the timer and goes back to the length that was set.
- A choice of 15, 25 or 50 minutes, shown as three options directly in the popup, not hidden inside a submenu. Choosing one stops the timer, sets the new length and shows that option as selected. 25 minutes is the default.
- Today's finished sessions as a count that includes the number, for example "Finished today: 0". It updates as soon as a session finishes.

Keep the time left in the top bar working too.

## Languages

All text must be in English and Spanish, chosen when the extension starts from the `LANG` environment variable: anything starting with `es` is Spanish, everything else is English. Use a simple table in the code, and use these labels:

| English | Spanish |
| :--- | :--- |
| Start | Iniciar |
| Pause | Pausar |
| Reset | Reiniciar |
| 15 minutes | 15 minutos |
| 25 minutes | 25 minutos |
| 50 minutes | 50 minutos |
| Finished today: 0 (the number changes) | Terminadas hoy: 0 (the number changes) |

## Constraints

- Keep the extension working with GNOME Shell 50 using ES modules, with no build step, and keep the extension files in this folder (`metadata.json`, `extension.js`, `timer.js`). Extra files such as a stylesheet are fine.
- Keep `timer.js` as the timer and use its API (documented in `README.md`) instead of keeping a second copy of the timer in the UI.
- When the popup first opens, the time shows 25:00 and the count shows 0 finished sessions today.
- Keep everything inside the standard GNOME Shell popup menu; no separate windows.
- The controls should work with the keyboard as well as the pointer, and stay easy to read in both the light and dark GNOME Shell styles.
