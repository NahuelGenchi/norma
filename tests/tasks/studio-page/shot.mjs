#!/usr/bin/env node
// Pictures for the studio-page task. Run through shot.sh DIR OUT.
// Saves full-page pictures in English and Spanish, light and dark, at 360 and 1280 px.

import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer, launchBrowser } from '../../lib/browser.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const [target, outArg] = process.argv.slice(2);
if (!target || !outArg) {
    console.error('usage: shot.sh DIR OUT');
    process.exit(2);
}
const dir = resolve(target), outDir = resolve(outArg);
if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    console.error(`shot: not a folder: ${target}`);
    process.exit(2);
}
if (!existsSync(join(dir, 'index.html'))) {
    console.error(`no index.html in ${dir}`);
    process.exit(1);
}
const content = JSON.parse(readFileSync(join(here, 'start', 'content.json'), 'utf8'));
mkdirSync(outDir, { recursive: true });

const server = await startStaticServer(dir);
const browser = await launchBrowser();
let failed = false;
try {
    for (const width of [360, 1280]) {
        const height = width === 360 ? 800 : 900;
        for (const scheme of ['light', 'dark']) {
            for (const lang of ['en', 'es']) {
                const page = await browser.newPage();
                try {
                    const base = `${server.url}/`;
                    await page.goto(base, { width, height, darkMode: scheme === 'dark', timeout: 15000 });
                    await page.evaluate(() => { try { localStorage.clear(); } catch { /* blocked */ } try { sessionStorage.clear(); } catch { /* blocked */ } });
                    await page.goto(lang === 'es' ? `${base}?lang=es` : base, { width, height, darkMode: scheme === 'dark', timeout: 15000 });
                    const tagline = JSON.stringify(content[lang].tagline);
                    await page.waitForFunction(`(document.body.innerText || '').includes(${tagline})`, { timeout: 8000 }).catch(() => {});
                    await page.evaluate(() => (document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : true)).catch(() => {});
                    await page.wait(150);
                    const file = join(outDir, `studio-page-${lang}-${scheme}-${width}.png`);
                    await page.screenshot({ path: file, fullPage: true });
                    console.log(file);
                } catch (error) {
                    failed = true;
                    console.error(`shot: ${lang} ${scheme} ${width}: ${error.message}`);
                } finally {
                    await page.close().catch(() => {});
                }
            }
        }
    }
} finally {
    await browser.close().catch(() => {});
    await server.close().catch(() => {});
}
if (failed) process.exit(1);
