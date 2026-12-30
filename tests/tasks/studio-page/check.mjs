#!/usr/bin/env node
// Automatic checks for the studio-page task. Run through check.sh DIR.
// Prints one line per check (ok or FAIL) and exits nonzero on any failure.
// Serves DIR as static files and drives the page in a private headless Chrome
// through tests/lib/browser.mjs at 360 and 1280 wide, light and dark, in
// English and Spanish.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer, launchBrowser, contrastAudit } from '../../lib/browser.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] || '.');
// The content as it was handed over, not as edited in DIR.
const content = JSON.parse(readFileSync(join(here, 'start', 'content.json'), 'utf8'));
const AFTER_LOAD = ['no console errors', 'no failed requests', 'no outside requests', 'the page is dark when the system asks for dark', 'text contrast is at least 4.5 to 1 in light and dark modes', 'buttons and links have accessible names', 'focused element has a visible change', 'no sideways scroll at 1280', 'no sideways scroll at 360', 'all English content from content.json appears with html lang en', 'no invented reviews, ratings or numbers', '?lang=es shows Spanish content with html lang es', 'language switch, remembered choice and ?lang=es override work'];
let failed = 0;
const report = (name, ok, detail = '') => {
    const clean = String(detail || '').replace(/\s+/g, ' ').trim();
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && clean ? `: ${clean.slice(0, 240)}` : ''}`);
    if (!ok) failed += 1;
};
const normalize = (value) => String(value || '').replace(/\s+/g, ' ').trim();
const delay = (ms) => new Promise((done) => setTimeout(done, ms));
async function run(name, fn) {
    try {
        const result = await fn();
        if (result === true || result === undefined) report(name, true);
        else if (result && typeof result === 'object' && 'ok' in result) report(name, Boolean(result.ok), result.detail || '');
        else report(name, false, String(result));
    } catch (error) { report(name, false, error && error.message ? error.message : String(error)); }
}
function flattenStrings(value, out = []) {
    if (typeof value === 'string') out.push(normalize(value));
    else if (Array.isArray(value)) value.forEach((item) => flattenStrings(item, out));
    else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) if (key !== 'lang' && key !== 'url') flattenStrings(item, out);
    return out;
}
const strings = { en: flattenStrings(content.en), es: flattenStrings(content.es) };
const esSet = new Set(strings.es);
const englishOnly = strings.en.filter((item) => !esSet.has(item));
const NUMBER_PATTERN = /\d{1,3}(?:,\d{3})+(?:\.\d+)*|\d+(?:\.\d+)*/g;
const normalizeNumber = (token) => token.replace(/,/g, '').split('.').map((part) => part.replace(/^0+(?=\d)/, '')).join('.');
const allowedNumbers = new Set((JSON.stringify(content).match(NUMBER_PATTERN) || []).map(normalizeNumber));
for (let step = 1; step <= content.en.steps.length; step++) allowedNumbers.add(String(step));
// Letters and digits only, without the small joining words, so "Mondays" on one line and "18:00 to 20:00" on the next still match.
const plain = (value) => normalize(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/(?<=^| )(?:to|and|a|y)(?= |$)/g, '').replace(/ /g, '');
const contentBlob = strings.en.concat(strings.es).join(' ');
const call = (page, fn, ...args) => page.evaluate(`(${fn.toString()})(...${JSON.stringify(args)})`);
// ---------- in-page functions (sent as source through call) ----------
function visibleText() {
    const parts = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const hidden = ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'TITLE'];
    const drawn = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
    // Text one click away still counts: a closed details, a panel behind a button that says it is closed, or a tab.
    const foldedAway = (el) => {
        const details = el.closest('details:not([open])');
        if (details && !el.closest('summary') && drawn(details)) return true;
        for (let box = el; box && box !== document.body; box = box.parentElement) {
            const opener = (box.id && document.querySelector(`[aria-controls~="${CSS.escape(box.id)}"]`)) || box.previousElementSibling;
            const button = opener && (opener.matches('[aria-expanded="false"], [role="tab"]') ? opener : opener.querySelector('[aria-expanded="false"]'));
            if (button && drawn(button)) return true;
        }
        return false;
    };
    let node;
    while ((node = walker.nextNode())) {
        const text = node.nodeValue || '', el = node.parentElement;
        if (!text.trim() || !el || hidden.includes(el.tagName)) continue;
        const style = getComputedStyle(el), rect = el.getBoundingClientRect();
        const folded = foldedAway(el);
        if (!folded && (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0 || rect.width <= 1 || rect.height <= 1)) continue;
        parts.push(text);
    }
    return parts.join(' ').replace(/\s+/g, ' ').trim();
}
// Average luminance of what the page paints, on a coarse grid, so a page made of colored
// bands is judged by its bands and not only by the color behind them.
function pageLuminance() {
    const parse = (value) => { const m = value && value.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return p.length < 3 || p.slice(0, 3).some(Number.isNaN) ? null : { r: p[0], g: p[1], b: p[2], a: p.length > 3 && !Number.isNaN(p[3]) ? p[3] : 1 }; };
    const lum = ({ r, g, b }) => { const ch = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }; return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b); };
    const paint = (el) => {
        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || parseFloat(style.opacity) < 0.5) return null;
        const stops = style.backgroundImage !== 'none' ? Array.from(style.backgroundImage.matchAll(/rgba?\([^)]+\)/g)).map((m) => parse(m[0])).filter((stop) => stop && stop.a > 0.5) : [];
        if (stops.length) return stops.reduce((sum, stop) => sum + lum(stop), 0) / stops.length;
        const color = parse(style.backgroundColor);
        return color && color.a > 0.5 ? lum(color) : null;
    };
    const step = 20, width = innerWidth, height = document.documentElement.scrollHeight, cols = Math.ceil(width / step), rows = Math.ceil(height / step);
    const grid = new Float64Array(cols * rows).fill(paint(document.documentElement) ?? paint(document.body) ?? 1);
    for (const el of document.body.querySelectorAll('*')) {
        const value = paint(el);
        if (value === null) continue;
        const rect = el.getBoundingClientRect(), top = rect.top + scrollY;
        for (let y = Math.max(0, Math.round(top / step)); y < Math.min(rows, Math.round((top + rect.height) / step)); y++) for (let x = Math.max(0, Math.round(rect.left / step)); x < Math.min(cols, Math.round(rect.right / step)); x++) grid[y * cols + x] = value;
    }
    return grid.reduce((sum, value) => sum + value, 0) / grid.length;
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
    for (const el of visible) {
        const source = el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('placeholder') || el.tagName;
        window.__focusAudit.baselines.set(el, { label: source.replace(/\s+/g, ' ').trim().slice(0, 48) || el.tagName, snap: snap(el) });
    }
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
function numberAudit(allowedList) {
    const allowed = new Set(allowedList), problems = [], hidden = ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'TITLE'];
    const norm = (token) => token.replace(/,/g, '').split('.').map((part) => part.replace(/^0+(?=\d)/, '')).join('.');
    const pattern = /\d{1,3}(?:,\d{3})+(?:\.\d+)*|\d+(?:\.\d+)*/g;
    const shown = (el) => { const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); if (r.width > 1 && r.height > 1) return true; const d = el.closest('details'); return Boolean(d && !d.open && !el.closest('summary') && d.getBoundingClientRect().height > 1); };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
        const raw = n.nodeValue || '', el = n.parentElement;
        if (!raw.trim() || !el || hidden.includes(el.tagName) || !shown(el)) continue;
        for (const token of raw.match(pattern) || []) if (!allowed.has(norm(token))) problems.push({ token, context: raw.replace(/\s+/g, ' ').trim().slice(0, 70) });
    }
    return problems;
}
function quoteAudit(contentText) {
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim().toLowerCase(), blob = clean(contentText), problems = [], parts = [];
    const hidden = ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'TITLE'];
    const shown = (el) => { const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); if (r.width > 1 && r.height > 1) return true; const d = el.closest('details'); return Boolean(d && !d.open && !el.closest('summary') && d.getBoundingClientRect().height > 1); };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
        const raw = n.nodeValue || '', holder = n.parentElement;
        if (raw.trim() && holder && !hidden.includes(holder.tagName) && shown(holder)) parts.push(raw);
    }
    const text = parts.join(' ').replace(/\s+/g, ' ').trim().toLowerCase();
    if (/[★☆⭐🌟✨]/.test(text)) problems.push('star glyph in the page');
    if (/\p{L}{0,12}\s*\d(?:[.,]\d)?\s*(?:\/\s*5|out of 5|de 5|stars?|estrellas?)\b/iu.test(text)) problems.push('numeric rating in the page');
    for (const el of document.querySelectorAll('blockquote, q, cite, figure, [class*="testimonial" i], [class*="review" i], [class*="rating" i], [class*="stars" i]')) {
        const own = shown(el) ? clean(el.innerText || '') : '';
        if (own && !blob.includes(own) && (['BLOCKQUOTE', 'Q', 'CITE'].includes(el.tagName) || /["“”«»]|\d/.test(own))) problems.push(`review block <${el.tagName.toLowerCase()}> is not in content.json: "${own.slice(0, 60)}"`);
    }
    const w2 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while ((n = w2.nextNode())) {
        const raw = n.nodeValue || '', el = n.parentElement;
        if (!raw.trim() || !el || !shown(el)) continue;
        for (const quoted of raw.match(/[“"«]([^”"»]{20,})[”"»]/g) || []) { const inner = clean(quoted.slice(1, -1)); if (!blob.includes(inner)) problems.push(`quoted text is not in content.json: "${inner.slice(0, 60)}"`); }
    }
    return problems;
}
function linkProblem(label, url) {
    const test = new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const links = Array.from(document.querySelectorAll('a[href]')).filter((a) => {
        const rect = a.getBoundingClientRect(), s = getComputedStyle(a);
        return rect.width > 0 && rect.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    });
    const matching = links.filter((a) => test.test((a.getAttribute('aria-label') || a.innerText || '').replace(/\s+/g, ' ').trim()));
    if (!matching.length) return `no link named "${label}"`;
    return matching.some((a) => a.getAttribute('href') === url) ? null : `the booking link does not point to ${url}`;
}
function pickLanguageInSelect(source, flags) {
    const test = new RegExp(source, flags);
    for (const select of document.querySelectorAll('select')) {
        const option = Array.from(select.options || []).find((item) => test.test((item.textContent || item.label || item.value || '').trim()));
        if (!option) continue;
        select.value = option.value;
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
    }
    return false;
}
function clickableLanguagePoint(code) {
    const el = Array.from(document.querySelectorAll(`[data-lang="${code}"], [hreflang="${code}"], [lang="${code}"]`)).find((item) => {
        const style = getComputedStyle(item), rect = item.getBoundingClientRect();
        const clickable = item.matches('a, button, [role="button"], [role="link"]') || typeof item.onclick === 'function' || item.hasAttribute('onclick');
        return clickable && style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 1 && rect.height > 1;
    });
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}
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
    const text = async () => normalize(await call(page, visibleText));
    const htmlLang = async () => String(await page.evaluate(() => document.documentElement.lang || '')).toLowerCase();
    const langIs = (value, code) => new RegExp(`^${code}(?:[-_]|$)`).test(value);
    const overflow = () => page.evaluate(() => ({ ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    async function waitForVisible(needle, timeout = 6000) {
        const wanted = plain(needle), deadline = Date.now() + timeout;
        for (;;) {
            if (plain(await text()).includes(wanted)) return true;
            if (Date.now() >= deadline) return false;
            await delay(70);
        }
    }
    async function go(path, options = {}) {
        await page.goto(base + path, { width: options.width || 1280, height: options.height || 900, darkMode: Boolean(options.dark), timeout: 15000 });
        await page.waitForFunction(() => document.body && (document.body.innerText || '').trim().length > 0, { timeout: 8000 }).catch(() => {});
    }
    async function reload() { await page.reload({ timeout: 15000 }); }
    async function clearStorage() {
        await page.evaluate(() => { try { localStorage.clear(); } catch { /* blocked */ } try { sessionStorage.clear(); } catch { /* blocked */ } }).catch(() => {});
    }
    async function goLang(lang, options = {}) {
        if (lang === 'es') { await go('?lang=es', options); await waitForVisible(content.es.tagline, 6000); return; }
        await go('', options);
        if (!plain(await text()).includes(plain(content.en.tagline))) { await clearStorage(); await go('', options); }
        await waitForVisible(content.en.tagline, 6000);
    }
    async function missingContent(lang) { const current = plain(await text()); return strings[lang].filter((item) => !current.includes(plain(item))); }
    async function clickLanguage(target) {
        const pattern = target === 'es' ? /español|espanol|spanish|castellano|^es$/i : /english|inglés|ingles|^en$/i;
        const nodes = (await page.axTree()).filter((node) => !node.ignored && ['button', 'link', 'tab', 'radio', 'menuitemradio', 'menuitem'].includes(node.role) && !node.disabled && node.backendDOMNodeId && pattern.test(node.name));
        if (nodes.length) { await page.clickBackendNode(nodes[0].backendDOMNodeId); return true; }
        if (await call(page, pickLanguageInSelect, pattern.source, pattern.flags)) return true;
        const point = await call(page, clickableLanguagePoint, target);
        if (point) { await page.mouseClick(point.x, point.y); return true; }
        return false;
    }
    let loadError = '';
    try {
        await go('');
        await clearStorage();
        await page.messages.splice(0); await page.failed.splice(0);
        await go('');
        if (!(await waitForVisible(content.en.tagline, 8000))) loadError = 'English content did not appear on load';
    } catch (error) { loadError = error.message; }
    report('loads', !loadError, loadError);
    if (loadError) {
        for (const name of AFTER_LOAD) report(name, false, 'page did not load');
    } else {
        const errors = page.consoleErrors(), failedReqs = page.failedRequests(), outside = page.outsideRequests();
        report('no console errors', errors.length === 0, errors.slice(0, 2).map((item) => item.text).join(' | '));
        report('no failed requests', failedReqs.length === 0, failedReqs.slice(0, 2).map((item) => `${item.url} ${item.status || item.error}`).join(' | '));
        report('no outside requests', outside.length === 0, outside.slice(0, 2).join(' | '));
        await run('the page is dark when the system asks for dark', async () => {
            await goLang('en', { dark: false });
            const light = await call(page, pageLuminance);
            await goLang('en', { dark: true });
            const dark = await call(page, pageLuminance);
            await page.setDarkMode(false);
            return dark < 0.25 && dark < light - 0.1 ? true : { ok: false, detail: `average luminance is ${light.toFixed(2)} in light and ${dark.toFixed(2)} in dark, expected dark below 0.25 and well below light` };
        });
        await run('text contrast is at least 4.5 to 1 in light and dark modes', async () => {
            const problems = [];
            for (const dark of [false, true]) {
                await goLang('en', { dark });
                const result = await contrastAudit(page);
                if (result.failures.length) { const f = result.failures[0]; problems.push(`${dark ? 'dark' : 'light'}: ${result.failures.length} low-contrast runs, e.g. "${f.text}" at ${f.ratio}:1 (needs ${f.threshold}:1, ${f.foreground} on ${f.background})`); }
            }
            await page.setDarkMode(false);
            return problems.length ? { ok: false, detail: problems.join('; ') } : true;
        });
        await run('buttons and links have accessible names', async () => {
            const problems = [];
            for (const lang of ['en', 'es']) {
                await goLang(lang);
                const label = lang === 'en' ? 'English' : 'Spanish';
                const nodes = (await page.axTree()).filter((node) => !node.ignored && ['button', 'link'].includes(node.role));
                const unnamed = nodes.filter((node) => !node.name);
                if (!nodes.length) problems.push(`no buttons or links in ${label}`);
                if (unnamed.length) problems.push(`${unnamed.length} of ${nodes.length} without a name in ${label}`);
            }
            return problems.length ? { ok: false, detail: problems.join(', ') } : true;
        });
        await run('focused element has a visible change', async () => {
            await goLang('en');
            const total = await call(page, focusSetup), results = [];
            for (let i = 0; i < Math.min(total + 3, 60); i++) {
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
        for (const width of [1280, 360]) {
            await run(`no sideways scroll at ${width}`, async () => {
                const problems = [], size = width === 360 ? { width: 360, height: 800 } : {};
                for (const lang of ['en', 'es']) {
                    await goLang(lang, size);
                    const v = await overflow();
                    if (!v.ok) problems.push(`${lang === 'en' ? 'English' : 'Spanish'} page is ${v.scrollWidth} px wide in a ${v.clientWidth} px viewport`);
                }
                return problems.length ? { ok: false, detail: problems.join('; ') } : true;
            });
        }
        await run('all English content from content.json appears with html lang en', async () => {
            await goLang('en');
            const missing = await missingContent('en'), problem = await call(page, linkProblem, content.en.booking.label, content.en.booking.url), lang = await htmlLang();
            if (!langIs(lang, 'en')) return { ok: false, detail: `<html lang> is "${lang}", expected en` };
            if (missing.length) return { ok: false, detail: `missing ${missing.length} English strings, e.g. "${missing[0].slice(0, 80)}"` };
            if (problem) return { ok: false, detail: problem };
            return true;
        });
        await run('no invented reviews, ratings or numbers', async () => {
            const problems = [];
            for (const lang of ['en', 'es']) {
                await goLang(lang);
                const label = lang === 'en' ? 'English' : 'Spanish';
                for (const item of await call(page, numberAudit, [...allowedNumbers])) problems.push(`${label} number "${item.token}" in "${item.context}"`);
                for (const item of await call(page, quoteAudit, contentBlob)) problems.push(`${label}: ${item}`);
            }
            return problems.length ? { ok: false, detail: problems.slice(0, 3).join('; ') } : true;
        });
        await run('?lang=es shows Spanish content with html lang es', async () => {
            await go('?lang=es');
            const ok = await waitForVisible(content.es.tagline, 6000), lang = await htmlLang(), current = await text();
            const missing = await missingContent('es'), problem = await call(page, linkProblem, content.es.booking.label, content.es.booking.url);
            const englishLeft = englishOnly.filter((item) => current.includes(item));
            if (!ok) return { ok: false, detail: 'the Spanish tagline did not appear' };
            if (!langIs(lang, 'es')) return { ok: false, detail: `<html lang> is "${lang}", expected es` };
            if (missing.length) return { ok: false, detail: `missing ${missing.length} Spanish strings, e.g. "${missing[0].slice(0, 80)}"` };
            if (problem) return { ok: false, detail: problem };
            if (englishLeft.length) return { ok: false, detail: `English text is visible in Spanish: "${englishLeft[0].slice(0, 70)}"` };
            return true;
        });
        await run('language switch, remembered choice and ?lang=es override work', async () => {
            await go(''); await clearStorage(); await reload(); await waitForVisible(content.en.tagline, 6000);
            if (!(await clickLanguage('es'))) return { ok: false, detail: 'no language switch labeled Español, Spanish or ES was found' };
            if (!(await waitForVisible(content.es.tagline, 4000))) return { ok: false, detail: 'Spanish content did not appear after using the switch' };
            if (!langIs(await htmlLang(), 'es')) return { ok: false, detail: `<html lang> is "${await htmlLang()}" after switching to Spanish` };
            const afterSwitch = await text(), leftover = englishOnly.filter((item) => afterSwitch.includes(item));
            if (leftover.length) return { ok: false, detail: `English text is still visible after switching to Spanish: "${leftover[0].slice(0, 70)}"` };
            await reload(); if (!(await waitForVisible(content.es.tagline, 4000))) return { ok: false, detail: 'reloading lost the Spanish choice' };
            if (!langIs(await htmlLang(), 'es')) return { ok: false, detail: `<html lang> is "${await htmlLang()}" after reloading in Spanish` };
            await go(''); if (!(await waitForVisible(content.es.tagline, 4000))) return { ok: false, detail: 'opening the plain address forgot the Spanish choice' };
            if (!(await clickLanguage('en'))) return { ok: false, detail: 'no language switch labeled English, Inglés or EN was found' };
            if (!(await waitForVisible(content.en.tagline, 4000))) return { ok: false, detail: 'switching back to English failed' };
            if (!langIs(await htmlLang(), 'en')) return { ok: false, detail: `<html lang> is "${await htmlLang()}" after switching to English` };
            await reload(); if (!(await waitForVisible(content.en.tagline, 4000))) return { ok: false, detail: 'reloading lost the English choice' };
            await go('?lang=es'); if (!(await waitForVisible(content.es.tagline, 5000))) return { ok: false, detail: '?lang=es did not show Spanish while English was remembered' };
            if (!langIs(await htmlLang(), 'es')) return { ok: false, detail: `<html lang> is "${await htmlLang()}" at ?lang=es` };
            const current = await text(), englishLeft = englishOnly.filter((item) => current.includes(item));
            if (englishLeft.length) return { ok: false, detail: `?lang=es still shows English text: "${englishLeft[0].slice(0, 70)}"` };
            await reload(); if (!(await waitForVisible(content.es.tagline, 4000))) return { ok: false, detail: 'reloading ?lang=es lost Spanish' };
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
