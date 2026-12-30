#!/usr/bin/env bash
# Run the automatic checks for the react-restyle task on a copy of the project.
#   tests/tasks/react-restyle/check.sh DIR
set -u
if [ "$#" -lt 1 ]; then
  echo "usage: $0 DIR" >&2
  exit 2
fi
HERE="$(cd "$(dirname "$0")" && pwd)"
exec node "$HERE/check.mjs" "$1"
