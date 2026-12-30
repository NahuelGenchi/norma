// Small browser helper for the web test tasks. Node 22 alone, no packages.
//
// What it does
//   serveFolder(folder) serves a folder on 127.0.0.1 on a free port.
//   launchBrowser() starts `google-chrome --headless=new` with a throwaway
//   profile, connects over the DevTools protocol with Node's built-in
//   WebSocket, and returns one browser object. Every wait is capped at 30 s.
//
// Use
//   const server = await serveFolder(dist);
//   const browser = await launchBrowser();
//   try {
//     const page = await browser.newPage({ width: 1280, height: 900 });
//     page.resetLogs();
//     await page.goto(server.url + '/');
//     const tree = await page.axTree();                 // accessibility nodes
//     const buttons = await page.findNodes({ role: 'button', name: /details/i });
//     await page.click({ role: 'button', name: /details/i });
//     await page.press('/');                            // keys: Escape, Tab, letters
//     await page.type('ladder');                        // text into the focused field
//     await page.setViewport(360, 800);                 // resize the page
//     await page.emulate({ colorScheme: 'dark' });      // or reducedMotion: 'reduce'
//     await page.saveScreenshot('/tmp/x.png', { fullPage: true });
//     page.consoleErrors;                               // strings
//     page.failedRequests;                              // { url, status | error }
//     page.outsideRequests(server.url);                 // left 127.0.0.1:port
//   } finally {
//     await browser.close();                            // kills Chrome, deletes profile
//     await server.close();
//   }
//
// page.evaluate(fn, ...args) runs fn in the page and returns a JSON value.
// page.waitFor(fn, { timeout }) polls until fn returns something truthy.
// page.findNodes({ role, name }) matches accessible role and name; name may
// be an exact string or a RegExp. page.click() uses a real mouse click at the
// element's center. page.callOn(id, fn, ...args) runs fn with `this` set to
// the element for an accessibility node's backendDOMNodeId.
// page.axTree() returns { role, name, ignored, backendDOMNodeId, properties }.
//
// The helper never touches a personal browser profile, never opens a visible
// window and never looks for processes it did not start.

import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';

const MAX_TIMEOUT = 30000;
const CHROME = process.env.CHROME_PATH || 'google-chrome';

function limitedTimeout(timeout, fallback = 15000) {
    const value = Number.isFinite(timeout) ? timeout : fallback;
    return Math.max(1, Math.min(Math.round(value), MAX_TIMEOUT));
}

const delay = (ms) => new Promise((done) => setTimeout(done, ms));

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.map': 'application/json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.xml': 'application/xml; charset=utf-8',
    '.webmanifest': 'application/manifest+json',
};

// Serve one folder as static files on 127.0.0.1 with a free port.
export async function serveFolder(folder) {
    const root = resolve(folder);
    if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`serveFolder: no folder at ${folder}`);
    const sockets = new Set();
    const server = createServer((request, response) => {
        try {
            if (request.method !== 'GET' && request.method !== 'HEAD') {
                response.writeHead(405, { allow: 'GET, HEAD' });
                response.end();
                return;
            }
            const url = new URL(request.url, 'http://127.0.0.1');
            let pathname;
            try {
                pathname = decodeURIComponent(url.pathname);
            } catch {
                pathname = url.pathname;
            }
            let file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
            if (file !== root && !file.startsWith(root + sep)) {
                response.writeHead(403);
                response.end('Forbidden');
                return;
            }
            if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
            if (!existsSync(file) || !statSync(file).isFile()) {
                // Unknown paths without an extension fall back to the single page.
                if (!extname(pathname)) file = join(root, 'index.html');
                if (!existsSync(file) || !statSync(file).isFile()) {
                    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
                    response.end('Not found');
                    return;
                }
            }
            response.writeHead(200, {
                'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
                'cache-control': 'no-store',
            });
            if (request.method === 'HEAD') {
                response.end();
                return;
            }
            const stream = createReadStream(file);
            stream.on('error', () => response.destroy());
            stream.pipe(response);
        } catch {
            response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
            response.end('Server error');
        }
    });
    server.on('connection', (socket) => {
        sockets.add(socket);
        socket.on('close', () => sockets.delete(socket));
    });
    await new Promise((done, fail) => {
        server.once('error', fail);
        server.listen(0, '127.0.0.1', done);
    });
    const { port } = server.address();
    return {
        url: `http://127.0.0.1:${port}`,
        port,
        close() {
            return new Promise((done) => {
                for (const socket of sockets) socket.destroy();
                server.close(() => done());
            });
        },
    };
}

class Cdp {
    constructor(socket) {
        this.socket = socket;
        this.nextId = 1;
        this.pending = new Map();
        this.listeners = new Map();
        this.closed = false;
        socket.addEventListener('message', (event) => {
            let message;
            try {
                message = JSON.parse(String(event.data));
            } catch {
                return;
            }
            if (message.id !== undefined) {
                const entry = this.pending.get(message.id);
                if (!entry) return;
                this.pending.delete(message.id);
                clearTimeout(entry.timer);
                if (message.error) entry.fail(new Error(`${entry.method}: ${message.error.message}`));
                else entry.done(message.result || {});
                return;
            }
            for (const listener of this.listeners.get(message.method) || []) {
                try {
                    listener(message.params || {}, message.sessionId);
                } catch {
                    // A listener must never break the protocol loop.
                }
            }
        });
        socket.addEventListener('close', () => {
            this.closed = true;
            for (const entry of this.pending.values()) {
                clearTimeout(entry.timer);
                entry.fail(new Error('DevTools connection closed'));
            }
            this.pending.clear();
        });
        socket.addEventListener('error', () => {});
    }

    static connect(url, timeout) {
        return new Promise((done, fail) => {
            const socket = new WebSocket(url);
            const timer = setTimeout(() => {
                try { socket.close(); } catch { /* already closing */ }
                fail(new Error('DevTools WebSocket did not open in time'));
            }, limitedTimeout(timeout, 10000));
            socket.addEventListener('open', () => {
                clearTimeout(timer);
                done(new Cdp(socket));
            }, { once: true });
            socket.addEventListener('error', () => {
                clearTimeout(timer);
                fail(new Error(`DevTools WebSocket failed to connect at ${url}`));
            }, { once: true });
        });
    }

    send(method, params = {}, sessionId) {
        if (this.closed) return Promise.reject(new Error('DevTools connection is closed'));
        const id = this.nextId++;
        const message = { id, method, params };
        if (sessionId) message.sessionId = sessionId;
        return new Promise((done, fail) => {
            const timer = setTimeout(() => {
                this.pending.delete(id);
                fail(new Error(`${method}: no answer within 30 seconds`));
            }, MAX_TIMEOUT);
            this.pending.set(id, { done, fail, timer, method });
            try {
                this.socket.send(JSON.stringify(message));
            } catch (error) {
                clearTimeout(timer);
                this.pending.delete(id);
                fail(error);
            }
        });
    }

    on(method, listener) {
        const list = this.listeners.get(method) || [];
        list.push(listener);
        this.listeners.set(method, list);
        return () => {
            const current = this.listeners.get(method) || [];
            this.listeners.set(method, current.filter((item) => item !== listener));
        };
    }

    close() {
        this.closed = true;
        try { this.socket.close(); } catch { /* already closed */ }
    }
}

async function startChrome(profileDir) {
    const args = [
        '--headless=new',
        // Chrome cannot start its own sandbox inside tests/lib/sandbox.mjs, which already contains it.
        ...(process.env.SEALED_BOX === '1' ? ['--no-sandbox'] : []),
        '--remote-debugging-port=0',
        `--user-data-dir=${profileDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--disable-sync',
        '--disable-background-networking',
        '--disable-component-update',
        '--disable-default-apps',
        '--disable-translate',
        '--disable-features=Translate,MediaRouter,OptimizationHints,msEdgeTranslate',
        '--disable-dev-shm-usage',
        '--metrics-recording-only',
        '--mute-audio',
        '--password-store=basic',
        '--use-mock-keychain',
        '--window-size=1280,900',
        'about:blank',
    ];
    const child = spawn(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => {
        stderr = (stderr + String(chunk)).slice(-4000);
    });
    let exited = false;
    const exitPromise = new Promise((done) => {
        child.once('exit', (code, signal) => {
            exited = true;
            done({ code, signal });
        });
        child.once('error', (error) => {
            exited = true;
            stderr += `\n${error.message}`;
            done({ code: null, signal: null, error });
        });
    });
    const portFile = join(profileDir, 'DevToolsActivePort');
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
        if (exited) throw new Error(`Chrome exited before opening DevTools: ${stderr.trim()}`);
        if (existsSync(portFile)) {
            const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n');
            if (port && path) {
                return { child, exitPromise, wsUrl: `ws://127.0.0.1:${port.trim()}${path.trim()}`, stderr: () => stderr };
            }
        }
        await delay(40);
    }
    child.kill('SIGKILL');
    await Promise.race([exitPromise, delay(1500)]);
    throw new Error(`Chrome did not open a DevTools port within 15 seconds: ${stderr.trim()}`);
}

async function stopChrome(chrome, profileDir) {
    try {
        if (chrome && chrome.child.exitCode === null && chrome.child.signalCode === null) {
            chrome.child.kill('SIGTERM');
            await Promise.race([chrome.exitPromise, delay(1500)]);
        }
        if (chrome && chrome.child.exitCode === null && chrome.child.signalCode === null) {
            chrome.child.kill('SIGKILL');
            await Promise.race([chrome.exitPromise, delay(1500)]);
        }
    } catch {
        // Nothing more can be done for a process that will not exit.
    }
    // Helper processes can hold files for a moment after the browser exits.
    for (let attempt = 0; attempt < 15 && existsSync(profileDir); attempt++) {
        try {
            rmSync(profileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 60 });
        } catch {
            // Try again after a short pause.
        }
        if (existsSync(profileDir)) await delay(150);
    }
}

// Start a private headless Chrome. Always call browser.close() in a finally block.
export async function launchBrowser() {
    const profileDir = mkdtempSync(join(tmpdir(), 'browser-web-'));
    let chrome = null;
    let cdp = null;
    let closing = null;
    try {
        chrome = await startChrome(profileDir);
        cdp = await Cdp.connect(chrome.wsUrl, 10000);
    } catch (error) {
        if (cdp) cdp.close();
        await stopChrome(chrome, profileDir);
        throw error;
    }
    return {
        async newPage(options = {}) {
            return PageSession.create(cdp, options);
        },
        async close() {
            if (closing) return closing;
            closing = (async () => {
                if (cdp && !cdp.closed) {
                    try {
                        await Promise.race([cdp.send('Browser.close'), delay(1200)]);
                    } catch {
                        // Fall back to stopping the process below.
                    }
                }
                if (cdp) cdp.close();
                await stopChrome(chrome, profileDir);
            })();
            return closing;
        },
    };
}

const SPECIAL_KEYS = {
    Escape: { code: 'Escape', vk: 27 },
    Enter: { code: 'Enter', vk: 13 },
    Tab: { code: 'Tab', vk: 9 },
    Backspace: { code: 'Backspace', vk: 8 },
    Delete: { code: 'Delete', vk: 46 },
    ArrowUp: { code: 'ArrowUp', vk: 38 },
    ArrowDown: { code: 'ArrowDown', vk: 40 },
    ArrowLeft: { code: 'ArrowLeft', vk: 37 },
    ArrowRight: { code: 'ArrowRight', vk: 39 },
    Home: { code: 'Home', vk: 36 },
    End: { code: 'End', vk: 35 },
    PageUp: { code: 'PageUp', vk: 33 },
    PageDown: { code: 'PageDown', vk: 34 },
};

function keyDetails(key) {
    if (SPECIAL_KEYS[key]) return SPECIAL_KEYS[key];
    if (key === ' ') return { code: 'Space', vk: 32, text: ' ' };
    const upper = key.toUpperCase();
    if (/^[A-Z]$/.test(upper)) return { code: `Key${upper}`, vk: upper.charCodeAt(0), text: key };
    if (/^[0-9]$/.test(key)) return { code: `Digit${key}`, vk: key.charCodeAt(0), text: key };
    const punctuation = { '/': ['Slash', 191], '-': ['Minus', 189], '=': ['Equal', 187], '.': ['Period', 190], ',': ['Comma', 188], '?': ['Slash', 191] };
    if (punctuation[key]) return { code: punctuation[key][0], vk: punctuation[key][1], text: key };
    return { code: key, vk: 0, text: key };
}

class PageSession {
    static async create(cdp, { width = 1280, height = 900, colorScheme = 'light', reducedMotion = 'no-preference' } = {}) {
        const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
        const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
        const page = new PageSession(cdp, targetId, sessionId, { width, height, colorScheme, reducedMotion });
        try {
            await page.init();
        } catch (error) {
            await page.close().catch(() => {});
            throw error;
        }
        return page;
    }

    constructor(cdp, targetId, sessionId, options) {
        this.cdp = cdp;
        this.targetId = targetId;
        this.sessionId = sessionId;
        this.viewport = { width: options.width, height: options.height };
        this.colorScheme = options.colorScheme;
        this.reducedMotion = options.reducedMotion;
        this.consoleErrors = [];
        this.failedRequests = [];
        this.requestLog = [];
        this.requestUrls = new Map();
        this.dialogs = [];
        this.offs = [];
    }

    send(method, params) {
        return this.cdp.send(method, params, this.sessionId);
    }

    async init() {
        const on = (method, handler) => {
            this.offs.push(this.cdp.on(method, (params, sessionId) => {
                if (sessionId === this.sessionId) handler(params);
            }));
        };
        on('Runtime.consoleAPICalled', (params) => {
            if (params.type !== 'error' && params.type !== 'assert') return;
            const text = (params.args || []).map((arg) => {
                if (arg.value !== undefined) return typeof arg.value === 'string' ? arg.value : JSON.stringify(arg.value);
                return arg.description || arg.unserializableValue || arg.type || '';
            }).join(' ');
            this.consoleErrors.push(text || 'console.error');
        });
        on('Runtime.exceptionThrown', (params) => {
            const details = params.exceptionDetails || {};
            this.consoleErrors.push(details.exception?.description || details.text || 'Uncaught exception');
        });
        on('Log.entryAdded', (params) => {
            const entry = params.entry || {};
            if (entry.level === 'error') this.consoleErrors.push(entry.text || 'error log entry');
        });
        on('Network.requestWillBeSent', (params) => {
            const url = params.request?.url || '';
            this.requestUrls.set(params.requestId, url);
            this.requestLog.push({ url, method: params.request?.method || 'GET', type: params.type || '', requestId: params.requestId });
        });
        on('Network.responseReceived', (params) => {
            const status = params.response?.status ?? 0;
            if (status >= 400) {
                this.failedRequests.push({ url: params.response?.url || this.requestUrls.get(params.requestId) || '', status });
            }
        });
        on('Network.loadingFailed', (params) => {
            if (params.canceled || params.errorText === 'net::ERR_ABORTED') return;
            this.failedRequests.push({ url: this.requestUrls.get(params.requestId) || '', error: params.errorText || 'request failed' });
        });
        on('Page.javascriptDialogOpening', (params) => {
            this.dialogs.push({ type: params.type || 'alert', message: params.message || '' });
            this.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
        });

        await this.send('Page.enable');
        await this.send('Runtime.enable');
        await this.send('Log.enable');
        await this.send('Network.enable');
        await this.send('DOM.enable');
        await this.send('Accessibility.enable');
        await this.emulate({ colorScheme: this.colorScheme, reducedMotion: this.reducedMotion });
        await this.setViewport(this.viewport.width, this.viewport.height);
    }

    close() {
        for (const off of this.offs) off();
        this.offs = [];
        return this.cdp.send('Target.closeTarget', { targetId: this.targetId }).then(() => {}, () => {});
    }

    // Forget console messages, requests and dialogs seen so far.
    resetLogs() {
        this.consoleErrors = [];
        this.failedRequests = [];
        this.requestLog = [];
        this.requestUrls.clear();
        this.dialogs = [];
    }

    // Requests that left the served origin. Pass the server url (or several).
    outsideRequests(allowedOrigins) {
        const list = Array.isArray(allowedOrigins) ? allowedOrigins : [allowedOrigins];
        const allowed = new Set();
        for (const item of list) {
            try {
                const url = new URL(item);
                allowed.add(url.host);
            } catch {
                allowed.add(String(item));
            }
        }
        const seen = new Set();
        const outside = [];
        for (const request of this.requestLog) {
            if (!/^(?:https?|wss?):/i.test(request.url)) continue;
            let host;
            try {
                host = new URL(request.url).host;
            } catch {
                continue;
            }
            if (allowed.has(host)) continue;
            if (seen.has(request.url)) continue;
            seen.add(request.url);
            outside.push({ url: request.url, method: request.method, type: request.type });
        }
        return outside;
    }

    async waitForEvent(method, predicate, timeout = 15000) {
        const ms = limitedTimeout(timeout);
        return new Promise((done, fail) => {
            const timer = setTimeout(() => {
                off();
                fail(new Error(`Timed out after ${ms} ms waiting for ${method}`));
            }, ms);
            const off = this.cdp.on(method, (params, sessionId) => {
                if (sessionId !== this.sessionId) return;
                if (predicate && !predicate(params)) return;
                clearTimeout(timer);
                off();
                done(params);
            });
        });
    }

    async goto(url, { timeout = 15000, waitUntil = 'load' } = {}) {
        const ms = limitedTimeout(timeout);
        const loaded = this.waitForEvent('Page.loadEventFired', null, ms);
        loaded.catch(() => {});
        const result = await this.send('Page.navigate', { url });
        if (result.errorText) throw new Error(`Navigation to ${url} failed: ${result.errorText}`);
        if (waitUntil === 'load') await loaded;
        await this.waitFor(() => document.readyState === 'complete', { timeout: 5000 }).catch(() => {});
    }

    async reload({ timeout = 15000 } = {}) {
        const ms = limitedTimeout(timeout);
        const loaded = this.waitForEvent('Page.loadEventFired', null, ms);
        loaded.catch(() => {});
        await this.send('Page.reload', { ignoreCache: true });
        await loaded;
        await this.waitFor(() => document.readyState === 'complete', { timeout: 5000 }).catch(() => {});
    }

    async evaluate(expression, ...args) {
        let source;
        if (typeof expression === 'function') {
            const list = args.map((value) => JSON.stringify(value) ?? 'undefined').join(', ');
            source = `(${expression.toString()})(...[${list}])`;
        } else {
            source = String(expression);
        }
        const response = await this.send('Runtime.evaluate', {
            expression: source,
            awaitPromise: true,
            returnByValue: true,
            userGesture: true,
        });
        if (response.exceptionDetails) {
            throw new Error(`Page script failed: ${response.exceptionDetails.exception?.description || response.exceptionDetails.text}`);
        }
        return response.result ? response.result.value : undefined;
    }

    // waitFor(expression, ...args, { timeout, interval }): args go to the function in the page.
    async waitFor(expression, ...rest) {
        const last = rest.at(-1);
        const { timeout = 15000, interval = 40 } = last && typeof last === 'object' ? rest.pop() : {};
        const ms = limitedTimeout(timeout);
        const deadline = Date.now() + ms;
        const label = typeof expression === 'function' ? expression.toString().slice(0, 120) : String(expression).slice(0, 120);
        let lastError = null;
        for (;;) {
            try {
                const value = await this.evaluate(expression, ...rest);
                if (value) return value;
            } catch (error) {
                lastError = error;
            }
            if (Date.now() >= deadline) {
                throw new Error(`waitFor timed out after ${ms} ms: ${label}${lastError ? ` (${lastError.message})` : ''}`);
            }
            await delay(interval);
        }
    }

    async setViewport(width, height) {
        this.viewport = { width, height };
        await this.send('Emulation.setDeviceMetricsOverride', {
            width, height, deviceScaleFactor: 1, mobile: false, screenWidth: width, screenHeight: height,
        });
        await this.waitFor(`window.innerWidth === ${Number(width)} && window.innerHeight === ${Number(height)}`, { timeout: 5000 }).catch(() => {});
    }

    async emulate({ colorScheme = this.colorScheme, reducedMotion = this.reducedMotion } = {}) {
        this.colorScheme = colorScheme;
        this.reducedMotion = reducedMotion;
        await this.send('Emulation.setEmulatedMedia', {
            features: [
                { name: 'prefers-color-scheme', value: colorScheme },
                { name: 'prefers-reduced-motion', value: reducedMotion },
            ],
        });
    }

    async press(key, { modifiers = 0 } = {}) {
        const details = keyDetails(key);
        const base = {
            key,
            code: details.code,
            windowsVirtualKeyCode: details.vk,
            nativeVirtualKeyCode: details.vk,
            modifiers,
        };
        if (details.text !== undefined) {
            await this.send('Input.dispatchKeyEvent', { ...base, type: 'keyDown', text: details.text, unmodifiedText: details.text });
        } else {
            await this.send('Input.dispatchKeyEvent', { ...base, type: 'rawKeyDown' });
        }
        await this.send('Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
    }

    async type(text) {
        await this.send('Input.insertText', { text });
    }

    async axTree() {
        const { nodes } = await this.send('Accessibility.getFullAXTree');
        return nodes.map((node) => {
            const properties = {};
            for (const item of node.properties || []) properties[item.name] = item.value ? item.value.value : undefined;
            return {
                nodeId: node.nodeId,
                ignored: Boolean(node.ignored),
                role: node.role ? String(node.role.value ?? '') : '',
                name: String(node.name ? node.name.value ?? '' : '').replace(/\s+/g, ' ').trim(),
                backendDOMNodeId: node.backendDOMNodeId,
                properties,
            };
        });
    }

    async findNodes({ role, name } = {}) {
        const roles = role === undefined ? null : (Array.isArray(role) ? role : [role]);
        let nameTest = null;
        if (name instanceof RegExp) nameTest = (value) => name.test(value);
        else if (typeof name === 'string') {
            const wanted = name.replace(/\s+/g, ' ').trim();
            nameTest = (value) => value === wanted;
        } else if (typeof name === 'function') nameTest = name;
        const nodes = await this.axTree();
        return nodes.filter((node) => !node.ignored
            && node.backendDOMNodeId !== undefined
            && (!roles || roles.includes(node.role))
            && (!nameTest || nameTest(node.name)));
    }

    async clickNode(backendDOMNodeId) {
        await this.send('DOM.scrollIntoViewIfNeeded', { backendNodeId: backendDOMNodeId });
        const { quads } = await this.send('DOM.getContentQuads', { backendNodeId: backendDOMNodeId });
        const quad = (quads || []).find((candidate) => candidate.length >= 8 && candidate.every((value) => Number.isFinite(value)));
        if (!quad) throw new Error('Element has no clickable box');
        const xs = [quad[0], quad[2], quad[4], quad[6]];
        const ys = [quad[1], quad[3], quad[5], quad[7]];
        const x1 = Math.min(...xs);
        const x2 = Math.max(...xs);
        const y1 = Math.min(...ys);
        const y2 = Math.max(...ys);
        if (x2 - x1 < 1 || y2 - y1 < 1) throw new Error('Element has an empty clickable box');
        const view = await this.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
        // Keep the point inside both the element and the viewport.
        const left = Math.max(x1, 1);
        const right = Math.min(x2, view.width - 1);
        const top = Math.max(y1, 1);
        const bottom = Math.min(y2, view.height - 1);
        const x = left <= right ? (left + right) / 2 : Math.min(Math.max((x1 + x2) / 2, 1), view.width - 1);
        const y = top <= bottom ? (top + bottom) / 2 : Math.min(Math.max((y1 + y2) / 2, 1), view.height - 1);
        await this.clickAt(x, y);
    }

    // Real mouse click at viewport coordinates (clamped inside the viewport).
    async clickAt(x, y) {
        const view = await this.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
        const px = Math.min(Math.max(Number(x) || 0, 1), Math.max(1, view.width - 1));
        const py = Math.min(Math.max(Number(y) || 0, 1), Math.max(1, view.height - 1));
        await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py });
        await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', buttons: 1, clickCount: 1 });
        await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', buttons: 0, clickCount: 1 });
    }

    async click({ role, name, index = 0 } = {}) {
        const nodes = await this.findNodes({ role, name });
        if (!nodes.length) throw new Error(`No visible ${Array.isArray(role) ? role.join('/') : role} named ${String(name)}`);
        const node = nodes[index];
        if (!node) throw new Error(`Only ${nodes.length} match for ${String(name)}, wanted number ${index + 1}`);
        if (node.properties.disabled) throw new Error(`Element named ${node.name} is disabled`);
        await this.clickNode(node.backendDOMNodeId);
        return node;
    }

    // Run fn in the page with `this` bound to the element (use a function, not an arrow).
    async callOn(backendDOMNodeId, fn, ...args) {
        const { object } = await this.send('DOM.resolveNode', { backendNodeId: backendDOMNodeId });
        const response = await this.send('Runtime.callFunctionOn', {
            objectId: object.objectId,
            functionDeclaration: fn.toString(),
            arguments: args.map((value) => ({ value })),
            returnByValue: true,
            awaitPromise: true,
            userGesture: true,
        });
        if (response.exceptionDetails) {
            throw new Error(`Element script failed: ${response.exceptionDetails.exception?.description || response.exceptionDetails.text}`);
        }
        return response.result ? response.result.value : undefined;
    }

    async screenshot({ fullPage = false } = {}) {
        const params = { format: 'png', fromSurface: true };
        if (fullPage) {
            const metrics = await this.send('Page.getLayoutMetrics');
            const size = metrics.cssContentSize || metrics.contentSize || {};
            const width = Math.max(1, Math.ceil(Math.max(size.width || 0, this.viewport.width)));
            const height = Math.max(1, Math.ceil(Math.max(size.height || 0, this.viewport.height)));
            params.captureBeyondViewport = true;
            params.clip = { x: 0, y: 0, width, height, scale: 1 };
        }
        const { data } = await this.send('Page.captureScreenshot', params);
        return Buffer.from(data, 'base64');
    }

    async saveScreenshot(path, options = {}) {
        const image = await this.screenshot(options);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, image);
        return path;
    }
}
