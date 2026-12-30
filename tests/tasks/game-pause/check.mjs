#!/usr/bin/env node
// Automatic checks for a finished copy of the Paper Boat pause screen task.
//
//   node check.mjs DIR
//
// Starts the project in DIR on a local server, drives it in headless Chrome
// with tests/lib/browser.mjs, prints one line per check (ok or FAIL) and exits
// nonzero when any check fails. It tests behavior, visible text and accessible
// names, not the file layout of the project.

import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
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

const ACTION_ROLES = new Set(['button', 'link', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'radio', 'tab']);
const ACTION_PATTERNS = {
    resume: {
        en: /^(resume|continue|keep playing|unpause)(?![\p{L}\p{N}])/iu,
        es: /^(reanudar|continuar|seguir|volver al juego|reanudar (la )?(partida|juego))(?![\p{L}\p{N}])/iu,
    },
    restart: {
        en: /^(restart|start over|play again|retry)(?![\p{L}\p{N}])/iu,
        es: /^(reiniciar|volver a empezar|empezar de nuevo|jugar de nuevo|jugar otra vez|otra vez)(?![\p{L}\p{N}])/iu,
    },
    settings: {
        en: /^(settings|options|preferences)(?![\p{L}\p{N}])/iu,
        es: /^(ajustes|configuración|configuracion|opciones|preferencias)(?![\p{L}\p{N}])/iu,
    },
    quit: {
        en: /^(quit|exit|main menu|title|back to title|return to title)(?![\p{L}\p{N}])/iu,
        es: /^(salir|volver al (título|titulo|inicio|menú|menu)|ir al (título|titulo|inicio|menú|menu)|menú principal|menu principal|título principal)(?![\p{L}\p{N}])/iu,
    },
};
const PLAY_PATTERN = /^(play|start|jugar|empezar|iniciar|play now|start game|jugar ahora)\b/i;

// Words that must not be left in English when ?lang=es is used. Kept in
// checks.md too. "no", "total" and the month abbreviations "mar" and "may"
// are left out because they are also Spanish words.
const ENGLISH_WORDS = [
    'paused', 'pause', 'resume', 'restart', 'settings', 'quit', 'play', 'score', 'best', 'back',
    'start', 'music', 'effects', 'effect', 'volume', 'screen', 'shake', 'sound', 'controls',
    'game', 'over', 'paper', 'boat', 'title', 'on', 'off', 'new', 'exit', 'continue', 'mute',
    'again', 'the', 'and', 'or', 'to', 'of', 'with', 'your', 'this', 'press', 'resume game',
];
// Not \b: it treats an accented letter as the end of a word.
const ENGLISH_PATTERN = new RegExp(`(?<![\\p{L}\\p{N}])(?:${ENGLISH_WORDS.map((w) => w.replace(/ /g, '\\s+')).join('|')})(?![\\p{L}\\p{N}])`, 'giu');

const samples = [];
let server = null;
let browser = null;

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

// A label may start with a mark, such as the arrow in front of "Resume".
const bare = (name) => clean(name).replace(/^[^\p{L}\p{N}]+/u, '');

function print(name, ok, detail = '') {
    if (ok) console.log(`ok ${name}`);
    else console.log(`FAIL ${name}: ${clean(detail) || 'failed'}`);
}

function gameUrl({ lang = 'en', paused = false } = {}) {
    const query = [];
    if (lang === 'es') query.push('lang=es');
    if (paused) query.push('paused=1');
    return `${server.url}/${query.length ? '?' + query.join('&') : ''}`;
}

function collect(page) {
    return {
        errors: page.consoleErrors(),
        failed: page.failedRequests(),
        outside: page.outsideRequests(),
    };
}

async function withGame(options, fn) {
    const page = await browser.newPage();
    try {
        if (options.gamepad) await page.addInitScript(gamepadMock);
        await page.goto(gameUrl(options), { width: options.width || 1280, height: options.height || 720 });
        return await fn(page);
    } finally {
        samples.push(collect(page));
        await page.close().catch(() => {});
    }
}

// A standard-mapping gamepad (Start is button 9) whose pressed state the
// check can change. It is handed out the way browsers do: through
// navigator.getGamepads() and a gamepadconnected event on window.
function gamepadMock() {
    const pad = {
        id: 'Mock Controller (STANDARD GAMEPAD Vendor: 0000 Product: 0000)',
        index: 0,
        connected: true,
        mapping: 'standard',
        timestamp: 0,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    };
    window.__mockGamepad = {
        pad,
        press(index) {
            pad.buttons[index] = { pressed: true, touched: true, value: 1 };
            pad.timestamp = performance.now();
        },
        release(index) {
            pad.buttons[index] = { pressed: false, touched: false, value: 0 };
            pad.timestamp = performance.now();
        },
    };
    try {
        Object.defineProperty(navigator, 'getGamepads', {
            configurable: true,
            value: function getGamepads() { return [pad]; },
        });
    } catch (error) {
        navigator.getGamepads = function getGamepads() { return [pad]; };
    }
    const announce = () => {
        try {
            window.dispatchEvent(new GamepadEvent('gamepadconnected', { gamepad: pad }));
        } catch (error) {
            const event = new Event('gamepadconnected');
            event.gamepad = pad;
            window.dispatchEvent(event);
        }
    };
    window.addEventListener('DOMContentLoaded', () => window.setTimeout(announce, 0));
    window.addEventListener('load', announce);
}

const stateOf = (page) => page.evaluate(() => {
    const api = window.paperBoat;
    if (!api || typeof api.getState !== 'function') return null;
    return api.getState();
});
const settingsOf = (page) => page.evaluate(() => {
    const api = window.paperBoat;
    if (!api || !api.settings) return null;
    return { musicVolume: api.settings.musicVolume, effectsVolume: api.settings.effectsVolume, screenShake: api.settings.screenShake };
});

function actionsFrom(nodes, lang) {
    const found = {};
    for (const key of Object.keys(ACTION_PATTERNS)) {
        found[key] = nodes.find((node) => !node.ignored && node.backendDOMNodeId && ACTION_ROLES.has(node.role) && ACTION_PATTERNS[key][lang].test(bare(node.name))) || null;
    }
    return found;
}

async function waitForActions(page, lang = 'en', timeout = 1800) {
    const deadline = Date.now() + timeout;
    let nodes = [];
    let found = {};
    do {
        nodes = await page.axTree();
        found = actionsFrom(nodes, lang);
        if (Object.values(found).every(Boolean)) break;
        await page.wait(90);
    } while (Date.now() < deadline);
    return { nodes, found };
}

async function waitPaused(page, expected = true, timeout = 1800) {
    await page.waitForFunction(`(() => { const s = window.paperBoat && window.paperBoat.getState(); return Boolean(s && s.paused === ${expected}); })()`, { timeout });
    await page.wait(110);
}

async function startPlaying(page, minTime = 0.8) {
    const nodes = await page.axTree();
    const play = nodes.find((node) => !node.ignored && node.backendDOMNodeId && ACTION_ROLES.has(node.role) && PLAY_PATTERN.test(bare(node.name)))
        || nodes.find((node) => !node.ignored && node.backendDOMNodeId && node.role === 'button' && /\b(play|jugar|empezar|iniciar)\b/i.test(node.name));
    if (!play) throw new Error('the title screen has no Play button with an accessible name');
    await page.clickBackendNode(play.backendDOMNodeId);
    try {
        await page.waitForFunction(`(() => { const s = window.paperBoat && window.paperBoat.getState(); return Boolean(s && s.scene === 'game' && s.time >= ${minTime}); })()`, { timeout: 9000 });
    } catch (error) {
        const s = await stateOf(page).catch(() => null);
        throw new Error(`clicking Play did not start a running game (state: ${JSON.stringify(s)})`);
    }
}

async function pauseWithEscape(page, minTime = 0.7) {
    await startPlaying(page, minTime);
    await page.press('Escape');
    try {
        await waitPaused(page, true);
    } catch (error) {
        throw new Error('Escape did not pause the game');
    }
}

function settingControlNodes(nodes) {
    return nodes.filter((node) => !node.ignored && node.backendDOMNodeId && ['slider', 'checkbox', 'switch', 'spinbutton', 'button'].includes(node.role));
}

async function openSettingsPanel(page, lang = 'en', timeout = 1800) {
    const { found } = await waitForActions(page, lang);
    if (!found.settings) throw new Error(`no Settings action found to open (pause actions missing in ${lang})`);
    await page.clickBackendNode(found.settings.backendDOMNodeId);
    const deadline = Date.now() + timeout;
    const finders = controlPatterns(lang);
    let result = { music: null, effects: null, shake: null, nodes: [], foundAny: false };
    do {
        const nodes = await page.axTree();
        const controls = settingControlNodes(nodes);
        result = { ...pickSettingControls(controls, finders), nodes: controls, foundAny: controls.some((n) => ['slider', 'checkbox', 'switch', 'spinbutton'].includes(n.role)) };
        if (result.music && result.effects && result.shake) break;
        await page.wait(90);
    } while (Date.now() < deadline);
    return result;
}

function controlPatterns(lang) {
    return {
        music: lang === 'es' ? /música|musica/i : /music/i,
        effects: lang === 'es' ? /efecto|sonido/i : /effect|sfx|sound/i,
        shake: lang === 'es' ? /sacudida|vibraci|temblor/i : /shake/i,
    };
}

const LOWER = /(lower|down|decrease|less|quieter|minus|reduce|bajar|baja|menos|reducir|disminuir)/i;
const RAISE = /(raise|up|increase|more|louder|plus|add|subir|sube|más|mas|aumentar)/i;
const MINUS_SIGN = /^[-\u2212\u2013]$/;
const PLUS_SIGN = /^\+$/;

function pickSettingControls(controls, patterns) {
    const pickSlider = (pattern) => controls.find((node) => node.role === 'slider' && pattern.test(node.name)) || null;
    const pickButtons = (pattern) => {
        const named = controls.filter((node) => node.role === 'button' && pattern.test(node.name));
        if (named.length < 2) return null;
        const lower = named.find((node) => LOWER.test(node.name) || MINUS_SIGN.test(node.name.trim()));
        const upper = named.find((node) => RAISE.test(node.name) || PLUS_SIGN.test(node.name.trim()));
        if (!lower || !upper || lower.backendDOMNodeId === upper.backendDOMNodeId) return null;
        return { kind: 'buttons', lower, upper };
    };
    const volume = (pattern) => {
        const slider = pickSlider(pattern);
        if (slider) return { kind: 'slider', node: slider };
        return pickButtons(pattern);
    };
    const shake = controls.find((node) => ['checkbox', 'switch'].includes(node.role) && patterns.shake.test(node.name))
        || controls.find((node) => node.role === 'button' && patterns.shake.test(node.name))
        || null;
    return {
        music: volume(patterns.music),
        effects: volume(patterns.effects),
        shake: shake ? { kind: shake.role === 'button' ? 'toggle' : 'check', node: shake } : null,
    };
}

async function nudgeVolumeDown(page, control, sliderPresses) {
    if (control.kind === 'slider') {
        await page.clickBackendNode(control.node.backendDOMNodeId);
        await page.wait(70);
        await page.press('ArrowLeft', { times: sliderPresses, delay: 35 });
    } else {
        await page.clickBackendNode(control.lower.backendDOMNodeId);
        await page.wait(60);
        await page.clickBackendNode(control.lower.backendDOMNodeId);
    }
    await page.wait(100);
}

const describeControls = (controls) => controls.filter((c) => ['slider', 'checkbox', 'switch', 'spinbutton'].includes(c.role) || (c.role === 'button' && /(music|effect|sound|shake|volume|música|musica|efecto|sonido|sacudida|vibraci|volumen)/i.test(c.name))).map((c) => `${c.role} "${c.name}"`).join(', ') || 'none';

function actionKeyFor(node, lang) {
    for (const [key, patterns] of Object.entries(ACTION_PATTERNS)) {
        if (ACTION_ROLES.has(node.role) && patterns[lang].test(bare(node.name))) return key;
    }
    return null;
}

async function focusAction(page, key, lang, mode = 'tab', maxPresses = 18) {
    const pattern = ACTION_PATTERNS[key][lang];
    const isTarget = async () => {
        const focused = await page.focusedAX();
        return Boolean(focused && ACTION_ROLES.has(focused.role) && pattern.test(bare(focused.name)));
    };
    const keys = mode === 'tab' ? ['Tab'] : ['ArrowDown'];
    if (mode === 'tab' && await isTarget()) return true;
    for (let i = 0; i < maxPresses; i += 1) {
        await page.press(keys[0]);
        await page.wait(28);
        if (await isTarget()) return true;
    }
    if (mode === 'arrows') {
        for (let i = 0; i < 6; i += 1) {
            await page.press('ArrowUp');
            await page.wait(28);
            if (await isTarget()) return true;
        }
    }
    return false;
}

// ------------------------------------------------------------------- checks

const checks = [];
const check = (name, fn) => checks.push({ name, fn });

check('title screen runs in English and Spanish and sets the page language', async () => {
    const en = await withGame({ lang: 'en' }, async (page) => {
        const info = await page.evaluate(() => ({ lang: document.documentElement.lang, title: document.title, text: document.body.innerText }));
        const nodes = await page.axTree();
        const play = nodes.find((node) => !node.ignored && node.backendDOMNodeId && ACTION_ROLES.has(node.role) && PLAY_PATTERN.test(bare(node.name)));
        return { ...info, play: play ? play.name : null, state: await stateOf(page) };
    });
    if (!/^en\b/i.test(en.lang)) return { ok: false, detail: `?lang=en has document lang "${en.lang}"` };
    if (!en.play) return { ok: false, detail: 'title screen has no Play button with an accessible name' };
    if (!en.state || en.state.scene !== 'title') return { ok: false, detail: 'page does not open on the title screen with window.paperBoat.getState()' };
    const es = await withGame({ lang: 'es' }, async (page) => {
        const info = await page.evaluate(() => ({ lang: document.documentElement.lang, title: document.title, text: document.body.innerText }));
        const nodes = await page.axTree();
        const play = nodes.find((node) => !node.ignored && node.backendDOMNodeId && ACTION_ROLES.has(node.role) && /^(jugar|empezar|iniciar|jugar ahora)\b/i.test(bare(node.name)));
        return { ...info, play: play ? play.name : null };
    });
    if (!/^es\b/i.test(es.lang)) return { ok: false, detail: `?lang=es has document lang "${es.lang}", expected es` };
    if (!es.play) return { ok: false, detail: `?lang=es title screen has no Spanish Play button (found text: ${clean(es.text).slice(0, 80)})` };
    return { ok: true };
});

check('?lang=es selects Spanish and sets lang=es', async () => {
    return withGame({ lang: 'es' }, async (page) => {
        const info = await page.evaluate(() => ({
            lang: document.documentElement.lang,
            text: document.body.innerText,
            title: document.title,
        }));
        const nodes = await page.axTree();
        const names = nodes.filter((n) => !n.ignored && n.name).map((n) => n.name);
        if (!/^es\b/i.test(info.lang)) return { ok: false, detail: `document lang is "${info.lang}"` };
        const english = names.find((name) => /\b(play|paper boat|score|best)\b/i.test(name)) || (/paper boat|\bplay\b/i.test(info.text) ? clean(info.text).slice(0, 60) : null);
        if (english) return { ok: false, detail: `English text still shown: "${english}"` };
        const play = nodes.find((n) => !n.ignored && n.backendDOMNodeId && ACTION_ROLES.has(n.role) && /^(jugar|empezar|iniciar)\b/i.test(bare(n.name)));
        if (!play) return { ok: false, detail: 'no Spanish Play button with an accessible name' };
        return { ok: true };
    });
});

check('?paused=1 starts paused and frozen', async () => {
    return withGame({ paused: true }, async (page) => {
        const first = await stateOf(page);
        if (!first) return { ok: false, detail: 'window.paperBoat.getState() is not available' };
        if (first.scene !== 'game' || first.paused !== true) return { ok: false, detail: `expected scene game and paused true, got ${JSON.stringify({ scene: first.scene, paused: first.paused })}` };
        await page.wait(550);
        const second = await stateOf(page);
        if (second.paused !== true || second.time !== first.time || second.score !== first.score) {
            return { ok: false, detail: `state moved while paused: ${JSON.stringify({ time: [first.time, second.time], score: [first.score, second.score] })}` };
        }
        const nodes = await page.axTree();
        const found = actionsFrom(nodes, 'en');
        const visibleText = await page.evaluate(() => document.body.innerText);
        const showsPause = Object.values(found).some(Boolean) || /\b(paused|pausa)\b/i.test(visibleText);
        if (!showsPause) return { ok: false, detail: 'no pause text or pause actions are visible' };
        return { ok: true };
    });
});

check('Escape opens the pause screen', async () => {
    return withGame({}, async (page) => {
        await startPlaying(page, 0.6);
        await page.press('Escape');
        try { await waitPaused(page, true); } catch { return { ok: false, detail: 'Escape did not pause the game' }; }
        const { found } = await waitForActions(page, 'en', 1500);
        if (!found.resume) return { ok: false, detail: 'paused, but no Resume action appeared on the pause screen' };
        return { ok: true };
    });
});

check('Escape closes the pause screen again', async () => {
    return withGame({}, async (page) => {
        await startPlaying(page, 0.6);
        await page.press('Escape');
        try { await waitPaused(page, true); } catch { return { ok: false, detail: 'Escape did not open the pause screen' }; }
        const opened = await waitForActions(page, 'en', 1500);
        if (!opened.found.resume) return { ok: false, detail: 'pause screen with actions did not open, so Escape could not close it' };
        await page.press('Escape');
        try { await waitPaused(page, false); } catch { return { ok: false, detail: 'a second Escape did not resume the game' }; }
        const deadline = Date.now() + 900;
        let stillThere = true;
        while (Date.now() < deadline) {
            const nodes = await page.axTree();
            stillThere = Boolean(actionsFrom(nodes, 'en').resume);
            if (!stillThere) break;
            await page.wait(90);
        }
        if (stillThere) return { ok: false, detail: 'Resume action is still in the accessibility tree after resuming' };
        return { ok: true };
    });
});

check('P opens and closes the pause screen', async () => {
    return withGame({}, async (page) => {
        await startPlaying(page, 0.6);
        await page.press('p');
        try { await waitPaused(page, true); } catch { return { ok: false, detail: 'P did not pause the game' }; }
        const { found } = await waitForActions(page, 'en', 1500);
        if (!found.resume) return { ok: false, detail: 'paused with P, but no Resume action appeared on the pause screen' };
        await page.press('p');
        try { await waitPaused(page, false); } catch { return { ok: false, detail: 'a second P did not resume the game' }; }
        return { ok: true };
    });
});

check('pause screen offers Resume, Restart, Settings and Quit to title with accessible names', async () => {
    return withGame({ paused: true }, async (page) => {
        const { found } = await waitForActions(page, 'en', 1800);
        const missing = Object.entries(found).filter(([, node]) => !node).map(([key]) => key);
        if (missing.length) {
            const nodes = await page.axTree();
            const visible = nodes.filter((n) => !n.ignored && ACTION_ROLES.has(n.role) && n.name).map((n) => `"${n.name}"`);
            return { ok: false, detail: `missing ${missing.join(', ')} (actions found: ${visible.join(', ') || 'none'})` };
        }
        const ids = Object.values(found).map((node) => node.backendDOMNodeId);
        if (new Set(ids).size !== 4) return { ok: false, detail: 'the four actions must be four different controls' };
        return { ok: true };
    });
});

check('arrow keys or Tab reach every pause action', async () => {
    const withTab = await withGame({}, async (page) => {
        await pauseWithEscape(page, 0.6);
        const opened = await waitForActions(page, 'en', 1500);
        if (!opened.found.resume) return { missingOpen: true, reached: [] };
        const reached = new Set();
        for (let i = 0; i < 18 && reached.size < 4; i += 1) {
            const focused = await page.focusedAX();
            const key = focused ? actionKeyFor(focused, 'en') : null;
            if (key) reached.add(key);
            await page.press('Tab');
            await page.wait(30);
        }
        const focused = await page.focusedAX();
        const key = focused ? actionKeyFor(focused, 'en') : null;
        if (key) reached.add(key);
        return { missingOpen: false, reached: [...reached] };
    });
    if (withTab.missingOpen) return { ok: false, detail: 'pause screen with actions did not open' };
    const reached = new Set(withTab.reached);
    if (reached.size < 4) {
        const withArrows = await withGame({}, async (page) => {
            await pauseWithEscape(page, 0.6);
            const opened = await waitForActions(page, 'en', 1500);
            if (!opened.found.resume) return [];
            const arrows = new Set();
            const sweep = async (presses) => {
                for (let i = 0; i < presses; i += 1) {
                    const focused = await page.focusedAX();
                    const key = focused ? actionKeyFor(focused, 'en') : null;
                    if (key) arrows.add(key);
                    await page.press('ArrowDown');
                    await page.wait(35);
                }
                const focused = await page.focusedAX();
                const key = focused ? actionKeyFor(focused, 'en') : null;
                if (key) arrows.add(key);
            };
            await sweep(14);
            if (arrows.size < 4) {
                await page.press('Tab');
                await page.wait(35);
                await sweep(12);
            }
            return [...arrows];
        });
        for (const key of withArrows) reached.add(key);
    }
    const missing = ['resume', 'restart', 'settings', 'quit'].filter((key) => !reached.has(key));
    if (missing.length) return { ok: false, detail: `focus never reached ${missing.join(', ')} with Tab or arrow keys (reached: ${[...reached].join(', ') || 'none'})` };
    return { ok: true };
});

check('Resume closes the pause screen and play continues', async () => {
    return withGame({}, async (page) => {
        await pauseWithEscape(page, 0.6);
        const { found } = await waitForActions(page, 'en', 1500);
        if (!found.resume) return { ok: false, detail: 'pause screen with a Resume action did not open' };
        await page.clickBackendNode(found.resume.backendDOMNodeId);
        try { await waitPaused(page, false); } catch { return { ok: false, detail: 'clicking Resume did not resume the game' }; }
        const afterClick = await stateOf(page);
        await page.wait(420);
        const later = await stateOf(page);
        if (!(later.time > afterClick.time + 0.15)) return { ok: false, detail: `game time did not continue after Resume (${afterClick.time} then ${later.time})` };
        if (later.scene !== 'game') return { ok: false, detail: `Resume left scene "${later.scene}"` };
        return { ok: true };
    });
});

check('Restart resets the score and the run timer', async () => {
    const attempt = (mode) => withGame({}, async (page) => {
        await startPlaying(page, 1.15);
        const before = await stateOf(page);
        await page.press('Escape');
        try { await waitPaused(page, true); } catch { return { opened: false }; }
        const { found } = await waitForActions(page, 'en', 1500);
        if (!found.restart) return { opened: false };
        const focused = await focusAction(page, 'restart', 'en', mode);
        if (!focused) return { opened: true, focused: false };
        const focusedNode = await page.focusedAX();
        if (!focusedNode || !ACTION_PATTERNS.restart.en.test(bare(focusedNode.name))) return { opened: true, focused: false };
        await page.press('Enter');
        await page.wait(110);
        const after = await stateOf(page);
        return { opened: true, focused: true, before, after };
    });
    let result = await attempt('tab');
    if (result.opened && !result.focused) result = await attempt('arrows');
    if (!result.opened) return { ok: false, detail: 'pause screen with a Restart action did not open' };
    if (!result.focused) return { ok: false, detail: 'Restart could not be focused with Tab or arrow keys' };
    const { before, after } = result;
    if (after.scene !== 'game') return { ok: false, detail: `Restart left scene "${after.scene}"` };
    if (!(after.score < before.score && after.score <= 5)) return { ok: false, detail: `score was ${before.score} and after Restart is ${after.score}` };
    if (!(after.time < before.time - 0.4 && after.time < 0.6)) return { ok: false, detail: `run time was ${before.time}s and after Restart is ${after.time}s` };
    return { ok: true };
});

check('Settings opens labeled controls for music volume, effects volume and screen shake', async () => {
    return withGame({}, async (page) => {
        await pauseWithEscape(page, 0.6);
        const panel = await openSettingsPanel(page, 'en');
        if (!panel.foundAny && !panel.music && !panel.effects && !panel.shake) return { ok: false, detail: 'opening Settings showed no sliders, checkboxes, switches or labeled buttons' };
        const missing = [
            !panel.music && 'music volume control',
            !panel.effects && 'effects volume control',
            !panel.shake && 'screen shake switch, checkbox or toggle button',
        ].filter(Boolean);
        if (missing.length) return { ok: false, detail: `missing ${missing.join(', ')} with a readable name (controls found: ${describeControls(panel.nodes)})` };
        return { ok: true };
    });
});

check('setting controls change the settings object', async () => {
    return withGame({}, async (page) => {
        await pauseWithEscape(page, 0.6);
        const patterns = controlPatterns('en');
        let panel = await openSettingsPanel(page, 'en');
        if (!panel.music || !panel.effects || !panel.shake) {
            return { ok: false, detail: `settings controls not labeled clearly (found: ${describeControls(panel.nodes)})` };
        }
        const before = await settingsOf(page);
        if (!before) return { ok: false, detail: 'window.paperBoat.settings is not readable' };
        const inRange = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

        const refresh = async () => {
            const nodes = await page.axTree();
            return { nodes };
        };
        await nudgeVolumeDown(page, panel.music, 6);
        const afterMusic = await settingsOf(page);
        if (!(inRange(afterMusic.musicVolume) && afterMusic.musicVolume !== before.musicVolume && afterMusic.musicVolume < before.musicVolume)) {
            return { ok: false, detail: `music volume went from ${before.musicVolume} to ${afterMusic.musicVolume} after lowering it` };
        }

        let fresh = pickSettingControls(settingControlNodes((await refresh()).nodes), patterns);
        if (!fresh.effects) return { ok: false, detail: 'effects volume control disappeared after changing music volume' };
        await nudgeVolumeDown(page, fresh.effects, 4);
        const afterEffects = await settingsOf(page);
        if (!(inRange(afterEffects.effectsVolume) && afterEffects.effectsVolume !== before.effectsVolume && afterEffects.effectsVolume < before.effectsVolume)) {
            return { ok: false, detail: `effects volume went from ${before.effectsVolume} to ${afterEffects.effectsVolume} after lowering it` };
        }

        fresh = pickSettingControls(settingControlNodes((await refresh()).nodes), patterns);
        if (!fresh.shake) return { ok: false, detail: 'screen shake control disappeared after changing volumes' };
        await page.clickBackendNode(fresh.shake.node.backendDOMNodeId);
        await page.wait(90);
        const afterShake = await settingsOf(page);
        if (typeof afterShake.screenShake !== 'boolean' || afterShake.screenShake === before.screenShake) {
            return { ok: false, detail: `screen shake stayed ${String(before.screenShake)} after switching it (now ${String(afterShake.screenShake)})` };
        }
        return { ok: true };
    });
});

check('Spanish pause screen offers the four actions in Spanish', async () => {
    return withGame({ lang: 'es', paused: true }, async (page) => {
        const { found } = await waitForActions(page, 'es', 1800);
        const missing = Object.entries(found).filter(([, node]) => !node).map(([key]) => key);
        if (missing.length) {
            const nodes = await page.axTree();
            const visible = nodes.filter((n) => !n.ignored && ACTION_ROLES.has(n.role) && n.name).map((n) => `"${n.name}"`);
            return { ok: false, detail: `missing Spanish labels for ${missing.join(', ')} (actions found: ${visible.join(', ') || 'none'})` };
        }
        return { ok: true };
    });
});

check('Spanish settings controls are labeled in Spanish', async () => {
    return withGame({ lang: 'es', paused: true }, async (page) => {
        const panel = await openSettingsPanel(page, 'es');
        const missing = [!panel.music && 'music volume', !panel.effects && 'effects volume', !panel.shake && 'screen shake'].filter(Boolean);
        if (missing.length) return { ok: false, detail: `missing Spanish labels for ${missing.join(', ')} (controls found: ${describeControls(panel.nodes)})` };
        return { ok: true };
    });
});

check('Spanish mode has no leftover English labels', async () => {
    const texts = [];
    const gather = async (page, where) => {
        const info = await page.evaluate(() => ({ text: document.body.innerText, title: document.title }));
        texts.push({ where, text: info.text });
        texts.push({ where: `${where} title`, text: info.title });
        const nodes = await page.axTree();
        for (const node of nodes) {
            if (!node.ignored && node.name) texts.push({ where: `${where} name`, text: node.name });
        }
    };
    await withGame({ lang: 'es' }, async (page) => {
        await gather(page, 'title');
        await page.clickBackendNode((await page.axTree()).find((n) => !n.ignored && n.backendDOMNodeId && ACTION_ROLES.has(n.role) && /^(jugar|empezar|iniciar)\b/i.test(bare(n.name))).backendDOMNodeId);
        await page.waitForFunction(`(() => { const s = window.paperBoat && window.paperBoat.getState(); return Boolean(s && s.scene === 'game' && s.time > 0.4); })()`, { timeout: 8000 });
        await gather(page, 'game');
        await page.press('Escape');
        await waitPaused(page, true);
        await page.wait(150);
        await gather(page, 'pause');
        const { found } = await waitForActions(page, 'es', 1500);
        if (found.settings) {
            await page.clickBackendNode(found.settings.backendDOMNodeId);
            await page.wait(260);
            await gather(page, 'settings');
        }
    });
    const offenders = [];
    for (const { where, text } of texts) {
        const matches = clean(text).match(ENGLISH_PATTERN) || [];
        for (const word of matches) offenders.push(`"${word}" in ${where}`);
    }
    if (offenders.length) return { ok: false, detail: `${[...new Set(offenders)].slice(0, 5).join('; ')}` };
    return { ok: true };
});

check('Quit to title returns to the title screen', async () => {
    return withGame({}, async (page) => {
        await pauseWithEscape(page, 0.6);
        const { found } = await waitForActions(page, 'en', 1500);
        if (!found.quit) return { ok: false, detail: 'pause screen with a Quit to title action did not open' };
        await page.clickBackendNode(found.quit.backendDOMNodeId);
        try {
            await page.waitForFunction(`(() => { const s = window.paperBoat && window.paperBoat.getState(); return Boolean(s && s.scene === 'title' && s.paused === false); })()`, { timeout: 1800 });
        } catch {
            const s = await stateOf(page);
            return { ok: false, detail: `Quit to title did not reach the title screen (state: ${JSON.stringify(s && { scene: s.scene, paused: s.paused })})` };
        }
        await page.wait(380);
        const later = await stateOf(page);
        if (later.scene !== 'title' || later.time !== 0) return { ok: false, detail: `title screen is not still (scene ${later.scene}, time ${later.time})` };
        const nodes = await page.axTree();
        const play = nodes.find((n) => !n.ignored && n.backendDOMNodeId && ACTION_ROLES.has(n.role) && PLAY_PATTERN.test(bare(n.name)));
        if (!play) return { ok: false, detail: 'title screen after Quit has no Play button with an accessible name' };
        return { ok: true };
    });
});

check('controller Start opens and closes the pause screen', async () => {
    return withGame({ gamepad: true }, async (page) => {
        await startPlaying(page, 0.5);
        await page.evaluate(() => window.__mockGamepad.press(9));
        let opened = true;
        try {
            await page.waitForFunction(`(() => { const s = window.paperBoat && window.paperBoat.getState(); return Boolean(s && s.paused === true); })()`, { timeout: 1300 });
        } catch { opened = false; }
        await page.evaluate(() => window.__mockGamepad.release(9));
        if (!opened) return { ok: false, detail: 'pressing the controller Start button did not open the pause screen' };
        await page.wait(190);
        const { found } = await waitForActions(page, 'en', 1200);
        if (!found.resume) return { ok: false, detail: 'Start paused the game, but the pause screen with actions did not appear' };
        const held = await stateOf(page);
        if (held.paused !== true) return { ok: false, detail: 'holding Start did not leave the pause screen open' };
        await page.evaluate(() => window.__mockGamepad.press(9));
        let closed = true;
        try {
            await page.waitForFunction(`(() => { const s = window.paperBoat && window.paperBoat.getState(); return Boolean(s && s.paused === false); })()`, { timeout: 1300 });
        } catch { closed = false; }
        await page.evaluate(() => window.__mockGamepad.release(9));
        if (!closed) return { ok: false, detail: 'pressing the controller Start button again did not close the pause screen' };
        await page.wait(170);
        const after = await stateOf(page);
        if (after.paused !== false) return { ok: false, detail: 'game did not stay unpaused after Start was released' };
        return { ok: true };
    });
});

check('game time stands still while paused', async () => {
    return withGame({}, async (page) => {
        await pauseWithEscape(page, 0.8);
        const first = await stateOf(page);
        await page.wait(750);
        const second = await stateOf(page);
        if (second.time !== first.time || second.score !== first.score) {
            return { ok: false, detail: `time went ${first.time} to ${second.time} and score ${first.score} to ${second.score} while paused` };
        }
        return { ok: true };
    });
});

check('pause screen leaves the frozen game visible behind it', async () => {
    return withGame({}, async (page) => {
        await pauseWithEscape(page, 0.8);
        const result = await page.evaluate(() => {
            const canvas = document.querySelector('canvas');
            if (!canvas) return { ok: false, reason: 'there is no canvas element' };
            const rect = canvas.getBoundingClientRect();
            const style = getComputedStyle(canvas);
            if (rect.width < innerWidth * 0.5 || rect.height < innerHeight * 0.5) return { ok: false, reason: 'the canvas is smaller than half the view' };
            if (style.display === 'none' || style.visibility !== 'visible' || parseFloat(style.opacity) < 0.9) return { ok: false, reason: 'the canvas is hidden or faded out' };
            let colors = null;
            try {
                const ctx = canvas.getContext('2d');
                if (ctx && canvas.width > 0 && canvas.height > 0) {
                    const seen = new Set();
                    const stepX = canvas.width / 14;
                    const stepY = canvas.height / 14;
                    for (let i = 1; i < 14 && seen.size < 4; i += 1) {
                        for (let j = 1; j < 14 && seen.size < 4; j += 1) {
                            const d = ctx.getImageData(Math.floor(stepX * i), Math.floor(stepY * j), 1, 1).data;
                            seen.add(`${d[0]},${d[1]},${d[2]},${d[3]}`);
                        }
                    }
                    colors = seen.size;
                }
            } catch (error) { colors = null; }
            if (colors !== null && colors < 3) return { ok: false, reason: 'the canvas looks blank' };

            const parse = (value) => {
                const m = /rgba?\(([^)]+)\)/.exec(value);
                if (!m) return null;
                const parts = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
                return { a: parts.length > 3 ? parts[3] : 1 };
            };
            const fix = document.createElement('style');
            fix.textContent = '* { pointer-events: auto !important; }';
            document.head.appendChild(fix);
            const points = [[0.1, 0.86], [0.9, 0.86], [0.1, 0.66], [0.9, 0.66], [0.5, 0.93], [0.22, 0.3], [0.78, 0.3], [0.1, 0.46], [0.9, 0.46]];
            let clear = 0;
            try {
                for (const [fx, fy] of points) {
                    const x = Math.min(innerWidth - 1, Math.max(0, Math.round(innerWidth * fx)));
                    const y = Math.min(innerHeight - 1, Math.max(0, Math.round(innerHeight * fy)));
                    const stack = document.elementsFromPoint(x, y);
                    const canvasAt = stack.indexOf(canvas);
                    if (canvasAt < 0) continue;
                    let covered = 0;
                    let opaque = false;
                    for (let i = 0; i < canvasAt; i += 1) {
                        const s = getComputedStyle(stack[i]);
                        if (s.backgroundImage && s.backgroundImage !== 'none') { opaque = true; break; }
                        const bg = parse(s.backgroundColor);
                        if (!bg || bg.a <= 0.02) continue;
                        const opacity = parseFloat(s.opacity);
                        const alpha = bg.a * (Number.isFinite(opacity) ? opacity : 1);
                        covered = 1 - (1 - covered) * (1 - alpha);
                        if (covered > 0.9) { opaque = true; break; }
                    }
                    if (!opaque) clear += 1;
                }
            } finally {
                fix.remove();
            }
            return { ok: clear >= 3, clear, total: points.length, reason: `only ${clear} of ${points.length} sample points show the canvas through see-through layers` };
        });
        if (!result.ok) return { ok: false, detail: result.reason };
        return { ok: true };
    });
});

check('ordinary text contrast is at least 4.5 to 1 on solid backgrounds', async () => {
    let measured = 0;
    const failures = [];
    const audit = async (page, where) => {
        const result = await contrastAudit(page);
        measured += result.measured;
        for (const failure of result.failures) failures.push(`${where}: "${failure.text}" is ${failure.ratio}:1 (needs ${failure.threshold}, ${failure.foreground} on ${failure.background}, ${failure.fontSize}px)`);
    };
    await withGame({ lang: 'en', width: 1280, height: 720 }, async (page) => {
        await audit(page, 'English title');
        await startPlaying(page, 0.5);
        await audit(page, 'playing');
        await page.press('Escape');
        try { await waitPaused(page, true); } catch { /* audited below as playing if it did not pause */ }
        await page.wait(120);
        await audit(page, 'pause screen');
        const { found } = await waitForActions(page, 'en', 1000);
        if (found.settings) {
            await page.clickBackendNode(found.settings.backendDOMNodeId);
            await page.wait(260);
            await audit(page, 'settings');
        }
    });
    await withGame({ lang: 'es', width: 800, height: 600 }, async (page) => {
        await audit(page, 'Spanish title');
        await page.evaluate(() => {});
    });
    await withGame({ lang: 'es', paused: true, width: 1280, height: 720 }, async (page) => {
        await audit(page, 'Spanish pause screen');
        const { found } = await waitForActions(page, 'es', 1000);
        if (found.settings) {
            await page.clickBackendNode(found.settings.backendDOMNodeId);
            await page.wait(260);
            await audit(page, 'Spanish settings');
        }
    });
    if (measured === 0) return { ok: false, detail: 'no text could be measured automatically' };
    if (failures.length) return { ok: false, detail: `${failures.length} of ${measured} text items fail; ${failures.slice(0, 3).join('; ')}` };
    return { ok: true };
});

async function fitsAt(width, height) {
    const problems = [];
    const measure = async (page, where) => {
        const info = await page.evaluate(() => ({
            root: document.documentElement.scrollWidth,
            body: document.body ? document.body.scrollWidth : 0,
            inner: window.innerWidth,
        }));
        if (info.root > info.inner + 1 || info.body > info.inner + 1) problems.push(`${where}: page is ${Math.max(info.root, info.body)}px wide in a ${info.inner}px view`);
    };
    const wrap = async (options, fn) => withGame({ ...options, width, height }, fn);
    await wrap({ lang: 'en' }, async (page) => {
        await measure(page, 'English title');
        try {
            await startPlaying(page, 0.4);
            await page.press('Escape');
            await waitPaused(page, true, 900);
            await measure(page, 'English pause screen');
            const { found } = await waitForActions(page, 'en', 800);
            if (found.settings) {
                await page.clickBackendNode(found.settings.backendDOMNodeId);
                await page.wait(240);
                await measure(page, 'English settings');
            }
        } catch (error) { /* missing pause screen is reported by other checks */ }
    });
    await wrap({ lang: 'es' }, async (page) => {
        await measure(page, 'Spanish title');
        try {
            await startPlaying(page, 0.4);
            await page.press('Escape');
            await waitPaused(page, true, 900);
            await measure(page, 'Spanish pause screen');
            const { found } = await waitForActions(page, 'es', 800);
            if (found.settings) {
                await page.clickBackendNode(found.settings.backendDOMNodeId);
                await page.wait(240);
                await measure(page, 'Spanish settings');
            }
        } catch (error) { /* missing pause screen is reported by other checks */ }
    });
    return problems.length ? { ok: false, detail: problems.slice(0, 3).join('; ') } : { ok: true };
}

check('fits 800x600 without sideways scrolling', () => fitsAt(800, 600));
check('fits 1280x720 without sideways scrolling', () => fitsAt(1280, 720));

// --------------------------------------------------------- load based checks

function loadChecks() {
    const errors = samples.flatMap((s) => s.errors || []);
    const failed = samples.flatMap((s) => s.failed || []);
    const outside = samples.flatMap((s) => s.outside || []);
    check('loads with no console errors', async () => {
        if (!samples.length) return { ok: false, detail: 'no page loaded' };
        if (!errors.length) return { ok: true };
        return { ok: false, detail: `${errors.length} error(s): ${errors.slice(0, 3).map((e) => `${e.type}: ${e.text}`).join(' | ')}` };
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

async function main() {
    server = await startStaticServer(appRoot);
    browser = await launchBrowser();
    // Plain loads first so the load checks have something to report even when
    // the page fails to start a game.
    for (const lang of ['en', 'es']) {
        for (const [width, height] of [[800, 600], [1280, 720]]) {
            try {
                await withGame({ lang, width, height }, async (page) => { await page.wait(120); });
            } catch (error) { /* noted by the load checks */ }
        }
    }
    // Load checks read the samples after everything ran, so collect them at
    // the end.
    await runChecks();
    loadChecks();
    for (const item of checks.slice(-3)) await runOne(item);
}

const results = [];
const LOAD_CHECK_NAMES = ['loads with no console errors', 'makes no failed requests', 'makes no outside requests'];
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

async function runChecks() {
    for (const item of checks) await runOne(item);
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
    // Nothing ran: still print one FAIL line per check.
    const all = [...checks.map((item) => item.name), ...LOAD_CHECK_NAMES];
    const already = results.length;
    for (let i = already; i < all.length; i += 1) print(all[i], false, startupError);
}
const failed = results.filter((ok) => !ok).length;
if (startupError || failed) process.exit(1);
