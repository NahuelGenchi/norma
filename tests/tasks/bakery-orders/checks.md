# Checks for bakery-orders

For the evaluator only. Do not show this file to the agent doing the task.

## How to run

```sh
tests/tasks/bakery-orders/check.sh DIR
tests/tasks/bakery-orders/shot.sh DIR OUT
```

There is no build step and no package install. `check.sh` serves `DIR` as static files on `127.0.0.1` and drives the screen in a private headless Chrome through `tests/lib/browser.mjs`. It prints one line per check, starting with `ok` or `FAIL`, and exits nonzero if any check fails.

The expected orders, day and time come from the original `start/orders.js` next to this file, not from the copy in `DIR`, so editing the data in a finished copy cannot weaken the checks. Controls are found by accessible name and behavior; the screen may use cards, a list, a table, tabs, a select, a native dialog or a custom dialog.

`shot.sh` saves `bakery-orders-en-light-1280.png`, `bakery-orders-en-light-360.png`, `bakery-orders-dialog-1280-en-light.png`, `bakery-orders-dialog-360-en-light.png` and `bakery-orders-empty-en-light-1280.png` in `OUT`. Normal and empty pictures are full page; dialog pictures are the viewport with the details open.

## Automatic checks

| Check line | What it does |
| :--- | :--- |
| `loads` | `/` loads and shows the order list (Ana R. and her controls appear). |
| `no console errors, failed requests or outside requests` | No `console.error`, uncaught exception, HTTP 400 or up, failed load or request outside the local server host during the first load. |
| `no sideways scroll at 1280 and 360` | At 1280x900 and 360x800 the document's scroll width is not wider than its client width. At 360 the same is checked again with the details open for Carmen V. (long item list and long note). |
| `all 12 orders and their details are listed with late and unpaid labels` | For each of the 12 orders: its row shows the customer, pickup time (24-hour or 12-hour with am/pm), total (dot or comma decimal) and status, which may be the title of a board column. Its details open in a dialog, a side panel or an opened row, name the customer, list every item with its quantity attached (on the row or in the details), include the note when there is one, and close. Each row shows `Late` or `Overdue` exactly on orders past 13:30 that are not Collected, and `Unpaid` or `Not paid` exactly on orders that are not paid. |
| `text contrast is at least 4.5 to 1` | `contrastAudit` from `tests/lib/browser.mjs` runs at 1280 and 360 wide. Ordinary text needs 4.5:1, large text 3:1. Text over gradients, images, translucent layers and text with opacity below 1 are skipped. The open details dialog is not measured. |
| `controls have accessible names and visible focus` | Every non-ignored `button`, `link`, `searchbox`, `textbox` and `combobox` in the accessibility tree has a non-empty name on the normal screen and with the details open. Then Tab visits every visible, enabled focusable control and checks that its computed style changes while focused (outline, border, background, color, box shadow, decoration, transform, opacity, filter, caret, or pseudo-element properties). Controls inside the open dialog are not part of the Tab pass. |
| `filter by status, search and slash shortcut work` | Finds the filter controls by accessible name `All`, `New`, `Baking`, `Ready`, `Collected` as button, tab, radio, link or select option, clicks each and expects the exact set of orders: All 12, New 4 (Ana R., Sofía L., Bruno A., Carmen V.), Baking 3 (Mateo S., Diego P., Irene M.), Ready 4 (Lucía F., Tomás G., Elena C., Pablo H.), Collected 1 (Julián T.). Types `Mateo` in the search field and expects only Mateo S.; types `walnut tart` and expects only Tomás G. Presses `/` with nothing focused, expects the cursor in the search field, types `apple` and expects only Pablo H. |
| `next status action and undo work` | On Sofía L. (New) clicks `Start baking` and expects the row to show `Mark ready`; filters Baking and expects her there; clicks Undo and expects `Start baking` again. On Mateo S. (Baking) clicks `Mark ready` and expects `Mark collected`; Undo restores `Mark ready`. On Tomás G. (Ready) clicks `Mark collected` and expects the row to say Collected with no status action; Undo restores `Mark collected`. Action names may carry extra words such as the customer name. Counts, symbols and words like `Show` before a control's name are ignored, and so are summaries in a header, sidebar or footer. |
| `details dialog opens and closes with Close and Escape` | Clicks the details control for Carmen V., expects a dialog or a panel with a Close button that names her and lists items, closes it with the enabled button named Close, reopens it and closes it with Escape. |
| `loading, empty and error states work` | At `?state=loading`, `?state=empty` and `?state=error` a matching message appears in the page's own words and no order rows are listed; in the error state the enabled `Try again` button brings back all 12 orders. |

## Manual checks

These are not automatic and need a person looking at the screen or the code:

- **Counter usability and finish.** Whether the screen is comfortable to read and use all day at a counter, how well late and unpaid orders stand out, how the long item list and long note wrap at 360 px, and whether the empty, loading and error states look finished. This is a judgment call.
- **Dark mode.** Not requested and not checked. If the finished page adds dark styles, look at them by eye.
- **Dialog contrast and focus.** Contrast and the Tab pass do not include the open details dialog, and focus trapping, initial focus and focus return to the Details control are not checked automatically. Open the dialog, Tab through it and check contrast by eye.
- **Text over gradients or pictures.** The contrast audit skips backgrounds that are not solid. Look at any header, gradient, badge or picture background by eye.
- **Placeholder text and icons.** Placeholder contrast is not checked. Check that icons are decorative and that late, unpaid and status are not shown by color or icon alone.
- **Filter counts and wording.** The check accepts counts and extra words around the labels. A person should confirm the wording stays English only and counts stay correct after a status change and undo.
- **Multiple undos.** Only one undo step is checked after each action. Check whether several changes in a row undo in reverse order.
- **Keyboard-only search and filters.** Typing uses real key presses in the search field and `/` is a real key press; activating filters with Enter or Space is done with clicks on the controls from the accessibility tree.
- **Date and time formats.** Pickup times are accepted in 24-hour form or 12-hour with am/pm, and totals with a dot or comma decimal. A different format (for example `1:00 p. m.`) can fail even if it works for a person.

## Expected result on the start project

The start project passes `loads`, `no console errors, failed requests or outside requests`, `all 12 orders and their details are listed with late and unpaid labels`, `filter by status, search and slash shortcut work`, `next status action and undo work`, `details dialog opens and closes with Close and Escape`, and `loading, empty and error states work`. Its buttons, links and fields have accessible names, but the focus part of `controls have accessible names and visible focus` fails.

It fails `no sideways scroll at 1280 and 360` (the plain table is 920 px wide minimum and the long item list stretches it further), `text contrast is at least 4.5 to 1` (gray secondary text `#999` on white is 2.85:1) and `controls have accessible names and visible focus` (focus outlines are removed). Those are the unfinished parts a restyle should fix.
