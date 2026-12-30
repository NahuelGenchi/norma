#!/usr/bin/env bash
# Run the automatic checks for the bakery-orders task on a copy of the project.
#   tests/tasks/bakery-orders/check.sh DIR
set -u
if [ "$#" -lt 1 ]; then
  echo "usage: $0 DIR" >&2
  exit 2
fi
HERE="$(cd "$(dirname "$0")" && pwd)"
exec node "$HERE/check.mjs" "$1"
