#!/usr/bin/env bash
# Save pictures of the bilingual-page result in both languages, light and dark,
# at 360 and 1280 px wide.
#   tests/tasks/bilingual-page/shot.sh DIR OUT
set -u
if [ "$#" -lt 2 ]; then
  echo "usage: $0 DIR OUT" >&2
  exit 2
fi
HERE="$(cd "$(dirname "$0")" && pwd)"
exec node "$HERE/shot.mjs" "$1" "$2"
