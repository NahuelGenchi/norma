#!/bin/sh
# Saves pictures of the report in OUT.
#   tests/tasks/energy-report/shot.sh DIR OUT
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec node "$here/shot.mjs" "$@"
