# Riverside Public Library Network: 2025 annual report

This folder has `data.json`, the 2025 figures for the Riverside Public Library Network (six branches, January to December: loans, late returns, opening hours and a short summary), and an `index.html` that prints that data as plain text. I need that raw dump turned into a one-page annual report for our library director, who has about five minutes to read it.

## What the report needs

- A short written summary near the top, based on the data and the summary in `data.json`.
- A clear answer to the question "Which branches are losing readers?", with at least one chart built from the data that shows the answer at a glance. The chart and the words around it should make it obvious which branch is losing readers; only one branch actually is.
- A table of loans by branch and by month for all of 2025, with the numbers lined up so they can be compared, and totals for every branch and every month, plus a network total.
- Cedar Point has no records for two months. Show those months as missing, not as zero and not as an empty cell, and say why they are missing. Totals must count only the months that have data.
- Late returns for every branch for the year, including the yearly total for each branch and the network total, and how late returns compare with loans.
- Opening hours for every branch.
- A Spanish version of the whole page when it is opened with `?lang=es`: headings, labels, month names, chart, notes, the written summary and the number formats (`269.111` and `18,6 %`, not `269,111` and `18.6%`). English is the default.
- The page should be usable on a phone at 360 pixels wide and on a laptop at 1280 pixels wide, with no sideways scrolling of the page itself.
- It must print cleanly on A4 paper: fit A4 width when printed, keep the numbers readable, and avoid cutting off tables, charts or text.

## Constraints

- Keep `data.json` exactly as it is and use its numbers for every figure. Do not make up numbers.
- Plain HTML, CSS and JavaScript only: no packages, no build step, no CDN, and no outside fonts, scripts, images or other files. Everything must work from a local web server using only the files in this folder.
- Keep `index.html` as the page that opens, and keep loading `data.json` at runtime. The page must work when opened from a local web server, not from `file://`.
- The report is read in a browser and on paper; it does not need extra pages, filters or buttons.
