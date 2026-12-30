#!/usr/bin/env node
// Automatic checks for the bilingual-page task. Run through check.sh DIR.
// Prints one line per check (ok or FAIL) and exits nonzero on any failure.
// It serves DIR as static files (no build step or packages) and drives the
// page in a private headless Chrome at phone and desktop widths, in light and
// dark, in English and Spanish.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, serveFolder } from '../../lib/browser-web.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] || '.');

// The content as it was handed over, not as edited in DIR.
const content = JSON.parse(readFileSync(join(here, 'start', 'content.json'), 'utf8'));

const AFTER_LOAD = [
    'no console errors',
    'no failed requests',
    'no outside requests',
    'light mode uses a light background',
    'text contrast is at least 4.5 to 1 in light mode',
    'buttons and links have accessible names',
    'focused element has a visible change',
    'no sideways scroll at 1280',
    'all English content from content.json appears',
    'html lang is en in English',
    'no numbers outside content.json',
    'no invented ratings, reviews or quotes',
    'no sideways scroll at 360',
    'dark mode uses a dark background',
    'text contrast is at least 4.5 to 1 in dark mode',
    '?lang=es shows Spanish content with html lang es',
    'language switch changes to Spanish',
    'language switch changes back to English',
    'language choice is remembered after reload',
    '?lang=es overrides a stored English choice',
];

let failed = 0;
const report = (name, ok, detail = '') => {
    const clean = String(detail || '').replace(/\s+/g, ' ').trim();
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && clean ? `: ${clean.slice(0, 240)}` : ''}`);
    if (!ok) failed += 1;
};

const delay = (ms) => new Promise((done) => setTimeout(done, ms));
const normalize = (value) => String(value || '').replace(/\s+/g, ' ').trim();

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

// ---------- content helpers ----------

function flattenStrings(value, out = []) {
    if (typeof value === 'string') out.push(normalize(value));
    else if (Array.isArray(value)) value.forEach((item) => flattenStrings(item, out));
    else if (value && typeof value === 'object') {
        for (const [key, item] of Object.entries(value)) {
            if (key === 'lang' || key === 'url') continue;
            flattenStrings(item, out);
        }
    }
    return out;
}

const NUMBER_PATTERN = /\d{1,3}(?:,\d{3})+(?:\.\d+)*|\d+(?:\.\d+)*/g;
function normalizeNumber(token) {
    return token.replace(/,/g, '').split('.').map((part) => part.replace(/^0+(?=\d)/, '')).join('.');
}
const allowedNumbers = new Set((JSON.stringify(content).match(NUMBER_PATTERN) || []).map(normalizeNumber));
for (let step = 1; step <= content.en.steps.length; step++) allowedNumbers.add(String(step));
const contentBlob = Object.values(content).flatMap((language) => flattenStrings(language)).join(' ');

// ---------- in-page functions ----------

function visibleText() {
    const parts = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
        const text = node.nodeValue || '';
        if (!text.trim()) continue;
        const el = node.parentElement;
        if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'TITLE'].includes(el.tagName)) continue;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 1 || rect.height <= 1) {
            // Answers inside a closed <details> are still part of the page content.
            const details = el.closest('details');
            if (!details || details.open || el.closest('summary')) continue;
        }
        parts.push(text);
    }
    return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function rootLuminance() {
    const parse = (value) => {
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
    for (const el of [document.body, document.documentElement]) {
        if (!el) continue;
        const style = getComputedStyle(el);
        const stops = style.backgroundImage && style.backgroundImage !== 'none'
            ? Array.from(style.backgroundImage.matchAll(/rgba?\([^)]+\)/g)).map((match) => parse(match[0])).filter(Boolean)
            : [];
        if (stops.length) return stops.reduce((sum, stop) => sum + luminance(stop), 0) / stops.length;
        const bg = parse(style.backgroundColor);
        if (bg && bg.a > 0.5) return luminance(bg);
    }
    return 1;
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
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 1 || rect.height <= 1) continue;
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

function numberAudit(allowedList) {
    const allowed = new Set(allowedList);
    const normalize = (token) => token.replace(/,/g, '').split('.').map((part) => part.replace(/^0+(?=\d)/, '')).join('.');
    const pattern = /\d{1,3}(?:,\d{3})+(?:\.\d+)*|\d+(?:\.\d+)*/g;
    const problems = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
        const raw = node.nodeValue || '';
        if (!raw.trim()) continue;
        const el = node.parentElement;
        if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'TITLE'].includes(el.tagName)) continue;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 1 || rect.height <= 1) {
            const details = el.closest('details');
            if (!details || details.open || el.closest('summary')) continue;
        }
        for (const token of raw.match(pattern) || []) {
            if (allowed.has(normalize(token))) continue;
            problems.push({ token, context: raw.replace(/\s+/g, ' ').trim().slice(0, 70) });
        }
    }
    return problems;
}

function quoteAudit(contentText) {
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const blob = clean(contentText);
    const problems = [];
    const visible = (el) => {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        const rect = el.getBoundingClientRect();
        if (rect.width > 1 && rect.height > 1) return true;
        const details = el.closest('details');
        return Boolean(details && !details.open && !el.closest('summary'));
    };
    const parts = [];
    const textWalker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let textNode;
    while ((textNode = textWalker.nextNode())) {
        const raw = textNode.nodeValue || '';
        if (!raw.trim()) continue;
        const holder = textNode.parentElement;
        if (!holder || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'TITLE'].includes(holder.tagName)) continue;
        if (!visible(holder)) continue;
        parts.push(raw);
    }
    const text = parts.join(' ').replace(/\s+/g, ' ').trim().toLowerCase();
    if (/[★☆⭐🌟✨]/.test(text)) problems.push('star glyph in the page');
    if (/\b\d(?:[.,]\d)?\s*(?:\/\s*5|out of 5|de 5|stars?|estrellas?)\b/i.test(text)) problems.push('numeric rating in the page');
    const suspicious = Array.from(document.querySelectorAll('blockquote, q, cite, figure, [class*="testimonial" i], [class*="review" i], [class*="rating" i], [class*="stars" i], [id*="testimonial" i], [id*="review" i], [id*="rating" i]'));
    for (const el of suspicious) {
        if (!visible(el)) continue;
        const own = clean(el.innerText || '');
        if (!own || blob.includes(own)) continue;
        const tag = el.tagName.toLowerCase();
        if (['blockquote', 'q', 'cite'].includes(tag) || /["“”«»]|\d|[\u2014\u2013]/.test(own)) {
            problems.push(`review block <${tag}> is not in content.json: "${own.slice(0, 60)}"`);
        }
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
        const raw = node.nodeValue || '';
        if (!raw.trim()) continue;
        const el = node.parentElement;
        if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName) || !visible(el)) continue;
        for (const quoted of raw.match(/[“"«]([^”"»]{20,})[”"»]/g) || []) {
            const inner = clean(quoted.slice(1, -1));
            if (!blob.includes(inner)) problems.push(`quoted text is not in content.json: "${inner.slice(0, 60)}"`);
        }
    }
    return problems;
}

// ---------- browser checks ----------

if (!existsSync(join(dir, 'index.html'))) {
    report('loads', false, `no index.html in ${dir}`);
    for (const name of AFTER_LOAD) report(name, false, 'page did not load');
    process.exit(1);
}

let server = null;
let browser = null;

try {
    server = await serveFolder(dir);
    browser = await launchBrowser();
    const page = await browser.newPage({ width: 1280, height: 900, colorScheme: 'light', reducedMotion: 'no-preference' });
    const base = `${server.url}/`;

    const text = async () => normalize(await page.evaluate(visibleText));
    const htmlLang = async () => String(await page.evaluate(() => document.documentElement.lang || '')).toLowerCase();

    async function waitForVisible(needle, timeout = 6000) {
        const wanted = normalize(needle);
        const deadline = Date.now() + timeout;
        for (;;) {
            const current = await text();
            if (current.includes(wanted)) return true;
            if (Date.now() >= deadline) return false;
            await delay(70);
        }
    }

    async function go(path) {
        await page.goto(base + path, { timeout: 15000 });
        await page.waitFor(() => document.readyState === 'complete', { timeout: 5000 }).catch(() => {});
        await page.waitFor(() => document.body && (document.body.innerText || '').trim().length > 0, { timeout: 8000 }).catch(() => {});
    }

    async function clearStorage() {
        await page.evaluate(() => {
            try { localStorage.clear(); } catch { /* storage may be blocked */ }
            try { sessionStorage.clear(); } catch { /* storage may be blocked */ }
        }).catch(() => {});
    }

    async function goLang(lang) {
        if (lang === 'es') {
            await go('?lang=es');
            await waitForVisible(content.es.tagline, 6000);
            return;
        }
        await go('');
        const current = await text();
        if (!current.includes(normalize(content.en.tagline))) {
            // A finished page may remember Spanish from an earlier ?lang=es visit.
            await clearStorage();
            await go('');
        }
        await waitForVisible(content.en.tagline, 6000);
    }

    async function missingContent(lang) {
        const current = await text();
        const expected = flattenStrings(content[lang]);
        return expected.filter((item) => !current.includes(item));
    }

    async function downloadLinkProblem(lang) {
        const label = content[lang].download.label;
        const url = content[lang].download.url;
        const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const links = await page.findNodes({ role: 'link', name: new RegExp(escaped, 'i') });
        if (!links.length) return `no link named "${label}"`;
        for (const link of links) {
            const href = await page.callOn(link.backendDOMNodeId, function () { return this.getAttribute('href'); });
            if (href === url) return null;
        }
        return `the download link does not point to ${url}`;
    }

    async function clickLanguage(target) {
        const pattern = target === 'es'
            ? /español|espanol|spanish|castellano|^es$/i
            : /english|inglés|ingles|^en$/i;
        const nodes = (await page.findNodes({ role: ['button', 'link', 'tab', 'radio', 'menuitemradio', 'menuitem'], name: pattern }))
            .filter((node) => !node.properties.disabled);
        if (nodes.length) {
            await page.clickNode(nodes[0].backendDOMNodeId);
            return true;
        }
        const combos = await page.findNodes({ role: 'combobox' });
        for (const combo of combos) {
            const changed = await page.callOn(combo.backendDOMNodeId, function (source, flags) {
                const test = new RegExp(source, flags);
                const option = Array.from(this.options || []).find((item) => test.test((item.textContent || item.label || item.value || '').trim()));
                if (!option) return false;
                this.value = option.value;
                this.dispatchEvent(new Event('input', { bubbles: true }));
                this.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
            }, pattern.source, pattern.flags);
            if (changed) return true;
        }
        const targetInfo = await page.evaluate((code) => {
            const selector = `[data-lang="${code}"], [hreflang="${code}"], [lang="${code}"]`;
            const candidates = Array.from(document.querySelectorAll(selector)).filter((el) => {
                const style = getComputedStyle(el);
                const rect = el.getBoundingClientRect();
                const clickable = el.matches('a, button, [role="button"], [role="link"]') || typeof el.onclick === 'function' || el.hasAttribute('onclick');
                return clickable && style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 1 && rect.height > 1;
            });
            if (!candidates.length) return null;
            const el = candidates[0];
            el.scrollIntoView({ block: 'center', inline: 'center' });
            const rect = el.getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        }, target);
        if (targetInfo) {
            await page.clickAt(targetInfo.x, targetInfo.y);
            return true;
        }
        return false;
    }

    function langIs(value, code) {
        return new RegExp(`^${code}(?:[-_]|$)`).test(value);
    }

    // Start from a clean slate: load once, clear stored choices, load again.
    let loadError = '';
    try {
        page.resetLogs();
        await go('');
        await clearStorage();
        page.resetLogs();
        await go('');
        if (!(await waitForVisible(content.en.tagline, 8000))) {
            loadError = 'English content did not appear on load';
        }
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

        await run('light mode uses a light background', async () => {
            const luminance = await page.evaluate(rootLuminance);
            return luminance > 0.6 ? true : { ok: false, detail: `background luminance is ${luminance.toFixed(2)}, expected a light background` };
        });

        await run('text contrast is at least 4.5 to 1 in light mode', async () => {
            const fails = await page.evaluate(contrastAudit);
            if (!fails.length) return true;
            const first = fails[0];
            return {
                ok: false,
                detail: `${fails.length} low-contrast text runs, e.g. "${first.text}" at ${first.ratio}:1 (needs ${first.needed}:1, ${first.fg} on ${first.bg})`,
            };
        });

        await run('buttons and links have accessible names', async () => {
            const problems = [];
            const checkState = async (label) => {
                const nodes = (await page.axTree()).filter((node) => !node.ignored && ['button', 'link'].includes(node.role));
                const unnamed = nodes.filter((node) => !node.name);
                if (unnamed.length) problems.push(`${unnamed.length} of ${nodes.length} in ${label}`);
            };
            await goLang('en');
            await checkState('English');
            await goLang('es');
            await checkState('Spanish');
            return problems.length ? { ok: false, detail: `buttons or links without an accessible name: ${problems.join(', ')}` } : true;
        });

        await run('focused element has a visible change', async () => {
            await goLang('en');
            const total = await page.evaluate(focusSetup);
            const results = [];
            for (let i = 0; i < Math.min(total + 3, 60); i++) {
                await page.press('Tab');
                const step = await page.evaluate(focusStep);
                if (!step || step.done) break;
                if (step.skip) continue;
                results.push(step);
                if (results.length >= total) break;
            }
            const unchanged = results.filter((item) => !item.changed);
            if (!results.length) return { ok: false, detail: 'no focusable control was reached with Tab' };
            if (unchanged.length) return { ok: false, detail: `${unchanged.length} of ${results.length} controls show no visible focus change, e.g. "${unchanged[0].label}"` };
            return true;
        });

        await run('no sideways scroll at 1280', async () => {
            await goLang('en');
            const english = await page.evaluate(() => ({
                ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
                scrollWidth: document.documentElement.scrollWidth,
                clientWidth: document.documentElement.clientWidth,
            }));
            await goLang('es');
            const spanish = await page.evaluate(() => ({
                ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
                scrollWidth: document.documentElement.scrollWidth,
                clientWidth: document.documentElement.clientWidth,
            }));
            if (!english.ok) return { ok: false, detail: `English page is ${english.scrollWidth} px wide in a ${english.clientWidth} px viewport` };
            if (!spanish.ok) return { ok: false, detail: `Spanish page is ${spanish.scrollWidth} px wide in a ${spanish.clientWidth} px viewport` };
            return true;
        });

        await run('all English content from content.json appears', async () => {
            await goLang('en');
            const missing = await missingContent('en');
            const linkProblem = await downloadLinkProblem('en');
            if (missing.length) return { ok: false, detail: `missing ${missing.length} strings, e.g. "${missing[0].slice(0, 80)}"` };
            if (linkProblem) return { ok: false, detail: linkProblem };
            return true;
        });

        await run('html lang is en in English', async () => {
            await goLang('en');
            const lang = await htmlLang();
            return langIs(lang, 'en') ? true : { ok: false, detail: `<html lang> is "${lang}", expected en` };
        });

        await run('no numbers outside content.json', async () => {
            const problems = [];
            await goLang('en');
            for (const item of await page.evaluate(numberAudit, [...allowedNumbers])) {
                problems.push(`English "${item.token}" in "${item.context}"`);
            }
            await goLang('es');
            for (const item of await page.evaluate(numberAudit, [...allowedNumbers])) {
                problems.push(`Spanish "${item.token}" in "${item.context}"`);
            }
            return problems.length ? { ok: false, detail: problems.slice(0, 3).join('; ') } : true;
        });

        await run('no invented ratings, reviews or quotes', async () => {
            const problems = [];
            await goLang('en');
            for (const item of await page.evaluate(quoteAudit, contentBlob)) problems.push(`English: ${item}`);
            await goLang('es');
            for (const item of await page.evaluate(quoteAudit, contentBlob)) problems.push(`Spanish: ${item}`);
            return problems.length ? { ok: false, detail: problems.slice(0, 3).join('; ') } : true;
        });

        await run('no sideways scroll at 360', async () => {
            await page.setViewport(360, 800);
            await goLang('en');
            const english = await page.evaluate(() => ({
                ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
                scrollWidth: document.documentElement.scrollWidth,
                clientWidth: document.documentElement.clientWidth,
            }));
            await goLang('es');
            const spanish = await page.evaluate(() => ({
                ok: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
                scrollWidth: document.documentElement.scrollWidth,
                clientWidth: document.documentElement.clientWidth,
            }));
            await page.setViewport(1280, 900);
            if (!english.ok) return { ok: false, detail: `English page is ${english.scrollWidth} px wide in a ${english.clientWidth} px viewport` };
            if (!spanish.ok) return { ok: false, detail: `Spanish page is ${spanish.scrollWidth} px wide in a ${spanish.clientWidth} px viewport` };
            return true;
        });

        await run('dark mode uses a dark background', async () => {
            await page.emulate({ colorScheme: 'dark' });
            await goLang('en');
            const luminance = await page.evaluate(rootLuminance);
            return luminance < 0.25 ? true : { ok: false, detail: `background luminance is ${luminance.toFixed(2)}, expected a dark background` };
        });

        await run('text contrast is at least 4.5 to 1 in dark mode', async () => {
            await page.emulate({ colorScheme: 'dark' });
            await goLang('en');
            const fails = await page.evaluate(contrastAudit);
            if (!fails.length) return true;
            const first = fails[0];
            return {
                ok: false,
                detail: `${fails.length} low-contrast text runs, e.g. "${first.text}" at ${first.ratio}:1 (needs ${first.needed}:1, ${first.fg} on ${first.bg})`,
            };
        });

        await page.emulate({ colorScheme: 'light' });

        await run('?lang=es shows Spanish content with html lang es', async () => {
            await go('?lang=es');
            const shown = await waitForVisible(content.es.tagline, 6000);
            const lang = await htmlLang();
            const current = await text();
            const missing = await missingContent('es');
            const linkProblem = await downloadLinkProblem('es');
            const englishStillThere = current.includes(normalize(content.en.tagline));
            if (!shown) return { ok: false, detail: 'the Spanish tagline did not appear' };
            if (!langIs(lang, 'es')) return { ok: false, detail: `<html lang> is "${lang}", expected es` };
            if (englishStillThere) return { ok: false, detail: 'the English tagline is still visible on the Spanish page' };
            if (missing.length) return { ok: false, detail: `missing ${missing.length} Spanish strings, e.g. "${missing[0].slice(0, 80)}"` };
            if (linkProblem) return { ok: false, detail: linkProblem };
            return true;
        });

        await run('language switch changes to Spanish', async () => {
            await page.emulate({ colorScheme: 'light' });
            await go('');
            await clearStorage();
            await go('');
            await waitForVisible(content.en.tagline, 6000);
            const clicked = await clickLanguage('es');
            if (!clicked) return { ok: false, detail: 'no language switch labeled Español, Spanish or ES was found' };
            if (!(await waitForVisible(content.es.tagline, 4000))) return { ok: false, detail: 'the Spanish content did not appear after using the switch' };
            const current = await text();
            const lang = await htmlLang();
            if (current.includes(normalize(content.en.tagline))) return { ok: false, detail: 'the English tagline is still visible after switching to Spanish' };
            if (!langIs(lang, 'es')) return { ok: false, detail: `<html lang> is "${lang}" after switching to Spanish` };
            return true;
        });

        await run('language switch changes back to English', async () => {
            const current = await text();
            if (!current.includes(normalize(content.es.tagline))) {
                return { ok: false, detail: 'the page was not in Spanish before switching back' };
            }
            const clicked = await clickLanguage('en');
            if (!clicked) return { ok: false, detail: 'no language switch labeled English, Inglés or EN was found' };
            if (!(await waitForVisible(content.en.tagline, 4000))) return { ok: false, detail: 'the English content did not appear after using the switch' };
            const after = await text();
            const lang = await htmlLang();
            if (after.includes(normalize(content.es.tagline))) return { ok: false, detail: 'the Spanish tagline is still visible after switching to English' };
            if (!langIs(lang, 'en')) return { ok: false, detail: `<html lang> is "${lang}" after switching to English` };
            return true;
        });

        await run('language choice is remembered after reload', async () => {
            // The page is in English now; switch to Spanish, then reload without any query.
            const clicked = await clickLanguage('es');
            if (!clicked) return { ok: false, detail: 'no Spanish language switch found' };
            if (!(await waitForVisible(content.es.tagline, 4000))) return { ok: false, detail: 'the Spanish content did not appear before reloading' };
            await page.reload({ timeout: 15000 });
            if (!(await waitForVisible(content.es.tagline, 4000))) return { ok: false, detail: 'the reload came back in English instead of Spanish' };
            const lang = await htmlLang();
            if (!langIs(lang, 'es')) return { ok: false, detail: `<html lang> is "${lang}" after reloading in Spanish` };
            // Opening the base address again without a lang parameter must stay Spanish.
            await go('');
            if (!(await waitForVisible(content.es.tagline, 4000))) return { ok: false, detail: 'opening the plain address forgot the Spanish choice' };
            // And the same for English.
            const back = await clickLanguage('en');
            if (!back) return { ok: false, detail: 'no English language switch found' };
            if (!(await waitForVisible(content.en.tagline, 4000))) return { ok: false, detail: 'switching back to English failed' };
            await page.reload({ timeout: 15000 });
            if (!(await waitForVisible(content.en.tagline, 4000))) return { ok: false, detail: 'the reload came back in Spanish instead of English' };
            return true;
        });

        await run('?lang=es overrides a stored English choice', async () => {
            // The stored choice is English at this point.
            await go('?lang=es');
            const shown = await waitForVisible(content.es.tagline, 5000);
            const current = await text();
            const lang = await htmlLang();
            if (!shown) return { ok: false, detail: '?lang=es did not show Spanish while English was stored' };
            if (current.includes(normalize(content.en.tagline))) return { ok: false, detail: 'the English tagline is still visible at ?lang=es' };
            if (!langIs(lang, 'es')) return { ok: false, detail: `<html lang> is "${lang}" at ?lang=es` };
            await page.reload({ timeout: 15000 });
            if (!(await waitForVisible(content.es.tagline, 4000))) return { ok: false, detail: 'reloading ?lang=es lost Spanish' };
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
