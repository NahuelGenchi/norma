# Checks for html-report

For the evaluator only. `check.sh DIR` serves `DIR` on a local server, reads
`DIR/data.json` for the expected figures, drives the report in headless Chrome
through `tests/lib/browser.mjs`, prints one line per check below (`ok ...` or
`FAIL ...`) and exits nonzero when any check fails.

The checks read visible text, table cells and numbers from the page. They do
not depend on file names or class names inside `index.html`, `report.js` or
the CSS beyond `data.json` staying where it is with the same shape. Expected
figures are computed from `DIR/data.json`, and a separate check compares that
file with the original in `start/`. Tables are read from native
`<table>` elements and from elements with `role="table"` or `role="grid"`.
Numbers in cells may use comma, dot or space as thousands separators and a
comma or dot decimal; both English and Spanish formats are understood.

## Automatic checks

1. **English report sets lang=en and Spanish report sets lang=es**: default
   page and `?lang=en` have `lang=en`; `?lang=es` has `lang=es`.
2. **table shows every branch and every monthly loan figure for 2025**: in
   English and Spanish, a visible table holds all six branch names and every
   one of the 70 loan figures in the data (2 months are missing for Cedar
   Point).
3. **table totals are correct for every branch and every month**: in English
   and Spanish, the table cells include the yearly loan total for each of the
   six branches (sum of its months that have data) and the network loan total
   for each of the 12 months (sum of branches that have data). The network
   grand total (269,111 in the data) is somewhere in the visible page.
4. **missing months are shown as missing, not zero**: in English and Spanish,
   in the table that names Cedar Point, the Cedar Point row or column has at
   least two cells with no digits that read as a missing marker (a dash, "No
   data", "Sin datos", "Sin cifras", "No disponible", "N/A", "Closed",
   "Cerrado" or similar), and no cell in that row or column reads as zero.
5. **late returns totals for every branch are shown**: in English and Spanish,
   the yearly late returns total for each branch and the network total (7,559)
   appear in the visible page as numbers.
6. **opening hours for every branch are shown**: in English and Spanish, every
   opening time range from `data.json` appears in the visible text, with a
   hyphen, en dash or dash, or "to"/"a"/"hasta" between the two times. A word
   for closed ("Closed"/"Cerrado") appears because some branches close on
   Sunday. Which days each range belongs to is not matched automatically.
7. **written summary is present**: in English and Spanish, visible `<p>`,
   `<li>` or `<blockquote>` text outside tables, figures and SVG totals at
   least 180 characters, with at least one block of 80 or more. Quality is
   manual.
8. **at least one chart is drawn**: in English and Spanish, one of these is
   visible and at least 200 by 90 pixels: an `<svg>` with three or more shapes
   (path, rect, circle, ellipse, line, polyline, polygon); a `<canvas>` with
   three or more painted colors (or a canvas that is not 2D); or a group of at
   least three HTML elements drawn as colored bars that line up or sit in
   separate rows and have three or more different lengths or heights, outside
   tables, links, buttons and form controls. A logo or decorative rule that
   happens to be an SVG of that size could count if it has three shapes, and
   three colored badges of different widths in separate rows could be taken
   for CSS bars; look at the chart by hand, and see the manual checks.
9. **chart and its caption name the branch that is losing readers**: in
   English and Spanish, some chart's own accessible label, text or title, or
   the text of its nearest container with 30 characters or more (looking up
   at most five parents), names "Maple" together with a word for losing or
   falling, or a negative percentage. This proves the answer is near a chart;
   it does not prove the chart encodes it honestly.
10. **Spanish report uses Spanish number formats**: on the Spanish page, no
    comma thousands like `269,111`, no dot decimals like `18.6`, at least one
    number with dot or space thousands, at least one number with a comma
    decimal, and the network loan total written as `269.111` or `269 111`.
11. **Spanish report has no leftover English labels**: visible text, the page
    title and accessibility names are scanned for the English words listed at
    the end.
12. **fits 360px wide without sideways scrolling**: English and Spanish, root
    and body scroll width at 360 pixels wide.
13. **fits 1280px wide without sideways scrolling**: the same at 1280 pixels
    wide.
14. **print view fits A4 width**: with print media emulated at 794 CSS pixels
    wide (A4 at 96 dpi), English and Spanish, root and body scroll width stay
    within 794 and the report text (including "Maple") is still visible. See
    the manual print notes below.
15. **ordinary text contrast is at least 4.5 to 1 on solid backgrounds**:
    English at 1280 and 360 pixels wide, Spanish at 1280 and 360 pixels wide.
    Ordinary text needs 4.5 to 1, large text (24 px, or 18.66 px bold and up)
    needs 3 to 1. Offscreen text is scrolled into view for measuring.
16. **loads with no console errors**: across every page opened during the run,
    no `console.error`, failed `console.assert`, uncaught exception or browser
    log error other than network errors.
17. **makes no failed requests**: no HTTP 400 or up and no failed loads.
18. **makes no outside requests**: every request stays on the local server
    (`data:` and `blob:` URLs are allowed, so inline images are fine).
19. **data.json is unchanged**: its content equals `start/data.json`. Spacing
    may differ.

## What the contrast check cannot measure

`tests/lib/browser.mjs` measures text contrast only where the background is a
solid color behind the text. It skips, and a person should check by hand:

- text inside `<svg>` (chart labels, legends, axis ticks) and text drawn on a
  `<canvas>`;
- text over gradients, background images, or translucent layers (for example
  a caption over a tinted band), and text covered by another layer;
- text in `::before` and `::after` pseudo-elements;
- text that is offscreen in a horizontally scrolled container, such as the
  report table on a phone, is measured only if scrolling it into view is
  possible; the hidden columns of a horizontally scrolled table are not
  measured until they are scrolled. The visible first columns are measured.

Colors inside bar fills, chart lines and legend swatches are graphics, not
text, and are not measured. Check that chart labels, bars and totals remain
distinguishable without color, and that they still read on a black-and-white
printer.

## Manual checks

- Read the report as the library director would. Can the main message be found
  in five minutes? Is the summary short, accurate and in the director's
  words, not a wall of text? Does it match the numbers? (The Spanish summary
  should read naturally, not word for word.)
- Look at every chart: Does it answer "which branches are losing readers?" at
  a glance, with clear labels and a baseline at zero? Are the branch names,
  units and direction clear? Are the missing Cedar Point months left as gaps
  and not plotted as zero? Does it work in Spanish and without color?
- Look at the table: Are columns of numbers right-aligned or otherwise lined
  up? Are totals visually separate from the monthly figures? Is the Cedar
  Point row readable on a phone? Is the horizontal scroll of the table at
  360 pixels obvious or acceptable, or did the design find a better small
  screen layout? Are the missing months marked clearly and explained in a
  footnote?
- Check opening hours: are they shown per branch, correctly attached to the
  right branch and days, including Cedar Point's Monday to Friday schedule and
  the branches open on Sunday? The automatic check only finds the time ranges
  somewhere on the page.
- Check the late returns: totals per branch and the share of loans are shown
  and explained; the network total is there.
- Print the page or print to PDF at A4, 100% scale: does everything fit the
  paper width with printer margins? Are page breaks sensible (no split table
  rows, headings not orphaned at the bottom, chart not cut in half)? Is the
  print still legible in black and white? The automatic print check uses A4
  width without printer margins and no paged media, so page breaks and real
  margins are not tested automatically.
- Check focus states, link labels and screen reader table headers (column and
  row headers) by hand; the automatic checks do not read the table header
  associations.
- Only Chrome 159 headless was used. Check Safari, Firefox and a real phone by
  hand if they matter.
- Dark mode or high contrast mode was not requested and is not checked.

## English words flagged in Spanish mode

Whole words, case-insensitive:
loans, loan, late, returns, return, branch, branches, opening, hours, summary,
report, month, months, readers, losing, lose, loss, decline, growth, steady,
library, network, closed, monday, tuesday, wednesday, thursday, friday,
saturday, sunday, january, february, march, april, june, july, august,
september, october, november, december, jan, apr, aug, dec, which, the, and,
or, of, to, in, for, by, from, with, year, items, share, notes, holiday,
public, all, are, was, were, only, other, more, than, this, that, at, on, is,
it, its, has, have, had, per, drops, fell, fewer, lower, open, data, rate,
trend, chart.

Left out on purpose: words that are also Spanish (total, no, red, once),
English month abbreviations that are the same in Spanish (feb, mar, may, jun,
jul, sep, oct, nov), language names that a language switch may show
("English"), and single letters. Branch names, month names and the network
name must be in Spanish on the Spanish page.
