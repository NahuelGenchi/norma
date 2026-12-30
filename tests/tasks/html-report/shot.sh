#!/bin/sh
# Saves pictures of the result in OUT.
#   tests/tasks/html-report/shot.sh DIR OUT
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec node "$here/shot.mjs" "$@"
