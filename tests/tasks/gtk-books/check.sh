#!/bin/bash
# check.sh DIR
#
# Builds Reading Log in DIR and runs it on a private X display inside a private
# session bus with its own HOME and XDG folders. It drives the app through the
# accessibility tree (AT-SPI) and prints one line per check:
# "ok <check>" or "FAIL <check>: <reason>". Exits nonzero if any check fails.

set -u

DIR=${1:-}
if [ -z "$DIR" ] || [ ! -d "$DIR" ]; then
    echo "FAIL builds: folder not found: ${DIR:-<none>}"
    exit 1
fi
DIR=$(cd "$DIR" && pwd)
HERE=$(cd "$(dirname "$0")" && pwd)
TMP=$(mktemp -d) || { echo "FAIL builds: could not create a temporary folder"; exit 1; }
FAILED=0
cleanup() { rm -rf "$TMP" 2>/dev/null || { sleep 1; rm -rf "$TMP" 2>/dev/null || true; }; }
trap cleanup EXIT

report() {
    local status=$1 name=$2 reason=${3:-}
    if [ "$status" = ok ]; then
        echo "ok $name"
    else
        echo "FAIL $name: ${reason:-failed}"
        FAILED=1
    fi
}

if ! make -C "$DIR" > "$TMP/build.out" 2>&1; then
    report FAIL builds "make failed"
    sed 's/^/    /' "$TMP/build.out" | tail -n 15
    exit 1
fi
APP=""
if [ -x "$DIR/readinglog" ] && [ ! -d "$DIR/readinglog" ]; then
    APP="$DIR/readinglog"
else
    APP=$(find "$DIR" -maxdepth 2 -type f -perm -u+x ! -name '*.sh' ! -name '*.py' ! -name 'Makefile' 2>/dev/null | sort | head -n 1)
fi
if [ -z "$APP" ]; then
    report FAIL builds "make succeeded but no executable named readinglog was found"
    exit 1
fi
report ok builds

# Answers for AdwSpinRow number fields, which the accessibility tree leaves out.
SPIN=""
if gcc -shared -fPIC "$HERE/spin.c" -o "$TMP/spin.so" $(pkg-config --cflags libadwaita-1) -ldl > "$TMP/spin.out" 2>&1; then
    SPIN="$TMP/spin.so"
else
    echo "note: could not build the number field helper; fields built with AdwSpinRow will not be found" >&2
fi

run_probe() {
    local mode=$1 display=$2
    local sandbox="$TMP/sandbox-$mode"
    mkdir -p "$sandbox/home" "$sandbox/config" "$sandbox/data" "$sandbox/cache" "$sandbox/run" "$sandbox/work"
    chmod 700 "$sandbox/run"
    env -u WAYLAND_DISPLAY -u DISPLAY -u GTK_MODULES -u GTK_THEME -u LD_PRELOAD \
        -u DBUS_SESSION_BUS_ADDRESS -u AT_SPI_BUS_ADDRESS \
        HOME="$sandbox/home" XDG_CONFIG_HOME="$sandbox/config" XDG_DATA_HOME="$sandbox/data" \
        XDG_CACHE_HOME="$sandbox/cache" XDG_RUNTIME_DIR="$sandbox/run" \
        GSETTINGS_BACKEND=memory GDK_BACKEND=x11 GTK_A11Y=atspi LANG=en_US.UTF-8 \
        CHECK_MODE="$mode" CHECK_SPIN="$SPIN" XDG_CURRENT_DESKTOP=GNOME \
        XDG_DATA_DIRS=/usr/share/ubuntu:/usr/share/gnome:/usr/local/share:/usr/share PATH="$PATH" \
        timeout --kill-after=5 75 dbus-run-session -- \
        xvfb-run -n "$display" -a -s "-screen 0 1280x900x24 -nolisten local" \
        gjs -m "$HERE/check.mjs" "$APP" "$DIR" "$sandbox/work" \
        > "$sandbox/probe.out" 2> "$sandbox/probe.err"
}

print_checks() {
    local file=$1
    shift
    local name line
    for name in "$@"; do
        line=$(awk -v name="$name" 'index($0, "ok " name) == 1 || index($0, "FAIL " name ":") == 1 { print; exit }' "$file" 2>/dev/null)
        if [ -n "$line" ]; then
            echo "$line"
            case "$line" in FAIL*) FAILED=1 ;; esac
        else
            report FAIL "$name" "no result (the app or the check stopped early)"
        fi
    done
}

EN_CHECKS=(
    "runs 5 seconds in English with --add, without crashing or a critical log message"
    "--add opens the Add book dialog with Title, Author, Total pages, Cancel and Add"
    "shows the eight books with status, author and progress"
    "shows Finished this year: 2"
    "Add pages updates a Reading book's progress and percent"
    "reaching the last page moves a book to Finished and updates the count to 3"
    "Add book shows an error for an empty title and for pages not above zero"
    "Cancel closes the Add book dialog without adding a book"
    "Add adds a valid book to the list and closes the dialog"
    "--empty shows the friendly empty screen"
)
ES_CHECKS=(
    "runs 5 seconds in Spanish with --add, without crashing or a critical log message"
    "Spanish: uses Spanish labels and the Add book dialog"
    "Spanish: shows errors for an empty title and pages not above zero, and Cancelar closes the dialog"
)

# Both languages at once, each on its own display. The number is random and "-nolisten local" keeps
# the display out of the name space that every sandbox shares, so nothing running beside it can meet it.
NUMBER=$((RANDOM % 20000 + 1000))
run_probe en "$NUMBER" &
EN_PID=$!
run_probe es "$((NUMBER + 1))" &
wait "$EN_PID" "$!"
print_checks "$TMP/sandbox-en/work/result.txt" "${EN_CHECKS[@]}"
print_checks "$TMP/sandbox-es/work/result.txt" "${ES_CHECKS[@]}"

exit "$FAILED"
