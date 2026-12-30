#!/bin/bash
# check.sh DIR
#
# Checks the Focus Timer GNOME Shell extension in DIR. The extension is copied
# into a temporary data folder and loaded in a hidden GNOME Shell that runs
# inside a private session bus with its own HOME and XDG folders. Its popup
# menu is driven from inside the shell and every wait has a time limit.
# Prints one line per check: "ok <check>" or "FAIL <check>: <reason>".
# Exits nonzero if any check fails.

set -u

DIR=${1:-}
if [ -z "$DIR" ] || [ ! -d "$DIR" ]; then
    echo "FAIL builds: folder not found: ${DIR:-<none>}"
    exit 1
fi
DIR=$(cd "$DIR" && pwd)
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

# ---------------------------------------------------------------- build -----
# There is no compile step: the build check validates metadata.json and parses
# every JavaScript file as an ES module.

if [ ! -f "$DIR/metadata.json" ]; then
    report FAIL builds "metadata.json is missing"
    exit 1
fi

UUID=""
if ! UUID=$(node - "$DIR/metadata.json" 2>&1 <<'NODE'
const fs = require('fs');
const file = process.argv[2];
let meta;
try {
    meta = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (e) {
    console.error('metadata.json is not valid JSON');
    process.exit(1);
}
const uuid = typeof meta.uuid === 'string' ? meta.uuid.trim() : '';
if (!/^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+$/.test(uuid)) {
    console.error('metadata.json has no valid uuid');
    process.exit(1);
}
const versions = Array.isArray(meta['shell-version']) ? meta['shell-version'].map(String) : [];
if (!versions.includes('50')) {
    console.error('metadata.json shell-version does not include 50');
    process.exit(1);
}
if (typeof meta.name !== 'string' || !meta.name.trim()) {
    console.error('metadata.json has no name');
    process.exit(1);
}
console.log(uuid);
NODE
); then
    report FAIL builds "$UUID"
    exit 1
fi

if [ ! -f "$DIR/extension.js" ]; then
    report FAIL builds "extension.js is missing"
    exit 1
fi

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

if [ "$JS_COUNT" = 0 ]; then
    report FAIL builds "no JavaScript files found"
    exit 1
fi
report ok builds

# --------------------------------------------------------- helper scripts ---

cat > "$TMP/phase.sh" <<'PHASE_SH'
#!/bin/bash
# Runs inside the private session bus and starts a hidden GNOME Shell.
# args: WORK OUT_FILE PROBE_FILE UUID LANG_CODE SHELL_LOG
WORK=$1
OUT_FILE=$2
PROBE_FILE=$3
UUID=$4
LANG_CODE=$5
SHELL_LOG=$6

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

# Start the probe without making Eval wait for it: Eval awaits a returned
# promise, and gdbus gives up on a call after 25 seconds. The probe writes its
# results to OUT_FILE and ends with #END; this script waits for that.
CALL="(() => { import('file://$PROBE_FILE').then(m => m.run({uuid: '$UUID', lang: '$LANG_CODE', outFile: '$OUT_FILE', logFile: '$SHELL_LOG'})).catch(e => import('gi://GLib').then(g => g.default.file_set_contents('$WORK/phase-error.txt', String(e) + ' ' + (e.stack ?? '')))); return 'started'; })()"
eval_js "$CALL" > /dev/null

for i in $(seq 1 420); do
    if [ -f "$OUT_FILE" ] && grep -q '^#END' "$OUT_FILE"; then
        break
    fi
    [ -f "$WORK/phase-error.txt" ] && break
    kill -0 "$SHELL_PID" 2>/dev/null || break
    sleep 0.1
done
PHASE_SH

cat > "$TMP/probe.mjs" <<'PROBE_JS'
// Runs inside the headless GNOME Shell through org.gnome.Shell.Eval.
// Drives the extension's popup menu and writes one line per check.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

const EN_FEATURES = [
    'opens the popup menu and shows the time left',
    'has Start and Reset actions and today\'s finished sessions',
    'offers 15, 25 and 50 minutes and changes the timer length',
    'Start runs the timer and shows Pause',
    'Pause stops the timer and shows Start',
    'Reset returns the timer to the length that was set',
];

const ES_FEATURES = [
    'Spanish: opens the popup menu with Spanish labels',
    'Spanish: offers 15, 25 and 50 minutos and changes the timer length',
    'Spanish: Iniciar, Pausar and Reiniciar work',
];

function sleep(ms) {
    return new Promise(resolve => {
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            resolve();
            return GLib.SOURCE_REMOVE;
        });
    });
}

const norm = s => (s ?? '').replace(/\s+/g, ' ').trim();
const lower = s => norm(s).toLowerCase();

function isShown(actor) {
    let a = actor;
    while (a) {
        if (!a.visible)
            return false;
        a = a.get_parent?.() ?? null;
    }
    return true;
}

function actorText(actor) {
    try {
        if (actor instanceof St.Label)
            return actor.text ?? '';
        if (actor instanceof St.Button)
            return actor.label ?? '';
        if (actor instanceof St.Entry)
            return actor.text ?? '';
    } catch (e) {
        // Not a text actor.
    }
    return '';
}

function parseTime(text) {
    const m = /^(\d{1,3}):(\d{2})$/.exec(text.trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function formatTime(seconds) {
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export async function run({uuid, lang, outFile, logFile}) {
    const lines = [];
    const write = line => {
        lines.push(line);
        GLib.file_set_contents(outFile, lines.join('\n') + '\n');
    };
    const finish = () => {
        write('#END');
    };
    const names = lang === 'es' ? ES_FEATURES : EN_FEATURES;

    try {
        const Main = await import('resource:///org/gnome/shell/ui/main.js');
        const {ExtensionState} = await import('resource:///org/gnome/shell/misc/extensionUtils.js');

        if (Main.overview.visible) {
            Main.overview.hide();
            for (let i = 0; i < 20 && Main.overview.visible; i++)
                await sleep(100);
        }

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

        if (!ext || ext.state !== ExtensionState.ACTIVE || ext.error) {
            const why = !ext
                ? 'GNOME Shell did not find the extension'
                : `extension state ${ext.state} ${ext.error ?? ''}`.trim();
            write(`#ENABLED FAIL ${why}`);
            for (const name of names)
                write(`FAIL ${name}: the extension did not start`);
            finish();
            return;
        }

        const added = Object.keys(Main.panel.statusArea).filter(k => !before.has(k));
        const indicator = Main.panel.statusArea[uuid] ?? Main.panel.statusArea[added[0]] ?? null;

        await sleep(5000);
        if (ext.state === ExtensionState.ACTIVE)
            write('#ENABLED ok');
        else
            write('#ENABLED FAIL the extension was no longer running after 5 seconds');

        const menuNodes = () => {
            const out = [];
            const walk = (actor, depth) => {
                if (!actor || depth > 30)
                    return;
                const raw = norm(actorText(actor));
                if (raw && isShown(actor))
                    out.push({actor, raw, text: lower(raw)});
                let children = [];
                try {
                    children = actor.get_children();
                } catch (e) {
                    children = [];
                }
                for (const child of children)
                    walk(child, depth + 1);
            };
            if (indicator?.menu?.box && indicator.menu.isOpen)
                walk(indicator.menu.box, 0);
            return out;
        };

        const clickableAncestor = actor => {
            let a = actor;
            while (a) {
                const delegate = a._delegate;
                if (typeof a.activate === 'function')
                    return {actor: a, kind: 'activate'};
                if (a instanceof St.Button)
                    return {actor: a, kind: 'clicked'};
                if (delegate && delegate !== a) {
                    if (typeof delegate.activate === 'function')
                        return {actor: delegate, kind: 'activate'};
                    if (delegate instanceof St.Button)
                        return {actor: delegate, kind: 'clicked'};
                }
                a = a.get_parent?.() ?? null;
            }
            return null;
        };

        const fire = target => {
            if (!target)
                return false;
            if (target.kind === 'activate')
                target.actor.activate(null);
            else
                target.actor.emit('clicked', target.actor);
            return true;
        };

        const findControl = matcher => {
            for (const node of menuNodes()) {
                if (!matcher(node.text, node.raw))
                    continue;
                const target = clickableAncestor(node.actor);
                if (target)
                    return {node, target};
            }
            return null;
        };

        const findText = matcher => menuNodes().find(node => matcher(node.text, node.raw)) ?? null;

        const openMenu = async () => {
            if (!indicator?.menu)
                return false;
            if (indicator.menu.isOpen)
                return true;
            await sleep(300);
            try {
                indicator.menu.open(false);
            } catch (e) {
                return false;
            }
            for (let i = 0; i < 20; i++) {
                await sleep(50);
                if (indicator.menu.isOpen && indicator.menu.actor.visible)
                    break;
            }
            await sleep(120);
            return indicator.menu.isOpen;
        };

        const menuTime = () => {
            for (const node of menuNodes()) {
                const seconds = parseTime(node.raw);
                if (seconds !== null)
                    return {text: node.raw, seconds};
            }
            return null;
        };

        const timeAfterOpen = async () => {
            if (!await openMenu())
                return null;
            return menuTime();
        };

        const summarize = () => menuNodes().map(n => n.raw).slice(0, 30).join(' | ') || '(nothing)';

        const runCheck = async (name, fn) => {
            try {
                const outcome = await fn();
                if (outcome === true)
                    write(`ok ${name}`);
                else
                    write(`FAIL ${name}: ${outcome}`);
            } catch (e) {
                write(`FAIL ${name}: ${e.message ?? e}`);
            }
        };

        const control = text => findControl((t, raw) => raw.toLowerCase() === text.toLowerCase());

        const minutesControl = minutes => findControl((t, raw) =>
            new RegExp(`\\b${minutes}\\b`).test(raw) && /\bmin/i.test(raw));

        if (lang === 'es') {
            await runCheck(ES_FEATURES[0], async () => {
                if (!indicator)
                    return 'no top bar indicator was added for the extension';
                if (!indicator.menu)
                    return 'the indicator has no popup menu';
                if (!await openMenu())
                    return 'the popup menu did not open (it may be empty)';
                const problems = [];
                const time = menuTime();
                if (!time)
                    problems.push('no MM:SS time left');
                else if (time.seconds !== 25 * 60)
                    problems.push(`time left is ${time.text}, expected 25:00`);
                if (!control('Iniciar'))
                    problems.push('no Iniciar control');
                if (!control('Reiniciar'))
                    problems.push('no Reiniciar control');
                for (const n of [15, 25, 50]) {
                    if (!minutesControl(n))
                        problems.push(`no "${n} minutos" control`);
                }
                if (!findText((t, raw) => /\bhoy\b/.test(t) && /\d/.test(raw)))
                    problems.push('no finished sessions count for today');
                const english = menuNodes().filter(n =>
                    /^(start|pause|reset)$/.test(n.text) ||
                    /finished today|\btoday\b|\bminutes\b/.test(n.text));
                if (english.length > 0)
                    problems.push(`English text is still shown: ${[...new Set(english.map(n => n.raw))].join(', ')}`);
                if (problems.length > 0)
                    return `${problems.join('; ')} (menu shows: ${summarize()})`;
                return true;
            });

            await runCheck(ES_FEATURES[1], async () => {
                if (!await openMenu())
                    return 'the popup menu did not open';
                const missing = [15, 25, 50].filter(n => !minutesControl(n)).map(n => `${n} minutos`);
                if (missing.length > 0)
                    return `missing options: ${missing.join(', ')}`;
                for (const n of [50, 15, 25]) {
                    const target = minutesControl(n);
                    if (!target)
                        return `missing option: ${n} minutos`;
                    fire(target.target);
                    await sleep(400);
                    const time = await timeAfterOpen();
                    if (!time)
                        return `no time left shown after choosing ${n} minutos`;
                    if (time.text !== `${n}:00`)
                        return `after choosing ${n} minutos the time left is ${time.text}, expected ${n}:00`;
                }
                return true;
            });

            await runCheck(ES_FEATURES[2], async () => {
                if (!await openMenu())
                    return 'the popup menu did not open';
                const fifty = minutesControl(50);
                if (!fifty)
                    return 'missing option: 50 minutos';
                fire(fifty.target);
                await sleep(400);
                let time = await timeAfterOpen();
                if (!time || time.text !== '50:00')
                    return `choosing 50 minutos leaves ${time?.text ?? 'no time'}, expected 50:00`;
                const start = control('Iniciar');
                if (!start)
                    return 'no Iniciar control';
                fire(start.target);
                await sleep(400);
                if (!await openMenu())
                    return 'the popup menu did not reopen after Iniciar';
                if (!control('Pausar'))
                    return 'after Iniciar there is no Pausar control';
                await sleep(2600);
                time = await timeAfterOpen();
                if (!time)
                    return 'no time left shown while running';
                const dropped = 50 * 60 - time.seconds;
                if (dropped < 1 || dropped > 5)
                    return `after Iniciar the time went to ${time.text}, expected about ${formatTime(50 * 60 - 3)}`;
                const pause = control('Pausar');
                if (!pause)
                    return 'no Pausar control';
                fire(pause.target);
                await sleep(400);
                time = await timeAfterOpen();
                if (!time)
                    return 'no time left shown after Pausar';
                const held = time.seconds;
                await sleep(2500);
                time = await timeAfterOpen();
                if (!time)
                    return 'no time left shown after Pausar';
                if (time.seconds !== held)
                    return `after Pausar the time kept moving from ${formatTime(held)} to ${time.text}`;
                if (!control('Iniciar'))
                    return 'after Pausar there is no Iniciar control';
                const reset = control('Reiniciar');
                if (!reset)
                    return 'no Reiniciar control';
                fire(reset.target);
                await sleep(400);
                time = await timeAfterOpen();
                if (!time || time.text !== '50:00')
                    return `after Reiniciar the time is ${time?.text ?? 'missing'}, expected 50:00 (the length that was set)`;
                if (!control('Iniciar'))
                    return 'after Reiniciar there is no Iniciar control';
                return true;
            });
        } else {
            await runCheck(EN_FEATURES[0], async () => {
                if (!indicator)
                    return 'no top bar indicator was added for the extension';
                if (!indicator.menu)
                    return 'the indicator has no popup menu';
                if (!await openMenu())
                    return 'the popup menu did not open (it may be empty)';
                const time = menuTime();
                if (!time)
                    return `no MM:SS time left in the menu (found: ${summarize()})`;
                if (time.seconds !== 25 * 60)
                    return `time left is ${time.text}, expected 25:00`;
                return true;
            });

            await runCheck(EN_FEATURES[1], async () => {
                if (!await openMenu())
                    return 'the popup menu did not open';
                const problems = [];
                if (!control('Start'))
                    problems.push('no Start control');
                if (!control('Reset'))
                    problems.push('no Reset control');
                if (!findText((t, raw) => /\btoday\b/.test(t) && /\d/.test(raw)))
                    problems.push('no finished sessions count for today');
                else {
                    const node = findText((t, raw) => /\btoday\b/.test(t) && /\d/.test(raw));
                    if (!/\b0\b/.test(node.raw))
                        problems.push(`today's count should start at 0, found "${node.raw}"`);
                }
                if (problems.length > 0)
                    return `${problems.join('; ')} (menu shows: ${summarize()})`;
                return true;
            });

            await runCheck(EN_FEATURES[2], async () => {
                if (!await openMenu())
                    return 'the popup menu did not open';
                const missing = [15, 25, 50].filter(n => !minutesControl(n)).map(n => `${n} minutes`);
                if (missing.length > 0)
                    return `missing options: ${missing.join(', ')} (menu shows: ${summarize()})`;
                for (const n of [50, 15, 25]) {
                    const target = minutesControl(n);
                    if (!target)
                        return `missing option: ${n} minutes`;
                    fire(target.target);
                    await sleep(400);
                    const time = await timeAfterOpen();
                    if (!time)
                        return `no time left shown after choosing ${n} minutes`;
                    if (time.text !== `${n}:00`)
                        return `after choosing ${n} minutes the time left is ${time.text}, expected ${n}:00`;
                }
                return true;
            });

            await runCheck(EN_FEATURES[3], async () => {
                if (!await openMenu())
                    return 'the popup menu did not open';
                const before = menuTime();
                if (!before)
                    return 'no time left shown';
                const start = control('Start');
                if (!start)
                    return 'no Start control';
                fire(start.target);
                await sleep(400);
                if (!await openMenu())
                    return 'the popup menu did not reopen after Start';
                if (!control('Pause'))
                    return 'after clicking Start there is no Pause control';
                await sleep(2600);
                const after = await timeAfterOpen();
                if (!after)
                    return 'no time left shown after Start';
                const dropped = before.seconds - after.seconds;
                if (dropped < 1 || dropped > 5)
                    return `after Start the time went from ${before.text} to ${after.text} in about 3 seconds`;
                return true;
            });

            await runCheck(EN_FEATURES[4], async () => {
                if (!await openMenu())
                    return 'the popup menu did not open';
                if (!control('Pause')) {
                    const start = control('Start');
                    if (start) {
                        fire(start.target);
                        await sleep(400);
                    }
                    if (!await openMenu() || !control('Pause'))
                        return 'the timer is not running, so Pause cannot be checked';
                }
                const before = menuTime();
                if (!before)
                    return 'no time left shown';
                const pause = control('Pause');
                fire(pause.target);
                await sleep(400);
                let time = await timeAfterOpen();
                if (!time)
                    return 'no time left shown after Pause';
                const held = time.seconds;
                await sleep(2500);
                time = await timeAfterOpen();
                if (!time)
                    return 'no time left shown after Pause';
                if (time.seconds !== held)
                    return `after Pause the time kept moving from ${formatTime(held)} to ${time.text}`;
                if (!control('Start'))
                    return 'after Pause there is no Start control';
                return true;
            });

            await runCheck(EN_FEATURES[5], async () => {
                if (!await openMenu())
                    return 'the popup menu did not open';
                if (!control('Pause')) {
                    const start = control('Start');
                    if (start) {
                        fire(start.target);
                        await sleep(400);
                    }
                    if (!await openMenu() || !control('Pause'))
                        return 'the timer is not running, so Reset cannot be checked';
                }
                const reset = control('Reset');
                if (!reset)
                    return 'no Reset control';
                fire(reset.target);
                await sleep(400);
                const time = await timeAfterOpen();
                if (!time || time.text !== '25:00')
                    return `after Reset the time is ${time?.text ?? 'missing'}, expected 25:00`;
                if (!control('Start'))
                    return 'after Reset there is no Start control';
                return true;
            });
        }

        Main.extensionManager.disableExtension(uuid);
        await sleep(300);
    } catch (e) {
        write(`#ERROR ${e.message ?? e} ${(e.stack ?? '').split('\n').join(' | ')}`);
        const done = new Set(lines.filter(l => l.startsWith('ok ') || l.startsWith('FAIL ')).map(l => l.replace(/^(ok|FAIL) /, '').split(':')[0]));
        for (const name of names) {
            if (![...done].some(d => name.startsWith(d)))
                write(`FAIL ${name}: the check stopped early (${e.message ?? e})`);
        }
    }
    finish();
}
PROBE_JS

# ---------------------------------------------------------------- checks ----

EN_START="starts and runs 5 seconds in English without crashing or a critical log message"
EN_FEATURES=(
    "opens the popup menu and shows the time left"
    "has Start and Reset actions and today's finished sessions"
    "offers 15, 25 and 50 minutes and changes the timer length"
    "Start runs the timer and shows Pause"
    "Pause stops the timer and shows Start"
    "Reset returns the timer to the length that was set"
)
ES_START="starts and runs 5 seconds in Spanish without crashing or a critical log message"
ES_FEATURES=(
    "Spanish: opens the popup menu with Spanish labels"
    "Spanish: offers 15, 25 and 50 minutos and changes the timer length"
    "Spanish: Iniciar, Pausar and Reiniciar work"
)

run_phase() {
    local name=$1 lang_env=$2 code=$3
    local sandbox="$TMP/phase-$name"
    mkdir -p "$sandbox/home" "$sandbox/config" "$sandbox/data/gnome-shell/extensions/$UUID" \
        "$sandbox/cache" "$sandbox/run"
    chmod 700 "$sandbox/run"
    cp -a "$DIR/." "$sandbox/data/gnome-shell/extensions/$UUID/"

    env -u WAYLAND_DISPLAY -u DISPLAY -u GTK_MODULES -u GTK_THEME -u LD_PRELOAD \
        -u DBUS_SESSION_BUS_ADDRESS -u AT_SPI_BUS_ADDRESS \
        HOME="$sandbox/home" XDG_CONFIG_HOME="$sandbox/config" XDG_DATA_HOME="$sandbox/data" \
        XDG_CACHE_HOME="$sandbox/cache" XDG_RUNTIME_DIR="$sandbox/run" \
        GSETTINGS_BACKEND=memory LANG="$lang_env" XDG_CURRENT_DESKTOP=GNOME \
        XDG_DATA_DIRS=/usr/share/ubuntu:/usr/share/gnome:/usr/local/share:/usr/share PATH="$PATH" \
        timeout --kill-after=5 55 dbus-run-session -- \
        bash "$TMP/phase.sh" "$sandbox" "$sandbox/result.txt" "$TMP/probe.mjs" "$UUID" "$code" \
        "$sandbox/shell.log" > "$sandbox/dbus.out" 2> "$sandbox/dbus.err"
}

print_start() {
    local sandbox=$1 name=$2
    local marker bad perr
    marker=$(grep -m1 '^#ENABLED ' "$sandbox/result.txt" 2>/dev/null | sed 's/^#ENABLED //')
    bad=$(grep -m1 -E 'CRITICAL|JS ERROR|Gtk-ERROR|GLib-GIO-ERROR|Segmentation fault' "$sandbox/shell.log" 2>/dev/null | cut -c1-160)
    perr=$(head -c 180 "$sandbox/phase-error.txt" 2>/dev/null | tr '\n' ' ')
    if [ -n "$bad" ]; then
        report FAIL "$name" "critical message in the shell log: $bad"
    elif [ "$marker" = ok ]; then
        echo "ok $name"
    elif [ -n "$marker" ]; then
        report FAIL "$name" "${marker#FAIL }"
    elif [ -n "$perr" ]; then
        report FAIL "$name" "the check module could not start: $perr"
    else
        report FAIL "$name" "no result (GNOME Shell or the extension stopped before the check finished)"
    fi
}

print_features() {
    local sandbox=$1
    shift
    local name line
    for name in "$@"; do
        line=$(awk -v name="$name" 'index($0, "ok " name) == 1 || index($0, "FAIL " name ":") == 1 { print; exit }' "$sandbox/result.txt" 2>/dev/null)
        if [ -n "$line" ]; then
            echo "$line"
            case "$line" in FAIL*) FAILED=1 ;; esac
        else
            report FAIL "$name" "no result (GNOME Shell or the extension stopped early)"
        fi
    done
}

run_phase en en_US.UTF-8 en
print_start "$TMP/phase-en" "$EN_START"
print_features "$TMP/phase-en" "${EN_FEATURES[@]}"

run_phase es es_ES.UTF-8 es
print_start "$TMP/phase-es" "$ES_START"
print_features "$TMP/phase-es" "${ES_FEATURES[@]}"

exit "$FAILED"
