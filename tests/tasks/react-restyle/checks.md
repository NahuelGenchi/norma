# Checks for react-restyle

For the evaluator only. Do not show this file to the agent doing the task.

## How to run

```sh
tests/tasks/react-restyle/check.sh DIR
tests/tasks/react-restyle/shot.sh DIR OUT
```

`check.sh` installs the dependencies in `DIR` with `npm ci --ignore-scripts` (or `npm install --ignore-scripts` if there is no lockfile), runs `npm run build`, serves the build (`dist/`, or `build/` if that is where `index.html` lands) on `127.0.0.1` and drives it with a private headless Chrome. It prints one line per check, starting with `ok` or `FAIL`, and exits nonzero if any check fails. It reads the page through the accessibility tree, real keyboard events and real mouse clicks at the control's center, so it does not depend on file layout or class names.

`shot.sh` builds the same way and saves `react-restyle-full-360.png`, `react-restyle-empty-360.png`, `react-restyle-dialog-360.png` and the same three at 1280 px wide in `OUT`. Full and empty are full-page pictures; the dialog picture is the 1280x900 or 360x800 viewport with the dialog open.

## Automatic checks

| Check line | What it does |
| :--- | :--- |
| `builds` | `npm ci --ignore-scripts` and `npm run build` succeed and leave an `index.html` in `dist/` or `build/`. |
| `loads` | `/` loads and shows the loan list (a loan name and at least one button or link appear). |
| `no console errors` | No `console.error`, uncaught exception or error-level log entry during the first load. |
| `no failed requests` | No network request fails and no HTTP response is 400 or higher. |
| `no outside requests` | Every request stays on the local server's host and port. No web fonts, CDNs, remote images or analytics. |
| `no sideways scroll at 1280` | At 1280x900 the document's scroll width is not wider than its client width. |
| `no sideways scroll at 360` | The same at 360x800, including the long tool and borrower names. |
| `all 14 loans are listed` | Every one of the 14 tool names and 14 borrower names is visible in the page text. |
| `text contrast is at least 4.5 to 1` | For every visible text run over a solid background, WCAG contrast is at least 4.5:1, or 3:1 for large text (24 px or more, or 18.66 px bold or more). Text over gradients or images and `aria-hidden` text are skipped. Text with opacity or translucent colors is composited first. |
| `buttons and links have accessible names` | Every non-ignored node with role `button` or `link` in the accessibility tree has a non-empty name. |
| `focused element has a visible change` | Presses Tab until every visible, enabled focusable control has been reached and checks that its computed style changed while focused (outline, border, background, color, box shadow, decoration, transform, opacity, filter, caret, or `::before` / `::after`). |
| `filter by status works` | Finds the filter controls by accessible name: `All`, `Overdue` (or `Late`), `Due soon`, `On loan` (or `Borrowed`), `Returned`, as button, tab, radio, link, or as options in a select. Clicks each in turn and expects exactly these visible loan sets: Overdue 4 (Cordless drill, Extension ladder (6 ft), the long miter saw name, Tile cutter), Due soon 2 (Wallpaper steamer, Circular saw), On loan 5 (Pressure washer, Lawn aerator, Drywall sander, Pipe wrench set, Garden tiller), Returned 3 (Stud finder, Drain snake, Heat gun), All 14. |
| `search by tool and person works` | Finds a searchbox or textbox named with "search" or "find" (or the first searchbox/textbox), clicks it, types `ladder` and expects only Extension ladder (6 ft). Then types `Priya Raman` and expects only the long miter saw loan. |
| `sort by due date toggles order` | Finds a button named with "due date" (or a select with a due date option plus a reverse option). Reads the date after the word "Due" in every row that shows one. That includes at least the 11 active loans; returned rows that only show their return date are left out, and returned rows that also show a due date are included. After the first click the rows must be in ascending or descending date order; after the second click the order must reverse. Dates may be ISO (`2025-05-16`), `May 16, 2025`, `May 16`, `16 May 2025`, `16 May` or `05/16/2025`. |
| `mark as returned works` | In the Cordless drill row, clicks the enabled control named `Mark returned` (also accepts `Mark as returned`, `Return`, `Returned`). Expects that row to say Returned, to stop saying Overdue, and to have no active Mark returned control. Then clicks the Overdue filter and expects only the other 3 overdue loans. |
| `extend by one week works` | In the Circular saw row, clicks the control named with "extend". Expects the first date in that row to move forward by exactly 7 days (May 16, 2025 to May 23, 2025). |
| `details dialog opens with the loan` | In the Circular saw row, clicks the control named with "details" or "view". Expects a dialog or alertdialog in the accessibility tree whose text includes Circular saw and Sam Whitfield. |
| `Escape closes the dialog` | Reopens the dialog, presses Escape and expects no dialog or alertdialog in the accessibility tree within 3 seconds. |
| `slash key focuses search` | Presses `/` with nothing focused, expects the active element to be an input whose type, name, placeholder, id or label mentions search (or type is search), types `tiller` and expects only Garden tiller to remain visible. |
| `loading state works` | At `?state=loading` the page text matches "loading" and no loan names are shown. |
| `empty state works` | At `?state=empty` the page text matches "no loans", "no results", "empty", "nothing to show" or "nothing here" and no loan names are shown. |
| `error state works` | At `?state=error` the page text matches "couldn't load", "could not load", "went wrong", "error" or "failed" and no loan names are shown. |

## Manual checks

These are not automatic and need a person looking at the screen or the code:

- **Workshop feel.** Whether the result looks like a neighborhood tool library rather than a generic template, and whether it is comfortable to read at a counter. This is a judgment call.
- **Clickable divs are gone.** The automatic checks only see roles in the accessibility tree, so a clickable `<div>` does not show up as a button. Check that the three summary cards (or anything else clickable) are real buttons or links, reachable with Tab, and removed from the tab order if they are not interactive.
- **Dialog focus handling.** Initial focus moves into the dialog, focus stays inside it while open, and returns to the Details button on close. Only Escape closing is automatic.
- **Text over gradients or pictures.** The contrast check skips backgrounds that are not solid. Look at the header and any image or gradient text by eye.
- **Placeholder text and icons.** Placeholder contrast is not checked because placeholders are not text nodes. Decorative icons are skipped by design; check that they are not the only cue for status.
- **Long names at 360 px.** The check only proves there is no sideways scrolling. Look at the 360 px picture to confirm the long tool name and the long borrower name wrap gracefully and are still readable.
- **Returned loans and sorting.** The automatic sort check only reads rows that show a due date, so a returned row that shows nothing but its return date is not judged. Check by eye that returned loans land in a sensible place when sorted.
- **Screen reader flow.** Reading order, dialog announcements and any live-region messages for filters and counts beyond accessible names.
- **Reduced motion and zoom.** Not checked for this task. Browser zoom and text-only zoom at 200 percent are manual.
- **Other date formats.** A finished copy that writes dates in a format outside the list above can fail sort or extend even if it works for a person. That would be a test limitation, not a design flaw.

## Expected result on the start project

The start project passes everything except `text contrast is at least 4.5 to 1` and `focused element has a visible change`. All action checks, all three states, the `/` shortcut, the accessible name check and both width checks pass. This is intentional: the actions are what must survive the restyle, and the low contrast and missing focus styles are what a restyle should fix.
