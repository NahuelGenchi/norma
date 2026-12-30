// Reading Log check: drives the app through the accessibility tree (AT-SPI).
// Run with gjs: gjs -m check.mjs APP APP_DIR WORK_DIR
import Atspi from 'gi://Atspi';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const APP = ARGV[0], APP_DIR = ARGV[1], WORK = ARGV[2], MODE = GLib.getenv('CHECK_MODE') || 'en', SPIN = GLib.getenv('CHECK_SPIN') || '';
const FORB = ['Reading Log', 'Reading', 'Finished', 'Want to read', 'Add pages', 'Pages', 'Add', 'Cancel', 'Add book', 'Title', 'Author', 'Total pages', 'No books yet'];
const TEXTS = {
    en: { appTitle: 'Reading Log', reading: 'Reading', finished: 'Finished', want: 'Want to read', addPages: 'Add pages', pages: 'Pages', add: 'Add', cancel: 'Cancel', addBook: 'Add book', title: 'Title', author: 'Author', total: 'Total pages', count: 'Finished this year', empty: 'No books yet', hint: 'Add your first book to start your reading log.', titleError: /title/i, pagesError: /pages/i, forbidden: FORB },
    es: { appTitle: 'Registro de lectura', reading: 'Leyendo', finished: 'Terminados', want: 'Por leer', addPages: 'Añadir páginas', pages: 'Páginas', add: 'Añadir', cancel: 'Cancelar', addBook: 'Añadir libro', title: 'Título', author: 'Autor', total: 'Páginas totales', count: 'Terminados este año', empty: 'Aún no hay libros', hint: 'Añade tu primer libro para empezar tu registro de lectura.', titleError: /t[ií]tulo/i, pagesError: /p[aá]ginas?/i, forbidden: FORB },
};
const T = TEXTS[MODE];
const EN = ['runs 5 seconds in English with --add, without crashing or a critical log message', '--add opens the Add book dialog with Title, Author, Total pages, Cancel and Add', 'shows the eight books with status, author and progress', 'shows Finished this year: 2', "Add pages updates a Reading book's progress and percent", 'reaching the last page moves a book to Finished and updates the count to 3', 'Add book shows an error for an empty title and for pages not above zero', 'Cancel closes the Add book dialog without adding a book', 'Add adds a valid book to the list and closes the dialog', '--empty shows the friendly empty screen'];
const ES = ['runs 5 seconds in Spanish with --add, without crashing or a critical log message', 'Spanish: uses Spanish labels and the Add book dialog', 'Spanish: shows errors for an empty title and pages not above zero, and Cancelar closes the dialog'];
const NAMES = MODE === 'es' ? ES : EN;
const ENTRY = new Set(['text', 'entry', 'text box', 'password text', 'spin button']), BTN = new Set(['button', 'push button', 'toggle button', 'menu button']);
const CLICK = new Set(['button', 'push button', 'toggle button', 'radio button', 'page tab', 'tab', 'list item', 'menu item']);
const DIALOG = new Set(['dialog', 'alert', 'frame', 'window']), BAD_LOG = /(CRITICAL|Gtk-ERROR|GLib-GIO-ERROR|Segmentation fault)/;
const TITLES = ['The Lantern of Quiet Streets', 'A Field Guide to Small Weather', 'Seven Kitchens of the North Wind', 'Paper Boats at Dawn', "The Orchard Keeper's Ledger", 'An Atlas of Imaginary Rivers', 'The Long and Winding Road Through the Valley of Forgotten Lanterns and Paper Cranes', 'A Winter of Small Repairs'];
const AUTHORS = ['Mara Vell', 'Tomas Iriarte', 'Clara Mendes', 'Ines Calder', 'Ruben Salas', 'Nerea Prats', 'Elias North', 'Julia Arce'];
const sleep = ms => new Promise(resolve => { GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { resolve(); return GLib.SOURCE_REMOVE; }); });
const norm = s => (s ?? '').replace(/\s+/g, ' ').trim();
const key = s => norm(s).toLowerCase().replace(/[▶►→▸+＋✓✔•·]/gu, ' ').replace(/[(\[]\s*\d+\s*[)\]]/g, ' ').replace(/\s+\d+$/u, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const nameIs = (actual, label) => { const a = key(actual), l = key(label); return a === l || a === `${l} ${l}`; };
// An icon button may carry its label only as a tooltip, which arrives as the description.
const isButton = (n, label) => BTN.has(n.role) && nameIs(n.name || n.desc, label);
// A menu button is a button around the one that can be pressed, so one with an action goes first.
const pickButton = (nodes, label) => { const all = nodes.filter(n => n.showing && isButton(n, label)); return all.find(n => actionCount(n) > 0) ?? all[0] ?? null; };
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lines = [], write = line => { lines.push(line); GLib.file_set_contents(WORK + '/result.txt', lines.join('\n') + '\n'); };
const actionCount = n => { try { return n.acc.get_n_actions(); } catch (e) { return 0; } };
const click = async n => { if (!n) return false; try { return await n.acc.do_action(0); } catch (e) { return false; } };
async function check(name, fn) { try { const r = await fn(); write(r === true ? `ok ${name}` : `FAIL ${name}: ${r || 'failed'}`); } catch (e) { write(`FAIL ${name}: ${e.message ?? e}`); } }
function info(acc) {
    const n = {acc, role: '', name: '', desc: '', showing: false};
    try { n.role = (acc.get_role_name() || '').toLowerCase(); n.name = norm(acc.get_name()); n.desc = norm(acc.get_description()); n.showing = acc.get_state_set().contains(Atspi.StateType.SHOWING); } catch (e) {}
    return n;
}
function walk(root) {
    const out = [], stack = [[root, 0, null]];
    while (stack.length > 0) {
        const [acc, depth, parent] = stack.pop();
        if (!acc || depth > 60) continue;
        const n = info(acc); n.parent = parent; out.push(n);
        let count = 0; try { count = acc.get_child_count(); } catch (e) {}
        for (let i = count - 1; i >= 0; i--) { let child = null; try { child = acc.get_child_at_index(i); } catch (e) {} if (child) stack.push([child, depth + 1, n]); }
    }
    return out;
}
function findApp(pid) {
    const desktop = Atspi.get_desktop(0); let count = 0; try { count = desktop.get_child_count(); } catch (e) {}
    for (let i = 0; i < count; i++) {
        let app = null; try { app = desktop.get_child_at_index(i); } catch (e) {}
        let apid = -1; try { apid = app?.get_process_id(); } catch (e) {}
        if (app && apid === pid) return app;
    }
    return null;
}
async function waitFor(fn, timeoutMs, stepMs = 150) {
    const end = Date.now() + timeoutMs;
    for (;;) { let value = null; try { value = await fn(); } catch (e) {} if (value) return value; if (Date.now() >= end) return null; await sleep(stepMs); }
}
function processAlive(pid) {
    try { const [ok, bytes] = GLib.file_get_contents(`/proc/${pid}/stat`); if (!ok) return false; const text = new TextDecoder().decode(bytes), i = text.lastIndexOf(')'); return !'ZX'.includes(text.slice(i + 2, i + 3)); } catch (e) { return false; }
}
let serial = 0;
function launchApp(args, lang) {
    serial++; const log = GLib.build_filenamev([WORK, `app-${serial}.log`]);
    const launcher = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.NONE}); launcher.set_cwd(APP_DIR); launcher.setenv('LANG', lang, true);
    launcher.setenv('CHECK_SPIN_DIR', WORK, true);
    const proc = launcher.spawnv(['/bin/sh', '-c', 'log=$1; pre=$2; shift 2; LD_PRELOAD="$pre" exec "$@" >"$log" 2>&1', 'sh', log, SPIN, APP, ...args]);
    return {proc, log, pid: Number(proc.get_identifier())};
}
async function stopApp(run) {
    if (!run) return;
    const {proc, pid} = run;
    if (processAlive(pid)) {
        try { proc.send_signal(15); } catch (e) {}
        for (let i = 0; i < 40 && processAlive(pid); i++) await sleep(50);
        if (processAlive(pid)) { try { proc.force_exit(); } catch (e) {} await sleep(100); }
    }
    try { proc.wait(null); } catch (e) {}
}
// One more try when the app runs but never reached the accessibility bus, which happens on a busy computer.
async function startApp(args, lang) {
    for (let last = false; ; last = true) {
        const run = launchApp(args, lang), app = await waitFor(() => findApp(run.pid), 8000);
        if (app || last || !processAlive(run.pid)) return [run, app];
        await stopApp(run);
    }
}
function readLog(run) { try { const [, bytes] = GLib.file_get_contents(run.log); return new TextDecoder().decode(bytes); } catch (e) { return ''; } }
const findDialog = (app, title) => walk(app).find(n => n.showing && DIALOG.has(n.role) && nameIs(n.name, title)) ?? null;
const findEntry = (root, label) => walk(root.acc ?? root).find(n => n.showing && ENTRY.has(n.role) && nameIs(n.name, label)) ?? null;
const findButton = (root, label) => pickButton(walk(root.acc ?? root), label);
// A number field may be an AdwSpinRow, which the accessibility tree leaves out; spin.c inside the app answers for it.
async function spin(label, value) {
    if (!SPIN) return null;
    const out = `${WORK}/spin.out`; GLib.unlink(out); GLib.file_set_contents(`${WORK}/spin.cmd`, `${label}\n${value}`);
    const text = await waitFor(() => { const [ok, bytes] = GLib.file_get_contents(out); return ok ? new TextDecoder().decode(bytes) : null; }, 1500, 40);
    return text && text !== 'none' ? {spin: label, value: Number(text)} : null;
}
const field = async (root, label) => findEntry(root, label) ?? await spin(label, '?');
async function setEntry(entry, text) {
    if (!entry) return false;
    if (entry.spin) { const now = await spin(entry.spin, text); if (!now) return false; entry.value = now.value; await sleep(100); return true; }
    if (entry.role === 'spin button') { try { entry.acc.get_value_iface().set_current_value(Number(text)); entry.value = entry.acc.get_value_iface().get_current_value(); await sleep(100); return true; } catch (e) {} }
    try { entry.acc.set_text_contents(text); } catch (e) { return false; }
    await sleep(150); return true;
}
function textBag(app) { const bag = new Map(); for (const n of walk(app)) if (n.showing) for (const t of [n.name, n.desc]) if (t) bag.set(t, (bag.get(t) ?? 0) + 1); return bag; }
async function waitNewText(app, before, regex, timeoutMs = 2500) {
    const end = Date.now() + timeoutMs;
    for (;;) {
        const after = textBag(app), all = [];
        for (const [t, c] of after) if (c > (before.get(t) ?? 0) && !all.includes(t)) all.push(t);
        const hit = all.find(t => regex.test(t));
        if (hit) return {hit, all};
        if (Date.now() >= end) return {hit: null, all};
        await sleep(150);
    }
}
const visibleText = app => walk(app).filter(n => n.showing && n.name).map(n => n.name);
const hasText = (arr, needle) => norm(arr.join(' ')).toLowerCase().includes(norm(needle).toLowerCase());
const rawOf = arr => norm(arr.join(' | '));
const hasProgress = (arr, r, t, p) => { const raw = rawOf(arr); return new RegExp(`(^|\\D)${r}\\D{0,14}${t}(\\D|$)`).test(raw) && new RegExp(`(^|\\D)${p}\\s*%`).test(raw); };
const countOf = arr => { const m = rawOf(arr).match(new RegExp(esc(T.count) + '[\\s:|]*(\\d+)', 'i')); return m ? Number(m[1]) : null; };
const statusControl = (app, label) => walk(app).find(n => n.showing && CLICK.has(n.role) && actionCount(n) > 0 && nameIs(n.name, label));
async function showStatus(app, label) { const c = statusControl(app, label); if (c) { await click(c); await sleep(300); } }
async function collectAll(app) {
    const bag = new Set(), grab = () => { for (const n of walk(app)) if (n.showing && (n.name || (BTN.has(n.role) && n.desc))) bag.add(n.name || n.desc); };
    grab();
    for (const label of [T.reading, T.finished, T.want]) { await showStatus(app, label); grab(); }
    return [...bag];
}
function findRowButton(app, title, label) {
    const start = walk(app).find(n => n.showing && key(n.name).includes(key(title)));
    for (let anc = start, i = 0; anc && i < 8; anc = anc.parent, i++) { const btn = pickButton(walk(anc.acc), label); if (btn) return btn; }
    return null;
}
async function openAddPages(app) {
    await showStatus(app, T.reading);
    const btn = findRowButton(app, TITLES[0], T.addPages);
    if (!btn) return {error: `no "${T.addPages}" button in the row for "${TITLES[0]}"`};
    await click(btn);
    const entry = await waitFor(() => walk(app).find(n => n.showing && ENTRY.has(n.role) && nameIs(n.name, T.pages)), 1200) ?? await spin(T.pages, '?');
    return entry ? {entry} : {error: `clicking "${T.addPages}" did not show a "${T.pages}" field`};
}
async function openAddBook(app) {
    const btn = findButton(app, T.addBook);
    if (!btn) return {error: `no "${T.addBook}" button in the main window`};
    await click(btn);
    const dlg = await waitFor(() => findDialog(app, T.addBook), 3000);
    return dlg ? {dlg} : {error: `clicking "${T.addBook}" did not open a dialog named "${T.addBook}"`};
}
async function addPages(app, amount) {
    const opened = await openAddPages(app);
    if (opened.error) return opened.error;
    await setEntry(opened.entry, String(amount));
    const add = findButton(app, T.add);
    if (!add) return `no "${T.add}" button in the Add pages form`;
    await click(add); await sleep(400); return true;
}
function pageProblems(all) {
    const problems = [];
    for (const st of [T.reading, T.finished, T.want]) if (!hasText(all, st)) problems.push(`status "${st}" is not shown`);
    for (const title of TITLES) if (!hasText(all, title)) problems.push(`missing book "${title.slice(0, 34)}"`);
    for (const author of AUTHORS) if (!hasText(all, author)) problems.push(`missing author "${author}"`);
    for (const [r, t, p] of [[120, 300, 40], [48, 160, 30], [210, 350, 60], [220, 220, 100], [180, 180, 100], [0, 280, 0], [0, 420, 0], [0, 360, 0]])
        if (!hasProgress(all, r, t, p)) problems.push(`missing progress ${r}/${t} ${p}%`);
    return problems.length ? `${problems.slice(0, 5).join('; ')} (visible: ${rawOf(all).slice(0, 260)})` : true;
}
function runProblem(run, app) { return !app ? 'the app did not appear on the accessibility bus' : (!processAlive(run.pid) ? 'the app is not running' : null); }
async function fiveSeconds(run, app) {
    if (!app) return 'the app did not appear on the accessibility bus';
    await sleep(5000);
    if (!processAlive(run.pid)) return 'the app exited during the 5 second run';
    const log = readLog(run);
    return BAD_LOG.test(log) ? `the log has a critical message: ${log.split('\n').find(l => BAD_LOG.test(l)).slice(0, 140)}` : true;
}
function missingChecks() { for (const name of NAMES) if (!lines.some(l => l === `ok ${name}` || l.startsWith(`FAIL ${name}:`))) write(`FAIL ${name}: no result (the check stopped early)`); }

async function english() {
    let run = null, app = null;
    try {
        [run, app] = await startApp(['--add'], 'en_US.UTF-8');
        await check(EN[0], () => fiveSeconds(run, app));
        await check(EN[1], async () => {
            const p = runProblem(run, app); if (p) return p;
            const dlg = findDialog(app, T.addBook) ?? await waitFor(() => findDialog(app, T.addBook), 2000);
            if (!dlg) return `--add did not open a dialog named "${T.addBook}"`;
            const missing = [];
            for (const l of [T.title, T.author, T.total]) if (!await field(dlg, l)) missing.push(`field "${l}"`);
            for (const l of [T.cancel, T.add]) if (!findButton(dlg, l)) missing.push(`button "${l}"`);
            return missing.length ? `missing ${missing.join(', ')}` : true;
        });
        await stopApp(run); run = null;
        [run, app] = await startApp([], 'en_US.UTF-8');
        await check(EN[2], async () => { const p = runProblem(run, app); return p ? p : pageProblems(await collectAll(app)); });
        await check(EN[3], async () => {
            const p = runProblem(run, app); if (p) return p;
            const all = await collectAll(app), n = countOf(all);
            return n === 2 ? true : `expected "Finished this year: 2", found ${n === null ? 'no count' : n} (visible: ${rawOf(all).slice(0, 260)})`;
        });
        await check(EN[4], async () => {
            const p = runProblem(run, app); if (p) return p;
            const added = await addPages(app, 30); if (added !== true) return added;
            const all = await collectAll(app), problems = [];
            if (!hasProgress(all, 150, 300, 50)) problems.push('progress did not update to 150/300 50%');
            if (hasProgress(all, 120, 300, 40)) problems.push('old progress 120/300 40% is still shown');
            return problems.length ? `${problems.join('; ')} (visible: ${rawOf(all).slice(0, 240)})` : true;
        });
        await check(EN[5], async () => {
            const p = runProblem(run, app); if (p) return p;
            const added = await addPages(app, 150); if (added !== true) return added;
            const all = await collectAll(app);
            if (!hasProgress(all, 300, 300, 100)) return `progress is not 300/300 100% after reaching the last page (visible: ${rawOf(all).slice(0, 240)})`;
            if (countOf(all) !== 3) return `Finished this year should be 3, found ${countOf(all)}`;
            await showStatus(app, T.finished);
            return hasText(visibleText(app), TITLES[0]) ? true : 'the book is not shown under Finished after reaching the last page';
        });
        await check(EN[6], async () => {
            const p = runProblem(run, app); if (p) return p;
            const o = await openAddBook(app); if (o.error) return o.error;
            let d = findDialog(app, T.addBook);
            // Both errors are compared with the form as it opened, since one message can name both fields at once.
            const before = textBag(app);
            await click(findButton(d, T.add));
            let r = await waitNewText(app, before, T.titleError);
            if (!findDialog(app, T.addBook)) return 'the dialog closed with an empty title';
            if (!r.hit) return `no error mentioning "title" appeared (new texts: ${rawOf(r.all) || 'none'})`;
            d = findDialog(app, T.addBook);
            if (!await setEntry(findEntry(d, T.title), 'Salt and Cedar')) return `could not type into "${T.title}"`;
            const total = await field(d, T.total);
            if (!await setEntry(total, '0')) return `could not type into "${T.total}"`;
            if (total.value > 0) return true; // a number field that cannot go below 1 needs no error
            await click(findButton(d, T.add));
            r = await waitNewText(app, before, T.pagesError);
            if (!findDialog(app, T.addBook)) return 'the dialog closed when total pages was 0';
            return r.hit ? true : `no error mentioning "pages" appeared (new texts: ${rawOf(r.all) || 'none'})`;
        });
        await check(EN[7], async () => {
            const p = runProblem(run, app); if (p) return p;
            let d = findDialog(app, T.addBook);
            if (!d) { const o = await openAddBook(app); if (o.error) return o.error; d = findDialog(app, T.addBook); }
            const cancel = findButton(d, T.cancel); if (!cancel) return `no "${T.cancel}" button`;
            await click(cancel);
            if (!await waitFor(() => !findDialog(app, T.addBook), 3000)) return `clicking "${T.cancel}" did not close the dialog`;
            return hasText(await collectAll(app), 'Salt and Cedar') ? '"Salt and Cedar" was added even though Cancel was clicked' : true;
        });
        await check(EN[8], async () => {
            const p = runProblem(run, app); if (p) return p;
            const o = await openAddBook(app); if (o.error) return o.error;
            const d = findDialog(app, T.addBook);
            for (const [l, v] of [[T.title, 'Salt and Cedar'], [T.author, 'Lia Farrow'], [T.total, '180']]) if (!await setEntry(await field(d, l), v)) return `could not type into "${l}"`;
            await sleep(200); await click(findButton(findDialog(app, T.addBook), T.add));
            if (!await waitFor(() => !findDialog(app, T.addBook), 3500)) return 'the dialog stayed open for a valid book';
            const all = await collectAll(app);
            if (!hasText(all, 'Salt and Cedar')) return 'the new book "Salt and Cedar" is not shown';
            if (!hasText(all, 'Lia Farrow')) return 'the new author "Lia Farrow" is not shown';
            await showStatus(app, T.want);
            if (!hasText(visibleText(app), 'Salt and Cedar')) return 'the new book is not shown under Want to read';
            return hasProgress(all, 0, 180, 0) ? true : 'the new book does not show 0/180 pages and 0%';
        });
        await stopApp(run); run = null; app = null;
        await check(EN[9], async () => {
            const [r, a] = await startApp(['--empty'], 'en_US.UTF-8');
            try {
                if (!a) return 'the app did not appear on the accessibility bus';
                await sleep(800); const texts = visibleText(a);
                if (!hasText(texts, T.empty)) return `"--empty" does not show "${T.empty}" (visible: ${rawOf(texts).slice(0, 220)})`;
                if (!hasText(texts, T.hint)) return `"--empty" does not show "${T.hint}"`;
                return hasText(texts, TITLES[0]) ? '"--empty" still shows the books' : true;
            } finally { await stopApp(r); }
        });
    } finally { await stopApp(run); missingChecks(); }
}

async function spanish() {
    let run = null, app = null;
    try {
        [run, app] = await startApp(['--add'], 'es_ES.UTF-8');
        await check(ES[0], () => fiveSeconds(run, app));
        await check(ES[1], async () => {
            const p = runProblem(run, app); if (p) return p;
            const dlg = findDialog(app, T.addBook) ?? await waitFor(() => findDialog(app, T.addBook), 2000);
            if (!dlg) return `--add did not open a dialog named "${T.addBook}"`;
            const problems = [];
            for (const l of [T.title, T.author, T.total]) if (!await field(dlg, l)) problems.push(`no "${l}" field`);
            for (const l of [T.cancel, T.add]) if (!findButton(dlg, l)) problems.push(`no "${l}" button`);
            const cancel = findButton(dlg, T.cancel);
            if (cancel) { await click(cancel); await waitFor(() => !findDialog(app, T.addBook), 3000); }
            if (findDialog(app, T.addBook)) problems.push(`"${T.cancel}" did not close the dialog`);
            const all = await collectAll(app), raw = rawOf(all);
            if (!hasText(all, T.appTitle)) problems.push(`window title "${T.appTitle}" is not shown`);
            for (const st of [T.reading, T.finished, T.want]) if (!hasText(all, st)) problems.push(`no status "${st}"`);
            if (!all.some(n => nameIs(n, T.addBook))) problems.push(`no "${T.addBook}" button`);
            if (!all.some(n => nameIs(n, T.addPages))) problems.push(`no "${T.addPages}" action`);
            if (countOf(all) !== 2) problems.push(`count should be 2, found ${countOf(all)}`);
            if (!/\bp[aá]ginas?\b/i.test(raw)) problems.push('progress does not use "páginas"');
            if (!hasProgress(all, 120, 300, 40)) problems.push('missing progress 120/300 40%');
            const eng = walk(app).filter(n => n.showing && n.name && T.forbidden.some(f => nameIs(n.name, f))).map(n => n.name);
            if (eng.length) problems.push(`English labels still shown: ${[...new Set(eng)].slice(0, 8).join(', ')}`);
            if (/\bfinished this year\b/i.test(raw) || /\bpages\b/i.test(raw)) problems.push('English count or pages text still shown');
            return problems.length ? `${problems.slice(0, 5).join('; ')} (visible: ${raw.slice(0, 240)})` : true;
        });
        await check(ES[2], async () => {
            const p = runProblem(run, app); if (p) return p;
            const o = await openAddBook(app); if (o.error) return o.error;
            let d = findDialog(app, T.addBook);
            // Both errors are compared with the form as it opened, since one message can name both fields at once.
            const before = textBag(app);
            await click(findButton(d, T.add));
            let r = await waitNewText(app, before, T.titleError);
            if (!findDialog(app, T.addBook)) return 'the dialog closed with an empty title';
            if (!r.hit) return `no error mentioning "título" appeared (new texts: ${rawOf(r.all) || 'none'})`;
            d = findDialog(app, T.addBook);
            if (!await setEntry(findEntry(d, T.title), 'Sal y cedro')) return `could not type into "${T.title}"`;
            const total = await field(d, T.total);
            if (!await setEntry(total, '0')) return `could not type into "${T.total}"`;
            if (!(total.value > 0)) { // a number field that cannot go below 1 needs no error
                await click(findButton(d, T.add));
                r = await waitNewText(app, before, T.pagesError);
                if (!findDialog(app, T.addBook)) return 'the dialog closed with total pages 0';
                if (!r.hit) return `no error mentioning "páginas" appeared (new texts: ${rawOf(r.all) || 'none'})`;
            }
            d = findDialog(app, T.addBook);
            const cancel = findButton(d, T.cancel); if (!cancel) return `no "${T.cancel}" button`;
            await click(cancel);
            if (!await waitFor(() => !findDialog(app, T.addBook), 3000)) return `clicking "${T.cancel}" did not close the dialog`;
            return hasText(await collectAll(app), 'Sal y cedro') ? 'the book was added even though Cancelar was clicked' : true;
        });
    } finally { await stopApp(run); missingChecks(); }
}

Atspi.init();
try { if (MODE === 'es') await spanish(); else await english(); }
catch (e) { for (const name of NAMES) if (!lines.some(l => l === `ok ${name}` || l.startsWith(`FAIL ${name}:`))) write(`FAIL ${name}: the check crashed (${e.message ?? e})`); }
write('#END');
