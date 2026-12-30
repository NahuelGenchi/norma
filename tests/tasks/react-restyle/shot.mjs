#!/usr/bin/env node
// Pictures for the react-restyle task. Run through shot.sh DIR OUT.
// Saves the full screen, the empty state and the open details dialog at
// 360 and 1280 px wide.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, serveFolder } from '../../lib/browser-web.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] || '.');
const outDir = resolve(process.argv[3] || 'shots');

function runNpm(args) {
    const result = spawnSync('npm', args, {
        cwd: dir,
        encoding: 'utf8',
        timeout: 240000,
        env: { ...process.env, CI: '1', npm_config_update_notifier: 'false', npm_config_fund: 'false', npm_config_audit: 'false' },
    });
    return { ok: result.status === 0, output: `${result.stdout || ''}\n${result.stderr || ''}`.trim(), error: result.error };
}

function buildProject() {
    if (!existsSync(join(dir, 'package.json'))) throw new Error(`no package.json in ${dir}`);
    const hasLock = existsSync(join(dir, 'package-lock.json'));
    const install = runNpm(hasLock ? ['ci', '--ignore-scripts', '--no-audit', '--no-fund'] : ['install', '--ignore-scripts', '--no-audit', '--no-fund']);
    if (!install.ok) throw new Error(install.error ? install.error.message : (install.output.split('\n').filter(Boolean).pop() || 'dependency install failed'));
    const build = runNpm(['run', 'build']);
    if (!build.ok) throw new Error(build.error ? build.error.message : (build.output.split('\n').filter(Boolean).pop() || 'npm run build failed'));
    const out = ['dist', 'build'].map((name) => join(dir, name)).find((candidate) => existsSync(join(candidate, 'index.html')));
    if (!out) throw new Error('npm run build left no dist/index.html');
    return out;
}

const delay = (ms) => new Promise((done) => setTimeout(done, ms));

const buildDir = buildProject();
mkdirSync(outDir, { recursive: true });
const server = await serveFolder(buildDir);
const browser = await launchBrowser();

try {
    const page = await browser.newPage({ width: 1280, height: 900, colorScheme: 'light', reducedMotion: 'no-preference' });
    const base = `${server.url}/`;
    const saved = [];

    async function settle(text) {
        if (text) {
            await page.waitFor((wanted) => (document.body.innerText || '').includes(wanted), text, { timeout: 8000 }).catch(() => {});
        }
        await page.waitFor(() => document.readyState === 'complete', { timeout: 5000 }).catch(() => {});
        await page.evaluate(() => (document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : true)).catch(() => {});
        await delay(150);
    }

    for (const width of [360, 1280]) {
        const height = width === 360 ? 800 : 900;
        await page.setViewport(width, height);

        await page.goto(base, { timeout: 15000 });
        await settle('Cordless drill');
        let file = join(outDir, `react-restyle-full-${width}.png`);
        await page.saveScreenshot(file, { fullPage: true });
        saved.push(file);

        await page.goto(`${base}?state=empty`, { timeout: 15000 });
        await settle();
        file = join(outDir, `react-restyle-empty-${width}.png`);
        await page.saveScreenshot(file, { fullPage: true });
        saved.push(file);

        await page.goto(base, { timeout: 15000 });
        await settle('Cordless drill');
        const target = await page.evaluate(() => {
            const candidates = Array.from(document.querySelectorAll('li, article, tr, [role="listitem"], [role="row"], div, section'));
            let best = null;
            let bestLength = Infinity;
            for (const el of candidates) {
                const text = (el.innerText || '').trim();
                if (!text.includes('Circular saw') || text.length >= bestLength) continue;
                if (!el.querySelector('button, a, [role="button"], [role="link"]')) continue;
                best = el;
                bestLength = text.length;
            }
            if (!best) return null;
            const controls = Array.from(best.querySelectorAll('button, a, [role="button"], [role="link"]'));
            const control = controls.find((el) => !el.disabled && /details|view/i.test((el.getAttribute('aria-label') || el.innerText || '').trim()));
            if (!control) return null;
            control.scrollIntoView({ block: 'center', inline: 'center' });
            const rect = control.getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        });
        if (!target) throw new Error('could not find a Details button to open the dialog');
        await page.clickAt(target.x, target.y);
        const deadline = Date.now() + 3000;
        let open = false;
        while (Date.now() < deadline) {
            open = await page.evaluate(() => Boolean(document.querySelector('dialog[open], [role="dialog"], [role="alertdialog"]')));
            if (open) break;
            await delay(80);
        }
        if (!open) throw new Error('the details dialog did not open');
        await delay(150);
        file = join(outDir, `react-restyle-dialog-${width}.png`);
        await page.saveScreenshot(file, { fullPage: false });
        saved.push(file);
    }

    for (const file of saved) console.log(file);
} finally {
    await browser.close();
    await server.close();
}
