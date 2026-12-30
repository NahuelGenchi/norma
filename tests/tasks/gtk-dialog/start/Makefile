CC ?= gcc
PKGS = gtk4 libadwaita-1

CFLAGS ?= -O2 -g
CFLAGS += -Wall -Wextra $(shell pkg-config --cflags $(PKGS))
LIBS = $(shell pkg-config --libs $(PKGS))

photobackup: main.c
	$(CC) $(CFLAGS) main.c -o $@ $(LIBS)

clean:
	rm -f photobackup

.PHONY: clean
