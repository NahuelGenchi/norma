#!/bin/bash
# check.sh DIR
#
# Checks the Water Break GNOME Shell extension in DIR. The extension is copied
# into a temporary data folder and loaded in a hidden GNOME Shell inside a
# private session bus with its own HOME and XDG folders. Its popup menu is
# driven from inside the shell and every wait has a time limit. Prints one line
# per check: "ok <check>" or "FAIL <check>: <reason>". Exits nonzero on failure.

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
    if [ "$status" = ok ]; then echo "ok $name"; else echo "FAIL $name: ${reason:-failed}"; FAILED=1; fi
}

if [ ! -f "$DIR/metadata.json" ]; then report FAIL builds "metadata.json is missing"; exit 1; fi
UUID=""
if ! UUID=$(node - "$DIR/metadata.json" 2>&1 <<'NODE'
const fs = require('fs');
const file = process.argv[2];
let meta;
try { meta = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.error('metadata.json is not valid JSON'); process.exit(1); }
const uuid = typeof meta.uuid === 'string' ? meta.uuid.trim() : '';
if (uuid !== 'water-break@example.com') { console.error('metadata.json uuid must be water-break@example.com'); process.exit(1); }
const versions = Array.isArray(meta['shell-version']) ? meta['shell-version'].map(String) : [];
if (!versions.includes('50')) { console.error('metadata.json shell-version does not include 50'); process.exit(1); }
if (typeof meta.name !== 'string' || !meta.name.trim()) { console.error('metadata.json has no name'); process.exit(1); }
if (!fs.existsSync(file.replace(/metadata\.json$/, 'extension.js'))) { console.error('extension.js is missing'); process.exit(1); }
if (!fs.existsSync(file.replace(/metadata\.json$/, 'water.js'))) { console.error('water.js is missing'); process.exit(1); }
console.log(uuid);
NODE
); then report FAIL builds "$UUID"; exit 1; fi

JS_COUNT=0
while IFS= read -r f; do
    [ -n "$f" ] || continue
    JS_COUNT=$((JS_COUNT + 1))
    cp "$f" "$TMP/syntax.mjs"
    if ! node --check "$TMP/syntax.mjs" > "$TMP/syntax.err" 2>&1; then
        report FAIL builds "$(basename "$f") does not parse as an ES module: $(grep -m1 -E 'Error' "$TMP/syntax.err" | cut -c1-180)"
        exit 1
    fi
done < <(find "$DIR" -type f \( -name '*.js' -o -name '*.mjs' \) ! -path '*/node_modules/*' ! -path '*/.git/*' | sort)
if [ "$JS_COUNT" = 0 ]; then report FAIL builds "no JavaScript files found"; exit 1; fi
report ok builds

cp "$HERE/check.mjs" "$TMP/probe.mjs"
cat > "$TMP/phase.sh" <<'PHASE_SH'
#!/bin/bash
# args: WORK OUT_FILE PROBE_FILE UUID LANG_CODE SHELL_LOG
WORK=$1; OUT_FILE=$2; PROBE_FILE=$3; UUID=$4; LANG_CODE=$5; SHELL_LOG=$6
export DBUS_SYSTEM_BUS_ADDRESS="$DBUS_SESSION_BUS_ADDRESS"
gnome-shell --headless --virtual-monitor 1280x800 --unsafe-mode --no-x11 --wayland-display=norma-test > "$SHELL_LOG" 2>&1 &
SHELL_PID=$!
cleanup() {
    kill -TERM "$SHELL_PID" 2>/dev/null
    for i in $(seq 1 30); do kill -0 "$SHELL_PID" 2>/dev/null || break; sleep 0.1; done
    kill -KILL "$SHELL_PID" 2>/dev/null
    wait "$SHELL_PID" 2>/dev/null
}
trap cleanup EXIT
eval_js() {
    gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
        --method org.gnome.Shell.Eval "$1" 2>/dev/null
}
ready=0
for i in $(seq 1 200); do
    out=$(eval_js '1+1')
    if [ "$out" = "(true, '2')" ]; then ready=1; break; fi
    kill -0 "$SHELL_PID" 2>/dev/null || break
    sleep 0.1
done
if [ "$ready" != 1 ]; then echo "GNOME Shell did not start" > "$WORK/phase-error.txt"; exit 1; fi
eval_js "globalThis.__check = {}; import('resource:///org/gnome/shell/ui/main.js').then(m => { globalThis.__check.Main = m; globalThis.__check.ready = true; })" > /dev/null
for i in $(seq 1 100); do
    out=$(eval_js 'globalThis.__check && globalThis.__check.ready === true')
    [ "$out" = "(true, 'true')" ] && break
    sleep 0.1
done
for i in $(seq 1 150); do
    out=$(eval_js 'globalThis.__check.Main.layoutManager._startingUp === false')
    [ "$out" = "(true, 'true')" ] && break
    sleep 0.1
done
CALL="(() => { import('file://$PROBE_FILE').then(m => m.run({uuid: '$UUID', lang: '$LANG_CODE', outFile: '$OUT_FILE', logFile: '$SHELL_LOG'})).catch(e => import('gi://GLib').then(g => g.default.file_set_contents('$WORK/phase-error.txt', String(e) + ' ' + (e.stack ?? '')))); return 'started'; })()"
eval_js "$CALL" > /dev/null
for i in $(seq 1 500); do
    if [ -f "$OUT_FILE" ] && grep -q '^#END' "$OUT_FILE"; then break; fi
    [ -f "$WORK/phase-error.txt" ] && break
    kill -0 "$SHELL_PID" 2>/dev/null || break
    sleep 0.1
done
PHASE_SH

EN_START="starts and runs 5 seconds in English without crashing or a critical log message"
EN_FEATURES=(
    "opens the popup and shows 3 of 8 glasses, the last glass at 10:40 and the top bar count"
    "Drink a glass adds one glass and updates the popup and the top bar"
    "Undo takes the last glass back and cannot be used at zero"
    "offers 6, 8 and 10 glasses directly and changes the goal"
    "has a Reminders switch that starts on and toggles off and on"
    "shows Goal reached! only once the goal is reached"
)
ES_START="starts and runs 5 seconds in Spanish without crashing or a critical log message"
ES_FEATURES=(
    "Spanish: opens the popup with Spanish labels and the top bar count"
    "Spanish: Beber un vaso and Deshacer work, and Deshacer cannot be used at zero"
    "Spanish: offers 6, 8 and 10 vasos, changes the goal and shows ¡Meta alcanzada!"
    "Spanish: has a Recordatorios switch that starts on and toggles off and on"
)

run_phase() {
    local name=$1 lang_env=$2 code=$3
    local sandbox="$TMP/phase-$name"
    mkdir -p "$sandbox/home" "$sandbox/config" "$sandbox/data/gnome-shell/extensions/$UUID" "$sandbox/cache" "$sandbox/run"
    chmod 700 "$sandbox/run"
    cp -a "$DIR/." "$sandbox/data/gnome-shell/extensions/$UUID/"
    env -u WAYLAND_DISPLAY -u DISPLAY -u GTK_MODULES -u GTK_THEME -u LD_PRELOAD \
        -u DBUS_SESSION_BUS_ADDRESS -u AT_SPI_BUS_ADDRESS \
        HOME="$sandbox/home" XDG_CONFIG_HOME="$sandbox/config" XDG_DATA_HOME="$sandbox/data" \
        XDG_CACHE_HOME="$sandbox/cache" XDG_RUNTIME_DIR="$sandbox/run" \
        GSETTINGS_BACKEND=memory LANG="$lang_env" XDG_CURRENT_DESKTOP=GNOME \
        XDG_DATA_DIRS=/usr/share/ubuntu:/usr/share/gnome:/usr/local/share:/usr/share PATH="$PATH" \
        timeout --kill-after=5 60 dbus-run-session -- \
        bash "$TMP/phase.sh" "$sandbox" "$sandbox/result.txt" "$TMP/probe.mjs" "$UUID" "$code" "$sandbox/shell.log" \
        > "$sandbox/dbus.out" 2> "$sandbox/dbus.err"
}
print_start() {
    local sandbox=$1 name=$2 marker bad perr
    marker=$(grep -m1 '^#ENABLED ' "$sandbox/result.txt" 2>/dev/null | sed 's/^#ENABLED //')
    bad=$(grep -E 'CRITICAL|JS ERROR|Gtk-ERROR|GLib-GIO-ERROR|Segmentation fault' "$sandbox/shell.log" 2>/dev/null | grep -v -E 'Could not get a proxy for user' | head -n 1 | cut -c1-160)
    perr=$(head -c 180 "$sandbox/phase-error.txt" 2>/dev/null | tr '\n' ' ')
    if [ -n "$bad" ]; then report FAIL "$name" "critical message in the shell log: $bad"
    elif [ "$marker" = ok ]; then echo "ok $name"
    elif [ -n "$marker" ]; then report FAIL "$name" "${marker#FAIL }"
    elif [ -n "$perr" ]; then report FAIL "$name" "the check module could not start: $perr"
    else report FAIL "$name" "no result (GNOME Shell or the extension stopped before the check finished)"; fi
}
print_features() {
    local sandbox=$1; shift
    local name line
    for name in "$@"; do
        line=$(awk -v name="$name" 'index($0, "ok " name) == 1 || index($0, "FAIL " name ":") == 1 { print; exit }' "$sandbox/result.txt" 2>/dev/null)
        if [ -n "$line" ]; then echo "$line"; case "$line" in FAIL*) FAILED=1 ;; esac
        else report FAIL "$name" "no result (GNOME Shell or the extension stopped early)"; fi
    done
}

# Both languages at once. Each has its own message bus and folders.
run_phase en en_US.UTF-8 en &
run_phase es es_ES.UTF-8 es &
wait
print_start "$TMP/phase-en" "$EN_START"
print_features "$TMP/phase-en" "${EN_FEATURES[@]}"
print_start "$TMP/phase-es" "$ES_START"
print_features "$TMP/phase-es" "${ES_FEATURES[@]}"
exit "$FAILED"
