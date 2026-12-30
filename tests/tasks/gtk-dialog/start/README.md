# Photo Backup

A small GTK 4 and Libadwaita app for copying photos from a source folder into a backup folder. For now the main window has an empty list of backups, and the "New backup" button opens an empty dialog.

## Build

Needs `gcc`, `pkg-config`, GTK 4 and Libadwaita development files (made with GTK 4.22 and Libadwaita 1.9).

```sh
make
```

## Run

```sh
./photobackup
./photobackup --dialog
```

`--dialog` opens the window with the New backup dialog already open.

The interface text comes from a small table in `main.c` with an English and a Spanish column. The `LANG` environment variable picks the language (anything starting with `es` is Spanish, everything else is English).
