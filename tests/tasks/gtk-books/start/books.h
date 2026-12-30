#ifndef BOOKS_H
#define BOOKS_H

typedef enum {
    STATUS_READING,
    STATUS_FINISHED,
    STATUS_WANT_TO_READ
} BookStatus;

typedef struct {
    char title[200];
    char author[100];
    int total_pages;
    int pages_read;
    BookStatus status;
} Book;

/* Returns the in-memory list of books and stores how many there are. */
Book *books_list(int *count);

#endif
