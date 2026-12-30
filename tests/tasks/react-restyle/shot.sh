#!/usr/bin/env bash
# Save pictures of the react-restyle result: full, empty and dialog, at 360 and 1280 px.
#   tests/tasks/react-restyle/shot.sh DIR OUT
set -u
if [ "$#" -lt 2 ]; then
  echo "usage: $0 DIR OUT" >&2
  exit 2
fi
HERE="$(cd "$(dirname "$0")" && pwd)"
exec node "$HERE/shot.mjs" "$1" "$2"
