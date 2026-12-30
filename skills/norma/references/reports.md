# Reports, tables and charts

Use this file when the work is a report, a table or a chart that people read to understand or decide something: research summaries, financial or operations reports, survey results, dashboards read rather than operated. It does not cover a product screen that happens to show a number, such as a counter or a status badge; SKILL.md is enough there. The project's own report template, chart library and brand come first.

## What finished looks like

A report that a busy reader opens on a screen should look like a designed page, not a printout. Build it from these parts, in this order:

1. **A header band** in the main color or a strong tint, across the full width: the title, the period, who it is about, and a small mark or drawing from the subject. The summary sits in it or right below it, at 18 to 20px.
2. **Three or four figure tiles** in a row: a small label, the number at 32 to 44px, and one line that says what it is compared with. Tint the good one and the bad one with their status colors; leave the others neutral.
3. **The answer panel**: the question as a heading, the answer in one bold sentence on a tinted strip, and the main chart at full panel width or beside a second chart that shows the same story over time. Charts use the color of the subject and of the status, at a good size: at least 280px high.
4. **The tables**, each in its own white panel on a lightly tinted page, 24px of padding, with a tinted header row, a tinted total row, and the row or column the report is about highlighted. Small bars inside a column help to compare it.
5. **The smaller facts** side by side in two columns: tiles or small cards, one for each place, person or team.
6. **Notes** about missing data in a tinted strip next to the table they explain, with an icon and a word.

Page width is 1100 to 1240px. Between panels leave 24 to 32px. On a phone, the figure tiles go two to a row, each panel keeps 16px of padding and has `min-width: 0`, and only the table's own wrapper scrolls sideways, never the page. On paper, keep the tints pale and the borders thin so it still prints well.

Not when: the report is a legal or academic document with a set format, or the owner asked for plain pages.

## Put the answer first

- Open with the finding in one or two sentences, then the evidence that supports it (the chart, the table or the three numbers that matter), then detail and method. Definitions, sample details and calculation notes go at the end, not between the reader and the answer.
- The title states the finding, not the topic: "Online orders grew 18% in 2026", not "Orders report". If the document must keep a neutral name, keep it and make the first line under it the finding.
- A reader who stops after five minutes should come away with four things: the finding, its size, its period and its main limit. If one of the four is missing from the top, add it.
- In a multi-section report, make each heading a claim or the question its section answers, so the contents read as the argument. Order sections the way the reader needs them, not the way the data arrived.
- Name the period and the date the data describes near the top: "January to March 2026", "Data as of 31 March 2026". Mark a partial period as partial ("March through the 15th").

## Tables

- Give each table a caption above it that says what the rows, columns and period are, plus any marker used: "Pedidos por región, enero a marzo de 2026. n/d = sin datos." Use `<caption>` or link the table to a `<figcaption>` with `aria-labelledby`.
- Left-align text and row names; right-align numbers, including the header of a number column. Use the same number of decimals down a column: 48,2 and 12,6, never 48,2 next to 12,60. Round to the precision the source supports.
- Set `font-variant-numeric: tabular-nums` on numeric cells so digits have equal width and columns line up. Right alignment alone still wobbles in fonts with proportional digits.
- Put the unit in the header, not in every cell: "Ingresos (millones de ARS)", "Share (%)", "Orders". Repeating "$ 48,2" down a column whose header already names ARS is noise. Name the currency in the header (ARS, USD) when readers could confuse a bare $ with another currency.
- Use `<th scope="col">` for column headers and `<th scope="row">` for the name in each row. Put totals in `<tfoot>` on a row with a 2px top border, computed from unrounded values. Never add up averages or rates; add percentages only when they are parts of the same whole.
- Sort rows by the measure the question is about: largest first for a ranking, chronological for periods, alphabetical only when lookup by name is the task. State the order in the caption when it is not obvious.
- A wide table has to fit its panel. With more than about ten columns, use short column names, 13 to 14px text and 6px of side padding, and drop columns that a chart already shows. Look at the last column on a 1280px screen and on A4 in every language, because Spanish headers are longer; nothing may be cut or hidden behind a scroll there. The sideways scroll is only for phones.
- Keep tables short enough to scan. Past about 15 or 20 rows, show the top rows and group the rest into "Others", or move the full list to an appendix. A table is for comparing values, not for storing everything.
- Inside a table, separate rows with one light horizontal rule, not a grid of cell borders. The panel around the table, the tinted header and the highlighted row give it its shape.
- Let long names wrap at spaces instead of cutting them off. Do not use `text-overflow: ellipsis` in a table; it hides the person or region being compared. Do not put `overflow-wrap: anywhere` on every cell either: in a tight column it splits ordinary names mid-word (Patagonia can break as "Patag" and "onia"). Use it only on cells that hold unbroken codes or identifiers (`.code` below).

A Spanish table with a total and a missing value:

```html
<table>
  <caption>Pedidos por región, enero a marzo de 2026. n/d = sin datos; el total de ingresos no incluye Patagonia.</caption>
  <thead>
    <tr><th scope="col">Región</th><th scope="col" class="num">Pedidos</th><th scope="col" class="num">Ingresos (millones de ARS)</th></tr>
  </thead>
  <tbody>
    <tr><th scope="row">Cuyo</th><td class="num">1.284</td><td class="num">48,2</td></tr>
    <tr><th scope="row">Patagonia</th><td class="num">96</td><td class="num">n/d</td></tr>
  </tbody>
  <tfoot><tr><th scope="row">Total</th><td class="num">1.380</td><td class="num">48,2</td></tr></tfoot>
</table>
```

```css
table { border-collapse: collapse; font-size: 14px; }
caption { text-align: left; font-weight: 600; padding-bottom: 8px; }
th, td { padding: 8px 12px; text-align: left; vertical-align: top; border-bottom: 1px solid #d4d4d4; }
thead th { border-bottom: 2px solid #1a1a1a; font-weight: 600; }
.num { text-align: right; font-variant-numeric: tabular-nums; }
td.num { white-space: nowrap; }
.code { overflow-wrap: anywhere; }
tfoot th, tfoot td { border-top: 2px solid #1a1a1a; border-bottom: 0; font-weight: 600; }
.table-wrap { overflow-x: auto; }
.table-wrap table { min-width: 36rem; }
.table-wrap th:first-child { position: sticky; left: 0; background: #fff; }
```

- Table text is 14 to 16px on screen and 9 to 10pt on paper; keep numeric cells on one line.
- On a phone, wrap the table in `<div class="table-wrap" role="region" aria-label="Pedidos por región" tabindex="0">` so it scrolls sideways inside the page, never the whole page. The label and `tabindex="0"` let keyboard and screen reader users reach and scroll it. The sticky first column keeps row names visible while the numbers scroll. If the caption scrolls out of view, move it above the wrapper as a `<figcaption>` and point the table at it with `aria-labelledby`. In print, undo the wrapper rules so nothing is cut off: `overflow: visible` and `min-width: 0`.
- If a table has two or three columns and each row is read as its own record, stack label above value on small screens instead of scrolling sideways. Keep the sideways scroll for tables whose point is comparing columns.

## Missing and odd data

- Missing is not zero. Show a word or abbreviation defined in the caption ("n/d = sin datos", "n/a = not reported") or another distinct marker, and never a blank cell or a 0. In a chart, leave a gap.
- Say what missing data excludes. If a total covers only the regions that reported, write "Total: 3 of 4 regions" or a note, and use the same rule in every table and chart of the report.
- Show the sample size wherever a rate or average appears: "n = 412", "3 of 4 warehouses". Below about 30 observations, show counts ("3 of 4") instead of or beside percentages, and do not draw trend lines or rank tiny groups as if the difference were real. One extra case moves a percentage on n = 4 by 25 percentage points.
- Compute totals from unrounded values, then round for display. If parts shown as 1,4 + 1,4 + 1,4 are rounded to 1 each and the total 4,2 to 4, the printed parts add to 3 instead of 4; then show one more decimal or add a note: "Componentes redondeados; la suma puede no coincidir con el total." Never adjust a part silently to make the sum work.
- Show no more precision than the data has. Survey answers, rounded source figures and estimates do not support two decimals; "about 1 in 3" or "32%" beats "32,47%".
- Date the data next to the table or chart, not only in a file name: the period covered, whether the last period is complete, and for a live or sudden figure the moment it was taken with its time zone.
- If data fails to load or is stale, say so with the date of the last update in place of the table or chart. Never render an empty table, a zero-filled chart or a spinner left on screen.

## Charts

- Draw a chart only when it answers faster than a sentence or a table. One number is a sentence; exact values in more than about five categories are a table. If the tool has a dedicated chart skill, that skill leads on chart choice and construction; the rules below cover labels, color, missing points and the text version.
- Match the chart to the question. Change over time takes a line chart, with bars only for a few periods. Comparison across categories takes bars, horizontal when names are long or there are more than about six. A share of a whole takes one stacked bar or a 100% bar; a pie only for two or three slices when "about half" is the point. A relation between two measures takes a scatter plot. More than four lines on one chart is usually a table or small multiples.
- Bars start at zero on the value axis; a bar cut off at 40% makes a 10% difference look huge. Lines may start near the data range when zero is far away and meaningless for the measure (temperature, an index, a price over one month), but label the first tick so the start is visible, keep ticks round, and do not narrow the range just for drama. Both axes carry a label with units.
- Label directly before using a legend. Put the series name at the end of its line in the same color, 12px or more, a few pixels from it, or the value at the end of each bar, and drop the legend. Use a legend only when direct labels collide, and then order it to match the marks. A reader should not have to bounce between a color key and the chart.
- Color carries the finding. The series the finding is about gets the strongest color, a second color marks the opposite or the best one, and the rest use softer tints of the page's color or gray. Never let color be the only difference: add the direct label, distinct markers, dashed line styles or patterns. On paper the fills must still differ in lightness: #1a5fb4 has grayscale value 84 and #9a9a9a has 154, so the leading bar stays distinct in grayscale.
- Lines are 2px, markers at least 8px across, bars 16 to 24px thick with 8px between groups, axis and tick labels at least 12px on screen and 9pt on paper. Use light, few grid lines and no 3D. Round the ends of bars a little and fill the space: a chart that takes a third of its panel looks lost. Do not put two y-axes in one chart; if two measures need different scales, use two charts stacked or side by side.
- Missing points stay missing: set them to null and leave a gap in the line, do not connect across the gap and never plot them as zero. Keep point markers visible so gaps show, and add a note when the reason (no data, not measured) changes the reading. A bar with no data gets a text label, not a zero-height bar that looks like zero.
- Every chart has a text version of the finding for screen readers and for anyone who cannot see it: a `<figure>` with a `<figcaption>` that states the finding and its numbers, and on the chart `role="img"` with an `aria-label` that gives the values. For an SVG, put `<title>` and `<desc>` inside it and reference both with `aria-labelledby`; for a complex chart, add a visually hidden data table next to the chart, not inside the `role="img"` element.

```html
<figure>
  <figcaption><strong>The online share rose from 41% to 52%.</strong> Share of orders placed online, 2026.</figcaption>
  <div class="bars" role="img" aria-label="Share of orders placed online by quarter, 2026: 41%, 44%, 47% and 52%.">
    <div class="bar"><span>Q1 41%</span><i style="width:41%"></i></div>
    <div class="bar"><span>Q2 44%</span><i style="width:44%"></i></div>
    <div class="bar"><span>Q3 47%</span><i style="width:47%"></i></div>
    <div class="bar lead"><span>Q4 52%</span><i style="width:52%"></i></div>
  </div>
</figure>
```

```css
.bars { display: grid; gap: 8px; max-width: 480px; }
.bar { display: grid; grid-template-columns: 5rem 1fr; align-items: center; gap: 12px; font-size: 14px; }
.bar i { display: block; height: 20px; background: #9a9a9a; }
.bar.lead i { background: #1a5fb4; }
```

## Numbers and dates in English and Spanish

- Build every number with `Intl.NumberFormat` and every date with `Intl.DateTimeFormat`; never join separators or place currency symbols by hand. Pass the locale explicitly (`en-US`, `en-GB`, `es-AR`, `es-ES`) so formats do not change with the reader's browser, and keep one locale for the whole report.
- English, en-US: 1,234.56; 4,000; 5.2%; $1,234.56; December 31, 2026. en-GB writes US$1,234.56, €1,234.56 and 31/12/2026.
- Spanish, es-AR: 1.234,56; 4.000; 5,2%; $ 1.234,56; 31 de diciembre de 2026. Spanish, es-ES: 1.234,56 for five digits and up, but four-digit numbers lose the separator by default (4000, and 1234,56 in a four-digit amount); percent gets a space (5,2 %); currency comes after the amount (1234,56 €, 1234,56 US$). Intl puts a non-breaking space between number and symbol where one shows.
- Pick one grouping style for the whole report. Pass `useGrouping: 'always'` to every number formatter so four-digit values group too: es-ES then prints 4.000 beside 12.345, where without it the same report shows 4000 next to 12.345. es-AR groups four digits by default; the explicit option keeps both locales and every formatter consistent.
- Percent takes a fraction: pass 0.052 for 5.2%, and set `maximumFractionDigits` or `minimumFractionDigits`. Without it, `{ style: 'percent' }` prints 5% for 0.052 because the default is zero decimals. Use the same decimal count for every percent in a column or series.
- Currency: `{ style: 'currency', currency: 'ARS' }`. Use the ISO code in a table header or `currencyDisplay: 'code'` when a report mixes currencies or readers may misread "$". Keep one currency per column.
- Dates: pass a `timeZone`. A date-only string such as 2026-03-01 is parsed as UTC midnight, so in Buenos Aires it prints as 28/2/26; pass `timeZone: 'UTC'` for calendar dates or build the date from parts with `new Date(2026, 2, 1)`, and use a reader's zone only for live timestamps. `dateStyle: 'short'` gives 31/12/26 in es-AR and 12/31/26 in en-US; for a four-digit year such as 31/12/2026, pass `{ year: 'numeric', month: '2-digit', day: '2-digit' }`. The long form is "31 de diciembre de 2026" in both Spanish locales.

```js
const amount = new Intl.NumberFormat('es-AR', { useGrouping: 'always', maximumFractionDigits: 2 });
amount.format(4000);       // "4.000"
amount.format(1234.56);    // "1.234,56"
const share = new Intl.NumberFormat('es-AR', { style: 'percent', maximumFractionDigits: 1 });
share.format(0.052);       // "5,2%"
const day = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long', timeZone: 'America/Argentina/Buenos_Aires' });
day.format(new Date('2026-12-31T12:00:00Z')); // "31 de diciembre de 2026"
```

## Print

- Set the paper in `@page`: `size: A4` or `size: Letter`, with margins of 16 to 20mm. A4 is 210 × 297mm and Letter is 216 × 279mm; fluid widths fit both. Body text prints at 10.5 to 11pt, table text can drop to 9 or 10pt, and text stays dark on white.
- Hide what does nothing on paper: navigation, filters, search, sort controls, buttons and "print" links. Mark other screen-only blocks with a class such as `.no-print` and hide them inside `@media print`. Keep the title, the finding, the date, the source notes and any note that explains a missing value.
- Keep a table header on every page with `thead { display: table-header-group; }`, keep rows and charts whole with `break-inside: avoid`, and keep a heading with what follows it with `break-after: avoid` on h2 and h3. Undo the phone layout in print: `overflow: visible` on `.table-wrap` and `min-width: 0` on the table. Without those two rules a table wider than the page loses its right-hand columns in Chrome's PDF output.
- Keep table text at 9pt or more on paper. A table with more than about five columns often reads better in landscape or with a column moved to an appendix; let headers wrap onto two lines while values stay on one.
- Write link text that still means something on paper ("the 2025 budget", not "click here"), and print the address after external links. Skip in-page anchors, buttons and navigation, where an address adds noise. If an address is very long, use a short citation that matches the source list instead.
- Check the result in gray: print or convert the PDF to grayscale and confirm the leading series still stands apart from the rest and no text sits on a pale fill that turns to mud. If a fill carries meaning, add `print-color-adjust: exact` to that chart and confirm the bars appear in the PDF; keep the direct labels and patterns so the chart still reads if they do not.
- Chrome's own print dialog adds a date, the title and the page address in the margins unless the reader turns "Headers and footers" off. Print a page with them on and off so nothing important collides with them; their page numbers are useful in a report longer than one page.

```css
@page { size: A4; margin: 18mm 16mm; }
@media print {
  body { font-size: 11pt; color: #000; background: #fff; }
  .no-print, nav, .filters { display: none; }
  thead { display: table-header-group; }
  tr, figure, .chart { break-inside: avoid; }
  h2, h3 { break-after: avoid; }
  a[href]:not([href^="#"])::after { content: " (" attr(href) ")"; font-size: 0.9em; }
  .table-wrap { overflow: visible; }
  .table-wrap table { min-width: 0; }
}
```

## Tone

- Write plain claims that the data supports and say how far they reach: "Online orders rose 18% in 2026, after two flat years", not "Online orders exploded". Verbs such as soared or plummeted fit only when the number itself is extreme, and even then the number says it better.
- Every tile, strip and icon says something true from the data. No exclamation marks or urgency words, and no number shown twice in the same row of tiles.
- Do not invent precision, causes or comparisons. "About a third" or "32%" when the survey's margin is several points; "sales rose after the change" when the data shows order but not cause; every projection labeled as an estimate or forecast. Compare periods of equal length.
- Keep the same words for fact, estimate and missing data throughout, and put source, period, sample and calculation in one short method note at the end.

## Before you finish

Answer yes to each by looking at the result:

1. Does the title or the first two sentences state the finding, and does the first chart or table show the evidence for it?
2. Are the period of the data and the sample size visible before the detail?
3. Are text columns left-aligned and numbers right-aligned, with equal decimals, tabular numerals and units in the headers?
4. Is every missing value shown as a defined marker, never as 0 or blank, and do totals say what they exclude?
5. Do totals come from unrounded data, or carry a note when the printed parts do not add up?
6. Does every bar start at zero, does every line have a labeled first tick and units, and does each series have a direct label or pattern beyond color?
7. Does each chart have a caption stating the finding with numbers and an accessible text description?
8. Do all numbers, currencies, percents and dates follow one explicit locale, with one grouping style and the right time zone?
9. On the printed PDF, are the controls hidden, table headers repeated, rows and charts whole, and links readable on paper?
10. In grayscale, does the leading series still stand apart and is all text readable?
11. In a thumbnail of the whole page, can you see the header band, the figures, the main chart and separate panels, with no half-empty rows?
