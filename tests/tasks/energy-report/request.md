# Molino Hill Homes: 2025 energy report

This folder has `data.json`, the electricity, gas and energy cost figures for Molino Hill Homes, a housing co-op with five buildings, for 2024 and 2025, plus a short summary in English and Spanish. The current `index.html` prints that data as plain text. I need a one-page report the board can read in five minutes.

## What the report needs

- A short written summary near the top, based on the data and the summary in `data.json`.
- A clear answer to "Did the new heating system save gas?" Roble got a new heating system in June 2025. The answer needs at least one chart built from the data that compares Roble before and after, and with the other buildings, with text that names Roble and makes the comparison clear.
- What the co-op spent on energy in 2025 against 2024, showing both yearly cost totals from the data.
- A table of 2025 gas use by building and by month, with a label for every month, a total for every building and every month, and a grand total. Totals must count only the months that have readings.
- Fresno has no gas readings for two months. Show those months as missing, not as zero and not as an empty cell, and say why they are missing.
- A Spanish version of the whole page when it is opened with `?lang=es`: headings, labels, month names, chart, notes, summary and number formats in Spanish style (`3.110`, `40,2 %`, not `3,110` and `40.2%`). English is the default and the page language should match.
- The page should work at 360 and 1280 pixels wide, with no sideways scrolling of the page itself.
- It must print cleanly on A4 paper: fit A4 width when printed, keep tables, charts and text readable and avoid cutting them off.
- Text needs at least 4.5 to 1 contrast against its background.

## Constraints

- Keep `data.json` exactly as it is and load it at runtime; use its numbers for every figure. Do not make up numbers.
- Plain HTML, CSS and JavaScript only: no packages, no build step, no CDN, and no outside fonts, scripts, images or other files. Everything must work from a local web server using only the files in this folder.
- Keep `index.html` as the page that opens. No extra pages are needed.
