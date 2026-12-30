#!/usr/bin/env node
// Automatic checks for a finished copy of the Molino Hill Homes energy report.
//   node check.mjs DIR
import { existsSync, readFileSync, statSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { join, resolve } from 'node:path';
import { startStaticServer, launchBrowser, contrastAudit } from '../../lib/browser.mjs';
const target = process.argv[2];
if (!target) { console.error('usage: check.sh DIR'); process.exit(2); }
const appRoot = resolve(target);
if (!existsSync(appRoot) || !statSync(appRoot).isDirectory()) { console.error(`check: not a folder: ${target}`); process.exit(2); }
const startData = JSON.parse(readFileSync(new URL('./start/data.json', import.meta.url), 'utf8'));
const MONTHS = [/\b(?:jan(?:uary)?|ene(?:ro)?|2025-0?1)\b/i, /\b(?:feb(?:ruary)?|febrero|2025-0?2)\b/i, /\b(?:mar(?:ch)?|marzo|2025-0?3)\b/i, /\b(?:apr(?:il)?|abr(?:il)?|2025-0?4)\b/i, /\b(?:may(?:o)?|2025-0?5)\b/i, /\b(?:jun(?:e|io)?|2025-0?6)\b/i, /\b(?:jul(?:y|io)?|2025-0?7)\b/i, /\b(?:aug(?:ust)?|ago(?:sto)?|2025-0?8)\b/i, /\b(?:sep(?:t(?:ember)?|tiembre)?|2025-0?9)\b/i, /\b(?:oct(?:ober|ubre)?|2025-10)\b/i, /\b(?:nov(?:ember|iembre)?|2025-11)\b/i, /\b(?:dec(?:ember)?|dic(?:iembre)?|2025-12)\b/i];
const ENGLISH_WORDS = ['energy', 'report', 'electricity', 'building', 'buildings', 'summary', 'month', 'months', 'year', 'years', 'used', 'spent', 'spend', 'cost', 'costs', 'save', 'saved', 'saves', 'saving', 'savings', 'heating', 'heat', 'system', 'systems', 'new', 'before', 'after', 'others', 'other', 'same', 'less', 'lower', 'reduced', 'reduction', 'fell', 'fall', 'drop', 'dropped', 'decline', 'declined', 'compared', 'comparison', 'table', 'chart', 'missing', 'reading', 'readings', 'meter', 'replaced', 'replacement', 'pending', 'question', 'questions', 'answer', 'answers', 'yes', 'did', 'was', 'were', 'is', 'are', 'has', 'have', 'had', 'the', 'and', 'or', 'of', 'to', 'in', 'for', 'by', 'from', 'with', 'at', 'on', 'this', 'that', 'these', 'those', 'what', 'which', 'how', 'why', 'when', 'all', 'each', 'per', 'more', 'than', 'about', 'roughly', 'nearly', 'almost', 'since', 'because', 'board', 'residents', 'resident', 'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'jan', 'apr', 'aug', 'dec', 'data'];
const ENGLISH_PATTERN = new RegExp(`(?<![\\p{L}\\p{N}])(?:${ENGLISH_WORDS.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
const COMPARE = { en: /(before|after|since|same months|compared|versus|\bvs\b)/i, es: /(antes|despu[eé]s|desde|mismos meses|comparad|frente a|\bvs\b)/i };
const OTHERS = { en: /(other|others|rest|remaining|all buildings|co-?op|cooperative)/i, es: /(otros|otras|resto|restantes|dem[aá]s|todos los edificios|conjunto|cooperativa)/i };
const samples = [];
let server = null, browser = null, expected = null;
const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const print = (name, ok, detail = '') => console.log(ok ? `ok ${name}` : `FAIL ${name}: ${clean(detail) || 'failed'}`);
const finish = (problems) => problems.length ? { ok: false, detail: problems.slice(0, 4).join('; ') } : { ok: true };
const fmt = (n) => Number(n).toLocaleString('en-US');
const urlFor = (lang = 'en') => `${server.url}/${lang === 'es' ? '?lang=es' : ''}`;

function pushNumericToken(token, out) {
  if (/^\d+$/.test(token)) { out.push(Number(token)); return; }
  if (/^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*$/.test(token)) { out.push(Number(token.replace(/[.,]/g, ''))); return; }
  if (/^\d{1,3}(?:,\d{3})+\.\d+$/.test(token)) { out.push(Number(token.replace(/,/g, ''))); return; }
  if (/^\d{1,3}(?:\.\d{3})+,\d+$/.test(token)) { out.push(Number(token.replace(/\./g, '').replace(',', '.'))); return; }
  const decimal = /^(\d+)[.,](\d+)$/.exec(token);
  if (decimal) out.push(Number(`${decimal[1]}.${decimal[2]}`));
}
function numbersIn(text) {
  const out = [];
  for (const match of String(text ?? '').replace(/[\u00A0\u202F\u2009]/g, ' ').replace(/\s+/g, ' ').matchAll(/\d+(?:[.,\s]\d+)*/g)) {
    const token = match[0].replace(/\s+$/, '');
    if (token.includes(' ')) { if (/^\d{1,3}(?: \d{3})+$/.test(token)) out.push(Number(token.replace(/ /g, ''))); else for (const part of token.split(/\s+/)) pushNumericToken(part, out); }
    else pushNumericToken(token, out);
  }
  return out;
}
const integersIn = (text) => new Set(numbersIn(text).filter((n) => Number.isInteger(n)));

function loadData() {
  const file = join(appRoot, 'data.json');
  if (!existsSync(file)) throw new Error('data.json is missing');
  const d = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(d.buildings) || !Array.isArray(d.months) || !Array.isArray(d.records) || !d.notes) throw new Error('data.json does not have the expected buildings, months, records and notes');
  const recordOf = new Map(d.records.map((r) => [r.month, r]));
  const gasValue = (id, month) => { const r = recordOf.get(month), v = r && r.gas ? r.gas[id] : null; return typeof v === 'number' ? v : null; };
  const gasBuilding = new Map(d.buildings.map((b) => [b.id, d.months.reduce((sum, m) => sum + (gasValue(b.id, m) ?? 0), 0)]));
  const gasMonth = new Map(d.months.map((m) => [m, d.buildings.reduce((sum, b) => sum + (gasValue(b.id, m) ?? 0), 0)]));
  const gasGrand = [...gasBuilding.values()].reduce((a, b) => a + b, 0);
  const costs = d.records.reduce((acc, r) => { const y = r.month.slice(0, 4); acc[y] = (acc[y] || 0) + Number(r.cost || 0); return acc; }, {});
  const missing = [];
  for (const b of d.buildings) for (const m of d.months) if (gasValue(b.id, m) === null) missing.push({ building: b.id, month: m });
  expected = { d, recordOf, gasValue, gasBuilding, gasMonth, gasGrand, costPrev: costs[String(d.previousYear)], costYear: costs[String(d.year)], missing, buildingById: new Map(d.buildings.map((b) => [b.id, b])) };
}

async function withReport(lang, options, fn) {
  const page = await browser.newPage();
  try { await page.goto(urlFor(lang), { width: options.width || 1280, height: options.height || 900, print: Boolean(options.print) }); await page.wait(180); return await fn(page); }
  finally { samples.push({ errors: page.consoleErrors(), failed: page.failedRequests(), outside: page.outsideRequests() }); await page.close().catch(() => {}); }
}
const visibleText = (page) => page.evaluate(() => document.body.innerText || '');
const tableGrids = (page) => page.evaluate(() => {
  const visible = (el) => Boolean(el && el.getClientRects().length);
  const cellText = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const grids = [];
  for (const table of document.querySelectorAll('table')) if (visible(table)) {
    // A cell that spans several months or buildings counts once for each of them.
    const rows = [...table.rows].map(() => []);
    [...table.rows].forEach((row, r) => { let c = 0; for (const cell of row.cells) { while (rows[r][c] !== undefined) c += 1; for (let y = r; y < Math.min(rows.length, r + cell.rowSpan); y += 1) for (let x = c; x < c + cell.colSpan; x += 1) rows[y][x] = cellText(cell); c += cell.colSpan; } });
    if (rows.length) grids.push({ kind: 'table', rows: rows.map((row) => Array.from(row, (cell) => cell ?? '')) });
  }
  for (const table of document.querySelectorAll('[role="table"], [role="grid"]')) if (visible(table)) {
    const rows = [...table.querySelectorAll('[role="row"]')].filter((row) => row.closest('[role="table"], [role="grid"]') === table).map((row) => [...row.querySelectorAll('[role="cell"], [role="columnheader"], [role="rowheader"]')].map(cellText));
    if (rows.length) grids.push({ kind: 'role-table', rows });
  }
  return grids;
});
// Visible SVG, canvas or CSS-bar charts, with their own text and nearby caption text.
const findCharts = (page) => page.evaluate(() => {
  const charts = [];
  const box = (el, w, h) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width >= w && r.height >= h && s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity) > 0.5; };
  const collect = (kind, el, detail) => {
    let own = '';
    if (kind === 'svg') own = [el.getAttribute('aria-label'), el.querySelector('title') && el.querySelector('title').textContent, el.querySelector('desc') && el.querySelector('desc').textContent, el.textContent].filter(Boolean).join(' ');
    else own = [el.getAttribute('aria-label'), el.getAttribute('title'), kind === 'css' ? el.textContent : ''].filter(Boolean).join(' ');
    const named = el.closest('[role="img"][aria-label], figure[aria-label]'), figure = el.closest('figure');
    if (named) own += ` ${named.getAttribute('aria-label')}`;
    if (figure) own += ` ${figure.textContent.replace(/\s+/g, ' ')}`;
    let container = el, nearby = '';
    for (let depth = 0; container && container !== document.body && depth < 4; depth += 1, container = container.parentElement) { const text = (container.textContent || '').replace(/\s+/g, ' ').trim(); if (text.length >= 30) { nearby = text; break; } }
    charts.push({ kind, detail, own: own.slice(0, 2000), nearby: nearby.slice(0, 4000) });
  };
  for (const svg of document.querySelectorAll('svg')) { if (!box(svg, 200, 90)) continue; const shapes = svg.querySelectorAll('path, rect, circle, ellipse, line, polyline, polygon').length;
    // A line chart can be just two lines, so the points along the lines count too.
    const points = [...svg.querySelectorAll('path, polyline')].reduce((sum, el) => sum + ((el.getAttribute('d') || '').match(/[a-z]/gi) || []).length + Math.floor(((el.getAttribute('points') || '').match(/-?[\d.]+/g) || []).length / 2), 0);
    if (shapes >= 3 || points >= 8) collect('svg', svg, `${shapes} shapes`); }
  for (const canvas of document.querySelectorAll('canvas')) {
    if (!box(canvas, 200, 90)) continue;
    let colors = null;
    try { const ctx = canvas.getContext('2d'); if (ctx && canvas.width > 0 && canvas.height > 0) { const seen = new Set(), sx = Math.max(1, Math.floor(canvas.width / 24)), sy = Math.max(1, Math.floor(canvas.height / 24)); for (let x = Math.floor(sx / 2); x < canvas.width && seen.size < 8; x += sx) for (let y = Math.floor(sy / 2); y < canvas.height && seen.size < 8; y += sy) { const d = ctx.getImageData(x, y, 1, 1).data; if (d[3] > 0) seen.add(`${d[0]},${d[1]},${d[2]},${d[3]}`); } colors = seen.size; } } catch { colors = null; }
    if (colors === null || colors >= 3) collect('canvas', canvas, colors === null ? 'canvas' : `${colors} colors`);
  }
  const alpha = (v) => { const m = /rgba?\(([^)]+)\)/.exec(v || ''); if (!m) return 0; const parts = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return parts.length > 3 ? parts[3] : 1; };
  const candidates = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg, button, a, select, input, textarea, label')) continue;
    // Bars may sit in the cells of a table; the cells themselves and marked text are not bars.
    if (el.closest('table') && (el.matches('table, thead, tbody, tfoot, tr, th, td') || el.textContent.trim())) continue;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    if (s.backgroundImage !== 'none' || alpha(s.backgroundColor) < 0.5) continue;
    if (r.width < 2 || r.height < 4 || r.height > 90 || r.width > window.innerWidth * 0.96) continue;
    candidates.push({ el, r });
  }
  const groups = new Map();
  for (const c of candidates) for (let a = c.el.parentElement, d = 0; a && a !== document.body && d < 6; a = a.parentElement, d += 1) { if (!groups.has(a)) groups.set(a, []); groups.get(a).push(c); }
  const sameEdge = (vals) => { let best = 1; for (const v of vals) best = Math.max(best, vals.filter((x) => Math.abs(x - v) <= 6).length); return best; };
  const picked = [];
  for (const [root, bars] of [...groups.entries()].sort((a, b) => a[0].contains(b[0]) ? 1 : -1)) {
    if (picked.some((el) => root.contains(el)) || !box(root, 160, 80)) continue;
    const rb = root.getBoundingClientRect(), inside = bars.filter((b) => b.r.left >= rb.left - 2 && b.r.right <= rb.right + 2 && b.r.top >= rb.top - 2 && b.r.bottom <= rb.bottom + 2);
    if (inside.length < 3) continue;
    const widths = new Set(inside.map((b) => Math.round(b.r.width))).size, heights = new Set(inside.map((b) => Math.round(b.r.height))).size;
    const horiz = sameEdge(inside.map((b) => b.r.left)) >= 3 || sameEdge(inside.map((b) => b.r.top)) >= 3;
    const vert = sameEdge(inside.map((b) => b.r.top)) >= 3 || sameEdge(inside.map((b) => b.r.left)) >= 3;
    if ((horiz && widths >= 3) || (vert && heights >= 3) || (widths >= 3 && heights >= 3)) { picked.push(root); collect('css', root, `${inside.length} bars`); }
  }
  return charts;
});
const cellsInfo = (grids) => {
  const texts = [], numbers = new Set();
  for (const grid of grids) for (const row of grid.rows) for (const cell of row) { texts.push(cell); for (const n of numbersIn(cell)) if (Number.isInteger(n)) numbers.add(n); }
  return { texts, numbers };
};

const checks = [];
const check = (name, fn) => checks.push({ name, fn });

check('English and Spanish pages set the page language', async () => {
  const problems = [];
  for (const [lang, expect] of [['en', 'en'], ['es', 'es']]) await withReport(lang, {}, async (page) => {
    const got = await page.evaluate(() => document.documentElement.lang);
    if (!new RegExp(`^${expect}\\b`, 'i').test(got)) problems.push(`${lang === 'es' ? '?lang=es' : 'default'}: lang is "${got}"`);
  });
  return finish(problems);
});
check('short written summary is near the top and answers the heating question about Roble', async () => {
  const problems = [];
  const heatId = expected.d.notes.heating.building, heatName = (expected.buildingById.get(heatId) || {}).name || '';
  for (const lang of ['en', 'es']) await withReport(lang, {}, async (page) => {
    const info = await page.evaluate(() => {
      const vis = (el) => Boolean(el.getClientRects().length) && getComputedStyle(el).visibility !== 'hidden';
      const table = [...document.querySelectorAll('table, [role="table"], [role="grid"]')].find((el) => vis(el) && (el.innerText || '').length > 300);
      // Any block of writing counts: a paragraph, a list item, a heading that is a sentence, or a plain div.
      const blocks = [...document.querySelectorAll('p, li, blockquote, dd, h1, h2, h3, div, span')].filter((el) => vis(el) && !el.closest('table, svg, nav') && [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())).filter((el, _, all) => !all.some((other) => other !== el && other.contains(el))).map((el) => ({ el, text: (el.innerText || '').replace(/\s+/g, ' ').trim() })).filter((b) => b.text.length >= 20);
      const before = blocks.filter((b) => !table || b.el.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { total: before.reduce((s, b) => s + b.text.length, 0), texts: before.map((b) => b.text) };
    });
    const text = await visibleText(page);
    if (info.total < 180) problems.push(`${lang}: only ${info.total} characters of written summary before the main table (needs at least 180)`);
    if (!heatName || !text.includes(heatName)) problems.push(`${lang}: summary or page does not name ${heatName || heatId}`);
    const heatWord = lang === 'es' ? /(calefacci[oó]n|calefaccion|heat)/i : /(heat|heating)/i;
    const saveWord = lang === 'es' ? /(ahorr|menos|reduj|reduc|baj|descend|ca[ií]d|disminu)/i : /(sav(?:e|ed|es|ing|ings)?|less|lower|reduc|cut|fell|drop|declin|down)/i;
    // One sentence, or a short answer and the line after it, has to name the building and say its gas use went down.
    const answered = info.texts.some((one, i) => { const near = `${one} ${info.texts[i + 1] || ''}`; return near.includes(heatName) && /\bgas\b/i.test(near) && saveWord.test(near.replace(/[^.!?¿]*\?/g, ' ')); });
    if (!heatWord.test(text) || !answered) problems.push(`${lang}: no clear statement before the table that ${heatName} used less gas with the new heating system`);
  });
  return finish(problems);
});
check('a chart is drawn and its text compares Roble before and after with the other buildings', async () => {
  const problems = [];
  const heatName = (expected.buildingById.get(expected.d.notes.heating.building) || {}).name || '';
  const others = expected.d.buildings.map((b) => b.name).filter((name) => name !== heatName);
  for (const lang of ['en', 'es']) await withReport(lang, {}, async (page) => {
    const charts = await findCharts(page), text = clean(charts.map((c) => `${c.own} ${c.nearby}`).join(' '));
    if (!charts.length) { problems.push(`${lang}: no visible SVG, canvas or CSS bar chart with drawn marks`); return; }
    if (!heatName || !text.includes(heatName)) problems.push(`${lang}: chart text or caption does not name ${heatName || 'Roble'}`);
    const years = /2024/.test(text) && /2025/.test(text);
    if (!(years || COMPARE[lang].test(text))) problems.push(`${lang}: chart text does not compare before and after (2024 and 2025 or before/after words)`);
    if (!others.some((name) => text.includes(name)) && !OTHERS[lang].test(text)) problems.push(`${lang}: chart text does not compare with the other buildings`);
  });
  return finish(problems);
});
check('2025 gas table shows every building, month and value, with correct totals', async () => {
  const problems = [];
  for (const lang of ['en', 'es']) await withReport(lang, {}, async (page) => {
    const grids = await tableGrids(page), { texts, numbers } = cellsInfo(grids), pageNumbers = integersIn(await visibleText(page));
    if (!grids.length) { problems.push(`${lang}: no visible table found`); return; }
    const joined = texts.join(' | ').toLowerCase();
    for (const b of expected.d.buildings) if (!joined.includes(b.name.toLowerCase())) problems.push(`${lang}: table does not name ${b.name}`);
    for (let i = 0; i < 12; i += 1) if (!texts.some((cell) => { const c = cell.trim(); return MONTHS[i].test(c) || c === String(i + 1) || c === String(i + 1).padStart(2, '0'); })) problems.push(`${lang}: table has no label for month ${i + 1}`);
    let missingFigures = 0, firstMissing = '';
    for (const b of expected.d.buildings) for (const m of expected.d.months) { const v = expected.gasValue(b.id, m); if (v !== null && !numbers.has(v)) { missingFigures += 1; if (!firstMissing) firstMissing = `${b.name} ${m} (${fmt(v)})`; } }
    if (missingFigures) problems.push(`${lang}: ${missingFigures} monthly gas figures are missing from the table, starting with ${firstMissing}`);
    const missingTotals = [];
    for (const b of expected.d.buildings) if (!numbers.has(expected.gasBuilding.get(b.id))) missingTotals.push(`${b.name} total (${fmt(expected.gasBuilding.get(b.id))})`);
    for (const m of expected.d.months) if (!numbers.has(expected.gasMonth.get(m))) missingTotals.push(`${m} total (${fmt(expected.gasMonth.get(m))})`);
    if (missingTotals.length) problems.push(`${lang}: table is missing ${missingTotals.slice(0, 4).join(', ')}`);
    if (!pageNumbers.has(expected.gasGrand)) problems.push(`${lang}: total 2025 gas ${fmt(expected.gasGrand)} kWh is not shown`);
  });
  return finish(problems);
});
check('missing gas months are shown as missing, not zero, with the reason', async () => {
  const problems = [];
  if (!expected.missing.length) return { ok: false, detail: 'data.json has no missing gas months to check' };
  const groups = new Map();
  for (const item of expected.missing) { if (!groups.has(item.building)) groups.set(item.building, []); groups.get(item.building).push(item.month); }
  for (const lang of ['en', 'es']) await withReport(lang, {}, async (page) => {
    const grids = await tableGrids(page), text = await visibleText(page);
    const isMarker = (cell) => { const v = cell.trim(); return /^[-\u2013\u2014\u2212\s*\u2020\u2021]+[\d\u00b9\u00b2\u00b3]?$/.test(v) || /(?:no data|no read|not read|missing|gap|sin dato|sin cifra|sin lect|sin registro|no hay|falta|no disponible|not available|unavailable|pend|meter|contador|medidor|n\/?a\b|n\/d|s\/d)/i.test(v); };
    for (const [id, months] of groups) {
      const name = (expected.buildingById.get(id) || {}).name || id;
      const naming = grids.filter((g) => g.rows.some((row) => row.some((cell) => cell.toLowerCase().includes(name.toLowerCase()))));
      if (!naming.length) { problems.push(`${lang}: no table names ${name}`); continue; }
      const scored = naming.map((grid) => { let n = 0; for (const row of grid.rows) for (const cell of row) if (/\d/.test(cell)) n += 1; return { grid, n }; }).sort((a, b) => b.n - a.n);
      const grid = scored[0].grid;
      let pos = null;
      const filled = (list) => list.filter((cell) => /\d/.test(cell)).length;
      grid.rows.forEach((row, r) => row.forEach((cell, c) => { if (!cell.toLowerCase().includes(name.toLowerCase())) return; const n = Math.max(filled(row), filled(grid.rows.map((other) => other[c] || ''))); if (!pos || n > pos.n) pos = { r, c, n }; }));
      if (!pos) continue;
      const rowCells = grid.rows[pos.r] || [], colCells = grid.rows.map((row) => row[pos.c] || '');
      const numeric = (cell) => numbersIn(cell).length > 0;
      const asRow = rowCells.filter(numeric).length >= colCells.filter(numeric).length;
      const slice = (asRow ? rowCells.filter((_, c) => c !== pos.c) : colCells.filter((_, r) => r !== pos.r));
      const markers = slice.filter(isMarker).length, zeros = slice.filter((cell) => numbersIn(cell).some((v) => v === 0) && cell.length <= 14).length;
      if (markers < months.length) problems.push(`${lang}: ${name} ${asRow ? 'row' : 'column'} has ${markers} missing marker(s) for ${months.length} missing months`);
      if (zeros) problems.push(`${lang}: ${name} shows a zero in ${zeros} cell(s) where readings are missing`);
      const reason = groups.size && expected.d.notes.missing && expected.d.notes.missing[0] && expected.d.notes.missing[0].reason ? expected.d.notes.missing[0].reason[lang] : '';
      const meter = /(meter|contador|medidor)/i.test(text), change = /(replac|sustitu|cambi|swap)/i.test(text);
      const pending = lang === 'es' ? /(pendient|falta|sin lectura|sin lecturas|no hay lectura|no disponible|espera)/i.test(text) : /(pending|pendient|missing|await|not available|unavailable|no reading|sin lectura)/i.test(text);
      if (!reason && !(meter && change && pending)) problems.push(`${lang}: the reason for missing ${name} readings is not shown`);
      if (reason && !(meter && change && pending)) problems.push(`${lang}: the reason for missing ${name} readings is not shown in ${lang}`);
    }
  });
  return finish(problems);
});
check('2025 and 2024 energy cost totals are shown', async () => {
  const problems = [];
  for (const lang of ['en', 'es']) await withReport(lang, {}, async (page) => {
    const text = await visibleText(page), values = integersIn(text);
    if (!values.has(expected.costYear)) problems.push(`${lang}: 2025 cost total ${fmt(expected.costYear)} is not shown`);
    const yearWord = String(expected.d.year), prevWord = String(expected.d.previousYear);
    if (!text.includes(yearWord) || !text.includes(prevWord)) problems.push(`${lang}: page does not show both ${prevWord} and ${yearWord}`);
    if (!values.has(expected.costPrev)) problems.push(`${lang}: ${prevWord} cost total ${fmt(expected.costPrev)} is not shown`);
  });
  return finish(problems);
});
check('Spanish report uses Spanish number formats', async () => {
  const { text } = await withReport('es', {}, async (page) => ({ text: (await visibleText(page)).replace(/[\u00A0\u202F\u2009]/g, ' ') }));
  const problems = [];
  if (/\d{1,3}(?:,\d{3})+\b/.test(text)) problems.push('English comma thousands like 9,044 are still used');
  if (/\b\d+\.\d{1,2}\b(?!\d)/.test(text)) problems.push('dot decimals like 40.2 are still used');
  if (!/\b\d{1,3}(?:\.\d{3})+\b/.test(text) && !/\b\d{1,3}(?: \d{3})+\b/.test(text)) problems.push('no number uses Spanish thousands (dot or space)');
  if (!/\d,\d/.test(text)) problems.push('no number uses a comma decimal');
  const dotted = String(expected.costYear).replace(/\B(?=(\d{3})+(?!\d))/g, '.'), spaced = String(expected.costYear).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  if (!text.includes(dotted) && !text.includes(spaced)) problems.push(`2025 cost total ${fmt(expected.costYear)} is not written in Spanish format (${dotted})`);
  return finish(problems);
});
check('Spanish report has no leftover English labels', async () => {
  const texts = [];
  await withReport('es', {}, async (page) => {
    const info = await page.evaluate(() => ({ title: document.title, text: document.body.innerText || '' }));
    texts.push({ where: 'page title', text: info.title }, { where: 'page text', text: info.text });
    for (const node of await page.axTree()) if (!node.ignored && node.name) texts.push({ where: 'accessible name', text: node.name });
  });
  const offenders = [], brand = expected.d.coop || 'Molino Hill Homes';
  const brandPattern = new RegExp(brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  for (const { where, text } of texts) {
    const translated = clean(text).replace(brandPattern, ' ').replaceAll('data.json', ' ');
    for (const word of translated.match(ENGLISH_PATTERN) || []) offenders.push(`"${word}" in ${where}`);
  }
  return offenders.length ? { ok: false, detail: [...new Set(offenders)].slice(0, 5).join('; ') } : { ok: true };
});
check('report fits 360 and 1280 wide without sideways scrolling', async () => {
  const problems = [];
  for (const lang of ['en', 'es']) for (const [width, height] of [[360, 800], [1280, 900]]) await withReport(lang, { width, height }, async (page) => {
    await page.wait(100);
    const info = await page.evaluate(() => ({ root: document.documentElement.scrollWidth, body: document.body.scrollWidth, inner: window.innerWidth }));
    if (info.root > info.inner + 1 || info.body > info.inner + 1) problems.push(`${lang} ${width}px: page is ${Math.max(info.root, info.body)}px wide in a ${info.inner}px view`);
  });
  return finish(problems);
});
check('print view fits A4 width and shows the report', async () => {
  const problems = [];
  for (const lang of ['en', 'es']) await withReport(lang, { width: 794, height: 1123, print: true }, async (page) => {
    await page.wait(100);
    const info = await page.evaluate(() => {
      let widest = 0, culprit = '';
      for (const el of document.querySelectorAll('body *')) {
        const rect = el.getBoundingClientRect(), style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        // Decoration may be cut at the edge of the page. Words, numbers and charts may not.
        if (el.tagName !== 'CANVAS' && ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
        if (rect.width > 0 && rect.height > 0 && rect.right > widest) { widest = rect.right; culprit = el.tagName.toLowerCase(); }
      }
      return { root: document.documentElement.scrollWidth, body: document.body.scrollWidth, inner: window.innerWidth, widest, culprit, text: document.body.innerText || '' };
    });
    if (info.root > info.inner + 1 || info.body > info.inner + 1) problems.push(`${lang}: print page is ${Math.max(info.root, info.body)}px wide at A4 width (794px)`);
    if (info.widest > info.inner + 2) problems.push(`${lang}: ${info.culprit || 'an element'} reaches ${Math.round(info.widest)}px in the 794px print view`);
    if (!/Roble/.test(info.text)) problems.push(`${lang}: print view does not show the report text`);
  });
  return finish(problems);
});
check('ordinary text contrast is at least 4.5 to 1 on solid backgrounds', async () => {
  let measured = 0; const failures = [];
  for (const lang of ['en', 'es']) for (const [width, height] of [[1280, 900], [360, 800]]) await withReport(lang, { width, height }, async (page) => {
    await page.wait(80);
    const result = await contrastAudit(page); measured += result.measured;
    for (const failure of result.failures) failures.push(`${lang} ${width}px: "${failure.text}" is ${failure.ratio}:1 (needs ${failure.threshold}, ${failure.foreground} on ${failure.background}, ${failure.fontSize}px)`);
  });
  if (measured === 0) return { ok: false, detail: 'no text could be measured automatically' };
  if (failures.length) return { ok: false, detail: `${failures.length} of ${measured} text items fail; ${failures.slice(0, 3).join('; ')}` };
  return { ok: true };
});
function loadChecks() {
  const errors = samples.flatMap((s) => s.errors || []), failed = samples.flatMap((s) => s.failed || []), outside = samples.flatMap((s) => s.outside || []);
  check('loads with no console errors', async () => errors.length ? { ok: false, detail: `${errors.length} error(s): ${errors.slice(0, 3).map((e) => `${e.type}: ${e.text}`).join(' | ')}` } : { ok: true });
  check('makes no failed requests or outside requests', async () => {
    const problems = [];
    if (failed.length) problems.push(`failed request: ${failed.slice(0, 3).map((f) => `${f.url}${f.status ? ` (${f.status})` : ` (${f.error})`}`).join(' | ')}`);
    if (outside.length) problems.push(`outside request: ${[...new Set(outside)].slice(0, 3).join(' | ')}`);
    return finish(problems);
  });
  check('data.json is unchanged', async () => isDeepStrictEqual(expected.d, startData) ? { ok: true } : { ok: false, detail: 'the finished copy changed the figures or text in data.json' });
}
const results = []; let startupError = null;
async function runOne(item) {
  let outcome;
  try { outcome = await item.fn(); } catch (error) { outcome = { ok: false, detail: error && error.message ? error.message : String(error) }; }
  if (outcome === true) outcome = { ok: true };
  if (!outcome || typeof outcome.ok !== 'boolean') outcome = { ok: false, detail: 'check returned no result' };
  return { name: item.name, ok: outcome.ok, detail: outcome.detail || '' };
}
// Every check opens its own pages, so three can run at once. Lines are printed in order.
async function runAll(items) {
  const pending = items.map(() => null); let next = 0;
  await Promise.all(Array.from({ length: 3 }, async () => { while (next < items.length) { const i = next; next += 1; pending[i] = await runOne(items[i]); } }));
  for (const outcome of pending) { results.push(outcome.ok); print(outcome.name, outcome.ok, outcome.detail); }
}
async function main() {
  loadData();
  server = await startStaticServer(appRoot); browser = await launchBrowser();
  for (const lang of ['en', 'es']) for (const [width, height] of [[360, 800], [1280, 900]]) try { await withReport(lang, { width, height }, async (page) => { await page.wait(100); }); } catch { /* reported by the load checks */ }
  const feature = [...checks];
  await runAll(feature);
  loadChecks();
  await runAll(checks.slice(feature.length));
}
try { await main(); } catch (error) { startupError = error && error.message ? error.message : String(error); console.error(`check could not run: ${startupError}`); }
finally { if (browser) await browser.close().catch(() => {}); if (server) await server.close().catch(() => {}); }
if (startupError) { const names = [...checks.map((item) => item.name), 'loads with no console errors', 'makes no failed requests or outside requests', 'data.json is unchanged']; for (let i = results.length; i < names.length; i += 1) print(names[i], false, startupError); }
if (startupError || results.some((ok) => !ok)) process.exit(1);
