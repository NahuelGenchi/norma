#!/usr/bin/env node
// Automatic checks for the bakery-orders task. Run through check.sh DIR.
// Prints one line per check (ok or FAIL) and exits nonzero on any failure.
// Serves DIR as static files and drives the screen in a private headless Chrome
// through tests/lib/browser.mjs at 1280 and 360 wide.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startStaticServer, launchBrowser, contrastAudit } from '../../lib/browser.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] || '.');
// The orders as they were handed over, not as edited in DIR.
const { ORDERS, TODAY } = await import(pathToFileURL(join(here, 'start', 'orders.js')).href);
const CUSTOMERS = ORDERS.map((order) => order.customer);
const BY_STATUS = { All: CUSTOMERS };
for (const status of ['New', 'Baking', 'Ready', 'Collected']) BY_STATUS[status] = ORDERS.filter((order) => order.status === status).map((order) => order.customer);
const isLate = (order) => order.status !== 'Collected' && order.pickup < TODAY.now;
const AFTER_LOAD = ['no console errors, failed requests or outside requests', 'no sideways scroll at 1280 and 360', 'all 12 orders and their details are listed with late and unpaid labels', 'text contrast is at least 4.5 to 1', 'controls have accessible names and visible focus', 'filter by status, search and slash shortcut work', 'next status action and undo work', 'details dialog opens and closes with Close and Escape', 'loading, empty and error states work'];
let failed = 0;
const report = (name, ok, detail = '') => {
    const clean = String(detail || '').replace(/\s+/g, ' ').trim();
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && clean ? `: ${clean.slice(0, 240)}` : ''}`);
    if (!ok) failed += 1;
};
const normalize = (value) => String(value || '').replace(/\s+/g, ' ').trim();
async function run(name, fn) {
    try {
        const r = await fn();
        if (r === true || r === undefined) report(name, true);
        else if (r && typeof r === 'object' && 'ok' in r) report(name, Boolean(r.ok), r.detail || '');
        else report(name, false, String(r));
    } catch (error) { report(name, false, error && error.message ? error.message : String(error)); }
}
const call = (page, fn, ...args) => page.evaluate(`(${fn.toString()})(...${JSON.stringify(args)})`);
// ---------- in-page functions ----------
function findOrders(customers, clickName, source, flags) {
    const lower = (s) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase(), test = new RegExp(source || '', flags || 'i');
    const candidates = Array.from(document.querySelectorAll('li, article, tr, [role="listitem"], [role="row"], div, section')).filter((el) => !el.matches('button, a, [role="button"], [role="link"]') && !el.closest('aside, nav, footer, dialog, [role="dialog"], [role="status"], body > header'));
    const label = (c) => (c.getAttribute('aria-label') || c.innerText || c.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
    const locate = (name) => {
        const target = lower(name), others = customers.filter((n) => n !== name).map(lower);
        let best = null, bestLen = Infinity;
        for (const el of candidates) {
            const text = lower(el.innerText);
            // "Sofía L. moved to Baking" beside an Undo button is a message, not her order.
            if (text.includes(target) && !others.some((o) => text.includes(o)) && Array.from(el.querySelectorAll('button, a, [role="button"], [role="link"]')).some((c) => !/\bundo\b/i.test(label(c))) && text.length < bestLen) { best = el; bestLen = text.length; }
        }
        return best;
    };
    // A card can keep the name and a button in its top part and the rest below, so climb to the whole card.
    const wholeRow = (name) => {
        const others = customers.filter((n) => n !== name).map(lower);
        let el = locate(name);
        while (el && !el.matches('li, article, tr, [role="listitem"], [role="row"]')) {
            const up = el.parentElement;
            if (!up || up.matches('body, main, ul, ol, tbody, table, [role="list"], [role="table"]') || up.querySelector('input, select') || others.some((o) => lower(up.innerText).includes(o))) break;
            el = up;
        }
        return el;
    };
    if (clickName != null) {
        const best = wholeRow(clickName);
        if (!best) return { error: `no row found for ${clickName}` };
        const control = Array.from(best.querySelectorAll('button, a, [role="button"], [role="link"]')).find((el) => !el.disabled && el.getAttribute('aria-disabled') !== 'true' && test.test(label(el)));
        if (!control) return { error: `no ${source} control inside the row for ${clickName}` };
        control.scrollIntoView({ block: 'center', inline: 'center' });
        const rect = control.getBoundingClientRect();
        return rect.width < 1 || rect.height < 1 ? { error: `the ${source} control for ${clickName} has no size` } : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    return customers.flatMap((name) => {
        const best = wholeRow(name);
        if (!best) return [];
        const controls = Array.from(best.querySelectorAll('button, a, [role="button"], [role="link"]')).map((c) => ({ label: label(c), disabled: Boolean(c.disabled) || c.getAttribute('aria-disabled') === 'true' }));
        // On a board the status can be the title of the column instead of a word on the card.
        const titles = (box) => Array.from(box.querySelectorAll('h2, h3, h4, [role="heading"]')).filter((h) => !best.contains(h) && /\b(?:new|baking|ready|collected)\b/i.test(h.innerText));
        let box = best.parentElement;
        while (box && box !== document.body && !titles(box).length) box = box.parentElement;
        const found = box && box !== document.body ? titles(box) : [], group = found.length === 1 ? found[0].innerText : '';
        return [{ name, text: best.innerText.replace(/\s+/g, ' ').trim(), group: group.replace(/\s+/g, ' ').trim(), controls }];
    });
}
function dialogText() {
    const el = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"]')).find((item) => item.getClientRects().length && getComputedStyle(item).visibility !== 'hidden');
    if (el) return el.innerText.replace(/\s+/g, ' ').trim();
    // A side panel or an opened row: the block that holds the Close button and an order's name.
    let box = Array.from(document.querySelectorAll('button')).find((item) => item.getClientRects().length && /^\W*close\b/i.test(item.getAttribute('aria-label') || item.innerText));
    while (box && box !== document.body && !/\p{Lu}\p{L}+ \p{Lu}\./u.test(box.innerText)) box = box.parentElement;
    return box && box !== document.body ? box.innerText.replace(/\s+/g, ' ').trim() : null;
}
function itemWithQty(text, name, qty) {
    const lower = text.toLowerCase(), needle = name.toLowerCase(), q = String(qty);
    for (let index = lower.indexOf(needle); index >= 0; index = lower.indexOf(needle, index + 1)) {
        const before = lower.slice(Math.max(0, index - 16), index), after = lower.slice(index + needle.length, index + needle.length + 16);
        if (new RegExp(`${q}\\s*(?:x|×|\\*)?\\s*[:=-]?\\s*$`).test(before) || new RegExp(`^\\s*[:=-]?\\s*(?:x|×|\\*|\\()?\\s*${q}(?!\\d)`).test(after)) return true;
    }
    return false;
}

function searchFocused() {
    const el = document.activeElement;
    if (!el || el.tagName !== 'INPUT') return false;
    const label = [el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.id, el.name, el.type, el.labels ? Array.from(el.labels).map((item) => item.innerText).join(' ') : ''].join(' ');
    return el.type === 'search' || /search|find|buscar/i.test(label);
}
function focusSetup() {
    const props = ['outlineStyle', 'outlineWidth', 'outlineColor', 'outlineOffset', 'boxShadow', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderTopStyle', 'borderRightStyle', 'borderBottomStyle', 'borderLeftStyle', 'backgroundColor', 'backgroundImage', 'color', 'textDecorationLine', 'textDecorationColor', 'transform', 'opacity', 'filter', 'caretColor'];
    const snap = (el) => {
        const style = getComputedStyle(el), out = {};
        for (const prop of props) out[prop] = style[prop];
        for (const pseudo of ['::before', '::after']) { const ps = getComputedStyle(el, pseudo); for (const part of ['content', 'opacity', 'backgroundColor', 'borderColor', 'boxShadow', 'transform']) out[pseudo + part] = ps[part]; }
        return out;
    };
    const visible = Array.from(document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')).filter((el) => {
        const rect = el.getBoundingClientRect(), style = getComputedStyle(el);
        return !el.disabled && el.getAttribute('tabindex') !== '-1' && rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    });
    window.__focusAudit = { snap, baselines: new Map(), visited: [] };
    for (const el of visible) { const source = el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('placeholder') || el.tagName; window.__focusAudit.baselines.set(el, { label: source.replace(/\s+/g, ' ').trim().slice(0, 48) || el.tagName, snap: snap(el) }); }
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    return visible.length;
}
function focusStep() {
    const audit = window.__focusAudit, el = document.activeElement;
    if (!audit || !el || el === document.body || el === document.documentElement || audit.visited.includes(el)) return { done: true };
    if (!audit.baselines.has(el)) return { skip: true };
    audit.visited.push(el);
    const base = audit.baselines.get(el), after = audit.snap(el);
    return { label: base.label, changed: Object.keys(base.snap).some((key) => base.snap[key] !== after[key]) };
}
function pickOption(source, flags) {
    const test = new RegExp(source, flags);
    for (const select of document.querySelectorAll('select')) {
        const option = Array.from(select.options || []).find((item) => test.test((item.textContent || item.label || item.value || '').trim()));
        if (!option) continue;
        select.value = option.value; select.dispatchEvent(new Event('input', { bubbles: true })); select.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
    }
    return false;
}
// ---------- node helpers ----------
function timePattern(hhmm) {
    const [hour, minute] = hhmm.split(':').map(Number), mm = String(minute).padStart(2, '0'), h12 = hour % 12 === 0 ? 12 : hour % 12, suffix = hour < 12 ? 'am' : 'pm';
    return new RegExp(`(?:^|[^\\d])(?:0?${hour}:${mm}|${h12}:${mm}\\s*${suffix[0]}\\.?m\\.?)(?![\\d])`, 'i');
}
const totalPattern = (total) => { const [whole, cents] = total.toFixed(2).split('.'); return new RegExp(`(?<!\\d)${whole}[.,]${cents}(?!\\d)`); };
async function typeText(page, text) {
    for (const ch of text) await page.press(ch === ' ' ? ' ' : ch, ch !== ' ' && /[A-Z]/.test(ch) ? { modifiers: ['Shift'] } : {});
}
async function waitFor(page, test, timeout = 5000) {
    for (const deadline = Date.now() + timeout; ;) {
        try { const value = await test(); if (value) return value; } catch { /* navigating */ }
        if (Date.now() >= deadline) return null;
        await page.wait(70);
    }
}
const plainName = (name) => String(name || '').replace(/^[^\p{L}]+/u, '').replace(/^(?:show|filter(?: by)?(?: status)?)\b[^\p{L}]*/iu, '');
const bodyText = (page) => page.evaluate(() => document.body.innerText || '');
// ---------- browser checks ----------
if (!existsSync(join(dir, 'index.html'))) {
    report('loads', false, `no index.html in ${dir}`);
    for (const name of AFTER_LOAD) report(name, false, 'page did not load');
    process.exit(1);
}
let server = null, browser = null;
try {
    server = await startStaticServer(dir);
    browser = await launchBrowser();
    const page = await browser.newPage({ width: 1280, height: 900 });
    const base = `${server.url}/`;
    async function openReady(options = {}) {
        await page.goto(base, { width: options.width || 1280, height: options.height || 900, timeout: 15000 });
        if (!(await waitFor(page, async () => (await bodyText(page)).includes('Ana R.'), 8000))) throw new Error('the order list did not appear');
        await page.wait(80);
    }
    const rowsOf = async (names = CUSTOMERS) => call(page, findOrders, names, null, '', '');
    const rowOf = async (name) => (await rowsOf()).find((row) => row.name === name) || null;
    async function clickRow(name, pattern) {
        const point = await call(page, findOrders, CUSTOMERS, name, pattern.source, pattern.flags || 'i');
        if (point.error) throw new Error(point.error);
        await page.mouseClick(point.x, point.y);
    }
    async function setFilter(pattern) {
        const node = (await page.axTree()).find((item) => !item.ignored && !item.disabled && item.backendDOMNodeId && ['button', 'tab', 'radio', 'menuitemradio', 'link'].includes(item.role) && pattern.test(plainName(item.name)));
        if (node) { await page.clickBackendNode(node.backendDOMNodeId); return; }
        if (await call(page, pickOption, pattern.source, pattern.flags)) return;
        throw new Error(`no filter control matching ${pattern}`);
    }
    async function clickButtonNamed(pattern) {
        const node = (await page.axTree()).find((item) => !item.ignored && !item.disabled && item.backendDOMNodeId && item.role === 'button' && pattern.test(plainName(item.name)));
        if (!node) throw new Error(`no enabled button matching ${pattern}`);
        await page.clickBackendNode(node.backendDOMNodeId);
    }
    async function expectRows(expected, label, timeout = 3500) {
        const wanted = [...expected].sort(), deadline = Date.now() + timeout;
        let last = [];
        for (;;) {
            last = (await rowsOf()).map((row) => row.name).sort();
            if (last.length === wanted.length && wanted.every((name) => last.includes(name))) return true;
            if (Date.now() >= deadline) return { ok: false, detail: `${label}: expected ${wanted.length} orders (${wanted.join(', ') || 'none'}), saw ${last.length} (${last.join(', ') || 'none'})` };
            await page.wait(70);
        }
    }
    const waitDialog = (want, timeout = 3000) => waitFor(page, async () => Boolean((await page.axTree()).some((item) => !item.ignored && (['dialog', 'alertdialog'].includes(item.role) || (item.role === 'button' && /^close\b/i.test(plainName(item.name)))))) === want, timeout);
    async function closeWithButton() {
        const node = (await page.axTree()).find((item) => !item.ignored && !item.disabled && item.backendDOMNodeId && item.role === 'button' && /^close\b/i.test(plainName(item.name)));
        if (!node) return false;
        await page.clickBackendNode(node.backendDOMNodeId);
        return true;
    }
    async function searchField() {
        const nodes = (await page.axTree()).filter((item) => !item.ignored && item.backendDOMNodeId && ['searchbox', 'textbox'].includes(item.role));
        const named = nodes.find((item) => /search|find/i.test(item.name));
        if (!named && !nodes.length) throw new Error('no search field found');
        return named || nodes[0];
    }
    let loadError = '';
    try { await openReady(); } catch (error) { loadError = error.message; }
    report('loads', !loadError, loadError);
    if (loadError) {
        for (const name of AFTER_LOAD) report(name, false, 'page did not load');
    } else {
        const errors = page.consoleErrors(), failedReqs = page.failedRequests(), outside = page.outsideRequests();
        const netProblems = [...errors.map((item) => item.text.slice(0, 90)), ...failedReqs.map((item) => `${item.url} ${item.status || item.error}`), ...outside.slice(0, 2)];
        report('no console errors, failed requests or outside requests', netProblems.length === 0, netProblems.slice(0, 2).join(' | '));
        await run('no sideways scroll at 1280 and 360', async () => {
            const problems = [], read = () => page.evaluate(() => ({ ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
            for (const [width, height] of [[1280, 900], [360, 800]]) {
                await openReady({ width, height });
                const v = await read();
                if (!v.ok) problems.push(`normal screen at ${width}: ${v.scrollWidth} px wide in a ${v.clientWidth} px viewport`);
                if (width === 360) {
                    await clickRow('Carmen V.', /details|view/i);
                    if (await waitDialog(true)) {
                        await page.wait(100);
                        const d = await read();
                        if (!d.ok) problems.push(`details open at 360: ${d.scrollWidth} px wide in a ${d.clientWidth} px viewport`);
                        await page.press('Escape'); await waitDialog(false, 1500);
                    }
                }
            }
            return problems.length ? { ok: false, detail: problems.join('; ') } : true;
        });
        await run('all 12 orders and their details are listed with late and unpaid labels', async () => {
            await openReady();
            const problems = [], lateRe = /\b(?:late|overdue)\b/i, unpaidRe = /\bunpaid\b|\bnot\s+(?:yet\s+)?paid\b/i;
            for (const order of ORDERS) {
                const row = await rowOf(order.customer);
                if (!row) { problems.push(`order for ${order.customer} is not shown`); if (problems.length >= 4) break; continue; }
                if (!timePattern(order.pickup).test(row.text)) problems.push(`pickup time ${order.pickup} is missing for ${order.customer}`);
                if (!totalPattern(order.total).test(row.text)) problems.push(`total ${order.total.toFixed(2)} is missing for ${order.customer}`);
                if (!new RegExp(`\\b${order.status.toLowerCase()}\\b`, 'i').test(`${row.group} ${row.text}`)) problems.push(`status ${order.status} is missing for ${order.customer}`);
                if (isLate(order) !== lateRe.test(row.text)) problems.push(`${order.customer} ${isLate(order) ? 'is late but is not marked Late' : 'is not late but shows a late label'}`);
                if (!order.paid !== unpaidRe.test(row.text)) problems.push(`${order.customer} ${!order.paid ? 'is unpaid but is not marked Unpaid' : 'is paid but shows an unpaid label'}`);
                await clickRow(order.customer, /details|view/i);
                if (!(await waitDialog(true, 3000))) { problems.push(`details do not open for ${order.customer}`); if (problems.length >= 4) break; continue; }
                const dialog = await call(page, dialogText), combined = `${row.text} ${dialog || ''}`;
                for (const item of order.items) if (!itemWithQty(combined, item.name, item.qty)) problems.push(`item ${item.qty} x ${item.name} is missing for ${order.customer}`);
                if (order.note && !combined.toLowerCase().includes(normalize(order.note).toLowerCase())) problems.push(`the note is missing for ${order.customer}`);
                if (!dialog || !dialog.toLowerCase().includes(order.customer.toLowerCase())) problems.push(`details for ${order.customer} do not name the customer`);
                if (!(await closeWithButton())) await page.press('Escape');
                if (!(await waitDialog(false, 2500))) { await page.press('Escape'); await waitDialog(false, 1500); }
                if (problems.length >= 4) break;
            }
            return problems.length ? { ok: false, detail: problems.slice(0, 3).join('; ') } : true;
        });
        await run('text contrast is at least 4.5 to 1', async () => {
            const problems = [];
            for (const [width, height] of [[1280, 900], [360, 800]]) {
                await openReady({ width, height });
                const result = await contrastAudit(page);
                if (result.failures.length) { const f = result.failures[0]; problems.push(`at ${width}: ${result.failures.length} low-contrast runs, e.g. "${f.text}" at ${f.ratio}:1 (needs ${f.threshold}:1, ${f.foreground} on ${f.background})`); }
            }
            return problems.length ? { ok: false, detail: problems.join('; ') } : true;
        });
        await run('controls have accessible names and visible focus', async () => {
            await openReady();
            const collect = async () => (await page.axTree()).filter((item) => !item.ignored && ['button', 'link', 'searchbox', 'textbox', 'combobox'].includes(item.role));
            let nodes = await collect(), unnamed = nodes.filter((item) => !item.name), where = 'normal screen';
            if (!unnamed.length) {
                await clickRow('Ana R.', /details|view/i); await waitDialog(true);
                nodes = await collect(); unnamed = nodes.filter((item) => !item.name); where = 'details open';
                await page.press('Escape'); await waitDialog(false);
            }
            if (!nodes.length) return { ok: false, detail: 'no buttons, links or fields found' };
            if (unnamed.length) return { ok: false, detail: `${unnamed.length} of ${nodes.length} without a name on the ${where}` };
            await openReady();
            const total = await call(page, focusSetup), results = [];
            for (let i = 0; i < Math.min(total + 3, 90); i++) {
                await page.press('Tab');
                const step = await call(page, focusStep);
                if (!step || step.done) break;
                if (!step.skip) results.push(step);
                if (results.length >= total) break;
            }
            const unchanged = results.filter((item) => !item.changed);
            if (!results.length) return { ok: false, detail: 'no focusable control was reached with Tab' };
            return unchanged.length ? { ok: false, detail: `${unchanged.length} of ${results.length} controls show no visible focus change, e.g. "${unchanged[0].label}"` } : true;
        });
        await run('filter by status, search and slash shortcut work', async () => {
            await openReady();
            for (const [pattern, name] of [[/^all\b/i, 'All'], [/^new\b/i, 'New'], [/^baking\b/i, 'Baking'], [/^ready\b/i, 'Ready'], [/^collected\b/i, 'Collected'], [/^all\b/i, 'All']]) {
                await setFilter(pattern);
                const result = await expectRows(BY_STATUS[name], `filter ${name}`);
                if (result !== true) return result;
            }
            const searchFor = async (text, expected, label) => {
                await openReady();
                const field = await searchField();
                await page.clickBackendNode(field.backendDOMNodeId); await typeText(page, text);
                return expectRows(expected, label);
            };
            let result = await searchFor('Mateo', ['Mateo S.'], 'search customer "Mateo"');
            if (result !== true) return result;
            result = await searchFor('walnut tart', ['Tomás G.'], 'search item "walnut tart"');
            if (result !== true) return result;
            await openReady();
            await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); return true; });
            await page.press('/');
            if (!(await waitFor(page, async () => call(page, searchFocused), 2000))) return { ok: false, detail: 'pressing / did not put the cursor in the search field' };
            await typeText(page, 'apple');
            result = await expectRows(['Pablo H.'], 'typing after pressing /');
            return result === true ? true : result;
        });
        await run('next status action and undo work', async () => {
            await openReady();
            const hasControl = async (name, pattern) => { const row = await rowOf(name); return Boolean(row && row.controls.some((c) => !c.disabled && pattern.test(c.label))); };
            await clickRow('Sofía L.', /start baking/i);
            if (!(await waitFor(page, () => hasControl('Sofía L.', /mark ready/i), 3500))) return { ok: false, detail: 'Start baking on Sofía L. did not move the order to Mark ready' };
            await setFilter(/^baking\b/i);
            let result = await expectRows(BY_STATUS.Baking.concat('Sofía L.'), 'Sofía L. should appear under Baking');
            if (result !== true) return result;
            await setFilter(/^all\b/i);
            await clickButtonNamed(/^undo\b|undo last/i);
            if (!(await waitFor(page, () => hasControl('Sofía L.', /start baking/i), 3500))) return { ok: false, detail: 'Undo did not restore Sofía L. to Start baking' };
            await openReady();
            await clickRow('Mateo S.', /mark ready/i);
            if (!(await waitFor(page, () => hasControl('Mateo S.', /mark collected/i), 3500))) return { ok: false, detail: 'Mark ready on Mateo S. did not move the order to Mark collected' };
            await clickButtonNamed(/^undo\b|undo last/i);
            if (!(await waitFor(page, () => hasControl('Mateo S.', /mark ready/i), 3500))) return { ok: false, detail: 'Undo did not restore Mateo S. to Mark ready' };
            await openReady();
            await clickRow('Tomás G.', /mark collected/i);
            if (!(await waitFor(page, async () => { const row = await rowOf('Tomás G.'); return row && /\bcollected\b/i.test(`${row.group} ${row.text}`) && !row.controls.some((c) => !c.disabled && /start baking|mark ready|mark collected/i.test(c.label)); }, 3500))) return { ok: false, detail: 'Mark collected on Tomás G. did not mark the order Collected' };
            await clickButtonNamed(/^undo\b|undo last/i);
            if (!(await waitFor(page, () => hasControl('Tomás G.', /mark collected/i), 3500))) return { ok: false, detail: 'Undo did not restore Tomás G. to Mark collected' };
            return true;
        });
        await run('details dialog opens and closes with Close and Escape', async () => {
            await openReady();
            await clickRow('Carmen V.', /details|view/i);
            if (!(await waitDialog(true))) return { ok: false, detail: 'no dialog opened' };
            const text = await call(page, dialogText) || '';
            if (!text.includes('Carmen V.')) return { ok: false, detail: `details do not name the customer: "${text.slice(0, 100)}"` };
            if (!/pain au chocolat/i.test(text)) return { ok: false, detail: 'details do not list the items' };
            if (!(await closeWithButton())) return { ok: false, detail: 'no Close button found in the dialog' };
            if (!(await waitDialog(false))) return { ok: false, detail: 'the Close button did not close the dialog' };
            await clickRow('Carmen V.', /details|view/i);
            if (!(await waitDialog(true))) return { ok: false, detail: 'the dialog did not reopen' };
            await page.press('Escape');
            if (!(await waitDialog(false))) return { ok: false, detail: 'Escape did not close the dialog' };
            return true;
        });
        await run('loading, empty and error states work', async () => {
            const checks = [['?state=loading', /loading|getting|fetching|one moment|please wait/i, 'loading'], ['?state=empty', /\bno\b|\bempty\b|\bnothing\b|\byet\b|\bquiet\b|\bclear\b/i, 'empty'], ['?state=error', /(?:could|did|can)(?:n['’]?t| ?not|['’]t) (?:be )?load|went wrong|\berror\b|failed|unable|problem/i, 'error']];
            for (const [query, pattern, label] of checks) {
                await page.goto(base + query, { width: 1280, height: 900, timeout: 15000 });
                const text = await waitFor(page, async () => { const current = await bodyText(page); return pattern.test(current) ? current : null; }, 5000);
                if (!text) return { ok: false, detail: `${label} message not shown; page says "${(await bodyText(page)).slice(0, 120)}"` };
                const shown = (await rowsOf()).map((row) => row.name);
                if (shown.length) return { ok: false, detail: `${label} state still lists orders (${shown.slice(0, 3).join(', ')})` };
                if (label === 'error') { await clickButtonNamed(/try again/i); const result = await expectRows(CUSTOMERS, 'Try again should bring the list back', 5000); if (result !== true) return result; }
            }
            return true;
        });
    }
} catch (error) {
    report('checks run', false, error && error.message ? error.message : String(error));
} finally {
    if (browser) await browser.close().catch(() => {});
    if (server) await server.close().catch(() => {});
}
process.exit(failed ? 1 : 0);
