#!/bin/sh
# Runs the automatic checks on a copy of the finished task folder.
#   tests/tasks/energy-report/check.sh DIR
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec node "$here/check.mjs" "$@"
