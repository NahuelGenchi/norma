# Riverside Public Library Network report

A static page that reads `data.json` for the year 2025 and shows it as plain
text.

## Open it

The page reads `data.json` with `fetch`, so it needs a local web server.
From this folder run:

    python3 -m http.server 8000

Then open http://localhost:8000/ in a browser.

## Files

- `index.html`: the page
- `report.js`: loads `data.json` and prints it
- `data.json`: 2025 figures for six branches, January to December

## Data shape

- `network`, `year`, `summary`, `holidayNote`
- `months`: `2025-01` to `2025-12`
- `branches`: `id`, `name`, `openingHours`, `note`
- `records`: `branch`, `month`, `loans`, `lateReturns`. Cedar Point has no
  records for August and September.
