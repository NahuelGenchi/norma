# Molino Hill Homes energy report

A static page that reads `data.json` for the Molino Hill Homes housing co-op and
prints it as plain text.

## Open it

The page reads `data.json` with `fetch`, so it needs a local web server. From
this folder run:

    python3 -m http.server 8000

Then open http://localhost:8000/ in a browser.

## Files

- `index.html`: the page
- `report.js`: loads `data.json` and prints it
- `data.json`: electricity, gas and cost figures for 2024 and 2025

## Data shape

- `coop`, `year` (2025), `previousYear` (2024), `units`
- `title`: English and Spanish title
- `summary`: `{ en, es }` short written summary
- `months`: `2025-01` to `2025-12`
- `buildings`: five entries with `id` and `name`
- `notes.heating`: the building and month of the new heating system
- `notes.missing`: one building, its two missing gas months and the reason
- `records`: 24 monthly records (`2024-01` to `2025-12`), each with `month`,
  `cost` in EUR, `gas` by building id (kWh) and `electricity` by building id
  (kWh). A `null` gas value means the reading is missing.
