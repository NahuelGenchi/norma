#!/usr/bin/env node
// Automatic checks for a finished copy of the Riverside Public Library
// Network report task.
//
//   node check.mjs DIR
//
// Starts the report in DIR on a local server, opens it in headless Chrome with
// tests/lib/browser.mjs, prints one line per check (ok or FAIL) and exits
// nonzero when any check fails. It checks visible text, numbers, tables,
// charts, accessibility names and media behavior against DIR/data.json, not
// the file layout of the project.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { startStaticServer, launchBrowser, contrastAudit } from '../../lib/browser.mjs';

const target = process.argv[2];
if (!target) {
    console.error('usage: check.sh DIR');
    process.exit(2);
}
const appRoot = resolve(target);
if (!existsSync(appRoot) || !statSync(appRoot).isDirectory()) {
    console.error(`check: not a folder: ${target}`);
    process.exit(2);
}

// English words that must not be left when ?lang=es is used. Kept in
// checks.md. Month abbreviations shared with Spanish (mar, may, jun, jul,
// sep, oct, nov, feb) and words that are also Spanish (total, no, red, once)
// are left out on purpose.
const ENGLISH_WORDS = [
    'loans', 'loan', 'late', 'returns', 'return', 'branch', 'branches', 'opening', 'hours', 'summary',
    'report', 'month', 'months', 'readers', 'losing', 'lose', 'loss', 'decline', 'growth', 'steady',
    'library', 'network', 'closed', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday',
    'sunday', 'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october',
    'november', 'december', 'jan', 'apr', 'aug', 'dec', 'which', 'the', 'and', 'or', 'of', 'to', 'in',
    'for', 'by', 'from', 'with', 'year', 'items', 'share', 'notes', 'holiday', 'public', 'all', 'are',
    'was', 'were', 'only', 'other', 'more', 'than', 'this', 'that', 'at', 'on', 'is', 'it', 'its',
    'has', 'have', 'had', 'per', 'drops', 'fell', 'fewer', 'lower', 'open',
    'data', 'rate', 'trend', 'chart',
];
// Not \b: it treats an accented letter as the end of a word, so it finds "per" in "período".
const ENGLISH_PATTERN = new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...new Set(ENGLISH_WORDS)].join('|')})(?![\\p{L}\\p{N}])`, 'giu');

const samples = [];
let server = null;
let browser = null;
let data = null;
let expected = null;

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fmt = (n) => Number(n).toLocaleString('en-US');

function print(name, ok, detail = '') {
    if (ok) console.log(`ok ${name}`);
    else console.log(`FAIL ${name}: ${clean(detail) || 'failed'}`);
}

function loadData() {
    const file = join(appRoot, 'data.json');
    if (!existsSync(file)) throw new Error('data.json is missing');
    data = JSON.parse(readFileSync(file, 'utf8'));
    if (!Array.isArray(data.branches) || !Array.isArray(data.months) || !Array.isArray(data.records)) throw new Error('data.json does not have branches, months and records');
    const recordOf = new Map();
    const branchLoans = new Map();
    const branchLate = new Map();
    const monthLoans = new Map();
    const monthLate = new Map();
    for (const branch of data.branches) {
        branchLoans.set(branch.id, 0);
        branchLate.set(branch.id, 0);
    }
    for (const month of data.months) {
        monthLoans.set(month, 0);
        monthLate.set(month, 0);
    }
    const missing = [];
    for (const branch of data.branches) {
        for (const month of data.months) {
            const record = data.records.find((r) => r.branch === branch.id && r.month === month);
            if (!record) { missing.push({ branch: branch.id, month }); continue; }
            recordOf.set(`${branch.id}|${month}`, record);
            branchLoans.set(branch.id, branchLoans.get(branch.id) + record.loans);
            branchLate.set(branch.id, branchLate.get(branch.id) + record.lateReturns);
            monthLoans.set(month, monthLoans.get(month) + record.loans);
            monthLate.set(month, monthLate.get(month) + record.lateReturns);
        }
    }
    const grandLoans = [...branchLoans.values()].reduce((a, b) => a + b, 0);
    const grandLate = [...branchLate.values()].reduce((a, b) => a + b, 0);
    expected = {
        network: data.network,
        branches: data.branches,
        months: data.months,
        records: data.records,
        recordOf,
        branchLoans,
        branchLate,
        monthLoans,
        monthLate,
        grandLoans,
        grandLate,
        missing,
        branchById: new Map(data.branches.map((b) => [b.id, b])),
    };
}

function urlFor(lang) {
    return `${server.url}/${lang === 'es' ? '?lang=es' : ''}`;
}

function collect(page) {
    return { errors: page.consoleErrors(), failed: page.failedRequests(), outside: page.outsideRequests() };
}

async function withReport(lang, options, fn) {
    const page = await browser.newPage();
    try {
        await page.goto(urlFor(lang), { width: options.width || 1280, height: options.height || 900 });
        return await fn(page);
    } finally {
        samples.push(collect(page));
        await page.close().catch(() => {});
    }
}

// ---- number parsing -------------------------------------------------------

function pushNumericToken(token, out) {
    if (/^\d+$/.test(token)) { out.push(Number(token)); return; }
    if (/^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*$/.test(token)) { out.push(Number(token.replace(/[.,]/g, ''))); return; }
    if (/^\d{1,3}(?:,\d{3})+\.\d+$/.test(token)) { out.push(Number(token.replace(/,/g, ''))); return; }
    if (/^\d{1,3}(?:\.\d{3})+,\d+$/.test(token)) { out.push(Number(token.replace(/\./g, '').replace(',', '.'))); return; }
    const decimal = /^(\d+)[.,](\d+)$/.exec(token);
    if (decimal) { out.push(Number(`${decimal[1]}.${decimal[2]}`)); return; }
}

function numbersIn(text) {
    const normalized = String(text ?? '').replace(/\s+/g, ' ');
    const out = [];
    for (const match of normalized.matchAll(/\d+(?:[.,\s]\d+)*/g)) {
        const token = match[0].replace(/\s+$/, '');
        if (token.includes(' ')) {
            if (/^\d{1,3}(?: \d{3})+$/.test(token)) out.push(Number(token.replace(/ /g, '')));
            else for (const part of token.split(/\s+/)) pushNumericToken(part, out);
            continue;
        }
        pushNumericToken(token, out);
    }
    return out;
}

const integersIn = (text) => new Set(numbersIn(text).filter((n) => Number.isInteger(n)));

// ---- page readers ---------------------------------------------------------

const pageInfo = (page) => page.evaluate(() => ({
    lang: document.documentElement.lang,
    title: document.title,
    text: document.body.innerText || '',
    html: document.documentElement.outerHTML,
}));

const tableGrids = (page) => page.evaluate(() => {
    const grids = [];
    const visible = (element) => Boolean(element && element.getClientRects().length);
    const cellText = (element) => (element.innerText || element.textContent || '').replace(/\s+/g, ' ').trim();
    for (const table of document.querySelectorAll('table')) {
        if (!visible(table)) continue;
        const rows = [...table.rows].map((row) => [...row.cells].map(cellText));
        if (rows.length) grids.push({ kind: 'table', rows });
    }
    for (const table of document.querySelectorAll('[role="table"], [role="grid"]')) {
        if (!visible(table)) continue;
        const rows = [...table.querySelectorAll('[role="row"]')]
            .filter((row) => row.closest('[role="table"], [role="grid"]') === table)
            .map((row) => [...row.querySelectorAll('[role="cell"], [role="columnheader"], [role="rowheader"]')].map(cellText));
        if (rows.length) grids.push({ kind: 'role-table', rows });
    }
    return grids;
});

const visibleText = (page) => page.evaluate(() => document.body.innerText || '');

// ------------------------------------------------------------------- checks

const checks = [];
const check = (name, fn) => checks.push({ name, fn });

check('English report sets lang=en and Spanish report sets lang=es', async () => {
    const en = await withReport('en', {}, pageInfo);
    const enQuery = await (async () => {
        const page = await browser.newPage();
        try {
            await page.goto(urlFor('en') + '?lang=en', { width: 1280, height: 900 });
            return await pageInfo(page);
        } finally { samples.push(collect(page)); await page.close().catch(() => {}); }
    })();
    const es = await withReport('es', {}, pageInfo);
    if (!/^en\b/i.test(en.lang)) return { ok: false, detail: `default page lang is "${en.lang}"` };
    if (!/^en\b/i.test(enQuery.lang)) return { ok: false, detail: `?lang=en lang is "${enQuery.lang}"` };
    if (!/^es\b/i.test(es.lang)) return { ok: false, detail: `?lang=es lang is "${es.lang}"` };
    return { ok: true };
});

check('table shows every branch and every monthly loan figure for 2025', async () => {
    const problems = [];
    for (const lang of ['en', 'es']) {
        const result = await withReport(lang, {}, async (page) => {
            const grids = await tableGrids(page);
            const text = await visibleText(page);
            return { grids, text };
        });
        const cellNumbers = new Set();
        const cellTokens = [];
        for (const grid of result.grids) {
            for (const row of grid.rows) {
                for (const cell of row) {
                    for (const value of numbersIn(cell)) if (Number.isInteger(value)) cellNumbers.add(value);
                    cellTokens.push(cell);
                }
            }
        }
        if (!result.grids.length) { problems.push(`${lang}: no visible table found`); continue; }
        const allCells = cellTokens.join(' | ');
        for (const branch of expected.branches) {
            if (!allCells.toLowerCase().includes(branch.name.toLowerCase())) problems.push(`${lang}: table does not name ${branch.name}`);
        }
        let missingFigures = 0;
        let firstMissing = null;
        for (const branch of expected.branches) {
            for (const month of expected.months) {
                const record = expected.recordOf.get(`${branch.id}|${month}`);
                if (!record) continue;
                if (!cellNumbers.has(record.loans)) {
                    missingFigures += 1;
                    if (!firstMissing) firstMissing = `${branch.name} ${month} (${fmt(record.loans)})`;
                }
            }
        }
        if (missingFigures) problems.push(`${lang}: ${missingFigures} monthly loan figures are missing from the table, starting with ${firstMissing}`);
    }
    return problems.length ? { ok: false, detail: problems.slice(0, 3).join('; ') } : { ok: true };
});

check('table totals are correct for every branch and every month', async () => {
    const problems = [];
    for (const lang of ['en', 'es']) {
        const result = await withReport(lang, {}, async (page) => {
            const grids = await tableGrids(page);
            return { grids, text: await visibleText(page) };
        });
        const cellNumbers = new Set();
        for (const grid of result.grids) {
            for (const row of grid.rows) {
                for (const cell of row) {
                    for (const value of numbersIn(cell)) if (Number.isInteger(value)) cellNumbers.add(value);
                }
            }
        }
        if (!result.grids.length) { problems.push(`${lang}: no visible table found`); continue; }
        const missing = [];
        for (const branch of expected.branches) {
            const total = expected.branchLoans.get(branch.id);
            if (!cellNumbers.has(total)) missing.push(`${branch.name} total (${fmt(total)})`);
        }
        for (const month of expected.months) {
            const total = expected.monthLoans.get(month);
            if (!cellNumbers.has(total)) missing.push(`${month} total (${fmt(total)})`);
        }
        if (missing.length) problems.push(`${lang}: table is missing ${missing.slice(0, 4).join(', ')}${missing.length > 4 ? ` and ${missing.length - 4} more` : ''}`);
        const pageNumbers = integersIn(result.text);
        if (!pageNumbers.has(expected.grandLoans)) problems.push(`${lang}: network total ${fmt(expected.grandLoans)} loans is not shown`);
    }
    return problems.length ? { ok: false, detail: problems.slice(0, 3).join('; ') } : { ok: true };
});

check('missing months are shown as missing, not zero', async () => {
    if (!expected.missing.length) return { ok: false, detail: 'data.json has no missing months to check' };
    const problems = [];
    for (const lang of ['en', 'es']) {
        const result = await withReport(lang, {}, async (page) => {
            const grids = await tableGrids(page);
            return { grids };
        });
        const missingByBranch = new Map();
        for (const item of expected.missing) {
            if (!missingByBranch.has(item.branch)) missingByBranch.set(item.branch, []);
            missingByBranch.get(item.branch).push(item.month);
        }
        for (const [branchId, months] of missingByBranch) {
            const branch = expected.branchById.get(branchId);
            const grids = result.grids.filter((grid) => grid.rows.some((row) => row.some((cell) => cell.toLowerCase().includes(branch.name.toLowerCase()))));
            if (!grids.length) { problems.push(`${lang}: no table row or column names ${branch.name}`); continue; }
            const scored = grids.map((grid) => {
                let numbers = 0;
                for (const row of grid.rows) for (const cell of row) if (/\d/.test(cell)) numbers += 1;
                return { grid, numbers };
            }).sort((a, b) => b.numbers - a.numbers);
            const grid = scored[0].grid;
            let position = null;
            grid.rows.forEach((row, r) => row.forEach((cell, c) => {
                if (cell.toLowerCase().includes(branch.name.toLowerCase())) position = { r, c };
            }));
            if (!position) continue;
            const rowCells = grid.rows[position.r] || [];
            const colCells = grid.rows.map((row) => row[position.c] || '');
            const numericInRow = rowCells.filter((cell) => numbersIn(cell).length > 0).length;
            const numericInColumn = colCells.filter((cell) => numbersIn(cell).length > 0).length;
            const asRow = numericInRow >= numericInColumn;
            const slice = asRow ? rowCells.filter((_, c) => c !== position.c) : colCells.filter((_, r) => r !== position.r);
            const isMarker = (cell) => {
                const value = cell.trim();
                if (!value) return false;
                if (/\d/.test(value)) return false;
                return /^[-\u2013\u2014\u2212\s*]+$/.test(value)
                    || /(?:no data|missing|sin datos|falta|no disponible|not available|n\/?a|n\/d|s\/d|cerrad[oa]?|closed|sin cifras|sin registros?|sin informaci)/i.test(value);
            };
            const markers = slice.filter(isMarker);
            const zeros = slice.filter((cell) => {
                const values = numbersIn(cell);
                return values.some((v) => v === 0) && cell.length <= 14;
            });
            if (markers.length < months.length) problems.push(`${lang}: ${branch.name} ${asRow ? 'row' : 'column'} has ${markers.length} missing marker(s) for ${months.length} missing months`);
            if (zeros.length) problems.push(`${lang}: ${branch.name} shows a zero in ${zeros.length} cell(s) where months are missing`);
        }
    }
    return problems.length ? { ok: false, detail: problems.slice(0, 4).join('; ') } : { ok: true };
});

check('late returns totals for every branch are shown', async () => {
    const problems = [];
    for (const lang of ['en', 'es']) {
        const text = await withReport(lang, {}, visibleText);
        const values = integersIn(text);
        const missing = [];
        for (const branch of expected.branches) {
            const total = expected.branchLate.get(branch.id);
            if (!values.has(total)) missing.push(`${branch.name} (${fmt(total)})`);
        }
        if (missing.length) problems.push(`${lang}: no late returns total for ${missing.join(', ')}`);
        if (!values.has(expected.grandLate)) problems.push(`${lang}: network late returns total ${fmt(expected.grandLate)} is not shown`);
    }
    return problems.length ? { ok: false, detail: problems.slice(0, 3).join('; ') } : { ok: true };
});

check('opening hours for every branch are shown', async () => {
    const problems = [];
    for (const lang of ['en', 'es']) {
        const text = await withReport(lang, {}, visibleText);
        const normalized = text.replace(/[\u00A0\u202F\u2009]/g, ' ').replace(/[\u2013\u2014\u2212]/g, '-');
        for (const branch of expected.branches) {
            for (const [days, hours] of Object.entries(branch.openingHours)) {
                if (/closed/i.test(hours)) {
                    const closedWord = lang === 'es' ? /cerrad/i : /closed/i;
                    if (!closedWord.test(normalized)) problems.push(`${lang}: no word for closed hours`);
                    continue;
                }
                const [start, end] = hours.split('-');
                const pattern = new RegExp(`${escapeRegex(start)}\\s*(?:-|to|a|hasta)\\s*${escapeRegex(end)}`, 'i');
                if (!pattern.test(normalized)) problems.push(`${lang}: ${branch.name} ${days} hours (${hours}) not found`);
            }
        }
    }
    return problems.length ? { ok: false, detail: [...new Set(problems)].slice(0, 4).join('; ') } : { ok: true };
});

check('written summary is present', async () => {
    const problems = [];
    for (const lang of ['en', 'es']) {
        const blocks = await withReport(lang, {}, (page) => page.evaluate(() => (
            [...document.querySelectorAll('p, li, blockquote')]
                .filter((element) => element.getClientRects().length > 0 && !element.closest('table, svg, figure'))
                .map((element) => (element.innerText || '').replace(/\s+/g, ' ').trim())
                .filter((text) => text.length >= 80)
        )));
        const total = blocks.reduce((sum, text) => sum + text.length, 0);
        if (total < 180) problems.push(`${lang}: only ${total} characters of summary text found in paragraphs (needs at least 180)`);
    }
    return problems.length ? { ok: false, detail: problems.join('; ') } : { ok: true };
});

// Finds drawn charts and returns the text that belongs to each one. A chart
// is a visible SVG or canvas of chart size, or a group of at least three
// HTML elements drawn as bars that line up and have different lengths.
const CHART_FINDER = () => {
    const charts = [];
    const visibleBox = (element, minWidth, minHeight) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return rect.width >= minWidth && rect.height >= minHeight && style.display !== 'none' && style.visibility !== 'hidden' && parseFloat(style.opacity) > 0.5;
    };
    for (const svg of document.querySelectorAll('svg')) {
        if (!visibleBox(svg, 200, 90)) continue;
        const shapes = svg.querySelectorAll('path, rect, circle, ellipse, line, polyline, polygon').length;
        if (shapes >= 3) charts.push({ kind: 'svg', element: svg, detail: `${shapes} shapes` });
    }
    for (const canvas of document.querySelectorAll('canvas')) {
        if (!visibleBox(canvas, 200, 90)) continue;
        let colors = null;
        try {
            const ctx = canvas.getContext('2d');
            if (ctx && canvas.width > 0 && canvas.height > 0) {
                const seen = new Set();
                const stepX = Math.max(1, Math.floor(canvas.width / 24));
                const stepY = Math.max(1, Math.floor(canvas.height / 24));
                for (let x = Math.floor(stepX / 2); x < canvas.width && seen.size < 8; x += stepX) {
                    for (let y = Math.floor(stepY / 2); y < canvas.height && seen.size < 8; y += stepY) {
                        const d = ctx.getImageData(x, y, 1, 1).data;
                        if (d[3] > 0) seen.add(`${d[0]},${d[1]},${d[2]},${d[3]}`);
                    }
                }
                colors = seen.size;
            }
        } catch (error) { colors = null; }
        if (colors === null || colors >= 3) charts.push({ kind: 'canvas', element: canvas, detail: colors === null ? 'canvas' : `${colors} colors` });
    }

    // CSS bar charts: colored boxes in a common container that share an edge
    // and differ in length.
    const alphaOf = (value) => {
        const m = /rgba?\(([^)]+)\)/.exec(value || '');
        if (!m) return 0;
        const parts = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
        return parts.length > 3 ? parts[3] : 1;
    };
    const candidates = [];
    for (const element of document.querySelectorAll('body *')) {
        if (element.closest('table, svg, button, a, select, input, textarea, label')) continue;
        const style = getComputedStyle(element);
        if (style.backgroundImage !== 'none') continue;
        if (alphaOf(style.backgroundColor) < 0.5) continue;
        const rect = element.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 4 || rect.height > 56 || rect.width > window.innerWidth * 0.95) continue;
        if (rect.bottom < 0 || rect.top > document.documentElement.scrollHeight) continue;
        candidates.push({ element, rect });
    }
    const groups = new Map();
    for (const candidate of candidates) {
        let ancestor = candidate.element.parentElement;
        for (let depth = 0; ancestor && ancestor !== document.body && depth < 7; depth += 1, ancestor = ancestor.parentElement) {
            if (!groups.has(ancestor)) groups.set(ancestor, []);
            groups.get(ancestor).push(candidate);
        }
    }
    const looksLikeBars = (bars) => {
        if (bars.length < 3) return false;
        const sameEdge = (values) => {
            let best = 1;
            for (const anchor of values) {
                const near = values.filter((v) => Math.abs(v - anchor) <= 6).length;
                if (near > best) best = near;
            }
            return best;
        };
        const widths = bars.map((b) => Math.round(b.rect.width));
        const heights = bars.map((b) => Math.round(b.rect.height));
        const horizontal = sameEdge(bars.map((b) => b.rect.left)) >= 3 || sameEdge(bars.map((b) => b.rect.right)) >= 3 || sameEdge(bars.map((b) => (b.rect.left + b.rect.right) / 2)) >= 3;
        const vertical = sameEdge(bars.map((b) => b.rect.top)) >= 3 || sameEdge(bars.map((b) => b.rect.bottom)) >= 3;
        const distinctWidths = new Set(widths).size;
        const distinctHeights = new Set(heights).size;
        const distinctRows = new Set(bars.map((b) => Math.round((b.rect.top + b.rect.bottom) / 12))).size;
        const distinctColumns = new Set(bars.map((b) => Math.round((b.rect.left + b.rect.right) / 12))).size;
        return (horizontal && distinctWidths >= 3)
            || (vertical && distinctHeights >= 3)
            || (distinctRows >= 3 && distinctWidths >= 3)
            || (distinctColumns >= 3 && distinctHeights >= 3);
    };
    const picked = [];
    const ordered = [...groups.entries()].sort((a, b) => a[0].contains(b[0]) ? 1 : -1);
    for (const [root, bars] of ordered) {
        if (picked.some((element) => root.contains(element))) continue;
        if (!visibleBox(root, 160, 80)) continue;
        const box = root.getBoundingClientRect();
        const inside = bars.filter((b) => b.rect.left >= box.left - 2 && b.rect.right <= box.right + 2 && b.rect.top >= box.top - 2 && b.rect.bottom <= box.bottom + 2);
        if (looksLikeBars(inside)) {
            picked.push(root);
            charts.push({ kind: 'css', element: root, detail: `${inside.length} bars` });
        }
    }

    return charts.map(({ kind, element, detail }) => {
        let own = '';
        if (kind === 'svg') {
            own = [element.getAttribute('aria-label'), element.querySelector('title')?.textContent, element.querySelector('desc')?.textContent].filter(Boolean).join(' ');
        } else if (kind === 'canvas') {
            own = element.getAttribute('aria-label') || element.getAttribute('title') || '';
        } else {
            own = [element.getAttribute('aria-label'), element.textContent].filter(Boolean).join(' ');
        }
        let container = element;
        let nearby = '';
        for (let depth = 0; container && container !== document.body && depth < 5; depth += 1, container = container.parentElement) {
            const text = (container.textContent || '').replace(/\s+/g, ' ').trim();
            if (text.length >= 30) { nearby = text; break; }
        }
        return { kind, detail, own: own.slice(0, 1500), nearby: nearby.slice(0, 3000) };
    });
};

check('at least one chart is drawn', async () => {
    const problems = [];
    for (const lang of ['en', 'es']) {
        const charts = await withReport(lang, {}, (page) => page.evaluate(CHART_FINDER));
        if (!charts.length) problems.push(`${lang}: no visible SVG, canvas or CSS bar chart with drawn marks`);
    }
    return problems.length ? { ok: false, detail: problems.join('; ') } : { ok: true };
});

check('chart and its caption name the branch that is losing readers', async () => {
    const problems = [];
    for (const lang of ['en', 'es']) {
        const result = await withReport(lang, {}, (page) => page.evaluate(CHART_FINDER));
        const decline = lang === 'es'
            ? /(pierde|pierden|pérdida|perdida|menos|baja|descenso|caída|caida|reduj|disminu|caer|cayó|cayo)/i
            : /(losing|loses|lose|lost|fewer|down|declin|decreas|fell|fall|drop|shr[i]?nk)/i;
        const negative = /[-\u2212\u2013]\s*\d+(?:[.,]\d+)?\s*%/;
        const answer = result.some((chart) => {
            const text = `${chart.own} ${chart.nearby}`;
            return /Maple/i.test(text) && (decline.test(text) || negative.test(text));
        });
        if (!result.length) problems.push(`${lang}: no chart found whose text could be read`);
        else if (!answer) problems.push(`${lang}: no chart nearby text names Maple Hollow with a decrease`);
    }
    return problems.length ? { ok: false, detail: problems.join('; ') } : { ok: true };
});

check('Spanish report uses Spanish number formats', async () => {
    const result = await withReport('es', {}, async (page) => {
        const numberText = await page.evaluate(() => {
            const parts = [];
            for (const cell of document.querySelectorAll('td, th, figcaption, text')) parts.push(cell.textContent || '');
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const parent = walker.currentNode.parentElement;
                if (parent && parent.closest('script, style')) continue;
                if (parent && parent.getClientRects().length) parts.push(walker.currentNode.textContent || '');
            }
            return parts.join(' ');
        });
        return { numberText: numberText.replace(/[\u00A0\u202F\u2009]/g, ' ') };
    });
    const text = result.numberText;
    const problems = [];
    if (/\d{1,3}(?:,\d{3})+\b/.test(text)) problems.push('English comma thousands like 269,111 are still used');
    if (/\b\d+\.\d{1,2}\b(?!\d)/.test(text)) problems.push('dot decimals like 18.6 are still used');
    if (!/\b\d{1,3}(?:\.\d{3})+\b/.test(text) && !/\b\d{1,3}(?: \d{3})+\b/.test(text)) problems.push('no number uses Spanish thousands (dot or space)');
    if (!/\d,\d/.test(text)) problems.push('no number uses a comma decimal');
    const dotted = String(expected.grandLoans).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const spaced = String(expected.grandLoans).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    const grandPattern = new RegExp(`(?:${escapeRegex(dotted)}|${escapeRegex(spaced)})`);
    if (!grandPattern.test(text)) problems.push(`network total ${fmt(expected.grandLoans)} is not written in Spanish format (${dotted})`);
    return problems.length ? { ok: false, detail: problems.join('; ') } : { ok: true };
});

check('Spanish report has no leftover English labels', async () => {
    const texts = [];
    await withReport('es', {}, async (page) => {
        const info = await page.evaluate(() => ({ title: document.title, text: document.body.innerText || '' }));
        texts.push({ where: 'page title', text: info.title });
        texts.push({ where: 'page text', text: info.text });
        const nodes = await page.axTree();
        for (const node of nodes) {
            if (!node.ignored && node.name) texts.push({ where: 'accessible name', text: node.name });
        }
    });
    const offenders = [];
    for (const { where, text } of texts) {
        // The network's own name and the data file's name stay as they are in any language.
        const translated = clean(text).replaceAll(expected.network, ' ').replaceAll('data.json', ' ');
        const matches = translated.match(ENGLISH_PATTERN) || [];
        for (const word of matches) offenders.push(`"${word}" in ${where}`);
    }
    if (offenders.length) return { ok: false, detail: [...new Set(offenders)].slice(0, 5).join('; ') };
    return { ok: true };
});

async function fitsAt(width, height) {
    const problems = [];
    for (const lang of ['en', 'es']) {
        await withReport(lang, { width, height }, async (page) => {
            const info = await page.evaluate(() => ({
                root: document.documentElement.scrollWidth,
                body: document.body.scrollWidth,
                inner: window.innerWidth,
            }));
            if (info.root > info.inner + 1 || info.body > info.inner + 1) problems.push(`${lang}: page is ${Math.max(info.root, info.body)}px wide in a ${info.inner}px view`);
        });
    }
    return problems.length ? { ok: false, detail: problems.join('; ') } : { ok: true };
}

check('fits 360px wide without sideways scrolling', () => fitsAt(360, 800));
check('fits 1280px wide without sideways scrolling', () => fitsAt(1280, 900));

check('print view fits A4 width', async () => {
    const problems = [];
    for (const lang of ['en', 'es']) {
        const page = await browser.newPage();
        try {
            await page.goto(urlFor(lang), { width: 794, height: 1123, print: true });
            const info = await page.evaluate(() => {
                let widest = 0;
                let culprit = '';
                for (const element of document.querySelectorAll('body *')) {
                    const rect = element.getBoundingClientRect();
                    const style = getComputedStyle(element);
                    if (style.display === 'none' || style.visibility === 'hidden') continue;
                    if (rect.width > 0 && rect.height > 0 && rect.right > widest) {
                        widest = rect.right;
                        culprit = `${element.tagName.toLowerCase()}${element.className && typeof element.className === 'string' ? '.' + element.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
                    }
                }
                return {
                    root: document.documentElement.scrollWidth,
                    body: document.body.scrollWidth,
                    inner: window.innerWidth,
                    widest,
                    culprit,
                    text: document.body.innerText || '',
                };
            });
            if (info.root > info.inner + 1 || info.body > info.inner + 1) problems.push(`${lang}: print page is ${Math.max(info.root, info.body)}px wide at A4 width (794px)`);
            if (info.widest > info.inner + 2) problems.push(`${lang}: ${info.culprit || 'an element'} reaches ${Math.round(info.widest)}px in the 794px print view`);
            const hasMaple = /Maple/i.test(info.text);
            if (!hasMaple) problems.push(`${lang}: print view does not show the report text`);
        } finally {
            samples.push(collect(page));
            await page.close().catch(() => {});
        }
    }
    return problems.length ? { ok: false, detail: problems.join('; ') } : { ok: true };
});

check('ordinary text contrast is at least 4.5 to 1 on solid backgrounds', async () => {
    let measured = 0;
    const failures = [];
    for (const [lang, width, height] of [['en', 1280, 900], ['en', 360, 800], ['es', 1280, 900], ['es', 360, 800]]) {
        await withReport(lang, { width, height }, async (page) => {
            const result = await contrastAudit(page);
            measured += result.measured;
            for (const failure of result.failures) failures.push(`${lang} ${width}px: "${failure.text}" is ${failure.ratio}:1 (needs ${failure.threshold}, ${failure.foreground} on ${failure.background}, ${failure.fontSize}px)`);
        });
    }
    if (measured === 0) return { ok: false, detail: 'no text could be measured automatically' };
    if (failures.length) return { ok: false, detail: `${failures.length} of ${measured} text items fail; ${failures.slice(0, 3).join('; ')}` };
    return { ok: true };
});

// --------------------------------------------------------- load based checks

const LOAD_CHECK_NAMES = ['loads with no console errors', 'makes no failed requests', 'makes no outside requests'];

function loadChecks() {
    const errors = samples.flatMap((s) => s.errors || []);
    const failed = samples.flatMap((s) => s.failed || []);
    const outside = samples.flatMap((s) => s.outside || []);
    check('loads with no console errors', async () => {
        if (!samples.length) return { ok: false, detail: 'no page loaded' };
        if (!errors.length) return { ok: true };
        return { ok: false, detail: `${errors.length} error(s): ${errors.slice(0, 3).map((e) => `${e.type}: ${e.text}`).join(' | ')}` };
    });
    check('data.json is unchanged', async () => {
        const original = JSON.parse(readFileSync(new URL('./start/data.json', import.meta.url), 'utf8'));
        return isDeepStrictEqual(data, original) ? { ok: true } : { ok: false, detail: 'the finished copy changed the figures or text in data.json' };
    });
    check('makes no failed requests', async () => {
        if (!samples.length) return { ok: false, detail: 'no page loaded' };
        if (!failed.length) return { ok: true };
        return { ok: false, detail: failed.slice(0, 3).map((f) => `${f.url}${f.status ? ` (${f.status})` : ` (${f.error})`}`).join(' | ') };
    });
    check('makes no outside requests', async () => {
        if (!samples.length) return { ok: false, detail: 'no page loaded' };
        if (!outside.length) return { ok: true };
        return { ok: false, detail: [...new Set(outside)].slice(0, 3).join(' | ') };
    });
}

const results = [];
let startupError = null;

async function runOne(item) {
    let outcome;
    try {
        outcome = await item.fn();
    } catch (error) {
        outcome = { ok: false, detail: error && error.message ? error.message : String(error) };
    }
    if (outcome === true) outcome = { ok: true };
    if (!outcome || typeof outcome.ok !== 'boolean') outcome = { ok: false, detail: 'check returned no result' };
    results.push(outcome.ok);
    print(item.name, outcome.ok, outcome.detail || '');
}

async function main() {
    loadData();
    server = await startStaticServer(appRoot);
    browser = await launchBrowser();
    // Plain loads first so the load checks have something to report even when
    // the report fails later.
    for (const lang of ['en', 'es']) {
        for (const [width, height] of [[360, 800], [1280, 900]]) {
            try {
                await withReport(lang, { width, height }, async (page) => { await page.wait(120); });
            } catch (error) { /* noted by the load checks */ }
        }
    }
    const featureChecks = [...checks];
    for (const item of featureChecks) await runOne(item);
    loadChecks();
    for (const item of checks.slice(featureChecks.length)) await runOne(item);
}

try {
    await main();
} catch (error) {
    startupError = error && error.message ? error.message : String(error);
    console.error(`check could not run: ${startupError}`);
} finally {
    if (browser) await browser.close().catch(() => {});
    if (server) await server.close().catch(() => {});
}
if (startupError) {
    const all = [...checks.map((item) => item.name)];
    for (const name of LOAD_CHECK_NAMES) if (!all.includes(name)) all.push(name);
    for (let i = results.length; i < all.length; i += 1) print(all[i], false, startupError);
}
const failed = results.filter((ok) => !ok).length;
if (startupError || failed) process.exit(1);
