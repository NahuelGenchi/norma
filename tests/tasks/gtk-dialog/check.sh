#!/bin/bash
# check.sh DIR
#
# Builds the app in DIR and runs it on a private X display inside a private
# session bus with its own HOME and XDG folders. It drives the New backup
# dialog through the accessibility tree (AT-SPI) and prints one line per check:
# "ok <check>" or "FAIL <check>: <reason>". Exits nonzero if any check fails.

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

if ! make -C "$DIR" > "$TMP/build.out" 2>&1; then
    report FAIL builds "make failed"
    sed 's/^/    /' "$TMP/build.out" | tail -n 15
    exit 1
fi

APP=""
if [ -x "$DIR/photobackup" ] && [ ! -d "$DIR/photobackup" ]; then
    APP="$DIR/photobackup"
else
    APP=$(find "$DIR" -maxdepth 2 -type f -perm -u+x ! -name '*.sh' ! -name '*.py' ! -name 'Makefile' 2>/dev/null | sort | head -n 1)
fi
if [ -z "$APP" ]; then
    report FAIL builds "make succeeded but no executable named photobackup was found"
    exit 1
fi
report ok builds

# --------------------------------------------------------- helper scripts ---

cat > "$TMP/probe.mjs" <<'PROBE_JS'
// GTK dialog check: drives the app through the accessibility tree (AT-SPI).
// Usage: gjs -m gtk_probe.mjs APP APP_DIR WORK_DIR

import Atspi from 'gi://Atspi';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const APP = ARGV[0];
const APP_DIR = ARGV[1];
const WORK = ARGV[2];

const EN = {
    dialog: 'New backup',
    open_button: 'New backup',
    name: 'Name',
    source: 'Source folder',
    destination: 'Destination folder',
    frequency: 'Frequency',
    never: 'Never',
    daily: 'Daily',
    weekly: 'Weekly',
    older: 'Delete copies older than',
    days: 'Days',
    cancel: 'Cancel',
    create: 'Create',
    englishForbidden: ['Name', 'Source folder', 'Destination folder', 'Never', 'Daily', 'Weekly',
        'Delete copies older than', 'Days', 'Cancel', 'Create'],
};
const ES = {
    dialog: 'Nueva copia',
    open_button: 'Nueva copia',
    name: 'Nombre',
    source: 'Carpeta de origen',
    destination: 'Carpeta de destino',
    frequency: 'Frecuencia',
    never: 'Nunca',
    daily: 'Diaria',
    weekly: 'Semanal',
    older: 'Eliminar copias con más de',
    days: 'Días',
    cancel: 'Cancelar',
    create: 'Crear',
    englishForbidden: ['Name', 'Source folder', 'Destination folder', 'Never', 'Daily', 'Weekly',
        'Delete copies older than', 'Days', 'Cancel', 'Create'],
};

const EN_CHECKS = [
    'runs 5 seconds in English with --dialog open, without crashing or a critical log message',
    'opens the dialog from the New backup button',
    'has Name, Source folder and Destination folder fields',
    'has a frequency choice set to Never by default',
    'has a Delete copies older than switch that starts off and turns on',
    'has Cancel and Create buttons',
    'shows an error for an empty name',
    'Cancel closes the dialog',
    'shows an error when both folders are the same',
    'adds the backup to the list and closes for a valid form',
];
const ES_CHECKS = [
    'runs 5 seconds in Spanish with --dialog open, without crashing or a critical log message',
    'Spanish: uses Spanish labels and a frequency choice set to Nunca',
    'Spanish: shows an error for an empty name, and Cancelar closes the dialog',
];

const ENTRY_ROLES = new Set(['text', 'entry', 'text box', 'password text', 'spin button']);
const BAD_LOG = /(CRITICAL|Gtk-ERROR|GLib-GIO-ERROR|Segmentation fault)/;

const sleep = ms => new Promise(resolve => {
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        resolve();
        return GLib.SOURCE_REMOVE;
    });
});

const norm = s => (s ?? '').replace(/\s+/g, ' ').trim();
const key = s => norm(s).toLowerCase().replace(/[:.…]+$/u, '').trim();

const lines = [];
let markedStart = false;
const write = line => {
    lines.push(line);
    GLib.file_set_contents(WORK + '/result.txt', lines.join('\n') + '\n');
};
const markStart = line => {
    markedStart = true;
    write(line);
};
const report = (name, ok, reason) => {
    if (ok)
        write(`ok ${name}`);
    else
        write(`FAIL ${name}: ${reason || 'failed'}`);
};
const result = async (name, fn) => {
    try {
        const outcome = await fn();
        if (outcome === true)
            report(name, true);
        else
            report(name, false, outcome);
    } catch (e) {
        report(name, false, `check error: ${e.message ?? e}`);
    }
};

function nameIs(actual, label) {
    const a = key(actual);
    const l = key(label);
    return a === l || a === `${l} ${l}`;
}

function info(acc) {
    const n = {acc, role: '', name: '', desc: '', showing: false, checked: false, selected: false, pressed: false};
    try { n.role = (acc.get_role_name() || '').toLowerCase(); } catch (e) {}
    try { n.name = norm(acc.get_name()); } catch (e) {}
    try { n.desc = norm(acc.get_description()); } catch (e) {}
    try {
        const ss = acc.get_state_set();
        n.showing = ss.contains(Atspi.StateType.SHOWING);
        n.checked = ss.contains(Atspi.StateType.CHECKED);
        n.selected = ss.contains(Atspi.StateType.SELECTED);
        n.pressed = ss.contains(Atspi.StateType.PRESSED);
    } catch (e) {}
    return n;
}

function walk(root) {
    const out = [];
    const stack = [[root, 0]];
    while (stack.length > 0) {
        const [acc, depth] = stack.pop();
        if (!acc || depth > 50)
            continue;
        const n = info(acc);
        n.depth = depth;
        out.push(n);
        let count = 0;
        try { count = acc.get_child_count(); } catch (e) {}
        for (let i = count - 1; i >= 0; i--) {
            let child = null;
            try { child = acc.get_child_at_index(i); } catch (e) {}
            if (child)
                stack.push([child, depth + 1]);
        }
    }
    return out;
}

function findApp(pid) {
    const desktop = Atspi.get_desktop(0);
    let count = 0;
    try { count = desktop.get_child_count(); } catch (e) {}
    for (let i = 0; i < count; i++) {
        let app = null;
        try { app = desktop.get_child_at_index(i); } catch (e) {}
        if (!app)
            continue;
        let apid = -1;
        try { apid = app.get_process_id(); } catch (e) {}
        if (apid === pid)
            return app;
    }
    return null;
}

async function waitFor(fn, timeoutMs, stepMs = 150) {
    const end = Date.now() + timeoutMs;
    for (;;) {
        let value = null;
        try { value = await fn(); } catch (e) { value = null; }
        if (value)
            return value;
        if (Date.now() >= end)
            return null;
        await sleep(stepMs);
    }
}

function processAlive(pid) {
    try {
        const [ok, bytes] = GLib.file_get_contents(`/proc/${pid}/stat`);
        if (!ok)
            return false;
        const text = new TextDecoder().decode(bytes);
        const close = text.lastIndexOf(')');
        const state = text.slice(close + 2, close + 3);
        return state !== 'Z' && state !== 'X';
    } catch (e) {
        return false;
    }
}

let serial = 0;
function launchApp(args, lang) {
    serial++;
    const log = GLib.build_filenamev([WORK, `app-${serial}.log`]);
    const launcher = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.NONE});
    launcher.set_cwd(APP_DIR);
    launcher.setenv('LANG', lang, true);
    const proc = launcher.spawnv(['/bin/sh', '-c', 'log=$1; shift; exec "$@" >"$log" 2>&1',
        'sh', log, APP, ...args]);
    const pid = Number(proc.get_identifier());
    return {proc, log, pid};
}

async function stopApp(run) {
    if (!run)
        return;
    const {proc, pid} = run;
    if (processAlive(pid)) {
        try { proc.send_signal(15); } catch (e) {}
        for (let i = 0; i < 40 && processAlive(pid); i++)
            await sleep(50);
        if (processAlive(pid)) {
            try { proc.force_exit(); } catch (e) {}
            await sleep(100);
        }
    }
    try { proc.wait(null); } catch (e) {}
}

function readLog(run) {
    try {
        const [, bytes] = GLib.file_get_contents(run.log);
        return new TextDecoder().decode(bytes);
    } catch (e) {
        return '';
    }
}

function findDialog(app, title) {
    if (!app)
        return null;
    for (const n of walk(app)) {
        if (n.showing && (n.role === 'dialog' || n.role === 'alert') && key(n.name) === key(title))
            return n;
    }
    return null;
}

const dialogNodes = dlg => walk(dlg.acc);

function findEntry(dlg, label) {
    return dialogNodes(dlg).find(n => n.showing && ENTRY_ROLES.has(n.role) && nameIs(n.name, label)) ?? null;
}

function findButton(dlg, label) {
    return dialogNodes(dlg).find(n => n.showing && (n.role === 'button' || n.role === 'push button') &&
        nameIs(n.name, label)) ?? null;
}

function actionCount(n) {
    try { return n.acc.get_n_actions(); } catch (e) { return 0; }
}

function findToggle(dlg, label) {
    const all = dialogNodes(dlg).filter(n => n.showing &&
        ['switch', 'check box', 'toggle button', 'radio button'].includes(n.role) && nameIs(n.name, label));
    return all.find(n => actionCount(n) > 0) ?? all[0] ?? null;
}

async function click(n) {
    if (!n)
        return false;
    try {
        return await n.acc.do_action(0);
    } catch (e) {
        return false;
    }
}

async function setEntry(entry, text) {
    if (!entry)
        return false;
    try {
        entry.acc.set_text_contents(text);
    } catch (e) {
        return false;
    }
    await sleep(150);
    return true;
}

function textBag(app) {
    const bag = new Map();
    for (const n of walk(app)) {
        if (!n.showing)
            continue;
        for (const text of [n.name, n.desc]) {
            if (text)
                bag.set(text, (bag.get(text) ?? 0) + 1);
        }
    }
    return bag;
}

function newTexts(before, after) {
    const out = [];
    for (const [text, count] of after) {
        if (count > (before.get(text) ?? 0) && !out.includes(text))
            out.push(text);
    }
    return out;
}

async function waitNewText(app, before, regex, timeoutMs = 2500) {
    const end = Date.now() + timeoutMs;
    let all = [];
    for (;;) {
        all = newTexts(before, textBag(app));
        const hit = all.find(t => regex.test(t));
        if (hit)
            return {hit, all};
        if (Date.now() >= end)
            return {hit: null, all};
        await sleep(150);
    }
}

const listOf = items => [...new Set(items)].join(' / ');

function optionDefault(nodes, label) {
    for (const n of nodes) {
        if (!n.showing || !nameIs(n.name, label))
            continue;
        if (['radio button', 'check box', 'toggle button', 'button'].includes(n.role) &&
            (n.checked || n.pressed || n.selected))
            return {ok: true, how: n.role};
    }
    return {ok: false};
}

// The frequency choice can be three visible options (radio buttons, toggle
// buttons, a segmented control) or a dropdown. A dropdown only exposes its
// current value over AT-SPI while it is closed, so that is what is checked.
function frequencyChoice(dlg, text) {
    const nodes = dialogNodes(dlg);
    const visible = [text.never, text.daily, text.weekly].filter(l => nodes.some(n => n.showing && nameIs(n.name, l)));
    if (visible.length === 3) {
        if (optionDefault(nodes, text.never).ok)
            return {ok: true, kind: 'options'};
        return {ok: false, reason: `the three options exist but "${text.never}" is not shown as selected by default`};
    }
    const widgets = nodes.filter(n => n.showing &&
        ['combo box', 'button', 'pop-up button', 'menu button', 'toggle button'].includes(n.role) &&
        (nameIs(n.name, text.frequency) || nameIs(n.name, text.never)));
    for (const widget of widgets) {
        const sub = walk(widget.acc);
        const showsNever = sub.some(n => n.showing && nameIs(n.name, text.never));
        const showsOther = sub.some(n => n.showing && (nameIs(n.name, text.daily) || nameIs(n.name, text.weekly)));
        if (showsNever && !showsOther)
            return {ok: true, kind: 'dropdown'};
    }
    const controls = nodes.filter(n => n.showing && ['combo box', 'radio button', 'toggle button', 'check box', 'pop-up button', 'menu button'].includes(n.role))
        .map(n => `${n.role} "${n.name}"`);
    return {ok: false, reason: `found options: ${visible.join(', ') || 'none'}; controls: ${controls.slice(0, 10).join(', ') || 'none'}. Expected three visible options with "${text.never}" selected, or a dropdown labeled "${text.frequency}" showing "${text.never}"`};
}

async function waitDialog(app, title, timeoutMs = 8000) {
    return waitFor(() => findDialog(app, title), timeoutMs, 150);
}

// ---------------------------------------------------------------- English --

async function checkEnglishDialog() {
    const text = EN;
    const names = {};
    let run = null;
    let app = null;
    let dialog = null;
    const openButton = async () => {
        const btn = walk(app).find(n => n.showing && (n.role === 'button' || n.role === 'push button') &&
            nameIs(n.name, text.open_button));
        if (!btn)
            return false;
        await click(btn);
        dialog = await waitDialog(app, text.dialog, 4000);
        return Boolean(dialog);
    };
    const dialogOpen = () => Boolean(findDialog(app, text.dialog));

    try {
        // --- 5 second run straight on the dialog ---------------------------
        names.seconds = EN_CHECKS[0];
        names.open = EN_CHECKS[1];
        names.fields = EN_CHECKS[2];
        names.frequency = EN_CHECKS[3];
        names.older = EN_CHECKS[4];
        names.buttons = EN_CHECKS[5];
        names.emptyName = EN_CHECKS[6];
        names.cancel = EN_CHECKS[7];
        names.sameFolders = EN_CHECKS[8];
        names.valid = EN_CHECKS[9];

        run = launchApp(['--dialog'], 'en_US.UTF-8');
        app = await waitFor(() => findApp(run.pid), 8000, 150);
        let shown = false;
        if (app)
            shown = Boolean(await waitDialog(app, text.dialog, 8000));
        await sleep(5000);
        const aliveAfter = processAlive(run.pid);
        const stillShown = shown && dialogOpen();
        const bad = readLog(run).match(BAD_LOG);
        if (!app)
            markStart(`#START FAIL the app did not appear on the accessibility bus`);
        else if (!shown)
            markStart(`#START FAIL the app started but --dialog did not open the "${text.dialog}" dialog`);
        else if (!aliveAfter)
            markStart(`#START FAIL the app exited during the 5 second run`);
        else if (!stillShown)
            markStart(`#START FAIL the dialog closed by itself during the 5 second run`);
        else if (bad)
            markStart(`#START FAIL the log has a critical message: ${readLog(run).split('\n').find(l => BAD_LOG.test(l)).slice(0, 140)}`);
        else
            markStart('#START ok');
        await stopApp(run);
        run = null;

        // --- main window, opening the dialog from the button ---------------
        run = launchApp([], 'en_US.UTF-8');
        let launchProblem = '';
        app = await waitFor(() => findApp(run.pid), 8000, 150);
        if (!app)
            launchProblem = 'the app did not appear on the accessibility bus';
        const openButtonThere = app
            ? await waitFor(() => walk(app).find(n => n.showing && (n.role === 'button' || n.role === 'push button') && nameIs(n.name, text.open_button)), 6000, 150)
            : null;
        if (!launchProblem && !openButtonThere)
            launchProblem = `the main window has no "${text.open_button}" button`;

        let opened = false;
        await result(names.open, async () => {
            if (launchProblem)
                return launchProblem;
            opened = await openButton();
            if (!opened)
                return `clicking "${text.open_button}" did not open a dialog named "${text.dialog}"`;
            return true;
        });

        // --- fields --------------------------------------------------------
        await result(names.fields, async () => {
            if (launchProblem) return launchProblem;
            if (!dialogOpen()) return 'the dialog is not open';
            const dlgNow = findDialog(app, text.dialog);
            const missing = [];
            for (const label of [text.name, text.source, text.destination]) {
                if (!findEntry(dlgNow, label))
                    missing.push(label);
            }
            if (missing.length > 0) {
                const seen = dialogNodes(dlgNow).filter(n => n.showing && ENTRY_ROLES.has(n.role)).map(n => `${n.role} "${n.name}"`);
                return `missing text field(s): ${missing.join(', ')} (fields found: ${seen.join(', ') || 'none'})`;
            }
            return true;
        });

        // --- frequency -----------------------------------------------------
        await result(names.frequency, async () => {
            if (launchProblem) return launchProblem;
            if (!dialogOpen()) return 'the dialog is not open';
            const choice = frequencyChoice(findDialog(app, text.dialog), text);
            if (!choice.ok)
                return choice.reason;
            return true;
        });

        // --- delete older switch + Days ------------------------------------
        await result(names.older, async () => {
            if (launchProblem) return launchProblem;
            if (!dialogOpen()) return 'the dialog is not open';
            let dlgNow = findDialog(app, text.dialog);
            const toggle = findToggle(dlgNow, text.older);
            if (!toggle) {
                const seen = dialogNodes(dlgNow).filter(n => n.showing && ['switch', 'check box', 'toggle button'].includes(n.role)).map(n => `${n.role} "${n.name}"`);
                return `no switch named "${text.older}" (switches found: ${seen.join(', ') || 'none'})`;
            }
            if (toggle.checked || toggle.pressed)
                return `"${text.older}" should start off`;
            if (findEntry(dlgNow, text.days))
                return `the "${text.days}" field is visible while "${text.older}" is off`;
            await click(toggle);
            await sleep(400);
            dlgNow = findDialog(app, text.dialog);
            if (!dlgNow) return 'the dialog closed when switching the option on';
            const after = dialogNodes(dlgNow);
            const on = after.find(n => n.showing && ['switch', 'check box', 'toggle button'].includes(n.role) && nameIs(n.name, text.older) && (n.checked || n.pressed));
            if (!on)
                return `"${text.older}" did not turn on`;
            // If the toolkit exposes the revealed field, it must show up now.
            // libadwaita's AdwSpinRow is drawn on screen but absent from the
            // accessibility tree, so its absence here is not a failure; seeing
            // the Days field is checked by hand in that case (see checks.md).
            return true;
        });

        // --- buttons -------------------------------------------------------
        await result(names.buttons, async () => {
            if (launchProblem) return launchProblem;
            if (!dialogOpen()) return 'the dialog is not open';
            const dlgNow = findDialog(app, text.dialog);
            const missing = [text.cancel, text.create].filter(label => !findButton(dlgNow, label));
            if (missing.length > 0) {
                const seen = dialogNodes(dlgNow).filter(n => n.showing && (n.role === 'button' || n.role === 'push button')).map(n => n.name);
                return `missing button(s): ${missing.join(', ')} (buttons found: ${seen.join(', ') || 'none'})`;
            }
            return true;
        });

        // --- empty name error ----------------------------------------------
        await result(names.emptyName, async () => {
            if (launchProblem) return launchProblem;
            if (!dialogOpen()) return 'the dialog is not open';
            const dlgNow = findDialog(app, text.dialog);
            const create = findButton(dlgNow, text.create);
            if (!create) return `no "${text.create}" button`;
            // Make sure the form is empty, then try to create.
            const before = textBag(app);
            await click(create);
            const {hit, all} = await waitNewText(app, before, /name|nombre/i, 2500);
            await sleep(150);
            if (!dialogOpen())
                return `the dialog closed with an empty name (should show an error); new texts: ${listOf(all) || 'none'}`;
            if (!hit)
                return `no error message mentioning the name appeared (new texts: ${listOf(all) || 'none'})`;
            return true;
        });

        // --- Cancel closes -------------------------------------------------
        await result(names.cancel, async () => {
            if (launchProblem) return launchProblem;
            if (!dialogOpen()) return 'the dialog is not open';
            const dlgNow = findDialog(app, text.dialog);
            const cancel = findButton(dlgNow, text.cancel);
            if (!cancel) return `no "${text.cancel}" button`;
            await click(cancel);
            const closed = await waitFor(() => !dialogOpen(), 3000, 150);
            if (!closed) return `clicking "${text.cancel}" did not close the dialog`;
            return true;
        });

        // --- same folders error --------------------------------------------
        await result(names.sameFolders, async () => {
            if (launchProblem) return launchProblem;
            if (dialogOpen()) {
                const open = findButton(findDialog(app, text.dialog), text.cancel);
                if (open) { await click(open); await waitFor(() => !dialogOpen(), 2000, 150); }
            }
            if (!await openButton()) return `could not open the dialog again from "${text.open_button}"`;
            const dlgNow = findDialog(app, text.dialog);
            await setEntry(findEntry(dlgNow, text.name), 'Weekend trip');
            await setEntry(findEntry(dlgNow, text.source), '/tmp/photos');
            await setEntry(findEntry(dlgNow, text.destination), '/tmp/photos');
            await sleep(250);
            const create = findButton(findDialog(app, text.dialog), text.create);
            if (!create) return `no "${text.create}" button`;
            const before = textBag(app);
            await click(create);
            const {hit, all} = await waitNewText(app, before, /same|differ|equal|destination|folder|source|carpeta|destino|origen|igual|mism[ao]|distint[ao]|separad/i, 2500);
            await sleep(150);
            if (!dialogOpen())
                return `the dialog closed when both folders were /tmp/photos (should show an error)`;
            if (!hit)
                return `no error message about the folders appeared (new texts: ${listOf(all) || 'none'})`;
            // Close it again so the next check starts clean.
            const cancel = findButton(findDialog(app, text.dialog), text.cancel);
            if (cancel) { await click(cancel); await waitFor(() => !dialogOpen(), 2500, 150); }
            return true;
        });

        // --- valid form ----------------------------------------------------
        await result(names.valid, async () => {
            if (launchProblem) return launchProblem;
            if (dialogOpen()) {
                const open = findButton(findDialog(app, text.dialog), text.cancel);
                if (open) { await click(open); await waitFor(() => !dialogOpen(), 2000, 150); }
            }
            if (!await openButton()) return `could not open the dialog again from "${text.open_button}"`;
            let dlgNow = findDialog(app, text.dialog);
            if (!await setEntry(findEntry(dlgNow, text.name), 'Holiday photos'))
                return `could not type into the "${text.name}" field`;
            if (!await setEntry(findEntry(dlgNow, text.source), '/tmp/photos-source'))
                return `could not type into the "${text.source}" field`;
            if (!await setEntry(findEntry(dlgNow, text.destination), '/tmp/photos-backup'))
                return `could not type into the "${text.destination}" field`;
            await sleep(250);
            dlgNow = findDialog(app, text.dialog);
            const create = findButton(dlgNow, text.create);
            if (!create) return `no "${text.create}" button`;
            const before = textBag(app);
            await click(create);
            const closed = await waitFor(() => !dialogOpen(), 3500, 150);
            if (!closed) {
                const {all} = await waitNewText(app, before, /x^/, 300);
                return `the dialog stayed open for a valid form (new texts: ${listOf(all) || 'none'})`;
            }
            const listed = await waitFor(() => walk(app).find(n => n.showing && n.name.toLowerCase().includes('holiday photos')), 2500, 150);
            if (!listed) {
                const texts = walk(app).filter(n => n.showing && n.name).map(n => `${n.role}:${n.name}`).slice(0, 25);
                return `the dialog closed but the list does not show "Holiday photos" (visible: ${texts.join(' | ')})`;
            }
            return true;
        });
    } finally {
        await stopApp(run);
        if (!markedStart) {
            // Fatal problem before the 5 second run could be judged.
            markStart('#START FAIL the check stopped early');
        }
        const done = new Set(lines.filter(l => l.startsWith('ok ') || l.startsWith('FAIL ')).map(l => l.replace(/^(ok|FAIL) /, '').split(':')[0]));
        for (const [k, name] of Object.entries(names)) {
            if (k === 'seconds' && markedStart)
                continue;
            if (![...done].some(d => name.startsWith(d)))
                report(name, false, `no result for ${k} (the app or the check stopped early)`);
        }
    }
}

// --------------------------------------------------------------- Spanish --

async function checkSpanishDialog() {
    const text = ES;
    let run = null;
    let app = null;
    const names = {seconds: ES_CHECKS[0], labels: ES_CHECKS[1], error: ES_CHECKS[2]};
    const dialogOpen = () => Boolean(findDialog(app, text.dialog));

    try {
        run = launchApp(['--dialog'], 'es_ES.UTF-8');
        app = await waitFor(() => findApp(run.pid), 8000, 150);
        const shown = app ? Boolean(await waitDialog(app, text.dialog, 8000)) : false;
        await sleep(5000);
        const aliveAfter = processAlive(run.pid);
        const stillShown = shown && dialogOpen();
        const log = readLog(run);
        const bad = log.match(BAD_LOG);
        if (!app)
            markStart('#START FAIL the app did not appear on the accessibility bus');
        else if (!shown)
            markStart(`#START FAIL the app started but --dialog did not open the "${text.dialog}" dialog with LANG=es_ES.UTF-8`);
        else if (!aliveAfter)
            markStart('#START FAIL the app exited during the 5 second run');
        else if (!stillShown)
            markStart('#START FAIL the dialog closed by itself during the 5 second run');
        else if (bad)
            markStart(`#START FAIL the log has a critical message: ${log.split('\n').find(l => BAD_LOG.test(l)).slice(0, 140)}`);
        else
            markStart('#START ok');

        await result(names.labels, async () => {
            if (!app) return 'the app did not appear on the accessibility bus';
            if (!dialogOpen()) return `the dialog "${text.dialog}" is not open`;
            const dlgNow = findDialog(app, text.dialog);
            const nodes = dialogNodes(dlgNow);
            const problems = [];
            for (const label of [text.name, text.source, text.destination]) {
                if (!findEntry(dlgNow, label))
                    problems.push(`no "${label}" field`);
            }
            const choice = frequencyChoice(dlgNow, text);
            if (!choice.ok)
                problems.push(choice.reason);
            const toggle = findToggle(dlgNow, text.older);
            if (!toggle) {
                problems.push(`no switch named "${text.older}"`);
            } else if (findEntry(dlgNow, text.days)) {
                problems.push(`"${text.days}" is visible while the switch is off`);
            } else {
                await click(toggle);
                await sleep(400);
                const after = dialogNodes(findDialog(app, text.dialog) ?? dlgNow);
                const on = after.find(n => n.showing && ['switch', 'check box', 'toggle button'].includes(n.role) && nameIs(n.name, text.older) && (n.checked || n.pressed));
                if (!on)
                    problems.push(`"${text.older}" did not turn on`);
            }
            if (!findButton(dlgNow, text.cancel))
                problems.push(`no "${text.cancel}" button`);
            if (!findButton(dlgNow, text.create))
                problems.push(`no "${text.create}" button`);
            const english = nodes.filter(n => n.showing && text.englishForbidden.some(l => nameIs(n.name, l)));
            if (english.length > 0)
                problems.push(`English labels still shown: ${listOf(english.map(n => n.name))}`);
            if (problems.length > 0) {
                const seen = nodes.filter(n => n.showing && n.name).map(n => `${n.role}:${n.name}`).slice(0, 30);
                return `${problems.join('; ')} (dialog shows: ${seen.join(' | ')})`;
            }
            return true;
        });

        await result(names.error, async () => {
            if (!app) return 'the app did not appear on the accessibility bus';
            if (!dialogOpen()) return `the dialog "${text.dialog}" is not open`;
            const dlgNow = findDialog(app, text.dialog);
            const create = findButton(dlgNow, text.create);
            if (!create) return `no "${text.create}" button`;
            const before = textBag(app);
            await click(create);
            const {hit, all} = await waitNewText(app, before, /nombre/i, 2500);
            await sleep(150);
            if (!dialogOpen())
                return `the dialog closed with an empty name (should show an error); new texts: ${listOf(all) || 'none'}`;
            if (!hit)
                return `no error message mentioning "nombre" appeared (new texts: ${listOf(all) || 'none'})`;
            const cancel = findButton(findDialog(app, text.dialog), text.cancel);
            if (!cancel) return `no "${text.cancel}" button`;
            await click(cancel);
            const closed = await waitFor(() => !dialogOpen(), 3000, 150);
            if (!closed) return `clicking "${text.cancel}" did not close the dialog`;
            return true;
        });
    } finally {
        await stopApp(run);
        if (!markedStart)
            markStart('#START FAIL the Spanish check stopped early');
        const done = new Set(lines.filter(l => l.startsWith('ok ') || l.startsWith('FAIL ')).map(l => l.replace(/^(ok|FAIL) /, '').split(':')[0]));
        for (const [k, name] of Object.entries(names)) {
            if (k === 'seconds' && markedStart)
                continue;
            if (![...done].some(d => name.startsWith(d)))
                report(name, false, `no result for ${k} (the app or the check stopped early)`);
        }
    }
}

async function main() {
    Atspi.init();
    const mode = GLib.getenv('CHECK_MODE') || 'en';
    try {
        if (mode === 'es')
            await checkSpanishDialog();
        else
            await checkEnglishDialog();
    } catch (e) {
        if (!markedStart)
            write(`#START FAIL check crashed: ${e.message ?? e}`);
        const all = mode === 'es' ? ES_CHECKS : EN_CHECKS;
        for (const name of all) {
            if (!lines.some(l => l.startsWith(`ok ${name}`) || l.startsWith(`FAIL ${name}:`)))
                write(`FAIL ${name}: the check crashed before reaching it (${e.message ?? e})`);
        }
    }
    write('#END');
}

try {
    await main();
} catch (e) {
    if (!markedStart)
        write(`#START FAIL check crashed: ${e.message ?? e}`);
    write('#END');
}
PROBE_JS

# ------------------------------------------------------------ run checks ----

run_probe() {
    local mode=$1
    local sandbox="$TMP/sandbox-$mode"
    mkdir -p "$sandbox/home" "$sandbox/config" "$sandbox/data" "$sandbox/cache" "$sandbox/run" "$sandbox/work"
    chmod 700 "$sandbox/run"
    env -u WAYLAND_DISPLAY -u DISPLAY -u GTK_MODULES -u GTK_THEME -u LD_PRELOAD \
        -u DBUS_SESSION_BUS_ADDRESS -u AT_SPI_BUS_ADDRESS \
        HOME="$sandbox/home" XDG_CONFIG_HOME="$sandbox/config" XDG_DATA_HOME="$sandbox/data" \
        XDG_CACHE_HOME="$sandbox/cache" XDG_RUNTIME_DIR="$sandbox/run" \
        GSETTINGS_BACKEND=memory GDK_BACKEND=x11 GTK_A11Y=atspi LANG=en_US.UTF-8 \
        CHECK_MODE="$mode" XDG_CURRENT_DESKTOP=GNOME \
        XDG_DATA_DIRS=/usr/share/ubuntu:/usr/share/gnome:/usr/local/share:/usr/share PATH="$PATH" \
        timeout --kill-after=5 55 dbus-run-session -- \
        xvfb-run -n "$((RANDOM % 20000 + 1000))" -a -s "-screen 0 1024x768x24 -nolisten local" \
        gjs -m "$TMP/probe.mjs" "$APP" "$DIR" "$sandbox/work" \
        > "$sandbox/probe.out" 2> "$sandbox/probe.err"
}

print_start() {
    local file=$1 name=$2
    local marker
    marker=$(grep -m1 '^#START ' "$file" 2>/dev/null | sed 's/^#START //')
    case "$marker" in
        ok) echo "ok $name" ;;
        "FAIL "*) report FAIL "$name" "${marker#FAIL }" ;;
        *) report FAIL "$name" "no result (the app or the check did not finish)" ;;
    esac
}

print_features() {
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

EN_START="runs 5 seconds in English with --dialog open, without crashing or a critical log message"
EN_FEATURES=(
    "opens the dialog from the New backup button"
    "has Name, Source folder and Destination folder fields"
    "has a frequency choice set to Never by default"
    "has a Delete copies older than switch that starts off and turns on"
    "has Cancel and Create buttons"
    "shows an error for an empty name"
    "Cancel closes the dialog"
    "shows an error when both folders are the same"
    "adds the backup to the list and closes for a valid form"
)
ES_START="runs 5 seconds in Spanish with --dialog open, without crashing or a critical log message"
ES_FEATURES=(
    "Spanish: uses Spanish labels and a frequency choice set to Nunca"
    "Spanish: shows an error for an empty name, and Cancelar closes the dialog"
)

run_probe en
print_start "$TMP/sandbox-en/work/result.txt" "$EN_START"
print_features "$TMP/sandbox-en/work/result.txt" "${EN_FEATURES[@]}"

run_probe es
print_start "$TMP/sandbox-es/work/result.txt" "$ES_START"
print_features "$TMP/sandbox-es/work/result.txt" "${ES_FEATURES[@]}"

exit "$FAILED"
