# Checks for gtk-books

For the evaluator only. Do not give this file to the agent.

## How to run

- `./check.sh DIR` builds the project in `DIR` with `make`, runs the app on a private X display (`xvfb-run -a`, `GDK_BACKEND=x11`, `WAYLAND_DISPLAY` unset) inside a private session bus (`dbus-run-session`), with `HOME`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME` and `XDG_RUNTIME_DIR` (mode 700) in a temporary folder and `GSETTINGS_BACKEND=memory`. A gjs script (`check.mjs`) starts the app with `LANG=en_US.UTF-8` or `es_ES.UTF-8`, reads the accessibility tree over AT-SPI and acts on controls through accessibility actions. English and Spanish run at the same time, each on its own display. An app that runs but never reaches the accessibility bus is started once more, because that can happen on a busy computer. It prints one line per check, `ok <check>` or `FAIL <check>: <reason>`, and exits nonzero if any check fails. Temporary files are removed on exit.
- `./shot.sh DIR OUT` builds and runs the app in the same private setup and saves six PNG pictures: `gtk-books-en-light.png`, `gtk-books-en-dark.png`, `gtk-books-es-light.png`, `gtk-books-es-dark.png` (main window at the size the app opens with, inside a 1280 by 960 virtual screen), `gtk-books-en-light-empty.png` (`--empty`) and `gtk-books-en-light-add.png` (`--add`). Light and dark come from a small `LD_PRELOAD` helper that sets the libadwaita style manager color scheme before the app starts. `shot.sh` exits nonzero if a picture cannot be taken.
- The machine does not have the `es_ES.UTF-8` locale generated, so Spanish runs log one `Gtk-WARNING` about falling back to the C locale and GTK's own built-in strings (such as window button tooltips) stay in English. The app's own table reads `LANG`, so the app's text is Spanish. Only critical messages fail the run.
- The app may use cards, a list, a table, tabs, grouped sections, dialogs, popovers, a separate window or inline forms. The checks look at roles, accessible names and what happens when controls are used. For status controls, they click visible tabs or buttons named after the statuses (accepting a trailing count like `Reading (3)`) and collect what each view shows; a grouped layout with all sections shown is read as is.

## Automatic checks (check.sh)

| # | Check line | What it verifies |
| :--- | :--- | :--- |
| 1 | `builds` | `make -C DIR` succeeds and produces the executable `readinglog`. |
| 2 | `runs 5 seconds in English with --add, without crashing or a critical log message` | `./readinglog --add` starts, appears on the accessibility bus, is still alive after 5 seconds and logs no `CRITICAL`, `Gtk-ERROR`, `GLib-GIO-ERROR` or segmentation fault. |
| 3 | `--add opens the Add book dialog with Title, Author, Total pages, Cancel and Add` | With `--add`, a showing dialog (or modal window) named "Add book" contains text fields "Title", "Author", "Total pages" and buttons "Cancel" and "Add". |
| 4 | `shows the eight books with status, author and progress` | Across the status views, all three status names, all eight titles (including the long one), all eight authors and each book's pages read, total pages and percent appear. |
| 5 | `shows Finished this year: 2` | A visible text contains "Finished this year" with the number 2. |
| 6 | `Add pages updates a Reading book's progress and percent` | Clicks "Add pages" in the row or card of "The Lantern of Quiet Streets", types 30 in the field named "Pages", clicks "Add": the form closes, progress becomes 150 of 300 and 50%, and the old 120 of 300 and 40% is gone. |
| 7 | `reaching the last page moves a book to Finished and updates the count to 3` | Adds 150 more pages to the same book: progress becomes 300 of 300 and 100%, the count becomes 3, and the book is shown in the Finished view. |
| 8 | `Add book shows an error for an empty title and for pages not above zero` | Opens "Add book", clicks "Add" empty: the dialog stays open and new visible text mentions "title". Then fills Title and sets Total pages to 0, clicks "Add": the dialog stays open and new visible text mentions "pages". A number field that cannot go below 1 needs no error. The text is compared with the form as it opened, so one message may name both fields. |
| 9 | `Cancel closes the Add book dialog without adding a book` | Clicks "Cancel" in that dialog: it closes within 3 seconds and "Salt and Cedar" (typed before Cancel) is not in the list. |
| 10 | `Add adds a valid book to the list and closes the dialog` | Opens "Add book", enters "Salt and Cedar", "Lia Farrow" and 180, clicks "Add": the dialog closes, the title and author appear, the book is in Want to read and shows 0 of 180 and 0%. |
| 11 | `--empty shows the friendly empty screen` | `./readinglog --empty` with English shows "No books yet" and "Add your first book to start your reading log." and does not show "The Lantern of Quiet Streets". |
| 12 | `runs 5 seconds in Spanish with --add, without crashing or a critical log message` | Same as check 2 with `LANG=es_ES.UTF-8`. |
| 13 | `Spanish: uses Spanish labels and the Add book dialog` | With `LANG=es_ES.UTF-8`: dialog named "Añadir libro" with fields "Título", "Autor", "Páginas totales" and buttons "Cancelar" and "Añadir"; after closing it, the main window shows "Registro de lectura", statuses "Leyendo", "Terminados", "Por leer", "Añadir páginas", "Añadir libro", "Terminados este año: 2", progress with "páginas" (120 de 300, 40%), and no visible English label from the request table, no "Finished this year", no word "pages". |
| 14 | `Spanish: shows errors for an empty title and pages not above zero, and Cancelar closes the dialog` | Reopens the dialog from "Añadir libro", clicks "Añadir" empty: new text mentions "título" and the dialog stays open; fills "Título" and sets "Páginas totales" to 0: new text mentions "páginas" and the dialog stays open; "Cancelar" closes it and "Sal y cedro" is not added. |

### Notes on what the automatic checks do not prove

- **Number fields.** Text fields and spin buttons named "Pages" and "Total pages" are used through AT-SPI. Libadwaita's `AdwSpinRow` is missing from that tree, so `check.sh` builds `spin.c` and loads it into the app, where it reads and sets a visible spin row by its label. This proves the form's logic, not that a screen reader can reach the row.
- **Icon buttons.** A button with no text is found by its accessible name or its tooltip. That the tooltip is clear is manual.
- **Status filtering by dropdown.** A `GtkDropDown` filter exposes no accessibility action to open it, so only grouped sections, tabs or visible buttons can be driven. The request asks for sections, tabs or buttons.
- **Standalone number validation in Add pages.** Checks 6 and 7 use valid numbers only; zero, negative or non-numeric input in the Add pages form is manual.
- **Error wording and clearing.** Checks 8 and 14 only prove that new visible text mentions the right word and the dialog stays open. Clear phrasing, placement, and the old error disappearing after a correction are manual.
- **Keyboard, layout, contrast and dark mode.** Not checked automatically; see the manual checks and the pictures from `shot.sh`.

## Manual checks

Run these on the finished app, using `./shot.sh DIR OUT` for the pictures:

1. **Overall layout, English and Spanish, light and dark.** Titles, authors, progress, status controls, the count and the Add book button are readable, aligned and not clipped. The very long title wraps or truncates gracefully without pushing buttons off screen. Spanish labels ("Terminados este año", "Añadir páginas", "Páginas totales") fit in both themes.
2. **Hierarchy and status grouping.** It is clear which books are Reading, Finished and Want to read, and the "Finished this year" count is easy to find. Add book is the main window action; Add pages is secondary on each Reading row or card.
3. **Progress.** Each book shows pages read, total pages and percent; the Finished books show 100% and the Want to read books 0%. Progress bars or other marks, if present, match the numbers.
4. **Add pages form.** Open it with the keyboard and pointer. Zero, negative or non-numeric input shows a clear message and does not change the book; Cancel closes it without changes; adding more pages than remain stops at the total and moves the book to Finished. Check both languages.
5. **Add book errors and clearing.** Empty title and total pages 0 or less each show a clear message near the form or buttons, and the dialog stays open. Correcting the field and submitting succeeds without a stale error. Author empty is accepted. Check both languages.
6. **Add book valid.** Create two books in a row; both appear in Want to read with 0 pages at 0%, and the dialog opens clean next time.
7. **Empty screen.** `./readinglog --empty` shows the friendly title and hint in English and Spanish; no books or broken layout. `--add` still works when the list is empty if Add book is offered there.
8. **Keyboard.** Tab reaches the status controls, every Add pages button, Add book, all form fields and the Cancel/Add buttons, with a visible focus ring. Enter in a field submits the form, Space activates buttons and switches, Escape closes dialogs (if implemented).
9. **Window and language.** The window title is "Reading Log" or "Registro de lectura" according to `LANG`; switching `LANG` before launch switches every string, including errors and status names.
