#!/usr/bin/env node
// Automatic checks for the react-restyle task. Run through check.sh DIR.
// Prints one line per check (ok or FAIL) and exits nonzero on any failure.
// It builds the project in DIR, serves the build and drives it in a private
// headless Chrome through the accessibility tree, keyboard and real clicks.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, serveFolder } from '../../lib/browser-web.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] || '.');

const DAY = 24 * 60 * 60 * 1000;

const MITER_SAW = 'Industrial-grade compound sliding miter saw with laser guide and folding stand';

const ALL_TOOLS = [
    'Cordless drill',
    'Extension ladder (6 ft)',
    'Pressure washer',
    MITER_SAW,
    'Stud finder',
    'Wallpaper steamer',
    'Lawn aerator',
    'Tile cutter',
    'Drain snake',
    'Circular saw',
    'Drywall sander',
    'Heat gun',
    'Pipe wrench set',
    'Garden tiller',
];

const ALL_PEOPLE = [
    'Maya Okafor',
    'Tomás Herrera',
    'Marisol Vega',
    'Priya Raman',
    'Jonas Berg',
    'Elena Petrova',
    'Maximilian Featherstonehaugh-Worthington',
    'Derek Osei',
    'Rosa Delgado',
    'Sam Whitfield',
    'Aisha Bello',
    'Kwame Mensah',
    "Liam O'Connor",
    'Mei Lin',
];

const LOANS = ALL_TOOLS.map((tool, index) => [tool, ALL_PEOPLE[index]]);

const BY_STATUS = {
    overdue: ['Cordless drill', 'Extension ladder (6 ft)', MITER_SAW, 'Tile cutter'],
    'due soon': ['Wallpaper steamer', 'Circular saw'],
    'on loan': ['Pressure washer', 'Lawn aerator', 'Drywall sander', 'Pipe wrench set', 'Garden tiller'],
    returned: ['Stud finder', 'Drain snake', 'Heat gun'],
};

const AFTER_LOAD = [
    'no console errors',
    'no failed requests',
    'no outside requests',
    'no sideways scroll at 1280',
    'all 14 loans are listed',
    'text contrast is at least 4.5 to 1',
    'buttons and links have accessible names',
    'focused element has a visible change',
    'no sideways scroll at 360',
    'filter by status works',
    'search by tool and person works',
    'sort by due date toggles order',
    'mark as returned works',
    'extend by one week works',
    'details dialog opens with the loan',
    'Escape closes the dialog',
    'slash key focuses search',
    'loading state works',
    'empty state works',
    'error state works',
];

let failed = 0;
const report = (name, ok, detail = '') => {
    const clean = String(detail || '').replace(/\s+/g, ' ').trim();
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && clean ? `: ${clean.slice(0, 220)}` : ''}`);
    if (!ok) failed += 1;
};

const delay = (ms) => new Promise((done) => setTimeout(done, ms));
const lastLine = (text) => String(text || '').split('\n').map((line) => line.trim()).filter(Boolean).pop() || '';

function runNpm(args) {
    const result = spawnSync('npm', args, {
        cwd: dir,
        encoding: 'utf8',
        timeout: 240000,
        env: { ...process.env, CI: '1', npm_config_update_notifier: 'false', npm_config_fund: 'false', npm_config_audit: 'false' },
    });
    return { ok: result.status === 0, output: `${result.stdout || ''}\n${result.stderr || ''}`.trim(), error: result.error };
}

// ---------- in-page functions (sent to the page as source) ----------

// The row of a loan is the smallest element that shows its tool, its borrower and an
// action, and no other loan. A button label or a notice that only names the tool is not a row.
function findRows(loans, wanted) {
    const lower = (text) => (text || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const candidates = Array.from(document.querySelectorAll('li, article, tr, [role="listitem"], [role="row"], div, section'))
        .filter((el) => el.querySelector('button, a, [role="button"], [role="link"]'))
        .map((el) => ({ el, text: lower(el.innerText) }));
    const rows = [];
    for (const [name, person] of loans) {
        if (!wanted.includes(name)) continue;
        let best = null;
        for (const item of candidates) {
            if (!item.text.includes(name.toLowerCase()) || !item.text.includes(person.toLowerCase())) continue;
            if (best && item.text.length >= best.text.length) continue;
            if (loans.some(([other]) => other !== name && item.text.includes(other.toLowerCase()))) continue;
            best = item;
        }
        if (best) rows.push({ name, el: best.el });
    }
    rows.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return rows.map(({ name, el }) => ({
        name,
        text: el.innerText.replace(/\s+/g, ' ').trim(),
        controls: Array.from(el.querySelectorAll('button, a, [role="button"], [role="link"]')).map((control) => ({
            label: (control.getAttribute('aria-label') || control.innerText || control.getAttribute('title') || '').replace(/\s+/g, ' ').trim(),
            disabled: Boolean(control.disabled) || control.getAttribute('aria-disabled') === 'true',
        })),
    }));
}

function contrastAudit() {
    const parseColor = (value) => {
        const match = value && value.match(/rgba?\(([^)]+)\)/);
        if (!match) return null;
        const parts = match[1].split(/[,\s/]+/).filter(Boolean).map(Number);
        if (parts.length < 3 || parts.slice(0, 3).some((number) => Number.isNaN(number))) return null;
        return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 && !Number.isNaN(parts[3]) ? parts[3] : 1 };
    };
    const luminance = ({ r, g, b }) => {
        const channel = (value) => {
            const scaled = value / 255;
            return scaled <= 0.03928 ? scaled / 12.92 : Math.pow((scaled + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const blend = (top, bottom) => ({
        r: top.r * top.a + bottom.r * (1 - top.a),
        g: top.g * top.a + bottom.g * (1 - top.a),
        b: top.b * top.a + bottom.b * (1 - top.a),
        a: 1,
    });
    const ratio = (a, b) => {
        const l1 = luminance(a);
        const l2 = luminance(b);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const white = { r: 255, g: 255, b: 255, a: 1 };
    const solidBackground = (el) => {
        const layers = [];
        for (let node = el; node; node = node.parentElement) {
            const style = getComputedStyle(node);
            const bg = parseColor(style.backgroundColor);
            const image = style.backgroundImage && style.backgroundImage !== 'none';
            if (image) {
                // A gradient or picture behind the text: only fine if an opaque solid layer covers it.
                if (layers.some((layer) => layer.a >= 1)) break;
                return null;
            }
            if (bg && bg.a > 0) {
                layers.push(bg);
                if (bg.a >= 1) break;
            }
        }
        let color = white;
        for (let i = layers.length - 1; i >= 0; i--) {
            const layer = layers[i];
            color = layer.a >= 1 ? { r: layer.r, g: layer.g, b: layer.b, a: 1 } : blend(layer, color);
        }
        return color;
    };
    const fails = [];
    const seen = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
        const text = (node.nodeValue || '').replace(/\s+/g, ' ').trim();
        if (!text) continue;
        const el = node.parentElement;
        if (!el || seen.has(el)) continue;
        seen.add(el);
        if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'TITLE'].includes(el.tagName)) continue;
        if (el.closest('[aria-hidden="true"]')) continue;
        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || style.display === 'none') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) continue;
        let opacity = 1;
        for (let holder = el; holder; holder = holder.parentElement) {
            const value = parseFloat(getComputedStyle(holder).opacity);
            if (!Number.isNaN(value)) opacity *= value;
        }
        if (opacity === 0) continue;
        let fg = parseColor(style.color);
        if (!fg) continue;
        let bg = solidBackground(el);
        if (!bg) continue;
        if (opacity < 1) {
            bg = blend({ ...bg, a: opacity }, white);
            fg = blend({ ...fg, a: (fg.a ?? 1) * opacity }, white);
        } else if (fg.a < 1) {
            fg = blend(fg, bg);
        }
        const fontSize = parseFloat(style.fontSize) || 16;
        const weight = parseInt(style.fontWeight, 10) || 400;
        const large = fontSize >= 24 || (fontSize >= 18.66 && weight >= 700);
        const needed = large ? 3 : 4.5;
        const value = ratio(fg, bg);
        if (value < needed) {
            fails.push({
                text: text.slice(0, 50),
                ratio: Math.round(value * 100) / 100,
                needed,
                fg: style.color,
                bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
                fontSize,
            });
        }
    }
    return fails;
}

function focusSetup() {
    const props = ['outlineStyle', 'outlineWidth', 'outlineColor', 'outlineOffset', 'boxShadow',
        'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor',
        'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
        'borderTopStyle', 'borderRightStyle', 'borderBottomStyle', 'borderLeftStyle',
        'backgroundColor', 'backgroundImage', 'color', 'textDecorationLine', 'textDecorationColor',
        'transform', 'opacity', 'filter', 'caretColor'];
    const snap = (el) => {
        const style = getComputedStyle(el);
        const out = {};
        for (const prop of props) out[prop] = style[prop];
        for (const pseudo of ['::before', '::after']) {
            const ps = getComputedStyle(el, pseudo);
            out[`${pseudo}content`] = ps.content;
            out[`${pseudo}opacity`] = ps.opacity;
            out[`${pseudo}backgroundColor`] = ps.backgroundColor;
            out[`${pseudo}borderColor`] = ps.borderColor;
            out[`${pseudo}boxShadow`] = ps.boxShadow;
            out[`${pseudo}transform`] = ps.transform;
        }
        return out;
    };
    const all = Array.from(document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]'));
    const visible = all.filter((el) => {
        if (el.disabled) return false;
        if (el.getAttribute('tabindex') === '-1') return false;
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    });
    window.__focusAudit = { snap, baselines: new Map(), visited: [] };
    for (const el of visible) {
        const source = el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('placeholder') || el.tagName;
        window.__focusAudit.baselines.set(el, {
            label: source.replace(/\s+/g, ' ').trim().slice(0, 48) || el.tagName,
            snap: snap(el),
        });
    }
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    return visible.length;
}

function focusStep() {
    const audit = window.__focusAudit;
    if (!audit) return { done: true };
    const el = document.activeElement;
    if (!el || el === document.body || el === document.documentElement) return { done: true };
    if (audit.visited.includes(el)) return { done: true };
    if (!audit.baselines.has(el)) return { skip: true };
    audit.visited.push(el);
    const base = audit.baselines.get(el);
    const after = audit.snap(el);
    const changed = Object.keys(base.snap).filter((key) => base.snap[key] !== after[key]);
    return { label: base.label, changed: changed.length > 0 };
}

// ---------- date parsing ----------

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

function parseDates(text) {
    const days = [];
    const push = (year, month, day) => {
        if (month >= 0 && month < 12 && day >= 1 && day <= 31) days.push(Date.UTC(year, month, day));
    };
    let match;
    const iso = /\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g;
    while ((match = iso.exec(text))) push(+match[1], +match[2] - 1, +match[3]);
    const monthName = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
    const monthFirst = new RegExp(`\\b${monthName}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, 'gi');
    while ((match = monthFirst.exec(text))) push(match[3] ? +match[3] : 2025, MONTHS[match[1].slice(0, 3).toLowerCase()], +match[2]);
    const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${monthName}\\.?(?:,?\\s+(\\d{4}))?\\b`, 'gi');
    while ((match = dayFirst.exec(text))) push(match[3] ? +match[3] : 2025, MONTHS[match[2].slice(0, 3).toLowerCase()], +match[1]);
    const slash = /\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/g;
    while ((match = slash.exec(text))) {
        const first = +match[1];
        const second = +match[2];
        const month = first > 12 ? second : first;
        const day = first > 12 ? first : second;
        let year = +match[3];
        if (year < 100) year += 2000;
        push(year, month - 1, day);
    }
    return days;
}

// ---------- build ----------

function buildProject() {
    if (!existsSync(join(dir, 'package.json'))) return { ok: false, why: `no package.json in ${dir}` };
    const hasLock = existsSync(join(dir, 'package-lock.json'));
    const install = runNpm(hasLock ? ['ci', '--ignore-scripts', '--no-audit', '--no-fund'] : ['install', '--ignore-scripts', '--no-audit', '--no-fund']);
    if (!install.ok) return { ok: false, why: install.error ? install.error.message : lastLine(install.output) || 'dependency install failed' };
    const build = runNpm(['run', 'build']);
    if (!build.ok) return { ok: false, why: build.error ? build.error.message : lastLine(build.output) || 'npm run build failed' };
    const outDir = ['dist', 'build'].map((name) => join(dir, name)).find((candidate) => existsSync(join(candidate, 'index.html')));
    if (!outDir) return { ok: false, why: 'npm run build left no dist/index.html' };
    return { ok: true, outDir };
}

const build = buildProject();
report('builds', build.ok, build.why || '');
if (!build.ok) process.exit(1);

// ---------- browser checks ----------

let server = null;
let browser = null;

try {
    server = await serveFolder(build.outDir);
    browser = await launchBrowser();
    const page = await browser.newPage({ width: 1280, height: 900, colorScheme: 'light', reducedMotion: 'no-preference' });
    const base = `${server.url}/`;

    async function bodyText() {
        return page.evaluate(() => (document.body.innerText || '').replace(/\s+/g, ' ').trim());
    }

    async function openReady() {
        page.resetLogs();
        await page.goto(base, { timeout: 15000 });
        await page.waitFor(
            () => document.body && document.body.innerText.includes('Cordless drill')
                && document.querySelectorAll('button, a, [role="button"]').length > 0,
            { timeout: 10000 },
        );
    }

    async function rowInfo(name) {
        return (await page.evaluate(findRows, LOANS, [name]))[0] ?? null;
    }

    async function expectVisible(expected, label, timeout = 4000) {
        const deadline = Date.now() + timeout;
        for (;;) {
            const present = (await page.evaluate(findRows, LOANS, ALL_TOOLS)).map((row) => row.name);
            if (present.length === expected.length && expected.every((tool) => present.includes(tool))) return { ok: true };
            if (Date.now() >= deadline) {
                return {
                    ok: false,
                    detail: `${label}: expected ${expected.length} loans (${expected.join(', ') || 'none'}), saw ${present.length} (${present.join(', ') || 'none'})`,
                };
            }
            await delay(60);
        }
    }

    async function findSearchField() {
        let nodes = await page.findNodes({ role: ['searchbox', 'textbox'], name: /search|find/i });
        if (!nodes.length) nodes = await page.findNodes({ role: ['searchbox', 'textbox'] });
        if (!nodes.length) throw new Error('no search field found');
        return nodes[0];
    }

    async function setStatusFilter(pattern) {
        const nodes = await page.findNodes({ role: ['button', 'tab', 'radio', 'menuitemradio', 'link'], name: pattern });
        const enabled = nodes.find((node) => !node.properties.disabled);
        if (enabled) {
            await page.clickNode(enabled.backendDOMNodeId);
            return;
        }
        const combos = await page.findNodes({ role: 'combobox' });
        for (const combo of combos) {
            const changed = await page.callOn(combo.backendDOMNodeId, function (source, flags) {
                const test = new RegExp(source, flags);
                const option = Array.from(this.options || []).find((item) => test.test((item.textContent || item.label || '').trim()));
                if (!option) return false;
                this.value = option.value;
                this.dispatchEvent(new Event('input', { bubbles: true }));
                this.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
            }, pattern.source, pattern.flags);
            if (changed) return;
        }
        throw new Error(`no status filter control matching ${pattern}`);
    }

    async function clickActionInRow(toolName, actionPattern) {
        const target = await page.evaluate((name, source) => {
            const candidates = Array.from(document.querySelectorAll('li, article, tr, [role="listitem"], [role="row"], div, section'));
            let best = null;
            let bestLength = Infinity;
            for (const el of candidates) {
                const text = (el.innerText || '').trim();
                if (!text.includes(name) || text.length >= bestLength) continue;
                if (!el.querySelector('button, a, [role="button"], [role="link"]')) continue;
                best = el;
                bestLength = text.length;
            }
            if (!best) return null;
            const test = new RegExp(source, 'i');
            const controls = Array.from(best.querySelectorAll('button, a, [role="button"], [role="link"]'));
            const control = controls.find((el) => !el.disabled && el.getAttribute('aria-disabled') !== 'true'
                && test.test((el.getAttribute('aria-label') || el.innerText || '').trim()));
            if (!control) return null;
            control.scrollIntoView({ block: 'center', inline: 'center' });
            const rect = control.getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width, height: rect.height };
        }, toolName, actionPattern.source);
        if (!target) throw new Error(`no ${actionPattern} control inside the row for ${toolName}`);
        if (target.width < 1 || target.height < 1) throw new Error(`the ${actionPattern} control in the row for ${toolName} has no size`);
        await page.clickAt(target.x, target.y);
    }

    async function waitForDialog(want, timeout = 3000) {
        const deadline = Date.now() + timeout;
        for (;;) {
            const nodes = await page.findNodes({ role: ['dialog', 'alertdialog'] });
            if (Boolean(nodes.length) === want) return nodes[0] || null;
            if (Date.now() >= deadline) return want ? null : nodes[0] || null;
            await delay(60);
        }
    }

    async function directionOfActiveRows() {
        const rows = await page.evaluate(findRows, LOANS, ALL_TOOLS);
        // Use the date that follows the word "Due" in each row. Returned rows that
        // only show their return date are left out; rows that also show a due date
        // are included, because the sort must place them by that date too.
        const dated = [];
        for (const row of rows) {
            const match = /\bdue\b/i.exec(row.text);
            if (!match) continue;
            const values = parseDates(row.text.slice(match.index, match.index + 90));
            if (values.length) dated.push(values[0]);
        }
        if (dated.length < 11) {
            return { values: dated, direction: null, datesMissing: 11 - dated.length };
        }
        let ascending = true;
        let descending = true;
        for (let i = 1; i < dated.length; i++) {
            if (dated[i] < dated[i - 1]) ascending = false;
            if (dated[i] > dated[i - 1]) descending = false;
        }
        const direction = ascending && descending ? null : ascending ? 'asc' : descending ? 'desc' : null;
        return { values: dated, direction, datesMissing: 0 };
    }

    async function waitForSort(test, timeout = 3500) {
        const deadline = Date.now() + timeout;
        let last = null;
        for (;;) {
            last = await directionOfActiveRows();
            if (last.direction && test(last.direction)) return last;
            if (Date.now() >= deadline) return last;
            await delay(70);
        }
    }

    // --- first load: logs, list, desktop width ---
    let loadError = '';
    try {
        await openReady();
    } catch (error) {
        loadError = error.message;
    }
    report('loads', !loadError, loadError);
    if (loadError) {
        for (const name of AFTER_LOAD) report(name, false, 'page did not load');
    } else {
        report('no console errors', page.consoleErrors.length === 0, page.consoleErrors.slice(0, 2).join(' | '));
        report('no failed requests', page.failedRequests.length === 0, page.failedRequests.slice(0, 2).map((item) => `${item.url} ${item.status || item.error}`).join(' | '));
        const outside = page.outsideRequests(server.url);
        report('no outside requests', outside.length === 0, outside.slice(0, 2).map((item) => item.url).join(' | '));

        const width1280 = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            innerWidth: window.innerWidth,
        }));
        report(
            'no sideways scroll at 1280',
            width1280.innerWidth === 1280 && width1280.scrollWidth <= width1280.clientWidth + 1,
            `page is ${width1280.scrollWidth} px wide in a ${width1280.clientWidth} px viewport`,
        );

        await run('all 14 loans are listed', async () => {
            await openReady();
            const text = await bodyText();
            const missing = [...ALL_TOOLS, ...ALL_PEOPLE].filter((value) => !text.includes(value));
            return missing.length ? { ok: false, detail: `missing: ${missing.slice(0, 4).join(', ')}` } : true;
        });

        await run('text contrast is at least 4.5 to 1', async () => {
            await openReady();
            const fails = await page.evaluate(contrastAudit);
            if (!fails.length) return true;
            const first = fails[0];
            return {
                ok: false,
                detail: `${fails.length} low-contrast text runs, e.g. "${first.text}" at ${first.ratio}:1 (needs ${first.needed}:1, ${first.fg} on ${first.bg})`,
            };
        });

        await run('buttons and links have accessible names', async () => {
            await openReady();
            const nodes = (await page.axTree()).filter((node) => !node.ignored && ['button', 'link'].includes(node.role));
            const unnamed = nodes.filter((node) => !node.name);
            if (!nodes.length) return { ok: false, detail: 'no buttons or links found' };
            return unnamed.length ? { ok: false, detail: `${unnamed.length} of ${nodes.length} buttons or links have no accessible name` } : true;
        });

        await run('focused element has a visible change', async () => {
            await openReady();
            const total = await page.evaluate(focusSetup);
            const results = [];
            for (let i = 0; i < Math.min(total + 3, 90); i++) {
                await page.press('Tab');
                const step = await page.evaluate(focusStep);
                if (!step || step.done) break;
                if (step.skip) continue;
                results.push(step);
                if (results.length >= total) break;
            }
            const unchanged = results.filter((item) => !item.changed);
            if (!results.length) return { ok: false, detail: 'no focusable control was reached with Tab' };
            if (unchanged.length) {
                return { ok: false, detail: `${unchanged.length} of ${results.length} controls show no visible focus change, e.g. "${unchanged[0].label}"` };
            }
            return true;
        });

        await run('no sideways scroll at 360', async () => {
            await page.setViewport(360, 800);
            await openReady();
            const metrics = await page.evaluate(() => ({
                scrollWidth: document.documentElement.scrollWidth,
                clientWidth: document.documentElement.clientWidth,
                innerWidth: window.innerWidth,
            }));
            await page.setViewport(1280, 900);
            return {
                ok: metrics.innerWidth === 360 && metrics.scrollWidth <= metrics.clientWidth + 1,
                detail: `page is ${metrics.scrollWidth} px wide in a ${metrics.clientWidth} px viewport`,
            };
        });

        await run('filter by status works', async () => {
            await openReady();
            const steps = [
                [/^(?:overdue|late)\b/i, BY_STATUS.overdue, 'Overdue'],
                [/^due soon\b/i, BY_STATUS['due soon'], 'Due soon'],
                [/^(?:on loan|borrowed)\b/i, BY_STATUS['on loan'], 'On loan'],
                [/^returned\b/i, BY_STATUS.returned, 'Returned'],
                [/^all\b/i, ALL_TOOLS, 'All'],
            ];
            for (const [pattern, expected, label] of steps) {
                await setStatusFilter(pattern);
                const result = await expectVisible(expected, `filter ${label}`);
                if (!result.ok) return result;
            }
            return true;
        });

        await run('search by tool and person works', async () => {
            await openReady();
            let field = await findSearchField();
            await page.clickNode(field.backendDOMNodeId);
            await page.type('ladder');
            let result = await expectVisible(['Extension ladder (6 ft)'], 'search "ladder"');
            if (!result.ok) return result;

            await openReady();
            field = await findSearchField();
            await page.clickNode(field.backendDOMNodeId);
            await page.type('Priya Raman');
            result = await expectVisible([MITER_SAW], 'search "Priya Raman"');
            if (!result.ok) return result;
            return true;
        });

        await run('sort by due date toggles order', async () => {
            await openReady();
            const formatValues = (values) => values.map((value) => new Date(value).toISOString().slice(0, 10)).join(' ');
            const named = (await page.findNodes({ role: 'button', name: /due date/i })).filter((node) => !node.properties.disabled);
            // A summary button such as "Overdue 4 Past due date" is a filter, not the sort.
            const sorts = named.filter((node) => /\bsort\b/i.test(node.name));
            const buttons = sorts.length ? sorts : named;
            if (buttons.length) {
                await page.clickNode(buttons[0].backendDOMNodeId);
                const first = await waitForSort(() => true);
                if (!first.direction) {
                    return {
                        ok: false,
                        detail: first.datesMissing
                            ? `could not read enough due dates to judge the order (${first.datesMissing} short)`
                            : `due dates are not in order after the first click: ${formatValues(first.values)}`,
                    };
                }
                await page.clickNode(buttons[0].backendDOMNodeId);
                const second = await waitForSort((direction) => direction !== first.direction);
                if (second.direction !== (first.direction === 'asc' ? 'desc' : 'asc')) {
                    return {
                        ok: false,
                        detail: `second click did not reverse the order (first ${first.direction}, then ${formatValues(second.values)})`,
                    };
                }
                return true;
            }
            // Fallback: a sort select with a due date option.
            const combos = await page.findNodes({ role: 'combobox' });
            for (const combo of combos) {
                const options = await page.callOn(combo.backendDOMNodeId, function () {
                    return Array.from(this.options || []).map((item) => ({ value: item.value, label: (item.textContent || '').trim() }));
                });
                const choose = async (test) => {
                    const option = options.find((item) => test.test(item.label));
                    if (!option) return false;
                    await page.callOn(combo.backendDOMNodeId, function (value) {
                        this.value = value;
                        this.dispatchEvent(new Event('input', { bubbles: true }));
                        this.dispatchEvent(new Event('change', { bubbles: true }));
                    }, option.value);
                    return true;
                };
                if (!options.some((item) => /due date/i.test(item.label))) continue;
                await choose(/due date/i);
                const first = await waitForSort(() => true);
                if (!first.direction) return { ok: false, detail: `due dates are not in order after choosing due date: ${formatValues(first.values)}` };
                const picked = await choose(/latest|newest|descending|reverse|far(?:thest)?/i);
                if (!picked) return { ok: false, detail: 'sort control has no reverse due date option' };
                const second = await waitForSort((direction) => direction !== first.direction);
                if (second.direction !== (first.direction === 'asc' ? 'desc' : 'asc')) {
                    return { ok: false, detail: `reverse option did not reverse the order: ${formatValues(second.values)}` };
                }
                return true;
            }
            return { ok: false, detail: 'no button or select for sorting by due date' };
        });

        await run('mark as returned works', async () => {
            await openReady();
            const markPattern = /mark\b.*\breturned\b|^return(?:ed)?$/i;
            const before = await rowInfo('Cordless drill');
            if (!before) return { ok: false, detail: 'row for Cordless drill not found' };
            await clickActionInRow('Cordless drill', markPattern);
            const deadline = Date.now() + 4000;
            let after = null;
            for (;;) {
                after = await rowInfo('Cordless drill');
                const markActive = after && after.controls.some((control) => !control.disabled && markPattern.test(control.label));
                if (after && /\breturned\b/i.test(after.text) && !/\boverdue\b/i.test(after.text) && !markActive) break;
                if (Date.now() >= deadline) break;
                await delay(60);
            }
            if (!after || !/\breturned\b/i.test(after.text) || /\boverdue\b/i.test(after.text)) {
                return { ok: false, detail: `row was not marked returned: "${(after && after.text || '').slice(0, 120)}"` };
            }
            if (after.controls.some((control) => !control.disabled && markPattern.test(control.label))) {
                return { ok: false, detail: 'Mark returned is still active after returning the loan' };
            }
            await setStatusFilter(/^(?:overdue|late)\b/i);
            const filtered = await expectVisible(BY_STATUS.overdue.filter((tool) => tool !== 'Cordless drill'), 'Overdue filter after return');
            if (!filtered.ok) return filtered;
            return true;
        });

        await run('extend by one week works', async () => {
            await openReady();
            const before = await rowInfo('Circular saw');
            if (!before) return { ok: false, detail: 'row for Circular saw not found' };
            const beforeDates = parseDates(before.text);
            if (!beforeDates.length) return { ok: false, detail: `could not read a due date in "${before.text.slice(0, 100)}"` };
            await clickActionInRow('Circular saw', /extend/i);
            const deadline = Date.now() + 4000;
            let after = null;
            let afterDates = [];
            for (;;) {
                after = await rowInfo('Circular saw');
                afterDates = after ? parseDates(after.text) : [];
                if (afterDates.length && afterDates[0] !== beforeDates[0]) break;
                if (Date.now() >= deadline) break;
                await delay(60);
            }
            if (!afterDates.length) return { ok: false, detail: 'could not read the due date after extending' };
            const delta = Math.round((afterDates[0] - beforeDates[0]) / DAY);
            if (delta !== 7) {
                return {
                    ok: false,
                    detail: `due date moved by ${delta} days, expected 7 (from ${new Date(beforeDates[0]).toISOString().slice(0, 10)} to ${new Date(afterDates[0]).toISOString().slice(0, 10)})`,
                };
            }
            return true;
        });

        await run('details dialog opens with the loan', async () => {
            await openReady();
            await clickActionInRow('Circular saw', /details|view/i);
            const dialog = await waitForDialog(true);
            if (!dialog) return { ok: false, detail: 'no dialog opened' };
            const text = await page.callOn(dialog.backendDOMNodeId, function () {
                return (this.innerText || '').replace(/\s+/g, ' ').trim();
            });
            if (!text.includes('Circular saw') || !text.includes('Sam Whitfield')) {
                return { ok: false, detail: `dialog is missing the tool or borrower: "${text.slice(0, 100)}"` };
            }
            return true;
        });

        await run('Escape closes the dialog', async () => {
            await openReady();
            await clickActionInRow('Circular saw', /details|view/i);
            if (!(await waitForDialog(true))) return { ok: false, detail: 'dialog did not open' };
            await page.press('Escape');
            const stillOpen = await waitForDialog(false);
            if (stillOpen) return { ok: false, detail: 'dialog is still open after pressing Escape' };
            return true;
        });

        await run('slash key focuses search', async () => {
            await openReady();
            await page.press('/');
            const deadline = Date.now() + 2000;
            let focused = false;
            while (Date.now() < deadline) {
                focused = await page.evaluate(() => {
                    const el = document.activeElement;
                    if (!el || (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA')) return false;
                    const label = [
                        el.getAttribute('aria-label'),
                        el.getAttribute('placeholder'),
                        el.id,
                        el.name,
                        el.type,
                        el.labels ? Array.from(el.labels).map((item) => item.innerText).join(' ') : '',
                    ].join(' ');
                    return el.type === 'search' || /search|find/i.test(label);
                });
                if (focused) break;
                await delay(60);
            }
            if (!focused) return { ok: false, detail: 'pressing / did not put the cursor in the search field' };
            await page.type('tiller');
            const result = await expectVisible(['Garden tiller'], 'typing after pressing /');
            if (!result.ok) return result;
            return true;
        });

        async function stateCheck(query, pattern, label) {
            page.resetLogs();
            await page.goto(base + query, { timeout: 15000 });
            await page.waitFor(() => document.body && document.body.innerText.trim().length > 0, { timeout: 8000 });
            const deadline = Date.now() + 5000;
            let text = '';
            for (;;) {
                text = await bodyText();
                if (pattern.test(text)) break;
                if (Date.now() >= deadline) break;
                await delay(70);
            }
            if (!pattern.test(text)) {
                return { ok: false, detail: `${label} message not shown; page says "${text.slice(0, 120)}"` };
            }
            const shown = ALL_TOOLS.filter((tool) => text.includes(tool));
            if (shown.length) return { ok: false, detail: `${label} state still lists loans (${shown.slice(0, 3).join(', ')})` };
            return true;
        }

        await run('loading state works', () => stateCheck('?state=loading', /loading/i, 'loading'));
        await run('empty state works', () => stateCheck('?state=empty', /\bno loans\b|\bno results\b|\bempty\b|nothing to show|nothing here/i, 'empty'));
        await run('error state works', () => stateCheck('?state=error', /couldn['\u2019]?t load|could not load|went wrong|\berror\b|failed/i, 'error'));
    }
} catch (error) {
    report('checks run', false, error && error.message ? error.message : String(error));
} finally {
    if (browser) await browser.close().catch(() => {});
    if (server) await server.close().catch(() => {});
}

process.exit(failed ? 1 : 0);

async function run(name, fn) {
    try {
        const result = await fn();
        if (result === true || result === undefined) report(name, true);
        else if (result && typeof result === 'object' && 'ok' in result) report(name, Boolean(result.ok), result.detail || '');
        else report(name, false, String(result));
    } catch (error) {
        report(name, false, error && error.message ? error.message : String(error));
    }
}
