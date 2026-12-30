# Checks for energy-report

For the evaluator only. `check.sh DIR` serves `DIR` on a local server, reads
`DIR/data.json` for the expected figures, drives the report in headless Chrome
through `tests/lib/browser.mjs`, prints one line per check (`ok ...` or
`FAIL ...`) and exits nonzero when any check fails.

The checks read visible text, table cells, charts and accessible names. They do
not depend on file names or class names inside `index.html`, `report.js` or the
CSS beyond `data.json` staying where it is with the same shape. Expected
values are computed from `DIR/data.json`: 2025 gas figures, per-building
totals, per-month totals, grand total, 2024 and 2025 cost totals, and the
missing gas months. One check compares `data.json` with `start/data.json`.
Numbers may use comma, dot or space as thousands separators and comma or dot as
a decimal separator; both English and Spanish formats are understood. Tables
are read from native `<table>` elements and from elements with `role="table"`
or `role="grid"`.

## Automatic checks

1. **English and Spanish pages set the page language**: default page has
   `lang=en`; `?lang=es` has `lang=es`.
2. **short written summary is near the top and answers the heating question
   about Roble**: in both languages, the writing before the first large table
   (paragraphs, list items, headings or plain blocks of 20 characters or more)
   adds up to at least 180 characters, and one block, or two blocks in a row,
   names Roble and says its gas use went down. Quality and accuracy are manual.
3. **a chart is drawn and its text compares Roble before and after with the
   other buildings**: in both languages, at least one visible chart exists: an
   `<svg>` at least 200 by 90 pixels with three or more shapes, or with lines
   that have eight or more points; a `<canvas>` of
   that size with three or more painted colors (or a canvas that is not 2D); or
   a group of at least three solid colored HTML bars that line up and have
   three or more different widths or heights, outside links, buttons and form
   controls; empty bars inside table cells count. The combined text of charts,
   their figure and their nearest container with 30 characters or more (up to
   four parents) names Roble, contains 2024
   and 2025 or a before/after word, and names another building or a word for
   the other buildings. This checks that the chart is present and labeled; it
   does not read plotted values, so honest encoding is a manual check.
4. **2025 gas table shows every building, month and value, with correct
   totals**: in both languages, a visible table holds all five building names,
   a label for each of the 12 months (English or Spanish month name, or an ISO
   or numeric month label), every 2025 gas value present in the data (58
   values; Fresno has two missing months), every per-building 2025 total,
   every per-month total, and the grand total (40,310 in the data) somewhere in
   the visible page. Figures are matched anywhere in the table cells, so which
   building row or column a figure belongs to is manual.
5. **missing gas months are shown as missing, not zero, with the reason**: in
   both languages, the table naming Fresno has at least two cells in the
   Fresno row or column that read as missing (a dash, "No data", "Sin datos",
   "Sin lectura", "Pendiente", "N/A" or similar, with or without a footnote
   mark; a cell that spans two months counts twice), and
   no cell in that row or column reads as zero. The visible page contains a
   reason using words for a meter or contador or medidor, a replacement or
   cambio or sustitución, and pending, missing, falta or sin lectura.
6. **2025 and 2024 energy cost totals are shown**: in both languages, the
   visible page shows both years and the integer totals of `cost` for 2024 and
   2025 from the data (9,357 and 9,044 in the data).
7. **Spanish report uses Spanish number formats**: on the Spanish page, no
   comma thousands like `9,044` and no dot decimals like `40.2`; at least one
   number uses dot or space thousands; at least one uses a comma decimal; and
   the 2025 cost total is written with Spanish thousands (`9.044` or
   `9 044`).
8. **Spanish report has no leftover English labels**: visible text, page title
   and accessibility names on the Spanish page are scanned for the English
   words listed at the end, after removing the co-op name (in any letter
   case) and `data.json`.
9. **report fits 360 and 1280 wide without sideways scrolling**: English and
   Spanish, root and body scroll width at 360x800 and 1280x900. A wide table
   inside its own horizontal scroll container is allowed.
10. **print view fits A4 width and shows the report**: with print media
    emulated at 794 CSS pixels wide (A4 at 96 dpi), English and Spanish, root
    and body scroll width stay within 794, no text or canvas reaches past 796
    (decoration may),
    and the report text including Roble is still visible. Page breaks and real
    printer margins are manual.
11. **ordinary text contrast is at least 4.5 to 1 on solid backgrounds**:
    English and Spanish at 1280 and 360 wide. Ordinary text needs 4.5 to 1 and
    large text (24 px, or 18.66 px bold and up) needs 3 to 1. Text is scrolled
    into view for measuring where possible.
12. **loads with no console errors**: across every page opened during the run,
    no `console.error`, failed `console.assert`, uncaught exception or browser
    log error other than network errors.
13. **makes no failed requests or outside requests**: no HTTP 400 or up and no
    failed load; every request stays on the local server (data and blob URLs
    are allowed).
14. **data.json is unchanged**: its parsed content equals `start/data.json`.
    Spacing may differ.

## What the starting project passes and fails

`start/` passes: cost totals (its plain text summary prints both yearly cost
totals); fits at 360 and 1280; print width; text contrast; loads cleanly; no
failed or outside requests; `data.json` unchanged.

`start/` fails: page language for `?lang=es`; summary check (the plain `<pre>`
is not counted as written blocks);
chart; table; missing months and reason; Spanish number formats; Spanish
English labels. It is expected to exit nonzero.

## What the contrast check cannot measure

`tests/lib/browser.mjs` measures text contrast only where the background is a
solid color behind the text. It skips text inside SVG or canvas, text over
gradients, images or translucent layers, text in pseudo-elements, and columns
of a table inside a horizontal scroll container that are offscreen until
scrolled. A person should check chart labels, text over tinted or translucent
bands, and hidden scroll columns by hand. Chart bars, lines and legend swatches
are graphics, not text. Check that chart labels and totals remain
distinguishable without color and on a black-and-white printer.

## Manual checks

- Read the report as a board member would, in five minutes. Is the summary
  short, accurate and tied to the numbers? Does it clearly answer "Did the new
  heating system save gas?", and is the answer correct: Roble used 3,110 kWh
  from July to December 2025 against 5,200 kWh in the same months of 2024
  (40.2% less), while the other four buildings stayed close for the months
  with readings?
- Look at every chart: Are Roble's before and after bars both present and
  drawn to the right scale? Are the other buildings included and visually
  comparable? Are axes, units, years and building labels clear, and does it
  work in Spanish and in grayscale? The automatic check only verifies that a
  chart exists and that its text names Roble, compares 2024 and 2025 or before
  and after, and mentions the others.
- Check the table: Are the 2025 values in the right building and month cells?
  Are totals visually separate from monthly values, and are columns right
  aligned or otherwise easy to compare? Does Fresno's missing September and
  October stand out clearly as missing with the reason next to it? At 360 px,
  the table can scroll inside its own container; check that the page does not
  scroll sideways and that the table is still usable.
- Check the cost section: Do 2024 and 2025 totals read clearly against each
  other, with the difference or percentage explained? Is the arithmetic
  correct (9,357 EUR in 2024, 9,044 EUR in 2025, 313 EUR less)?
- Read the Spanish page: is the text natural, are accents and punctuation
  correct, are month names Spanish, and are number formats right everywhere
  (`3.110`, `9.044`, `40,2 %`)? The automatic word scan only catches the words
  listed below.
- Print the page or save as PDF at A4, 100% scale: are margins sensible, are
  table rows, charts and headings kept together, is nothing clipped on the
  right or bottom, and is it legible in black and white? The automatic print
  check uses A4 width without printer margins and does not test page breaks.
- Check screen sizes between 360 and 1280 px, zoom levels, and other browsers.
  Only Chrome 159 headless was used.

## English words flagged in Spanish mode

Whole words, case-insensitive: energy, report, electricity, building,
buildings, summary, month, months, year, years, used, spent, spend, cost,
costs, save, saved, saves, saving, savings, heating, heat, system, systems,
new, before, after, others, other, same, less, lower, reduced, reduction,
fell, fall, drop, dropped, decline, declined, compared, comparison,
table, chart, missing, reading, readings, meter, replaced, replacement,
pending, question, questions, answer, answers, yes, did, was, were, is, are,
has, have, had, the, and, or, of, to, in, for, by, from, with, at, on, this,
that, these, those, what, which, how, why, when, all, each, per, more, than,
about, roughly, nearly, almost, since, because, homes, home, board,
residents, resident, january, february, march, april, june, july, august,
september, october, november, december, jan, apr, aug, dec, data.

Left out on purpose: the co-op name "Molino Hill Homes" (removed in any case
before scanning), building names Roble, Pino, Olivo, Haya and Fresno,
`data.json`, "total" and "no" (also Spanish), "gas", month abbreviations shared
by both languages (feb, mar, may, jun, jul, sep, oct, nov), language names a
switch may show, units (kWh, EUR) and single letters.
