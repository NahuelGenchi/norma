#include "books.h"

#include <stddef.h>

/* Eight made-up books, in memory only. */
static Book books[] = {
    {"The Lantern of Quiet Streets", "Mara Vell", 300, 120, STATUS_READING},
    {"A Field Guide to Small Weather", "Tomas Iriarte", 160, 48, STATUS_READING},
    {"Seven Kitchens of the North Wind", "Clara Mendes", 350, 210, STATUS_READING},
    {"Paper Boats at Dawn", "Ines Calder", 220, 220, STATUS_FINISHED},
    {"The Orchard Keeper's Ledger", "Ruben Salas", 180, 180, STATUS_FINISHED},
    {"An Atlas of Imaginary Rivers", "Nerea Prats", 280, 0, STATUS_WANT_TO_READ},
    {"The Long and Winding Road Through the Valley of Forgotten Lanterns and Paper Cranes",
     "Elias North", 420, 0, STATUS_WANT_TO_READ},
    {"A Winter of Small Repairs", "Julia Arce", 360, 0, STATUS_WANT_TO_READ},
};

Book *books_list(int *count)
{
    if (count != NULL)
        *count = (int)(sizeof(books) / sizeof(books[0]));
    return books;
}
