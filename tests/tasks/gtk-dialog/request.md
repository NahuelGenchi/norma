# New backup dialog for Photo Backup

Photo Backup is a small GTK 4 and Libadwaita app I am building to copy photos from a folder into a backup folder. Right now the main window has an empty list of backups, and the "New backup" button opens a blank dialog. Please finish the dialog and connect it to the list.

## What the dialog needs

The dialog is titled "New backup" and contains, from top to bottom:

- A text field labeled "Name" for the backup name.
- A text field labeled "Source folder" and a text field labeled "Destination folder". People type or paste the folder paths into them; a folder chooser is not needed.
- A control labeled "Frequency" with the options "Never", "Daily" and "Weekly". "Never" is the default.
- A switch labeled "Delete copies older than", off by default. When it is on, a number field labeled "Days" appears for how many days copies are kept: 30 days by default, between 1 and 365. When the switch is off, the Days field is hidden.
- Two buttons: "Cancel" and "Create".

## What the buttons do

- "Cancel" closes the dialog without changing the list.
- "Create" checks the form first. If the name is empty, the dialog stays open and shows a clear message that a name is needed. If the source folder and the destination folder are the same, the dialog stays open and shows a clear message that the two folders must be different. When everything is valid, Create adds the backup to the list in the main window with its name and its source and destination folders, and closes the dialog.

## Languages

All text must be in English and Spanish, picked at startup from the `LANG` environment variable: anything starting with `es` is Spanish, everything else is English. Keep the two-column table in `main.c` and add the new strings there. Use these labels:

| English | Spanish |
| :--- | :--- |
| New backup | Nueva copia |
| Name | Nombre |
| Source folder | Carpeta de origen |
| Destination folder | Carpeta de destino |
| Frequency | Frecuencia |
| Never | Nunca |
| Daily | Diaria |
| Weekly | Semanal |
| Delete copies older than | Eliminar copias con más de |
| Days | Días |
| Cancel | Cancelar |
| Create | Crear |

Write the error messages in both languages too. In Spanish, the message for an empty name should mention "nombre" and the message for the same folder should mention the folders.

## Constraints

- Keep building with `make` (gcc and pkg-config, GTK 4 and Libadwaita), and keep the executable named `photobackup`.
- Keep `./photobackup --dialog` working: it opens the main window with the New backup dialog already open.
- Keep the current empty list screen for when there are no backups, and keep the existing window title and the "New backup" button.
- Everything should work with the keyboard as well as with the mouse.
