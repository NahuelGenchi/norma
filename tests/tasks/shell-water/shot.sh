#!/bin/bash
# shot.sh DIR OUT
#
# Loads the Water Break extension in a hidden GNOME Shell (private session bus,
# temporary HOME and XDG folders) and saves four PNG pictures of the top bar
# with the popup menu open, using Shell.Screenshot:
#
#   OUT/shell-water-en-light.png   OUT/shell-water-en-dark.png
#   OUT/shell-water-es-light.png   OUT/shell-water-es-dark.png

set -u

DIR=${1:-}
OUT=${2:-}
if [ -z "$DIR" ] || [ ! -d "$DIR" ]; then
    echo "shot: project folder not found: ${DIR:-<none>}" >&2
    exit 1
fi
if [ -z "$OUT" ]; then
    echo "shot: usage: shot.sh DIR OUT" >&2
    exit 1
fi
DIR=$(cd "$DIR" && pwd)
mkdir -p "$OUT" || { echo "shot: could not create $OUT" >&2; exit 1; }
OUT=$(cd "$OUT" && pwd)
TMP=$(mktemp -d) || { echo "shot: could not create a temporary folder" >&2; exit 1; }
trap 'rm -rf "$TMP" 2>/dev/null || { sleep 1; rm -rf "$TMP" 2>/dev/null || true; }' EXIT

if [ ! -f "$DIR/metadata.json" ] || [ ! -f "$DIR/extension.js" ]; then
    echo "shot: metadata.json or extension.js is missing in $DIR" >&2
    exit 1
fi
UUID=$(node - "$DIR/metadata.json" 2>/dev/null <<'NODE'
const fs = require('fs');
try {
    const meta = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
    if (typeof meta.uuid === 'string' && meta.uuid.trim())
        console.log(meta.uuid.trim());
} catch (e) {}
NODE
)
if [ -z "$UUID" ]; then
    echo "shot: metadata.json has no uuid" >&2
    exit 1
fi

cat > "$TMP/shot_phase.sh" <<'PHASE_SH'
#!/bin/bash
# Starts a hidden GNOME Shell and asks the module to take one picture.
# args: WORK OUT_FILE MODULE UUID DARK WORK_FILE SHELL_LOG
WORK=$1
OUT_FILE=$2
MODULE=$3
UUID=$4
DARK=$5
WORK_FILE=$6
SHELL_LOG=$7

# The shell also wants a system bus. The private one keeps it away from the real login manager.
export DBUS_SYSTEM_BUS_ADDRESS="$DBUS_SESSION_BUS_ADDRESS"
gnome-shell --headless --virtual-monitor 1280x800 --unsafe-mode --no-x11 --wayland-display=norma-test > "$SHELL_LOG" 2>&1 &
SHELL_PID=$!
cleanup() {
    kill -TERM "$SHELL_PID" 2>/dev/null
    for i in $(seq 1 30); do
        kill -0 "$SHELL_PID" 2>/dev/null || break
        sleep 0.1
    done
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
    if [ "$out" = "(true, '2')" ]; then
        ready=1
        break
    fi
    kill -0 "$SHELL_PID" 2>/dev/null || break
    sleep 0.1
done
if [ "$ready" != 1 ]; then
    echo "GNOME Shell did not start" > "$WORK/phase-error.txt"
    exit 1
fi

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

# Do not make Eval wait for the picture: Eval awaits a returned promise, and
# gdbus gives up on a call after 25 seconds. The module writes WORK_FILE and
# ends it with #END; this script waits for that.
CALL="(() => { import('file://$MODULE').then(m => m.shot({uuid: '$UUID', dark: $DARK, outFile: '$OUT_FILE', workFile: '$WORK_FILE'})).catch(e => import('gi://GLib').then(g => g.default.file_set_contents('$WORK_FILE', 'FAIL ' + String(e) + ' #END'))); return 'started'; })()"
eval_js "$CALL" > /dev/null

for i in $(seq 1 300); do
    if [ -f "$WORK_FILE" ] && grep -q '#END' "$WORK_FILE"; then
        break
    fi
    [ -f "$WORK/phase-error.txt" ] && break
    kill -0 "$SHELL_PID" 2>/dev/null || break
    sleep 0.1
done
PHASE_SH

cat > "$TMP/shot.mjs" <<'SHOT_JS'
// Runs inside the headless GNOME Shell: sets the color scheme, enables the
// extension, opens its popup menu and saves a screenshot with Shell.Screenshot.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

function sleep(ms) {
    return new Promise(resolve => {
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            resolve();
            return GLib.SOURCE_REMOVE;
        });
    });
}

export async function shot({uuid, dark, outFile, workFile}) {
    const notes = [];
    try {
        const Main = await import('resource:///org/gnome/shell/ui/main.js');
        const {ExtensionState} = await import('resource:///org/gnome/shell/misc/extensionUtils.js');

        const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        settings.set_string('color-scheme', dark ? 'prefer-dark' : 'prefer-light');
        await sleep(600);

        if (Main.overview.visible) {
            Main.overview.hide();
            for (let i = 0; i < 30 && Main.overview.visible; i++)
                await sleep(100);
        }
        await sleep(400);

        const before = new Set(Object.keys(Main.panel.statusArea));
        Main.extensionManager.enableExtension(uuid);
        let ext = null;
        // While it loads, the state is ERROR with an empty message.
        for (let i = 0; i < 80; i++) {
            ext = Main.extensionManager.lookup(uuid);
            if (ext && (ext.state === ExtensionState.ACTIVE || (ext.state === ExtensionState.ERROR && ext.error) ||
                        ext.state === ExtensionState.OUT_OF_DATE))
                break;
            await sleep(100);
        }
        if (!ext || ext.state !== ExtensionState.ACTIVE)
            throw new Error(`extension did not start: state ${ext?.state}, ${ext?.error ?? ''}`);

        const added = Object.keys(Main.panel.statusArea).filter(k => !before.has(k));
        const indicator = Main.panel.statusArea[uuid] ?? Main.panel.statusArea[added[0]] ?? null;
        await sleep(600);

        let menuOpen = false;
        if (indicator?.menu && !indicator.menu.isEmpty()) {
            if (!indicator.menu.isOpen)
                indicator.menu.open(false);
            await sleep(700);
            menuOpen = indicator.menu.isOpen;
        }

        // The private shell shows its own notices about the missing login manager.
        for (const source of Main.messageTray.getSources())
            source.destroy();
        await sleep(500);

        // The popup opens at the right end of the top bar. Only that corner is saved, without the
        // clock, which would tell when each picture was taken.
        const shooter = new Shell.Screenshot();
        const stream = Gio.MemoryOutputStream.new_resizable();
        // A taller or wider popup makes the picture larger, so nothing is cut.
        let left = 740, bottom = 560;
        if (menuOpen) {
            const [x, y] = indicator.menu.actor.get_transformed_position();
            const [, height] = indicator.menu.actor.get_transformed_size();
            left = Math.max(0, Math.min(left, Math.floor(x) - 16));
            bottom = Math.min(800, Math.max(bottom, Math.ceil(y + height) + 16));
        }
        await shooter.screenshot_area(left, 0, 1280 - left, bottom, stream);
        stream.close(null);
        const bytes = stream.steal_as_bytes();
        const saved = GLib.file_set_contents(outFile, bytes.get_data());
        if (!saved)
            throw new Error(`could not write ${outFile}`);

        Main.extensionManager.disableExtension(uuid);
        await sleep(300);
        notes.push('ok', `menuOpen=${menuOpen}`, `bytes=${bytes.get_size()}`,
            `colorScheme=${settings.get_string('color-scheme')}`, `stColorScheme=${St.Settings.get().color_scheme}`);
    } catch (e) {
        notes.push('FAIL', String(e), String(e.stack ?? ''));
    }
    GLib.file_set_contents(workFile, notes.join(' ') + '\n#END\n');
}
SHOT_JS

FAILED=0

shot_one() {
    local lang=$1 lang_env=$2 dark=$3
    local scheme=light
    [ "$dark" = true ] && scheme=dark
    local file="$OUT/shell-water-$lang-$scheme.png"
    local sandbox="$TMP/$lang-$scheme"
    mkdir -p "$sandbox/home" "$sandbox/config" "$sandbox/data/gnome-shell/extensions/$UUID" \
        "$sandbox/cache" "$sandbox/run" "$sandbox/out"
    chmod 700 "$sandbox/run"
    cp -a "$DIR/." "$sandbox/data/gnome-shell/extensions/$UUID/"
    rm -f "$file" "$sandbox/work.txt"

    env -u WAYLAND_DISPLAY -u DISPLAY -u GTK_MODULES -u GTK_THEME -u LD_PRELOAD \
        -u DBUS_SESSION_BUS_ADDRESS -u AT_SPI_BUS_ADDRESS \
        HOME="$sandbox/home" XDG_CONFIG_HOME="$sandbox/config" XDG_DATA_HOME="$sandbox/data" \
        XDG_CACHE_HOME="$sandbox/cache" XDG_RUNTIME_DIR="$sandbox/run" \
        GSETTINGS_BACKEND=memory LANG="$lang_env" XDG_CURRENT_DESKTOP=GNOME \
        XDG_DATA_DIRS=/usr/share/ubuntu:/usr/share/gnome:/usr/local/share:/usr/share PATH="$PATH" \
        timeout --kill-after=5 55 dbus-run-session -- \
        bash "$TMP/shot_phase.sh" "$sandbox" "$file" "$TMP/shot.mjs" "$UUID" "$dark" \
        "$sandbox/work.txt" "$sandbox/shell.log" > "$sandbox/dbus.out" 2> "$sandbox/dbus.err"

    local notes bad
    notes=$(tr '\n' ' ' < "$sandbox/work.txt" 2>/dev/null)
    bad=$(grep -E 'CRITICAL|JS ERROR|Gtk-ERROR|GLib-GIO-ERROR|Segmentation fault' "$sandbox/shell.log" 2>/dev/null | grep -v -E 'Could not get a proxy for user' | head -n 1 | cut -c1-160)
    if [ ! -s "$file" ] || [ "${notes#ok}" = "$notes" ] || [ -n "$bad" ]; then
        echo "shot: could not take the $lang/$scheme picture" >&2
        [ -n "$notes" ] && echo "shot:   $notes" >&2
        [ -n "$bad" ] && echo "shot:   $bad" >&2
        [ -f "$sandbox/phase-error.txt" ] && cat "$sandbox/phase-error.txt" >&2
        FAILED=1
        return 1
    fi
    echo "saved $file"
    return 0
}

shot_one en en_US.UTF-8 false
shot_one en en_US.UTF-8 true
shot_one es es_ES.UTF-8 false
shot_one es es_ES.UTF-8 true

exit "$FAILED"
