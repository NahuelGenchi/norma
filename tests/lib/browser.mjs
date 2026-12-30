// Small browser helper for the test tasks. Node 22 alone: no packages.
//
// It starts a static file server for a folder on 127.0.0.1 with a free port,
// starts `google-chrome --headless=new` with a temporary profile folder that is
// removed afterwards, and talks to it over the DevTools protocol with Node's
// built-in WebSocket. Every wait has a limit of at most 30 seconds, no visible
// window is opened, and the browser and server are closed by the handles this
// module created, also when something throws.
//
//   import { startStaticServer, launchBrowser } from '../../lib/browser.mjs';
//
//   const server = await startStaticServer('/some/folder');
//   const browser = await launchBrowser();
//   try {
//     const page = await browser.newPage();
//     await page.goto(server.url + '/index.html', { width: 1280, height: 720 });
//     console.log(await page.evaluate(() => document.title));
//     await page.press('Escape');
//     console.log(page.consoleErrors(), page.failedRequests(), page.outsideRequests());
//     console.log(await page.axTree());
//     await page.screenshot({ path: 'shot.png', fullPage: true });
//     await page.close();
//   } finally {
//     await browser.close();
//     await server.close();
//   }
//
// startStaticServer(folder, options?)
//   Serves files under `folder` (GET and HEAD only, no caching) on
//   127.0.0.1 with an operating system picked free port. A request for a
//   folder path serves its index.html. A missing /favicon.ico answers 204 so
//   the browser's own favicon request does not count as a failed request;
//   any other missing file answers 404. Returns { url, origin, port, root,
//   close() }.
//
// launchBrowser(options?)
//   options.chrome    path of the Chrome binary (default: CHROME or google-chrome)
//   options.timeout   startup limit in milliseconds (default 15000, max 30000)
//   Returns { newPage(options?), close() }.
//
// browser.newPage(options?)
//   Opens a new tab at about:blank. options: { width, height, darkMode, print,
//   timeout }. Returns a Page.
//
// Page methods:
//   goto(url, { width, height, darkMode, print, settle, timeout })
//        Navigates and waits for the load event. width/height default to the
//        page's current viewport (1280x720 at first). settle (default true)
//        waits two animation frames after load.
//   reload({ timeout })        Reloads and waits for load.
//   setViewport(width, height) Sets the layout viewport (deviceScaleFactor 1).
//   setDarkMode(enabled)       Emulates prefers-color-scheme dark or light.
//   setPrint(enabled)          Emulates print or screen media.
//   evaluate(fnOrString)       Runs in the page, awaits promises, returns a
//                              JSON value. A function is called as fn().
//   waitForFunction(fnOrString, { timeout })  Polls until the result is truthy.
//   wait(ms)                   Sleeps, at most 30000 ms.
//   press(key, { times, delay, modifiers })  Sends a real key press. Keys:
//        Escape, Tab, Enter, Backspace, Delete, Space (' '), ArrowLeft,
//        ArrowRight, ArrowUp, ArrowDown, Home, End, PageUp, PageDown,
//        F1..F12, single letters and digits. modifiers: ['Alt', 'Control',
//        'Meta', 'Shift'].
//   mouseMove(x, y), mouseClick(x, y, { button, clickCount })
//   clickBackendNode(backendNodeId)  Scrolls the node into view and clicks
//        the middle of its box with the mouse.
//   addInitScript(fnOrString)  Runs a script in the page before its own
//        scripts, on every navigation of this tab.
//   axTree()                   Returns the full accessibility tree as plain
//        objects: { role, name, backendDOMNodeId, ignored, focused, checked,
//        disabled, value, properties }. role and name are strings.
//   focusedAX()                The focused control from axTree() (not the
//        page root), or null when the page itself has focus.
//   consoleMessages()          [{ type, text }] for every console call,
//        uncaught exception and browser log entry seen on this page.
//   consoleErrors()            [{ type, text }] errors only: console.error,
//        failed console.assert, uncaught exceptions, browser log errors that
//        are not network errors.
//   requests()                 [{ url, method, type }] for every request.
//   failedRequests()           [{ url, status?, error? }] for HTTP status 400
//        and up and for network failures (canceled loads are left out).
//   outsideRequests()          Request URLs that are not under the origin of
//        the page's first navigation and not data:, blob: or about: URLs.
//   screenshot({ path, fullPage })  Saves a PNG of the viewport or of the
//        whole page; returns the PNG buffer. Creates parent folders.
//   close()                    Closes the tab. Keeps the recorded lists.
//
// All lists start empty when a Page is created and are kept after close().
//
// contrastAudit(page)
//   Measures text contrast in the current state of the page, for every
//   visible text node the browser can compute. It returns
//   { measured, failures } where failures are { text, ratio, threshold,
//   foreground, background, fontSize, fontWeight, tag } and measured counts
//   the text items checked. Ordinary text needs 4.5 to 1 and large text
//   (24 px, or 18.66 px bold and up) needs 3 to 1. Only text whose background
//   is a solid color is measured: text over a canvas, image, video, gradient,
//   SVG or translucent layer, and text covered by another layer, is left out
//   and should be looked at by hand. Text drawn on canvas, in SVG, or in
//   ::before and ::after pseudo-elements is not measured. Offscreen text is
//   scrolled into view for measuring and the scroll position is put back.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';

const MAX_WAIT = 30000;
const clampWait = (ms, fallback = 10000) => Math.max(1, Math.min(Number.isFinite(ms) ? ms : fallback, MAX_WAIT));
const sleep = (ms) => new Promise((r) => setTimeout(r, clampWait(ms)));
const withTimeout = (promise, ms, message) => {
    let timer;
    const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), clampWait(ms)); });
    return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
};

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/plain; charset=utf-8',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.wasm': 'application/wasm',
};

// ---------------------------------------------------------------- file server

export async function startStaticServer(folder, options = {}) {
    const root = resolve(folder);
    if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`startStaticServer: not a folder: ${folder}`);
    const sockets = new Set();
    const server = createServer((req, res) => {
        const send = (status, headers = {}, body = null) => {
            res.writeHead(status, { 'Cache-Control': 'no-store', ...headers });
            res.end(req.method === 'HEAD' ? undefined : body);
        };
        try {
            if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { Allow: 'GET, HEAD' }, 'Method not allowed');
            const url = new URL(req.url, 'http://127.0.0.1');
            let pathname;
            try { pathname = decodeURIComponent(url.pathname); } catch { return send(400, {}, 'Bad request'); }
            if (pathname.includes('\0')) return send(400, {}, 'Bad request');
            const relative = normalize(pathname).replace(/^([/\\])+/, '');
            let file = resolve(root, relative);
            if (file !== root && !file.startsWith(root + sep)) return send(403, {}, 'Forbidden');
            if (existsSync(file) && statSync(file).isDirectory()) {
                if (!pathname.endsWith('/')) {
                    res.writeHead(301, { Location: url.pathname + '/' + url.search });
                    return res.end();
                }
                file = join(file, 'index.html');
            }
            if (!existsSync(file) || !statSync(file).isFile()) {
                if (pathname === '/favicon.ico') return send(204);
                return send(404, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Not found');
            }
            const body = readFileSync(file);
            send(200, {
                'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
                'Content-Length': body.length,
            }, body);
        } catch (error) {
            send(500, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Server error: ' + error.message);
        }
    });
    server.on('connection', (socket) => {
        sockets.add(socket);
        socket.on('close', () => sockets.delete(socket));
    });
    await new Promise((resolveListen, reject) => {
        server.once('error', reject);
        server.listen(0, options.host || '127.0.0.1', resolveListen);
    });
    const { port } = server.address();
    const origin = `http://127.0.0.1:${port}`;
    let closed = false;
    return {
        url: origin,
        origin,
        port,
        root,
        async close() {
            if (closed) return;
            closed = true;
            for (const socket of sockets) socket.destroy();
            await new Promise((r) => server.close(() => r()));
        },
    };
}

// ------------------------------------------------------------------ devtools

class Connection {
    constructor(ws) {
        this.ws = ws;
        this.nextId = 1;
        this.pending = new Map();
        this.listeners = new Set();
        this.closed = false;
        ws.addEventListener('message', (event) => {
            let message;
            try { message = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data)); } catch { return; }
            if (message.id !== undefined) {
                const entry = this.pending.get(message.id);
                if (!entry) return;
                this.pending.delete(message.id);
                clearTimeout(entry.timer);
                if (message.error) entry.reject(new Error(`${entry.method}: ${message.error.message || JSON.stringify(message.error)}`));
                else entry.resolve(message.result ?? {});
                return;
            }
            for (const listener of [...this.listeners]) listener(message);
        });
        ws.addEventListener('close', () => {
            this.closed = true;
            for (const entry of this.pending.values()) {
                clearTimeout(entry.timer);
                entry.reject(new Error(`${entry.method}: connection closed`));
            }
            this.pending.clear();
        });
        ws.addEventListener('error', () => { /* handled by close and pending timeouts */ });
    }
    on(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    send(method, params = {}, sessionId, timeout = 15000) {
        if (this.closed) return Promise.reject(new Error(`${method}: connection closed`));
        const id = this.nextId++;
        return new Promise((resolveSend, reject) => {
            const timer = setTimeout(() => {
                this.pending.delete(id);
                reject(new Error(`${method}: timed out after ${clampWait(timeout)} ms`));
            }, clampWait(timeout));
            this.pending.set(id, { resolve: resolveSend, reject, timer, method });
            const payload = { id, method, params };
            if (sessionId) payload.sessionId = sessionId;
            try { this.ws.send(JSON.stringify(payload)); } catch (error) {
                this.pending.delete(id);
                clearTimeout(timer);
                reject(error);
            }
        });
    }
    close() {
        try { this.ws.close(); } catch { /* already closed */ }
    }
}

function findChrome(preferred) {
    const names = preferred ? [preferred] : [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean);
    for (const name of names) {
        if (name.includes('/')) { if (existsSync(name)) return name; continue; }
        for (const dir of (process.env.PATH || '').split(':')) {
            if (dir && existsSync(join(dir, name))) return join(dir, name);
        }
    }
    throw new Error('launchBrowser: Chrome not found (set CHROME or pass options.chrome)');
}

const CHROME_ARGS = [
    '--headless=new',
    // Chrome cannot start its own sandbox inside tests/lib/sandbox.mjs, which already contains it.
    ...(process.env.SEALED_BOX === '1' ? ['--no-sandbox'] : []),
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-sync',
    '--disable-default-apps',
    '--disable-component-update',
    '--disable-background-networking',
    '--disable-client-side-phishing-detection',
    '--disable-domain-reliability',
    '--disable-features=Translate,MediaRouter,OptimizationHints,InterestFeedContentSuggestions,AutofillServerCommunication,CalculateNativeWinOcclusion',
    '--metrics-recording-only',
    '--password-store=basic',
    '--use-mock-keychain',
    '--mute-audio',
    '--disable-dev-shm-usage',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--allow-file-access-from-files=false',
    '--hide-crash-restore-bubble',
];

export async function launchBrowser(options = {}) {
    const chrome = findChrome(options.chrome);
    const userDataDir = mkdtempSync(join(tmpdir(), 'browser-helper-'));
    const timeout = clampWait(options.timeout, 15000);
    const child = spawn(chrome, [...CHROME_ARGS, `--user-data-dir=${userDataDir}`, 'about:blank'], {
        detached: true,
        stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk.toString()).slice(-4000); });
    let exited = false;
    const exitPromise = new Promise((r) => child.once('exit', () => { exited = true; r(); }));
    let ws = null;
    let connection = null;
    let closed = false;
    const pages = new Set();

    const killGroup = (signal) => {
        try { process.kill(-child.pid, signal); } catch { /* group already gone */ }
        try { child.kill(signal); } catch { /* already gone */ }
    };

    const cleanup = async () => {
        if (closed) return;
        closed = true;
        try { if (connection && !connection.closed) await connection.send('Browser.close', {}, undefined, 1500).catch(() => {}); } catch { /* ignore */ }
        connection?.close();
        try { ws?.close(); } catch { /* ignore */ }
        if (!exited) {
            const done = await Promise.race([exitPromise.then(() => true), sleep(1500).then(() => false)]);
            if (!done) {
                killGroup('SIGTERM');
                const stopped = await Promise.race([exitPromise.then(() => true), sleep(1500).then(() => false)]);
                if (!stopped) {
                    killGroup('SIGKILL');
                    await Promise.race([exitPromise, sleep(1000)]);
                }
            }
        }
        // Chrome can keep a profile file open for a moment after exit.
        for (let attempt = 0; attempt < 5; attempt++) {
            try { rmSync(userDataDir, { recursive: true, force: true }); break; } catch { await sleep(120); }
        }
    };

    try {
        const portFile = join(userDataDir, 'DevToolsActivePort');
        const deadline = Date.now() + timeout;
        let portInfo = null;
        while (Date.now() < deadline) {
            if (exited) throw new Error(`Chrome exited before it was ready. ${stderr.trim().split('\n').slice(-3).join(' | ')}`);
            if (existsSync(portFile)) {
                const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n');
                if (port && path) { portInfo = { port, path }; break; }
            }
            await sleep(50);
        }
        if (!portInfo) throw new Error(`Chrome did not open its debugging port in ${timeout} ms. ${stderr.trim().split('\n').slice(-3).join(' | ')}`);
        ws = new WebSocket(`ws://127.0.0.1:${portInfo.port}${portInfo.path}`);
        await withTimeout(new Promise((resolveOpen, reject) => {
            ws.addEventListener('open', resolveOpen, { once: true });
            ws.addEventListener('error', () => reject(new Error('Could not connect to Chrome DevTools')), { once: true });
        }), timeout, 'Chrome DevTools connection timed out');
        connection = new Connection(ws);
    } catch (error) {
        await cleanup();
        throw error;
    }

    return {
        async newPage(pageOptions = {}) {
            if (closed) throw new Error('newPage: browser is closed');
            const page = new Page(connection, pageOptions);
            await page._init();
            pages.add(page);
            page._onClosed = () => pages.delete(page);
            return page;
        },
        async close() {
            await cleanup();
        },
    };
}

// ---------------------------------------------------------------------- page

const MODIFIER_BITS = { Alt: 1, Control: 2, Meta: 4, Shift: 8 };

function keyDefinition(key, shift) {
    const special = {
        Escape: { key: 'Escape', code: 'Escape', vk: 27 },
        Tab: { key: 'Tab', code: 'Tab', vk: 9 },
        Enter: { key: 'Enter', code: 'Enter', vk: 13, text: '\r' },
        Backspace: { key: 'Backspace', code: 'Backspace', vk: 8 },
        Delete: { key: 'Delete', code: 'Delete', vk: 46 },
        ' ': { key: ' ', code: 'Space', vk: 32, text: ' ' },
        Space: { key: ' ', code: 'Space', vk: 32, text: ' ' },
        ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', vk: 37 },
        ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 },
        ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 },
        ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 },
        Home: { key: 'Home', code: 'Home', vk: 36 },
        End: { key: 'End', code: 'End', vk: 35 },
        PageUp: { key: 'PageUp', code: 'PageUp', vk: 33 },
        PageDown: { key: 'PageDown', code: 'PageDown', vk: 34 },
        Insert: { key: 'Insert', code: 'Insert', vk: 45 },
        Shift: { key: 'Shift', code: 'ShiftLeft', vk: 16 },
    };
    if (special[key]) return special[key];
    const fn = /^F(\d{1,2})$/.exec(key);
    if (fn && Number(fn[1]) >= 1 && Number(fn[1]) <= 12) {
        const n = Number(fn[1]);
        return { key: `F${n}`, code: `F${n}`, vk: 111 + n };
    }
    if (/^[a-zA-Z]$/.test(key)) {
        const upper = key.toUpperCase();
        const letter = shift ? upper : key.toLowerCase();
        return { key: letter, code: `Key${upper}`, vk: upper.charCodeAt(0), text: letter };
    }
    if (/^[0-9]$/.test(key)) return { key, code: `Digit${key}`, vk: key.charCodeAt(0), text: key };
    const punctuation = { '-': [189, 'Minus'], '=': [187, 'Equal'], '[': [219, 'BracketLeft'], ']': [221, 'BracketRight'], '\\': [220, 'Backslash'], ';': [186, 'Semicolon'], "'": [222, 'Quote'], ',': [188, 'Comma'], '.': [190, 'Period'], '/': [191, 'Slash'] };
    if (punctuation[key]) return { key, code: punctuation[key][1], vk: punctuation[key][0], text: key };
    throw new Error(`press: unknown key "${key}"`);
}

class Page {
    constructor(connection, options = {}) {
        this.connection = connection;
        this.options = options;
        this.width = options.width || 1280;
        this.height = options.height || 720;
        this.darkMode = Boolean(options.darkMode);
        this.print = Boolean(options.print);
        this.timeout = clampWait(options.timeout, 15000);
        this.sessionId = null;
        this.targetId = null;
        this.messages = [];
        this.requestsList = [];
        this.failed = [];
        this.requestUrls = new Map();
        this.pageOrigin = null;
        this.eventWaiters = new Set();
        this.closed = false;
        this._onClosed = null;
        this._unlisten = null;
    }

    async _init() {
        const { targetId } = await this.connection.send('Target.createTarget', { url: 'about:blank' });
        this.targetId = targetId;
        const { sessionId } = await this.connection.send('Target.attachToTarget', { targetId, flatten: true });
        this.sessionId = sessionId;
        this._unlisten = this.connection.on((message) => this._event(message));
        await this._send('Page.enable');
        await this._send('Runtime.enable');
        await this._send('Log.enable');
        await this._send('Network.enable', { maxPostDataSize: 0 });
        await this._send('DOM.enable');
        await this._send('Emulation.setDeviceMetricsOverride', { width: this.width, height: this.height, deviceScaleFactor: 1, mobile: false });
        await this._applyMedia();
    }

    async _send(method, params = {}, timeout = 15000) {
        return this.connection.send(method, params, this.sessionId, timeout);
    }

    _event(message) {
        if (message.sessionId !== this.sessionId) return;
        const { method, params } = message;
        if (method === 'Page.javascriptDialogOpening') {
            // Never let an alert or confirm block the checks.
            this._send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
            return;
        }
        if (method === 'Runtime.consoleAPICalled') {
            const text = (params.args || []).map((arg) => {
                if (arg.value !== undefined) return typeof arg.value === 'string' ? arg.value : JSON.stringify(arg.value);
                return arg.description ?? arg.unserializableValue ?? arg.type ?? '';
            }).join(' ');
            this.messages.push({ type: params.type, text });
        } else if (method === 'Runtime.exceptionThrown') {
            const details = params.exceptionDetails || {};
            const text = details.exception?.description || details.text || 'Uncaught exception';
            this.messages.push({ type: 'exception', text: `${text}${details.url ? ` (${details.url}:${details.lineNumber})` : ''}` });
        } else if (method === 'Log.entryAdded') {
            const entry = params.entry || {};
            this.messages.push({ type: `log-${entry.level || 'info'}`, text: `${entry.text || ''}${entry.url ? ` (${entry.url})` : ''}`, source: entry.source });
        } else if (method === 'Network.requestWillBeSent') {
            const { requestId, request } = params;
            this.requestUrls.set(requestId, request.url);
            this.requestsList.push({ url: request.url, method: request.method, type: params.type || '' });
        } else if (method === 'Network.responseReceived') {
            if (params.response && params.response.status >= 400) {
                this.failed.push({ url: params.response.url, status: params.response.status });
            }
        } else if (method === 'Network.loadingFailed') {
            if (!params.canceled) {
                this.failed.push({ url: this.requestUrls.get(params.requestId) || '(unknown)', error: params.errorText || 'failed' });
            }
        }
        for (const waiter of [...this.eventWaiters]) waiter(method, params);
    }

    _waitForEvent(method, timeout) {
        return new Promise((resolveWait, rejectWait) => {
            const waiter = (name, params) => {
                if (name !== method) return;
                cleanup();
                resolveWait(params);
            };
            const timer = setTimeout(() => {
                cleanup();
                rejectWait(new Error(`Timed out after ${clampWait(timeout)} ms waiting for ${method}`));
            }, clampWait(timeout));
            const cleanup = () => { clearTimeout(timer); this.eventWaiters.delete(waiter); };
            this.eventWaiters.add(waiter);
        });
    }

    _applyMedia() {
        const features = [{ name: 'prefers-color-scheme', value: this.darkMode ? 'dark' : 'light' }];
        return this._send('Emulation.setEmulatedMedia', { media: this.print ? 'print' : 'screen', features });
    }

    async goto(url, options = {}) {
        if (typeof url === 'string' && !/^[a-z][a-z0-9+.-]*:/i.test(url)) {
            throw new Error('goto: pass a complete URL, for example server.url + "/index.html"');
        }
        const timeout = clampWait(options.timeout, this.timeout);
        if (options.width || options.height) await this.setViewport(options.width || this.width, options.height || this.height);
        if (options.darkMode !== undefined) this.darkMode = Boolean(options.darkMode);
        if (options.print !== undefined) this.print = Boolean(options.print);
        await this._applyMedia();
        if (!this.pageOrigin && /^https?:/i.test(url)) {
            try { this.pageOrigin = new URL(url).origin; } catch { /* keep null */ }
        }
        const loaded = this._waitForEvent('Page.loadEventFired', timeout);
        loaded.catch(() => {});
        await this._send('Page.navigate', { url }, timeout);
        await loaded;
        if (options.settle !== false) {
            await this.evaluate(`new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`).catch(() => {});
        }
    }

    async reload(options = {}) {
        const timeout = clampWait(options.timeout, this.timeout);
        const loaded = this._waitForEvent('Page.loadEventFired', timeout);
        loaded.catch(() => {});
        await this._send('Page.reload', {}, timeout);
        await loaded;
    }

    async setViewport(width, height) {
        this.width = Math.round(width);
        this.height = Math.round(height);
        await this._send('Emulation.setDeviceMetricsOverride', { width: this.width, height: this.height, deviceScaleFactor: 1, mobile: false });
    }

    async setDarkMode(enabled) {
        this.darkMode = Boolean(enabled);
        await this._applyMedia();
    }

    async setPrint(enabled) {
        this.print = Boolean(enabled);
        await this._applyMedia();
    }

    async evaluate(fnOrString) {
        const expression = typeof fnOrString === 'function' ? `(${fnOrString.toString()})()` : String(fnOrString);
        const result = await this._send('Runtime.evaluate', {
            expression,
            returnByValue: true,
            awaitPromise: true,
            userGesture: true,
            replMode: false,
        }, 20000).catch(async (error) => {
            // A navigation can drop the context; retry once shortly after.
            if (!/context|Cannot find|navigat/i.test(error.message)) throw error;
            await sleep(150);
            return this._send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }, 20000);
        });
        if (result.exceptionDetails) {
            const details = result.exceptionDetails;
            const text = details.exception?.description || details.text || 'evaluation failed';
            throw new Error(`evaluate: ${text}`);
        }
        const remote = result.result || {};
        if (remote.type === 'undefined') return undefined;
        return remote.value !== undefined ? remote.value : remote.unserializableValue;
    }

    async waitForFunction(fnOrString, options = {}) {
        const expression = typeof fnOrString === 'function' ? `Boolean((${fnOrString.toString()})())` : `Boolean(${fnOrString})`;
        const timeout = clampWait(options.timeout, 10000);
        const deadline = Date.now() + timeout;
        let lastError = null;
        for (;;) {
            try {
                const value = await this.evaluate(expression);
                if (value) return value;
                lastError = null;
            } catch (error) {
                lastError = error;
            }
            if (Date.now() >= deadline) throw new Error(`waitForFunction timed out after ${timeout} ms${lastError ? `: ${lastError.message}` : ''}`);
            await sleep(options.interval || 60);
        }
    }

    async wait(ms) {
        await sleep(ms);
    }

    async press(key, options = {}) {
        const modifiers = (options.modifiers || []).map((name) => MODIFIER_BITS[name] ?? 0).reduce((a, b) => a | b, 0);
        const def = keyDefinition(key, Boolean(modifiers & MODIFIER_BITS.Shift));
        const times = Math.max(1, Math.min(options.times || 1, 100));
        for (let i = 0; i < times; i++) {
            const down = {
                key: def.key,
                code: def.code,
                windowsVirtualKeyCode: def.vk,
                nativeVirtualKeyCode: def.vk,
                modifiers,
            };
            if (def.text !== undefined) {
                await this._send('Input.dispatchKeyEvent', { type: 'keyDown', ...down, text: def.text, unmodifiedText: def.text });
            } else {
                await this._send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...down });
            }
            await this._send('Input.dispatchKeyEvent', { type: 'keyUp', ...down });
            if (options.delay && i < times - 1) await sleep(options.delay);
        }
    }

    async mouseMove(x, y) {
        await this._send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', pointerType: 'mouse' });
    }

    async mouseClick(x, y, options = {}) {
        const button = options.button || 'left';
        const clickCount = options.clickCount || 1;
        await this.mouseMove(x, y);
        for (let count = 1; count <= clickCount; count++) {
            await this._send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons: button === 'left' ? 1 : button === 'right' ? 2 : 4, clickCount: count, pointerType: 'mouse' });
            await this._send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: count, pointerType: 'mouse' });
        }
    }

    async clickBackendNode(backendNodeId) {
        if (!backendNodeId) throw new Error('clickBackendNode: no backendNodeId');
        await this._send('DOM.scrollIntoViewIfNeeded', { backendNodeId }).catch(() => {});
        const { model } = await this._send('DOM.getBoxModel', { backendNodeId });
        const q = model.border;
        const xs = [q[0], q[2], q[4], q[6]];
        const ys = [q[1], q[3], q[5], q[7]];
        const x = (Math.min(...xs) + Math.max(...xs)) / 2;
        const y = (Math.min(...ys) + Math.max(...ys)) / 2;
        await this.mouseClick(x, y);
        return { x, y };
    }

    async addInitScript(fnOrString) {
        const source = typeof fnOrString === 'function' ? `(${fnOrString.toString()})();` : String(fnOrString);
        const { identifier } = await this._send('Page.addScriptToEvaluateOnNewDocument', { source });
        return identifier;
    }

    async axTree() {
        const { nodes = [] } = await this._send('Accessibility.getFullAXTree', {}, 20000);
        return nodes.map((node) => {
            const props = {};
            for (const prop of node.properties || []) props[prop.name] = prop.value?.value;
            let name = node.name?.value ?? '';
            if (typeof name !== 'string') name = String(name);
            return {
                nodeId: node.nodeId,
                role: node.role?.value ?? '',
                name: name.trim(),
                backendDOMNodeId: node.backendDOMNodeId || null,
                ignored: Boolean(node.ignored),
                ignoredReasons: (node.ignoredReasons || []).map((r) => r.name),
                focused: props.focused === true,
                checked: props.checked,
                disabled: props.disabled === true,
                value: node.value?.value,
                properties: props,
            };
        });
    }

    async focusedAX() {
        const nodes = await this.axTree();
        return nodes.find((node) => node.focused && !node.ignored && node.role !== 'RootWebArea') || null;
    }

    consoleMessages() {
        return this.messages.map(({ type, text }) => ({ type, text }));
    }

    consoleErrors() {
        return this.messages
            .filter((m) => m.type === 'error' || m.type === 'assert' || m.type === 'exception' || (m.type === 'log-error' && m.source !== 'network'))
            .map(({ type, text }) => ({ type, text }));
    }

    requests() {
        return this.requestsList.map((r) => ({ ...r }));
    }

    failedRequests() {
        return this.failed.map((f) => ({ ...f }));
    }

    outsideRequests() {
        const seen = new Set();
        const outside = [];
        for (const { url } of this.requestsList) {
            if (seen.has(url)) continue;
            seen.add(url);
            if (/^(data|blob|about):/i.test(url)) continue;
            if (this.pageOrigin && url.startsWith(this.pageOrigin + '/')) continue;
            if (this.pageOrigin && url === this.pageOrigin) continue;
            outside.push(url);
        }
        return outside;
    }

    async screenshot(options = {}) {
        const params = { format: 'png', fromSurface: true };
        let restore = null;
        if (options.fullPage) {
            // A classic scrollbar takes about 15 px from the layout width, and
            // the capture happens without it, which shifts or clips the right
            // edge. Hide the scrollbar for the measure and the capture, and put
            // everything back afterwards.
            const frame = `new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`;
            restore = async () => {
                await this.evaluate(`(() => { const s = document.getElementById('__fullpage_shot_style__'); if (s) s.remove(); return true; })()`).catch(() => {});
                await this.evaluate(frame).catch(() => {});
            };
            try {
                await this.evaluate(`(() => {
                    let s = document.getElementById('__fullpage_shot_style__');
                    if (!s) { s = document.createElement('style'); s.id = '__fullpage_shot_style__'; (document.head || document.documentElement).appendChild(s); }
                    s.textContent = 'html, body { scrollbar-width: none !important; }';
                    return true;
                })()`);
                await this.evaluate(frame);
            } catch { /* try the capture anyway */ }
            const metrics = await this._send('Page.getLayoutMetrics');
            const size = metrics.cssContentSize || metrics.contentSize;
            const width = Math.max(1, Math.ceil(size.width));
            const height = Math.max(1, Math.min(Math.ceil(size.height), 16000));
            params.captureBeyondViewport = true;
            params.clip = { x: 0, y: 0, width, height, scale: 1 };
        }
        let data;
        try {
            ({ data } = await this._send('Page.captureScreenshot', params, 25000));
        } finally {
            if (restore) await restore();
        }
        const buffer = Buffer.from(data, 'base64');
        if (options.path) {
            mkdirSync(dirname(resolve(options.path)), { recursive: true });
            writeFileSync(options.path, buffer);
        }
        return buffer;
    }

    async close() {
        if (this.closed) return;
        this.closed = true;
        this._unlisten?.();
        this._onClosed?.();
        try {
            if (this.targetId) await this.connection.send('Target.closeTarget', { targetId: this.targetId }, undefined, 3000);
        } catch { /* browser may already be closed */ }
    }
}

// ------------------------------------------------------------ contrast audit

export async function contrastAudit(page) {
    return page.evaluate(contrastInPage);
}

function contrastInPage() {
    const parseColor = (value) => {
        if (typeof value !== 'string') return null;
        const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
        if (hex) {
            const n = parseInt(hex[1], 16);
            return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
        }
        const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(value.trim());
        if (!m) return null;
        let alpha = 1;
        if (m[4] !== undefined) alpha = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
        const channels = [Number(m[1]), Number(m[2]), Number(m[3]), alpha];
        if (!channels.every((n) => Number.isFinite(n))) return null;
        return [channels[0], channels[1], channels[2], Math.max(0, Math.min(1, alpha))];
    };
    const over = (top, bottom) => {
        const a = top[3];
        return [top[0] * a + bottom[0] * (1 - a), top[1] * a + bottom[1] * (1 - a), top[2] * a + bottom[2] * (1 - a), 1];
    };
    const luminance = (color) => {
        const channel = (v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * channel(color[0]) + 0.7152 * channel(color[1]) + 0.0722 * channel(color[2]);
    };
    const contrast = (a, b) => {
        const l1 = luminance(a);
        const l2 = luminance(b);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const rgb = (color) => `rgb(${Math.round(color[0])}, ${Math.round(color[1])}, ${Math.round(color[2])})`;
    const REPLACED = new Set(['CANVAS', 'IMG', 'VIDEO', 'PICTURE', 'IFRAME', 'OBJECT', 'EMBED', 'AUDIO', 'MAP']);
    const SKIP_PARENTS = 'script, style, noscript, template, title, option, optgroup, select, head, svg, math';
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const startScrollX = window.scrollX;
    const startScrollY = window.scrollY;
    const failures = [];
    const seen = new Set();
    let measured = 0;

    const inspect = (textNode) => {
        const element = textNode.parentElement;
        if (!element) return;
        if (element.closest(SKIP_PARENTS)) return;
        if (element.matches(':disabled')) return;
        const style = getComputedStyle(element);
        if (style.visibility !== 'visible' || style.display === 'none') return;
        if (parseFloat(style.fontSize) < 1) return;
        const range = document.createRange();
        range.selectNodeContents(textNode);
        let rects = [...range.getClientRects()].filter((r) => r.width >= 2 && r.height >= 2);
        if (!rects.length) return;
        const inView = (r) => Math.min(r.right, viewportWidth) - Math.max(r.left, 0) >= 2 && Math.min(r.bottom, viewportHeight) - Math.max(r.top, 0) >= 2;
        if (!rects.some(inView)) {
            element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
            rects = [...range.getClientRects()].filter((r) => r.width >= 2 && r.height >= 2);
        }
        for (const rect of rects) {
            if (!inView(rect)) continue;
            const x = (Math.max(rect.left, 0) + Math.min(rect.right, viewportWidth)) / 2;
            const y = (Math.max(rect.top, 0) + Math.min(rect.bottom, viewportHeight)) / 2;
            if (x < 0 || y < 0 || x >= viewportWidth || y >= viewportHeight) continue;
            const stack = document.elementsFromPoint(x, y);
            if (!stack.length) continue;
            const chain = [];
            for (let node = element; node; node = node.parentElement) chain.push(node);
            let anchorIndex = -1;
            let anchorChain = -1;
            for (let i = 0; i < chain.length && anchorIndex < 0; i += 1) {
                const index = stack.indexOf(chain[i]);
                if (index >= 0) { anchorIndex = i; anchorChain = index; }
            }
            if (anchorIndex < 0 || anchorChain < 0) continue;
            // Anything painted above the text with a visible background or an image
            // means the text does not sit on a solid color.
            let covered = false;
            for (let i = 0; i < anchorChain; i += 1) {
                const layer = stack[i];
                const layerStyle = getComputedStyle(layer);
                const layerBg = parseColor(layerStyle.backgroundColor);
                if ((layerBg && layerBg[3] > 0.02) || layerStyle.backgroundImage !== 'none' || REPLACED.has(layer.tagName)) { covered = true; break; }
            }
            if (covered) continue;

            const layers = [...chain.slice(0, anchorIndex), ...stack.slice(anchorChain)];
            const collected = [];
            let bottom = null;
            let solid = true;
            for (const layer of layers) {
                if (layer.namespaceURI && layer.namespaceURI.includes('svg')) { solid = false; break; }
                if (REPLACED.has(layer.tagName)) { solid = false; break; }
                const layerStyle = getComputedStyle(layer);
                if (parseFloat(layerStyle.opacity) < 0.999 || layerStyle.filter !== 'none' || layerStyle.mixBlendMode !== 'normal') { solid = false; break; }
                if (layerStyle.backgroundImage && layerStyle.backgroundImage !== 'none') { solid = false; break; }
                const bg = parseColor(layerStyle.backgroundColor);
                if (!bg) { solid = false; break; }
                if (bg[3] > 0.001) {
                    if (bg[3] < 0.999 && layerStyle.backdropFilter && layerStyle.backdropFilter !== 'none') { solid = false; break; }
                    collected.push(bg);
                    if (bg[3] >= 0.999) { bottom = bg; collected.pop(); break; }
                }
            }
            if (!solid) continue;
            if (!bottom) bottom = [255, 255, 255, 1];
            let background = bottom;
            for (let i = collected.length - 1; i >= 0; i -= 1) background = over(collected[i], background);

            const fg = parseColor(style.color);
            if (!fg || fg[3] < 0.05) continue;
            const foreground = fg[3] < 0.999 ? over(fg, background) : fg;
            const ratio = contrast(foreground, background);
            const fontSize = parseFloat(style.fontSize);
            const weightValue = style.fontWeight === 'bold' ? 700 : style.fontWeight === 'normal' ? 400 : parseInt(style.fontWeight, 10) || 400;
            const large = fontSize >= 24 || (fontSize >= 18.66 && weightValue >= 700);
            const threshold = large ? 3 : 4.5;
            const text = (textNode.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 48);
            measured += 1;
            if (ratio + 0.005 < threshold) {
                const key = `${text}|${Math.round(ratio * 100)}|${rgb(foreground)}|${rgb(background)}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    failures.push({
                        text,
                        ratio: Math.round(ratio * 100) / 100,
                        threshold,
                        foreground: rgb(foreground),
                        background: rgb(background),
                        fontSize,
                        fontWeight: weightValue,
                        tag: element.tagName.toLowerCase(),
                    });
                }
            }
        }
    };

    // elementsFromPoint skips pointer-events: none elements; turn that off
    // for a moment so overlay and HUD layers are seen in their real order.
    const pointerFix = document.createElement('style');
    pointerFix.textContent = '* { pointer-events: auto !important; }';
    document.head.appendChild(pointerFix);
    try {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (walker.nextNode()) {
            // A lone separator such as a dot carries no words to read.
            if (/[\p{L}\p{N}]/u.test(walker.currentNode.textContent || '')) nodes.push(walker.currentNode);
        }
        for (const node of nodes) inspect(node);
    } finally {
        pointerFix.remove();
        window.scrollTo(startScrollX, startScrollY);
    }
    return { measured, failures };
}
