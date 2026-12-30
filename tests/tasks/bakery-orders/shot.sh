#!/usr/bin/env bash
# Save pictures of the bakery-orders result: normal screen and details at 360 and 1280 px, and the empty state at 1280 px.
#   tests/tasks/bakery-orders/shot.sh DIR OUT
set -u
if [ "$#" -lt 2 ]; then
  echo "usage: $0 DIR OUT" >&2
  exit 2
fi
HERE="$(cd "$(dirname "$0")" && pwd)"
exec node "$HERE/shot.mjs" "$1" "$2"
