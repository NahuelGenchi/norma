# Finish Reading Log

Reading Log is a small GTK 4 and Libadwaita book tracker in C. The window currently lists only titles as plain labels. Please finish the window and its forms using the eight books in `books.c` (title, author, total pages, pages read, status: Reading, Finished or Want to read).

## What the window needs

- Show the books grouped or filtered by status, either all three sections at once or with tabs or buttons named Reading, Finished and Want to read. Each book shows its title, author and progress in pages and percent, for example "120 / 300 pages (40%)" ("120 / 300 páginas (40%)" in Spanish).
- A count of books finished this year, written as "Finished this year: 2" ("Terminados este año: 2"). It starts at 2 for the Finished books in `books.c` and goes up when a book moves to Finished.
- Each Reading book has an "Add pages" button. It opens a form with a text field labeled "Pages", plus "Add" and "Cancel". Add adds that number to the pages read, updates the progress and percent, and closes the form; pages never go above the total. Reaching the total moves the book to Finished and raises the count.
- An "Add book" button opens a dialog titled "Add book" with text fields "Title", "Author" and "Total pages", and "Cancel" and "Add". Author may be empty. If the title is empty or the total pages are zero or less, Add keeps the dialog open with a clear message. English messages mention "title" or "pages"; Spanish messages mention "título" or "páginas". When valid, Add closes the dialog and adds the book with 0 pages read in Want to read.
- With no books, show a friendly empty screen with the title and hint below instead of the list.

## Options

- `./readinglog --empty` opens the window with no books, showing the empty screen.
- `./readinglog --add` opens the window with the Add book dialog already open.

## Languages

All text must be in English and Spanish, picked at startup from `LANG`: anything starting with `es` is Spanish, everything else is English. Keep the two-column table in `main.c` and add the new strings there. Use these labels:

| English | Spanish |
| :--- | :--- |
| Reading Log | Registro de lectura |
| Reading | Leyendo |
| Finished | Terminados |
| Want to read | Por leer |
| Add pages | Añadir páginas |
| Pages | Páginas |
| Add | Añadir |
| Cancel | Cancelar |
| Add book | Añadir libro |
| Title | Título |
| Author | Autor |
| Total pages | Páginas totales |
| Finished this year: 2 (the number changes) | Terminados este año: 2 (el número cambia) |
| No books yet | Aún no hay libros |
| Add your first book to start your reading log. | Añade tu primer libro para empezar tu registro de lectura. |

## Constraints

- Keep building with `make` (gcc and pkg-config, GTK 4 and Libadwaita), executable named `readinglog`.
- Keep the books in memory in `books.c`; no files or database.
- Keep the window title and the two-column `LANG` table.
- Everything should work with the keyboard as well as the mouse.
