# Checks for gtk-dialog

For the evaluator only. Do not give this file to the agent.

## How to run

- `./check.sh DIR` builds the project in `DIR` with `make`, runs the app on a private X display (`xvfb-run -a`, `GDK_BACKEND=x11`, `WAYLAND_DISPLAY` unset) inside a private session bus (`dbus-run-session`), with `HOME`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME` and `XDG_RUNTIME_DIR` (mode 700) in a temporary folder and `GSETTINGS_BACKEND=memory`. The app is started directly by a gjs script with `LANG` set to `en_US.UTF-8` or `es_ES.UTF-8`. The script reads the accessibility tree over AT-SPI and acts on the controls through accessibility actions (click, set text, toggle). It prints one line per check, `ok <check>` or `FAIL <check>: <reason>`, and exits nonzero if any check fails. Temporary files are removed on exit.
- `./shot.sh DIR OUT` builds and runs the app with `--dialog` in the same private setup and saves four PNG pictures of the app window: `gtk-dialog-en-light.png`, `gtk-dialog-en-dark.png`, `gtk-dialog-es-light.png`, `gtk-dialog-es-dark.png`. Light and dark come from a small `LD_PRELOAD` helper that sets the libadwaita style manager color scheme before the app starts, so the app itself needs no theme option. `shot.sh` exits nonzero if a picture cannot be taken.

The machine does not have the `es_ES.UTF-8` locale generated, so the Spanish runs log one `Gtk-WARNING` about falling back to the C locale and GTK's own built-in strings (such as the close button tooltip) stay in English. The app's own table reads `LANG`, so the app's text is still Spanish. The automatic checks only fail on critical messages, not on that warning.

The app under test may lay out its widgets, name its CSS classes, or factor its code however it likes. The checks look only at what the accessibility tree exposes (roles and names) and at what happens when controls are used.

## Automatic checks (check.sh)

| # | Check line | What it verifies |
| :--- | :--- | :--- |
| 1 | `builds` | `make -C DIR` succeeds and produces the executable `photobackup`. |
| 2 | `runs 5 seconds in English with --dialog open, without crashing or a critical log message` | `./photobackup --dialog` with `LANG=en_US.UTF-8` shows a dialog named "New backup" within 8 seconds, the process is still alive after 5 more seconds, the dialog is still shown, and the app log has no `CRITICAL`, `Gtk-ERROR`, `GLib-GIO-ERROR` or segmentation fault. |
| 3 | `opens the dialog from the New backup button` | With no arguments, clicking the "New backup" button in the main window opens a showing dialog named "New backup". |
| 4 | `has Name, Source folder and Destination folder fields` | Inside the dialog, text fields (role `text` or `entry`) with the accessible names "Name", "Source folder" and "Destination folder" are shown. |
| 5 | `has a frequency choice set to Never by default` | Either all three names "Never", "Daily" and "Weekly" are shown as controls and "Never" is checked, pressed or selected; or a dropdown (combo box, pop-up button or button named "Frequency" or "Never") is shown whose visible value is "Never". Dropdown items that are not open are not exposed by GTK over AT-SPI, so for a dropdown design this check only proves the label and the default value; see the manual checks. |
| 6 | `has a Delete copies older than switch that starts off and turns on` | A switch, check box or toggle button named "Delete copies older than" is shown and is off; no visible field named "Days" exists while it is off; clicking it turns it on (checked or pressed). Whether the revealed Days field appears is checked by hand; see the note below. |
| 7 | `has Cancel and Create buttons` | Buttons named "Cancel" and "Create" are shown in the dialog. |
| 8 | `shows an error for an empty name` | Clicking "Create" with an empty form keeps the dialog open and makes new visible text appear in the app matching `name` (case-insensitive). |
| 9 | `Cancel closes the dialog` | Clicking "Cancel" closes the dialog within 3 seconds. |
| 10 | `shows an error when both folders are the same` | Reopens the dialog, types "Weekend trip" into Name and `/tmp/photos` into both folder fields, clicks "Create": the dialog stays open and new visible text appears matching one of `same`, `differ`, `equal`, `destination`, `folder`, `source`, `carpeta`, `destino`, `origen`, `igual`, `misma`, `mismo`, `distinta`, `distinto`. |
| 11 | `adds the backup to the list and closes for a valid form` | Reopens the dialog, types "Holiday photos" into Name, `/tmp/photos-source` into Source folder and `/tmp/photos-backup` into Destination folder, clicks "Create": the dialog closes within 3.5 seconds and the main window shows a visible row or label whose name contains "Holiday photos". |
| 12 | `runs 5 seconds in Spanish with --dialog open, without crashing or a critical log message` | Same as check 2 with `LANG=es_ES.UTF-8` and a dialog named "Nueva copia". |
| 13 | `Spanish: uses Spanish labels and a frequency choice set to Nunca` | With `LANG=es_ES.UTF-8`: fields "Nombre", "Carpeta de origen", "Carpeta de destino"; frequency choice showing "Nunca" (same rules as check 5, with "Frecuencia", "Nunca", "Diaria", "Semanal"); a switch named "Eliminar copias con más de" that starts off, has no visible "Días" field while off and turns on; buttons "Cancelar" and "Crear"; and no visible control named exactly like the English labels in the request table (Name, Source folder, Destination folder, Never, Daily, Weekly, Delete copies older than, Days, Cancel, Create). |
| 14 | `Spanish: shows an error for an empty name, and Cancelar closes the dialog` | Clicks "Crear" with an empty form: the dialog stays open and new visible text matches `nombre` (case-insensitive); clicking "Cancelar" then closes the dialog within 3 seconds. |

### Notes on what the automatic checks do not prove

- **Days field after turning the switch on.** libadwaita 1.9's `AdwSpinRow` draws its row on screen but does not expose itself (or its spin button) in the accessibility tree at all; this was confirmed with a separate minimal program. Because of that, check 6 confirms the switch and its off state but does not fail when no "Days" field appears in the tree. If the agent used a plain `GtkSpinButton` or `GtkEntry` inside an `AdwActionRow` or similar, the field does appear as a `spin button` or `text` named "Days", and the manual check below is then quick to confirm. Either way the reveal itself is a manual check.
- **Frequency options in a dropdown.** With `AdwComboRow` or `GtkDropDown`, only the selected value ("Never"/"Nunca") is in the tree while the popup is closed, and the control exposes no accessibility action that opens it. Check 5 and check 13 therefore verify the label and current value; confirming that "Daily" and "Weekly" ("Diaria" and "Semanal") exist and can be chosen is manual. With radio buttons, toggle buttons or a segmented control, all three names are visible and the default selection is checked automatically.
- **Error clarity.** Checks 8, 10 and 14 only prove that a new message appears and that it talks about the name or the folders. Whether the wording is clear and well placed is manual.
- **Error clearing and field states.** Not checked automatically; see manual checks.
- **Keyboard use, layout, contrast, clipping, dark and light appearance.** Not checked automatically; see manual checks and the pictures from `shot.sh`.

## Manual checks

Run these on the finished app, using `./shot.sh DIR OUT` for the pictures:

1. **Overall layout (English and Spanish, light and dark).** Open the dialog from `shot.sh` pictures or by running the app. Labels, fields, the frequency control, the switch, the buttons and the title are readable, aligned and not clipped. Spanish labels are longer ("Eliminar copias con más de", "Carpeta de destino"): check they are not cut off. In dark mode text and surfaces stay legible.
2. **Hierarchy and grouping.** The dialog reads as one form: the fields come first, the schedule options are recognizable as a group or clearly separated, and Cancel and Create sit together with Create marked as the main action.
3. **Frequency choices.** Open the frequency control (or look at the three options, if they are visible controls). Confirm Never, Daily and Weekly (Nunca, Diaria, Semanal) can each be chosen, the chosen one is visibly marked as selected, and the selected mark moves when another is chosen.
4. **Delete copies older than.** Turn the switch on: a number field labeled "Days" ("Días") appears, showing 30 by default, and accepts values from 1 to 365 (typing and the plus/minus buttons or spinner). Turn the switch off: the Days field disappears. Turn it on again and confirm the dialog does not overflow or clip.
5. **Errors are clear.** With an empty name, Create shows a message people can understand ("Enter a name..." or similar) in a visible place near the form or the buttons, and the dialog stays open. With the same folder in both fields, Create shows a message about the two folders. Correct the problem and Create succeeds without a stale error left behind. Check both languages.
6. **Valid Create and Cancel.** Creating a backup with valid values closes the dialog and adds a row showing the name and the folders. Creating a second backup adds another row. Cancel never adds a row, even after an error was shown.
7. **Keyboard.** Tab reaches every field, the frequency control, the switch, the Days field (when shown), Cancel and Create, with a visible focus indicator. Typing works in the text and number fields. Space toggles the switch and changes toggle options. Enter in a text field or on Create submits the form. Escape closes the dialog (if implemented).
8. **No regressions in the main window.** The empty state still shows "No backups yet" ("Aún no hay copias") before any backup exists, and the window title and the "New backup" button are unchanged in both languages.
