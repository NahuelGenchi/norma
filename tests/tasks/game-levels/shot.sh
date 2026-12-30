#!/bin/sh
# Saves pictures of the level choice in OUT.
#   tests/tasks/game-levels/shot.sh DIR OUT
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec node "$here/shot.mjs" "$@"
