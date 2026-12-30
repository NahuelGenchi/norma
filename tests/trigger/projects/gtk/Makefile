CC ?= cc
PKG_CONFIG ?= pkg-config

CFLAGS ?= -O2 -Wall -Wextra
CFLAGS += $(shell $(PKG_CONFIG) --cflags gtk4)
LDLIBS += $(shell $(PKG_CONFIG) --libs gtk4)

all: notes

notes: notes.c
	$(CC) $(CFLAGS) -o $@ $< $(LDLIBS)

clean:
	rm -f notes

.PHONY: all clean
