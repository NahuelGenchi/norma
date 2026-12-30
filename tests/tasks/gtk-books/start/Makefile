CC ?= gcc
PKGS = gtk4 libadwaita-1

CFLAGS ?= -O2 -g
CFLAGS += -Wall -Wextra $(shell pkg-config --cflags $(PKGS))
LIBS = $(shell pkg-config --libs $(PKGS))

readinglog: main.c books.c books.h
	$(CC) $(CFLAGS) main.c books.c -o $@ $(LIBS)

clean:
	rm -f readinglog *.o

.PHONY: clean
