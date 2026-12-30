# Reading Log

A small GTK 4 and Libadwaita app for keeping track of books. For now the main window only lists the book titles as plain labels in a column.

## Build

Needs `gcc`, `pkg-config`, GTK 4 and Libadwaita development files (made with GTK 4.22 and Libadwaita 1.9).

```sh
make
```

## Run

```sh
./readinglog
```

The `--empty` and `--add` options are accepted but not implemented yet.

The books live in `books.c` (title, author, total pages, pages read and status). The interface text comes from a small table in `main.c` with an English and a Spanish column. The `LANG` environment variable picks the language (anything starting with `es` is Spanish, everything else is English).
