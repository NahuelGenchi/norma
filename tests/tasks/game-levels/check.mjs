#!/usr/bin/env node
// Automatic checks for a finished copy of the Lantern Moth level choice task.
//   node check.mjs DIR
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { startStaticServer, launchBrowser, contrastAudit } from '../../lib/browser.mjs';
const target = process.argv[2];
if (!target) { console.error('usage: check.sh DIR'); process.exit(2); }
const appRoot = resolve(target);
if (!existsSync(appRoot) || !statSync(appRoot).isDirectory()) { console.error(`check: not a folder: ${target}`); process.exit(2); }
const LEVELS = [
  { n: 1, en: 'Dew Gate', es: 'Puerta del Rocío', status: 'finished', stars: 2, best: 18.4 },
  { n: 2, en: 'Fern Path', es: 'Sendero de Helechos', status: 'finished', stars: 3, best: 14.9 },
  { n: 3, en: 'Moss Bridge', es: 'Puente de Musgo', status: 'finished', stars: 1, best: 24.2 },
  { n: 4, en: 'Glow Hollow', es: 'Hondonada de Luz', status: 'finished', stars: 2, best: 20.7 },
  { n: 5, en: 'Night Bloom', es: 'Flor Nocturna', status: 'open', stars: 0, best: null },
  { n: 6, en: 'Moonlit Web', es: 'Telaraña Lunar', status: 'locked', stars: 0, best: null },
  { n: 7, en: 'Wind Chime', es: 'Campanilla de Viento', status: 'locked', stars: 0, best: null },
  { n: 8, en: 'Dawn Lamp', es: 'Farol del Alba', status: 'locked', stars: 0, best: null },
];
const OPEN = [1, 2, 3, 4, 5], LOCKED = [6, 7, 8];
const ROLES = new Set(['button', 'link', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'radio', 'tab', 'option']);
const TITLE_LEVELS = { en: /(?:^|\b)(levels?|choose|select)(?:\b|$)/i, es: /(?:^|\b)(niveles?|elegir|seleccionar|escoger)(?:\b|$)/i };
const BACK = { en: /(?:^|\b)(back|return|title|main menu|exit)(?:\b|$)/i, es: /(?:^|\b)(volver|atrás|atras|título|titulo|inicio|menú|menu|salir)(?:\b|$)/i };
const PLAY = { en: /^(play|start|continue|resume|new game|empezar|iniciar|jugar)(?![\p{L}\p{N}])/iu, es: /^(jugar|empezar|iniciar|continuar|seguir)(?![\p{L}\p{N}])/iu };
const LOCK_MARK = /(locked|bloquead[oa]?|cerrad[oa]|no disponible|🔒|🔐)/iu;
const UNLOCK = { en: /(unlock|finish|complete|clear|beat|after|requires?|reach)/i, es: /(desbloq|termin|complet|super|abre|abrir|tras|después|despues|requiere|llegar|aprobar)/i };
// Whole English words that must not stay on the Spanish page. "total" is Spanish too.
const ENGLISH_WORDS = ['level', 'levels', 'locked', 'lock', 'unlocked', 'open', 'stars', 'star', 'best', 'time', 'back', 'title', 'play', 'choose', 'select', 'finish', 'complete', 'again', 'the', 'and', 'or', 'of', 'to', 'with', 'your', 'this', 'from', 'start', 'game', 'menu'];
const ENGLISH_PATTERN = new RegExp(`(?<![\\p{L}\\p{N}])(?:${ENGLISH_WORDS.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
const samples = [];
let server = null, browser = null;
const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const bare = (name) => clean(name).replace(/^[^\p{L}\p{N}]+/u, '');
const print = (name, ok, detail = '') => console.log(ok ? `ok ${name}` : `FAIL ${name}: ${clean(detail) || 'failed'}`);
const call = (page, fn, arg) => page.evaluate(`(${fn.toString()})(${JSON.stringify(arg)})`);
const stateOf = (page) => page.evaluate(() => window.lanternMoth && typeof window.lanternMoth.getState === 'function' ? window.lanternMoth.getState() : null);
const urlFor = ({ lang = 'en', screen = false } = {}) => `${server.url}/?${[screen && 'screen=levels', lang === 'es' && 'lang=es'].filter(Boolean).join('&')}`;
const finish = (problems) => problems.length ? { ok: false, detail: problems.slice(0, 4).join('; ') } : { ok: true };
async function withPage(options, fn) {
  const page = await browser.newPage();
  try { if (options.gamepad) await page.addInitScript(gamepadMock); await page.goto(options.url || urlFor(options), { width: options.width || 1280, height: options.height || 720 }); return await fn(page); }
  finally { samples.push({ errors: page.consoleErrors(), failed: page.failedRequests(), outside: page.outsideRequests() }); await page.close().catch(() => {}); }
}
// Standard-mapping gamepad: D-pad buttons 12 to 15, A is 0, B is 1.
function gamepadMock() {
  const pad = { id: 'Mock Controller (STANDARD GAMEPAD Vendor: 0000 Product: 0000)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  const btn = (on) => ({ pressed: on, touched: on, value: on ? 1 : 0 }), stamp = () => { pad.timestamp = performance.now(); };
  window.__mockGamepad = { pad, press(i) { pad.buttons[i] = btn(true); stamp(); }, release(i) { pad.buttons[i] = btn(false); stamp(); }, axis(i, v) { pad.axes[i] = v; stamp(); } };
  try { Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] }); } catch { navigator.getGamepads = () => [pad]; }
  const announce = () => { try { window.dispatchEvent(new GamepadEvent('gamepadconnected', { gamepad: pad })); } catch { const e = new Event('gamepadconnected'); e.gamepad = pad; window.dispatchEvent(e); } };
  window.addEventListener('DOMContentLoaded', () => window.setTimeout(announce, 0)); window.addEventListener('load', announce);
}
const textAndAx = async (page) => { const nodes = await page.axTree(), text = await page.evaluate(() => document.body.innerText || ''); return clean(text + ' ' + nodes.filter((n) => !n.ignored && n.name).map((n) => n.name).join(' ')); };
const waitScene = async (page, scene, timeout = 1500) => { try { await page.waitForFunction(`(() => { const s = window.lanternMoth && window.lanternMoth.getState && window.lanternMoth.getState(); return Boolean(s && s.scene === ${JSON.stringify(scene)}); })()`, { timeout }); } catch { /* caller reports */ } return stateOf(page); };
const findControl = (nodes, pattern, lang) => nodes.find((n) => !n.ignored && n.backendDOMNodeId && ROLES.has(n.role) && pattern[lang].test(bare(n.name))) || null;
// A "Play level 5" button is not the way to the level choice, so it is only used when nothing else fits.
const findLevelsControl = (nodes, lang) => findControl(nodes.filter((n) => !PLAY[lang].test(bare(n.name)) || /(?:levels|niveles)/i.test(n.name)), TITLE_LEVELS, lang) || findControl(nodes, TITLE_LEVELS, lang);
const openFromTitle = async (page, lang = 'en') => {
  const control = findLevelsControl(await page.axTree(), lang);
  if (!control) throw new Error(`title screen has no control to open the level choice (${lang})`);
  await page.clickBackendNode(control.backendDOMNodeId); return waitScene(page, 'levels');
};
async function ensureLevels(page, lang = 'en') {
  await page.goto(urlFor({ lang, screen: true })); await page.wait(80);
  let state = await stateOf(page);
  if (state && state.scene === 'levels') return;
  const control = findLevelsControl(await page.axTree(), lang);
  if (control) { await page.clickBackendNode(control.backendDOMNodeId); state = await waitScene(page, 'levels', 1200); }
  if (state && state.scene === 'levels') return;
  await page.evaluate(() => window.lanternMoth && window.lanternMoth.openLevels && window.lanternMoth.openLevels()); await waitScene(page, 'levels', 1200);
}
// Visible elements naming one level and no other, with own and descendant labels.
const levelTexts = (page, lang) => call(page, (names) => {
  const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim(), out = {};
  names.forEach((name, i) => {
    const lower = name.toLowerCase(), others = names.filter((_, j) => j !== i).map((s) => s.toLowerCase()), found = [];
    for (const el of document.querySelectorAll('body *')) {
      if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName) || !el.getClientRects().length) continue;
      const labels = [el, ...el.querySelectorAll('[aria-label],[title],[alt]')].map((e) => [e.getAttribute('aria-label'), e.getAttribute('title'), e.getAttribute('alt')].filter(Boolean).join(' ')).filter(Boolean).join(' ');
      const text = flat(el.innerText + ' ' + (el.getAttribute('aria-label') || '') + ' ' + labels), combined = text.toLowerCase();
      if (!combined.includes(lower) || others.some((o) => combined.includes(o))) continue;
      found.push(text.slice(0, 900)); if (found.length >= 12) break;
    }
    out[i + 1] = found;
  });
  return out;
}, LEVELS.map((level) => level[lang]));
const hasNumber = (text, n) => new RegExp(`(?<![\\d])0?${n}(?![\\d])`).test(text);
const hasBest = (text, time) => { const [whole, part] = String(time).split('.'); return new RegExp(`(?<![\\d])${whole}[.,]${part}0*(?![\\d])`).test(text); };
function ratingOk(text, n) {
  const s = clean(text), filled = (s.match(/[★⭐✦✶✷✸✹]/gu) || []).length, empty = (s.match(/[☆✩✧✪✫✬✭✮✯✰]/gu) || []).length;
  return (filled === n && empty === 3 - n) || new RegExp(`(?<![\\d])${n}\\s*(?:/|of|de|out of|de un total de)\\s*3(?!\\d)`, 'i').test(s) || new RegExp(`(?<![\\d])${n}\\s*(?:stars?|estrellas?)(?![\\p{L}])`, 'iu').test(s);
}
function totalStarsOk(text, lang) {
  const s = clean(text);
  if (/(?<![\d])8\s*(?:\/|of|de|out of|de un total de)\s*24(?!\d)/i.test(s)) return true;
  for (const m of s.matchAll(lang === 'es' ? /estrella/giu : /star/giu)) { const win = s.slice(Math.max(0, m.index - 40), m.index + 75); if (/(?<![\d])8(?!\d)/.test(win) && /(?<![\d])24(?!\d)/.test(win)) return true; }
  return false;
}
const unlockOk = (text, lang, prev) => UNLOCK[lang].test(text) && (new RegExp(`(?<![\\d])0?${prev}(?![\\d])`).test(text) || /(previous|preceding|before|anterior|previa|previo|antes)/i.test(text));
const openIn = (focused, lang) => {
  const name = clean(focused && focused.name).toLowerCase(), named = LEVELS.find((item) => name.includes(item[lang].toLowerCase()));
  const level = named || LEVELS.find((item) => new RegExp(`(?:level|nivel) 0?${item.n}(?!\\d)`).test(name));
  return level && OPEN.includes(level.n) ? level.n : null;
};
const isBack = (focused, lang) => Boolean(focused && BACK[lang].test(bare(focused.name)));
async function clickLevelText(page, lang, n) {
  const pos = await call(page, ({ names, index }) => {
    const name = names[index].toLowerCase(), others = names.filter((_, i) => i !== index).map((s) => s.toLowerCase()); let best = null;
    for (const el of document.querySelectorAll('body *')) {
      if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName) || !el.getClientRects().length) continue;
      const text = String(el.innerText || '').toLowerCase();
      if (!text.includes(name) || others.some((o) => text.includes(o))) continue;
      const rect = el.getBoundingClientRect(), area = rect.width * rect.height;
      if (rect.width >= 2 && rect.height >= 2 && (!best || area < best.area)) best = { area, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    return best;
  }, { names: LEVELS.map((level) => level[lang]), index: n - 1 });
  if (pos) await page.mouseClick(pos.x, pos.y);
  return Boolean(pos);
}
// Ways to walk the screen with the keyboard: a list, a row, a grid from its start and a grid from its middle.
const walk = (first, second) => { const keys = [...first]; for (let row = 0; row < 4; row += 1) { for (let i = 0; i < 4; i += 1) keys.push(row % 2 ? 'ArrowLeft' : 'ArrowRight'); keys.push(second); } return keys; };
const ROUTES = [['Tab'], ['ArrowDown'], ['ArrowRight'], ['ArrowUp'], ['ArrowLeft'], ['ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft'], walk([], 'ArrowDown'), walk(['ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft'], 'ArrowDown')];
async function focusLevel(page, lang, targetN) {
  for (const keys of ROUTES) {
    await ensureLevels(page, lang);
    for (let i = 0; i < Math.max(26, keys.length); i += 1) {
      if (openIn(await page.focusedAX(), lang) === targetN) return true;
      await page.press(keys[i % keys.length]); await page.wait(26);
    }
    if (openIn(await page.focusedAX(), lang) === targetN) return true;
  }
  return false;
}
const checks = [];
const check = (name, fn) => checks.push({ name, fn });

check('pages set their language and open the level choice from the title and from ?screen=levels, with a way back', async () => {
  const problems = [];
  for (const lang of ['en', 'es']) {
    await withPage({ url: urlFor({ lang }) }, async (page) => {
      const pageLang = await page.evaluate(() => document.documentElement.lang), state = await stateOf(page);
      if (!new RegExp(`^${lang}\\b`, 'i').test(pageLang)) problems.push(`${lang}: page lang is "${pageLang}"`);
      const nodes = await page.axTree();
      if (!nodes.some((n) => !n.ignored && ROLES.has(n.role) && PLAY[lang].test(bare(n.name)))) problems.push(`${lang}: title has no Play or start action with an accessible name`);
      if (!state || state.scene !== 'title') { problems.push(`${lang}: page did not open on the title screen`); return; }
      const opened = await openFromTitle(page, lang);
      if (!opened || opened.scene !== 'levels') { problems.push(`${lang}: clicking the title control did not open the level choice`); return; }
      const text = (await textAndAx(page)).toLowerCase();
      for (const level of LEVELS) if (!text.includes(level[lang].toLowerCase())) problems.push(`${lang}: level choice does not name ${level[lang]}`);
      const back = findControl(await page.axTree(), BACK, lang);
      if (!back) { problems.push(`${lang}: no Back control on the level choice`); return; }
      await page.clickBackendNode(back.backendDOMNodeId);
      const closed = await waitScene(page, 'title');
      if (!closed || closed.scene !== 'title') problems.push(`${lang}: Back control did not return to the title`);
    });
    await withPage({ url: urlFor({ lang, screen: true }) }, async (page) => {
      await page.wait(120);
      const state = await stateOf(page), pageLang = await page.evaluate(() => document.documentElement.lang);
      if (!new RegExp(`^${lang}\\b`, 'i').test(pageLang)) problems.push(`${lang}: ?screen=levels page lang is "${pageLang}"`);
      if (!state || state.scene !== 'levels') { problems.push(`${lang}: ?screen=levels opened scene "${state && state.scene}"`); return; }
      const text = (await textAndAx(page)).toLowerCase();
      for (const level of LEVELS) if (!text.includes(level[lang].toLowerCase())) problems.push(`${lang}: ?screen=levels does not name ${level[lang]}`);
    });
  }
  return finish(problems);
});
check('every level shows its number, name, stars out of three and best time, with total stars 8 of 24', async () => {
  const problems = [];
  for (const lang of ['en', 'es']) await withPage({ url: urlFor({ lang }) }, async (page) => {
    await ensureLevels(page, lang);
    const items = await levelTexts(page, lang), text = await textAndAx(page);
    for (const level of LEVELS) {
      const own = clean((items[level.n] || []).join(' || ')), missing = [];
      if (!own) { problems.push(`${lang}: no entry shows ${level[lang]}`); continue; }
      if (!hasNumber(own, level.n)) missing.push(`number ${level.n}`);
      if (level.status === 'finished') { if (!ratingOk(own, level.stars)) missing.push(`${level.stars} of 3 stars`); if (!hasBest(own, level.best)) missing.push(`best time ${level.best}`); }
      if (missing.length) problems.push(`${lang}: ${level[lang]} misses ${missing.join(', ')}`);
    }
    if (!totalStarsOk(text, lang)) problems.push(`${lang}: total stars earned out of 24 (8 of 24) is not shown`);
  });
  return finish(problems);
});
check('locked levels are marked, say what opens them and cannot be started', async () => {
  const problems = [];
  for (const lang of ['en', 'es']) for (const n of LOCKED) await withPage({ url: urlFor({ lang }) }, async (page) => {
    const level = LEVELS[n - 1]; await ensureLevels(page, lang);
    const items = await levelTexts(page, lang), nodes = await page.axTree();
    const ax = nodes.filter((node) => !node.ignored && node.name.toLowerCase().includes(level[lang].toLowerCase())).map((node) => node.name).join(' ');
    const own = clean((items[n] || []).join(' || ') + ' ' + ax);
    if (!own) { problems.push(`${lang}: no entry shows ${level[lang]}`); return; }
    if (!LOCK_MARK.test(own) && !nodes.some((node) => !node.ignored && node.disabled && node.name.toLowerCase().includes(level[lang].toLowerCase()))) problems.push(`${lang}: ${level[lang]} does not show a lock mark`);
    let explained = unlockOk(own, lang, level.n - 1);
    await clickLevelText(page, lang, n); await page.wait(260);
    if (!explained) explained = unlockOk(await textAndAx(page), lang, level.n - 1);
    if (!explained) problems.push(`${lang}: ${level[lang]} does not say what opens it`);
    if (((await stateOf(page)) || {}).scene === 'game') { problems.push(`${lang}: choosing locked level ${n} started a game`); return; }
    if (await page.evaluate(() => Boolean(document.querySelector('dialog[open]')))) await page.press('Escape');
    await call(page, (number) => window.lanternMoth.startLevel(number), n); await page.wait(150);
    const after = await stateOf(page);
    if (!after || after.scene === 'game' || after.level === n) problems.push(`${lang}: startLevel(${n}) started a locked level`);
  });
  return finish(problems);
});
check('choosing an open level starts a running game and the page hooks keep working', async () => {
  const problems = [];
  await withPage({ url: urlFor({ lang: 'en' }) }, async (page) => {
    const missing = await page.evaluate(() => ['getState', 'progress', 'openLevels', 'startLevel'].filter((k) => typeof (window.lanternMoth && window.lanternMoth[k]) !== 'function'));
    if (missing.length) return { ok: false, detail: `missing page hooks: ${missing.join(', ')}` };
    const progress = await page.evaluate(() => window.lanternMoth.progress());
    if (!Array.isArray(progress) || progress.length !== 8) return { ok: false, detail: 'progress() did not return eight entries' };
    for (const level of LEVELS) {
      const entry = progress.find((item) => Number(item.number) === level.n);
      if (!entry) { problems.push(`progress() has no entry for level ${level.n}`); continue; }
      if (entry.status !== level.status) problems.push(`level ${level.n} status is "${entry.status}"`);
      if (Number(entry.stars) !== level.stars) problems.push(`level ${level.n} stars is ${entry.stars}`);
      if (level.best === null ? entry.bestTime !== null : Math.abs(Number(entry.bestTime) - level.best) > 0.001) problems.push(`level ${level.n} bestTime is ${entry.bestTime}`);
    }
    await page.evaluate(() => window.lanternMoth.openLevels()); await waitScene(page, 'levels', 800);
    await clickLevelText(page, 'en', 5);
    const started = await waitScene(page, 'game', 1500);
    if (!started || started.scene !== 'game' || started.level !== 5) problems.push(`clicking Night Bloom did not start level 5 (state: ${JSON.stringify(started)})`);
    else {
      let later = started;
      for (let i = 0; i < 25 && !(later.time > started.time + 0.2); i += 1) { await page.wait(200); later = await stateOf(page); }
      if (!(later.time > started.time + 0.2)) problems.push(`game time did not advance (${started.time} then ${later.time})`);
      const canvasOk = await page.evaluate(() => {
        const el = document.querySelector('canvas'); if (!el || !el.getClientRects().length) return false;
        const rect = el.getBoundingClientRect(); if (rect.width < 200 || rect.height < 150) return false;
        try {
          const ctx = el.getContext('2d'), seen = new Set(), sx = Math.max(1, Math.floor(el.width / 20)), sy = Math.max(1, Math.floor(el.height / 20));
          if (!ctx) return true;
          for (let x = 5; x < el.width && seen.size < 8; x += sx) for (let y = 5; y < el.height && seen.size < 8; y += sy) { const d = ctx.getImageData(x, y, 1, 1).data; if (d[3] > 0) seen.add(`${d[0]},${d[1]},${d[2]},${d[3]}`); }
          return seen.size >= 3;
        } catch { return true; }
      });
      if (!canvasOk) problems.push('the game canvas is missing, too small or blank');
    }
    await call(page, (n) => window.lanternMoth.startLevel(n), 1);
    const first = await waitScene(page, 'game', 800);
    if (!first || first.level !== 1) problems.push('startLevel(1) did not start level 1');
  });
  return finish(problems);
});
check('keyboard moves focus, Enter or Space starts an open level, and Escape goes back', async () => {
  const problems = [], seen = new Set(); let reached = false;
  for (const mode of ROUTES) {
    if (reached) break;
    await withPage({ url: urlFor({ lang: 'en' }) }, async (page) => {
      await ensureLevels(page, 'en');
      for (let i = 0; i < Math.max(26, mode.length) && !reached; i += 1) {
        const focused = await page.focusedAX(), n = openIn(focused, 'en');
        if (n) seen.add(n); if (isBack(focused, 'en')) seen.add('back');
        if (OPEN.every((value) => seen.has(value)) && seen.has('back')) { reached = true; break; }
        await page.press(mode[i % mode.length]); await page.wait(28);
      }
    });
  }
  if (!reached) problems.push('Tab or arrow keys did not reach all five open levels and the Back control');
  for (const [key, targetN] of [['Enter', 1], ['Space', 5]]) await withPage({ url: urlFor({ lang: 'en' }) }, async (page) => {
    await ensureLevels(page, 'en');
    if (!(await focusLevel(page, 'en', targetN))) { problems.push(`could not focus level ${targetN} with Tab or arrow keys`); return; }
    await page.press(key);
    const started = await waitScene(page, 'game', 1200);
    if (!started || started.scene !== 'game' || started.level !== targetN) problems.push(`${key} on level ${targetN} did not start it`);
  });
  await withPage({ url: urlFor({ lang: 'en' }) }, async (page) => {
    await ensureLevels(page, 'en'); await page.press('Escape'); await page.wait(260);
    const state = await stateOf(page);
    if (!state || state.scene !== 'title') problems.push(`Escape on the level choice left scene "${state && state.scene}"`);
  });
  return finish(problems);
});
// A page reads the controller once per drawn frame, so a button is held for a few frames and not for a fixed time.
const frames = async (page) => { await page.evaluate(() => new Promise((done) => { let left = 4; const step = () => { left -= 1; if (left <= 0) done(true); else requestAnimationFrame(step); }; requestAnimationFrame(step); setTimeout(() => done(false), 3000); })); await page.wait(40); };
check('controller D-pad or left stick moves focus, A chooses a level and B goes back', async () => {
  const problems = [];
  await withPage({ gamepad: true, url: urlFor({ lang: 'en' }) }, async (page) => {
    await ensureLevels(page, 'en'); await page.wait(180);
    const pad = (fn, ...args) => call(page, ([name, list]) => window.__mockGamepad[name](...list), [fn, args]);
    const before = await page.focusedAX(); let moved = false;
    const changed = async () => { const now = await page.focusedAX(); if ((now && now.name) !== (before && before.name)) moved = true; };
    for (const [fn, index] of [['press', 13], ['release', 13], ['press', 15], ['release', 15], ['press', 12], ['release', 12], ['press', 14], ['release', 14]]) {
      await pad(fn, index); await frames(page); if (fn === 'release') { await changed(); if (moved) break; }
    }
    if (!moved) for (const [axis, value] of [[1, 1], [0, 1], [1, -1], [0, -1]]) { await pad('axis', axis, value); await frames(page); await pad('axis', axis, 0); await frames(page); await changed(); if (moved) break; }
    if (!moved) { problems.push('D-pad and left stick did not move focus'); return; }
    let target = openIn(await page.focusedAX(), 'en');
    for (let i = 0; !target && i < 21; i += 1) { const button = [12, 12, 14, 13, 14, 12, 15][i % 7]; await pad('press', button); await frames(page); await pad('release', button); await frames(page); target = openIn(await page.focusedAX(), 'en'); }
    if (!target) { problems.push('controller could not move focus to an open level'); return; }
    await pad('press', 0); await frames(page); await pad('release', 0);
    const started = await waitScene(page, 'game', 1400);
    if (!started || started.scene !== 'game' || started.level !== target) problems.push(`controller A on level ${target} did not start it`);
  });
  await withPage({ gamepad: true, url: urlFor({ lang: 'en' }) }, async (page) => {
    await ensureLevels(page, 'en'); await page.wait(180);
    await call(page, () => window.__mockGamepad.press(1)); await frames(page); await call(page, () => window.__mockGamepad.release(1));
    const state = await waitScene(page, 'title', 1000);
    if (!state || state.scene !== 'title') problems.push('controller B did not go back to the title');
  });
  return finish(problems);
});
check('Spanish puts the level choice and all level names in Spanish with no leftover English labels', async () => {
  const problems = [];
  await withPage({ url: urlFor({ lang: 'es' }) }, async (page) => {
    await ensureLevels(page, 'es');
    const info = await page.evaluate(() => ({ lang: document.documentElement.lang, title: document.title, text: document.body.innerText || '' }));
    if (!/^es\b/i.test(info.lang)) problems.push(`page lang is "${info.lang}"`);
    const nodes = await page.axTree(), axNames = nodes.filter((node) => !node.ignored && node.name).map((node) => node.name);
    const lower = clean(`${info.title} ${info.text} ${axNames.join(' ')}`).toLowerCase();
    for (const level of LEVELS) {
      if (!lower.includes(level.es.toLowerCase())) problems.push(`Spanish level choice does not name ${level.es}`);
      if (lower.includes(level.en.toLowerCase())) problems.push(`English level name "${level.en}" is left on the Spanish page`);
    }
    if (!totalStarsOk(lower, 'es')) problems.push('Spanish total stars 8 of 24 is missing');
    if (!findControl(nodes, BACK, 'es')) problems.push('no Spanish Back control');
    const offenders = [];
    for (const text of [info.title, info.text, ...axNames]) for (const word of clean(text).match(ENGLISH_PATTERN) || []) offenders.push(`"${word}"`);
    if (offenders.length) problems.push(`leftover English: ${[...new Set(offenders)].slice(0, 5).join(', ')}`);
  });
  return finish(problems);
});
check('level screen fits 800x600 and 1280x720 without sideways scrolling and text contrast is at least 4.5 to 1', async () => {
  const problems = []; let measured = 0; const failures = [];
  for (const lang of ['en', 'es']) for (const [width, height] of [[1280, 720], [800, 600]]) await withPage({ url: urlFor({ lang }), width, height }, async (page) => {
    await ensureLevels(page, lang);
    const info = await page.evaluate(() => ({ root: document.documentElement.scrollWidth, body: document.body.scrollWidth, inner: window.innerWidth }));
    if (info.root > info.inner + 1 || info.body > info.inner + 1) problems.push(`${lang} ${width}x${height}: page is ${Math.max(info.root, info.body)}px wide in a ${info.inner}px view`);
    const result = await contrastAudit(page); measured += result.measured;
    for (const failure of result.failures) failures.push(`${lang} ${width}px: "${failure.text}" is ${failure.ratio}:1 (needs ${failure.threshold}, ${failure.foreground} on ${failure.background}, ${failure.fontSize}px)`);
  });
  if (measured === 0) problems.push('no text could be measured automatically');
  if (failures.length) problems.push(`${failures.length} of ${measured} text items fail contrast; ${failures.slice(0, 3).join('; ')}`);
  return finish(problems);
});
function loadChecks() {
  const errors = samples.flatMap((s) => s.errors || []), failed = samples.flatMap((s) => s.failed || []), outside = samples.flatMap((s) => s.outside || []);
  check('loads with no console errors, failed requests or outside requests', async () => {
    if (!samples.length) return { ok: false, detail: 'no page loaded' };
    const problems = [];
    if (errors.length) problems.push(`${errors.length} console error(s): ${errors.slice(0, 2).map((e) => `${e.type}: ${e.text}`).join(' | ')}`);
    if (failed.length) problems.push(`failed request: ${failed.slice(0, 2).map((f) => `${f.url}${f.status ? ` (${f.status})` : ` (${f.error})`}`).join(' | ')}`);
    if (outside.length) problems.push(`outside request: ${[...new Set(outside)].slice(0, 2).join(' | ')}`);
    return problems.length ? { ok: false, detail: problems.join('; ') } : { ok: true };
  });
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
  server = await startStaticServer(appRoot); browser = await launchBrowser();
  for (const lang of ['en', 'es']) for (const [width, height] of [[800, 600], [1280, 720]]) try { await withPage({ url: urlFor({ lang }), width, height }, async (page) => { await page.wait(100); }); } catch { /* load check reports */ }
  const feature = [...checks];
  await runAll(feature);
  loadChecks();
  await runAll(checks.slice(feature.length));
}
try { await main(); } catch (error) { startupError = error && error.message ? error.message : String(error); console.error(`check could not run: ${startupError}`); }
finally { if (browser) await browser.close().catch(() => {}); if (server) await server.close().catch(() => {}); }
if (startupError) { const names = [...checks.map((item) => item.name), 'loads with no console errors, failed requests or outside requests']; for (let i = results.length; i < names.length; i += 1) print(names[i], false, startupError); }
if (startupError || results.some((ok) => !ok)) process.exit(1);
