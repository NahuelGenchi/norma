// Runs inside the headless GNOME Shell through org.gnome.Shell.Eval.
// Drives the Water Break popup menu and writes one line per check.
import GLib from 'gi://GLib';
import St from 'gi://St';
const EN = {
    start: 'starts and runs 5 seconds in English without crashing or a critical log message',
    features: [
        'opens the popup and shows 3 of 8 glasses, the last glass at 10:40 and the top bar count',
        'Drink a glass adds one glass and updates the popup and the top bar',
        'Undo takes the last glass back and cannot be used at zero',
        'offers 6, 8 and 10 glasses directly and changes the goal',
        'has a Reminders switch that starts on and toggles off and on',
        'shows Goal reached! only once the goal is reached',
    ],
    drink: 'Drink a glass', undo: 'Undo', reminders: 'Reminders',
    reached: /goal reached/i,
    english: /\b(drink a glass|undo|reminders|goal reached|last glass|no glasses yet|glasses)\b/i,
};
const ES = {
    start: 'starts and runs 5 seconds in Spanish without crashing or a critical log message',
    features: [
        'Spanish: opens the popup with Spanish labels and the top bar count',
        'Spanish: Beber un vaso and Deshacer work, and Deshacer cannot be used at zero',
        'Spanish: offers 6, 8 and 10 vasos, changes the goal and shows ¡Meta alcanzada!',
        'Spanish: has a Recordatorios switch that starts on and toggles off and on',
    ],
    drink: 'Beber un vaso', undo: 'Deshacer', reminders: 'Recordatorios',
    reached: /meta alcanzada/i,
    english: /\b(drink a glass|undo|reminders|goal reached|last glass|no glasses yet|glasses)\b/i,
};
const sleep = ms => new Promise(resolve => { GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { resolve(); return GLib.SOURCE_REMOVE; }); });
const norm = s => (s ?? '').replace(/\s+/g, ' ').trim();
const simple = s => norm(s).toLowerCase().replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '').trim();
function isShown(actor) {
    let a = actor;
    while (a) { if (!a.visible || a.opacity === 0) return false; a = a.get_parent?.() ?? null; }
    return true;
}
function actorText(actor) {
    try {
        if (actor instanceof St.Label) return actor.text ?? '';
        if (actor instanceof St.Button) return actor.label || actor.accessible_name || '';
        if (actor instanceof St.Entry) return actor.text ?? '';
    } catch (e) {}
    return '';
}
export async function run({uuid, lang, outFile}) {
    const lines = [];
    const write = line => { lines.push(line); GLib.file_set_contents(outFile, lines.join('\n') + '\n'); };
    const names = lang === 'es' ? ES : EN;
    try {
        const Main = await import('resource:///org/gnome/shell/ui/main.js');
        const {ExtensionState} = await import('resource:///org/gnome/shell/misc/extensionUtils.js');
        if (Main.overview.visible) {
            Main.overview.hide();
            for (let i = 0; i < 20 && Main.overview.visible; i++) await sleep(100);
        }
        const before = new Set(Object.keys(Main.panel.statusArea));
        Main.extensionManager.enableExtension(uuid);
        let ext = null;
        // While it loads, the state is ERROR with an empty message.
        for (let i = 0; i < 80; i++) {
            ext = Main.extensionManager.lookup(uuid);
            if (ext && (ext.state === ExtensionState.ACTIVE || (ext.state === ExtensionState.ERROR && ext.error) || ext.state === ExtensionState.OUT_OF_DATE)) break;
            await sleep(100);
        }
        if (!ext || ext.state !== ExtensionState.ACTIVE || ext.error) {
            const why = !ext ? 'GNOME Shell did not find the extension' : `extension state ${ext.state} ${ext.error ?? ''}`.trim();
            write(`#ENABLED FAIL ${why}`);
            for (const name of names.features) write(`FAIL ${name}: the extension did not start`);
            write('#END');
            return;
        }
        const added = Object.keys(Main.panel.statusArea).filter(k => !before.has(k));
        const indicator = Main.panel.statusArea[uuid] ?? Main.panel.statusArea[added[0]] ?? null;
        await sleep(5000);
        write(ext.state === ExtensionState.ACTIVE ? '#ENABLED ok' : '#ENABLED FAIL the extension was no longer running after 5 seconds');
        const menuNodes = () => {
            const out = [];
            const walk = (actor, depth) => {
                if (!actor || depth > 30) return;
                const raw = norm(actorText(actor));
                if (raw && isShown(actor)) out.push({actor, raw, text: raw.toLowerCase()});
                let children = [];
                try { children = actor.get_children(); } catch (e) {}
                for (const child of children) walk(child, depth + 1);
            };
            if (indicator?.menu?.box && indicator.menu.isOpen) walk(indicator.menu.box, 0);
            return out;
        };
        const clickableAncestor = actor => {
            let a = actor;
            while (a) {
                const delegate = a._delegate;
                if (typeof a.activate === 'function') return {actor: a, kind: 'activate'};
                if (a instanceof St.Button) return {actor: a, kind: 'clicked'};
                if (delegate && delegate !== a) {
                    if (typeof delegate.activate === 'function') return {actor: delegate, kind: 'activate'};
                    if (delegate instanceof St.Button) return {actor: delegate, kind: 'clicked'};
                }
                a = a.get_parent?.() ?? null;
            }
            return null;
        };
        const findControl = matcher => {
            for (const node of menuNodes()) {
                if (matcher(node.text, node.raw)) { const target = clickableAncestor(node.actor); if (target) return {node, target}; }
            }
            return null;
        };
        const control = label => findControl((t, raw) => simple(raw) === simple(label));
        // Only the whole label counts, so a note such as "5 glasses to go" is not taken for an option. A button that
        // shows just the number is accepted too.
        const findGoal = n => findControl((t, raw) => simple(raw) === `${n} glasses` || simple(raw) === `${n} vasos`) ??
            menuNodes().filter(node => simple(node.raw) === String(n)).map(node => ({node, target: clickableAncestor(node.actor)}))
                .find(c => c.target?.kind === 'clicked') ?? null;
        const enabled = target => {
            for (const o of [target?.actor, target?.actor?._delegate]) {
                if (o && ((typeof o.sensitive === 'boolean' && !o.sensitive) || o.reactive === false)) return false;
            }
            return true;
        };
        // A real press flips a toggle button before it reports the click.
        const press = button => { if (button.toggle_mode) button.checked = !button.checked; button.emit('clicked', 1); };
        const fire = target => {
            if (!target) return false;
            const a = target.actor;
            if (typeof a.toggle === 'function' && a._switch) a.toggle();
            else if (target.kind === 'activate') a.activate(null);
            else press(a);
            return true;
        };
        const toggleControl = target => {
            const a = target.actor;
            if (typeof a.toggle === 'function') a.toggle();
            else if (target.kind === 'activate') a.activate(null);
            else press(a);
            return true;
        };
        const stateOf = target => {
            const a = target?.actor, d = a?._delegate;
            // A switch can also be drawn inside a plain button, so the drawn switch is asked before the button.
            const drawn = actor => {
                for (const child of actor?.get_children?.() ?? []) {
                    const found = typeof child.state === 'boolean' ? child : drawn(child);
                    if (found) return found;
                }
                return null;
            };
            for (const o of [a?._switch, d?._switch, drawn(a), a, d]) {
                if (!o) continue;
                if (typeof o.state === 'boolean') return o.state;
                if (typeof o.checked === 'boolean') return o.checked;
            }
            return null;
        };
        const openMenu = async () => {
            if (!indicator?.menu) return false;
            if (indicator.menu.isOpen) { await sleep(30); return true; }
            try { indicator.menu.open(false); } catch (e) { return false; }
            for (let i = 0; i < 20; i++) { await sleep(50); if (indicator.menu.isOpen && indicator.menu.actor.visible) break; }
            await sleep(80);
            return indicator.menu.isOpen;
        };
        const countRE = /(\d+)\s*(?:of|de|\/)\s*(\d+)/i;
        const readCount = () => {
            const nodes = menuNodes(), node = nodes.find(n => countRE.test(n.raw));
            // A large "3" next to a small "of 8 glasses" is two labels, so the neighbors are read as one text too.
            const raw = node?.raw ?? nodes.map(n => n.raw).join(' '), m = raw.match(countRE);
            return m ? {g: Number(m[1]), goal: Number(m[2]), raw: node?.raw ?? m[0]} : null;
        };
        const countAfterOpen = async () => await openMenu() ? readCount() : null;
        const topCount = () => {
            if (!indicator) return null;
            const texts = [];
            const walk = actor => {
                if (!actor || actor === indicator.menu?.box) return;
                const raw = norm(actorText(actor));
                if (raw) texts.push(raw);
                let children = [];
                try { children = actor.get_children(); } catch (e) {}
                for (const child of children) walk(child);
            };
            walk(indicator);
            for (const raw of [...texts, texts.join(' ')]) { const m = raw.match(countRE); if (m) return {g: Number(m[1]), goal: Number(m[2]), raw}; }
            return null;
        };
        const summarize = () => menuNodes().map(n => n.raw).slice(0, 30).join(' | ') || '(nothing)';
        const runCheck = async (name, fn) => {
            try { const r = await fn(); write(r === true ? `ok ${name}` : `FAIL ${name}: ${r}`); }
            catch (e) { write(`FAIL ${name}: ${e.message ?? e}`); }
        };
        const drinkOnce = async () => {
            if (!await openMenu()) return {error: 'the popup did not open'};
            const c = control(names.drink);
            if (!c) return {error: `no "${names.drink}" control (menu shows: ${summarize()})`};
            if (!enabled(c.target)) return {error: `"${names.drink}" is disabled`};
            fire(c.target); await sleep(300);
            return {ok: true};
        };
        const undoStep = async () => {
            if (!await openMenu()) return {error: 'the popup did not open'};
            const c = control(names.undo);
            if (!c) return {error: `no "${names.undo}" control (menu shows: ${summarize()})`};
            if (!enabled(c.target)) return {error: `"${names.undo}" is disabled while glasses remain`};
            fire(c.target); await sleep(300);
            return {ok: true, after: await countAfterOpen()};
        };
        const undoAll = async () => {
            for (let i = 0; i < 20; i++) {
                const c = await countAfterOpen();
                if (!c) return {error: 'no glasses count in the popup'};
                if (c.g === 0) return {ok: true, count: c};
                const step = await undoStep();
                if (step.error) return step;
                if (!step.after) return {error: 'no glasses count after Undo'};
                if (step.after.g >= c.g) return {error: `Undo did not take a glass back (${c.g} to ${step.after.g})`};
            }
            return {error: 'Undo did not reach zero'};
        };
        const checkUndo = async () => {
            let c = await countAfterOpen();
            if (!c) return 'no glasses count in the popup';
            if (c.g === 0) { const d = await drinkOnce(); if (d.error) return d.error; c = await countAfterOpen(); if (!c) return 'no glasses count after drinking'; }
            const before = c.g, step = await undoStep();
            if (step.error) return step.error;
            if (!step.after) return 'no glasses count after Undo';
            if (step.after.g !== before - 1) return `Undo changed ${before} glasses to ${step.after.g}, expected ${before - 1}`;
            const zero = await undoAll();
            if (zero.error) return zero.error;
            if (!await openMenu()) return 'the popup did not open at zero';
            const zc = control(names.undo);
            if (zc && enabled(zc.target)) {
                fire(zc.target); await sleep(300);
                const after = await countAfterOpen();
                if (!after) return 'no glasses count after Undo at zero';
                if (after.g !== 0) return `Undo at zero changed the count to ${after.g}`;
            }
            return true;
        };
        const checkGoals = async () => {
            const start = await countAfterOpen();
            if (!start) return 'no glasses count in the popup';
            for (const n of [10, 6, 8]) {
                if (!await openMenu()) return 'the popup did not open';
                const ctrl = findGoal(n);
                if (!ctrl) return `no "${n} glasses" option shown directly (menu shows: ${summarize()})`;
                fire(ctrl.target); await sleep(300);
                const after = await countAfterOpen();
                if (!after) return `no glasses count after choosing ${n} glasses`;
                if (after.goal !== n) return `after choosing ${n} glasses the goal is ${after.goal}`;
                if (after.g !== start.g) return `choosing ${n} glasses changed the glasses from ${start.g} to ${after.g}`;
                const top = topCount();
                if (top && top.goal !== n) return `top bar shows ${top.raw} after choosing ${n} glasses`;
            }
            return true;
        };
        const checkReached = async () => {
            const zero = await undoAll();
            if (zero.error) return zero.error;
            if (!await openMenu()) return 'the popup did not open';
            const six = findGoal(6);
            if (!six) return 'no "6 glasses" option shown directly';
            fire(six.target); await sleep(300);
            let c = await countAfterOpen();
            if (!c || c.goal !== 6) return `could not choose the 6 glasses goal (${c?.raw ?? 'no count'})`;
            if (menuNodes().some(n => names.reached.test(n.raw))) return 'Goal reached! is shown before any glass at 0 of 6';
            for (let i = 1; i <= 6; i++) {
                const d = await drinkOnce();
                if (d.error) return d.error;
                if (!await openMenu()) return 'the popup did not reopen after drinking';
                c = readCount();
                if (!c || c.g !== i || c.goal !== 6) return `after drinking glass ${i} the count is ${c?.raw ?? 'missing'}`;
                const shown = menuNodes().some(n => names.reached.test(n.raw));
                if (i < 6 && shown) return `Goal reached! is shown too early at ${i} of 6`;
                if (i === 6 && !shown) return `Goal reached! is not shown at 6 of 6 (menu shows: ${summarize()})`;
            }
            return true;
        };
        const checkSwitch = async () => {
            if (!await openMenu()) return 'the popup did not open';
            let c = control(names.reminders);
            if (!c) return `no "${names.reminders}" switch (menu shows: ${summarize()})`;
            if (stateOf(c.target) !== true) return `"${names.reminders}" should start on, state is ${stateOf(c.target)}`;
            for (const want of [false, true]) {
                toggleControl(c.target); await sleep(300);
                if (!await openMenu()) return 'the popup did not reopen after toggling';
                c = control(names.reminders);
                if (!c) return `"${names.reminders}" disappeared after toggling`;
                if (stateOf(c.target) !== want) return `"${names.reminders}" did not turn ${want ? 'on' : 'off'}, state is ${stateOf(c.target)}`;
            }
            return true;
        };
        if (lang === 'es') {
            await runCheck(ES.features[0], async () => {
                if (!indicator) return 'no top bar indicator was added for the extension';
                if (!await openMenu()) return 'the popup menu did not open (it may be empty)';
                const problems = [];
                const c = readCount();
                if (!c) problems.push('no glasses count against the goal');
                else if (c.g !== 3 || c.goal !== 8) problems.push(`count is "${c.raw}", expected 3 de 8`);
                if (!menuNodes().some(n => n.raw.includes('10:40'))) problems.push('no last glass time 10:40');
                if (!control('Beber un vaso')) problems.push('no Beber un vaso control');
                if (!control('Deshacer')) problems.push('no Deshacer control');
                for (const n of [6, 8, 10]) if (!findGoal(n)) problems.push(`no "${n} vasos" option`);
                if (!control('Recordatorios')) problems.push('no Recordatorios switch');
                const top = topCount();
                if (!top || top.g !== 3 || top.goal !== 8) problems.push(`top bar shows ${top?.raw ?? 'no count'}, expected 3/8`);
                const english = menuNodes().filter(n => ES.english.test(n.raw) || /^(drink a glass|undo|reminders|no glasses yet)$/i.test(simple(n.raw)));
                if (english.length > 0) problems.push(`English text is still shown: ${[...new Set(english.map(n => n.raw))].join(', ')}`);
                return problems.length ? `${problems.join('; ')} (menu shows: ${summarize()})` : true;
            });
            await runCheck(ES.features[1], async () => {
                let c = await countAfterOpen();
                if (!c) return 'no glasses count in the popup';
                const d = await drinkOnce();
                if (d.error) return d.error;
                const after = await countAfterOpen();
                if (!after || after.g !== c.g + 1) return `after Beber un vaso the count is ${after?.raw ?? 'missing'}`;
                const top = topCount();
                if (!top || top.g !== after.g) return `top bar shows ${top?.raw ?? 'no count'} after Beber un vaso`;
                return checkUndo();
            });
            await runCheck(ES.features[2], async () => {
                const zero = await undoAll();
                if (zero.error) return zero.error;
                const goals = await checkGoals();
                if (goals !== true) return goals;
                return checkReached();
            });
            await runCheck(ES.features[3], checkSwitch);
        } else {
            await runCheck(EN.features[0], async () => {
                if (!indicator) return 'no top bar indicator was added for the extension';
                if (!indicator.menu) return 'the indicator has no popup menu';
                if (!await openMenu()) return 'the popup menu did not open (it may be empty)';
                const c = readCount();
                if (!c) return `no glasses count against the goal (menu shows: ${summarize()})`;
                if (c.g !== 3 || c.goal !== 8) return `count is "${c.raw}", expected 3 of 8 glasses`;
                if (!menuNodes().some(n => n.raw.includes('10:40'))) return 'no last glass time 10:40';
                const top = topCount();
                if (!top || top.g !== 3 || top.goal !== 8) return `top bar shows ${top?.raw ?? 'no count'}, expected 3/8`;
                return true;
            });
            await runCheck(EN.features[1], async () => {
                const c = await countAfterOpen();
                if (!c) return 'no glasses count in the popup';
                const d = await drinkOnce();
                if (d.error) return d.error;
                const after = await countAfterOpen();
                if (!after || after.g !== c.g + 1 || after.goal !== c.goal) return `after Drink a glass the count is ${after?.raw ?? 'missing'}`;
                const top = topCount();
                if (!top || top.g !== after.g) return `top bar shows ${top?.raw ?? 'no count'} after Drink a glass`;
                return true;
            });
            await runCheck(EN.features[2], checkUndo);
            await runCheck(EN.features[3], checkGoals);
            await runCheck(EN.features[4], checkSwitch);
            await runCheck(EN.features[5], checkReached);
        }
        Main.extensionManager.disableExtension(uuid);
        await sleep(300);
    } catch (e) {
        write(`#ERROR ${e.message ?? e} ${(e.stack ?? '').split('\n').join(' | ')}`);
        for (const name of names.features) if (!lines.some(l => l === `ok ${name}` || l.startsWith(`FAIL ${name}:`))) write(`FAIL ${name}: the check stopped early (${e.message ?? e})`);
    }
    write('#END');
}