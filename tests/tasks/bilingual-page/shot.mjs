#!/usr/bin/env node
// Pictures for the bilingual-page task. Run through shot.sh DIR OUT.
// Saves the page in English and Spanish, light and dark, at 360 and 1280 px.

import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, serveFolder } from '../../lib/browser-web.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] || '.');
const outDir = resolve(process.argv[3] || 'shots');
const content = JSON.parse(readFileSync(join(here, 'start', 'content.json'), 'utf8'));

if (!existsSync(join(dir, 'index.html'))) {
    console.error(`no index.html in ${dir}`);
    process.exit(1);
}

const delay = (ms) => new Promise((done) => setTimeout(done, ms));
mkdirSync(outDir, { recursive: true });
const server = await serveFolder(dir);
const browser = await launchBrowser();

try {
    const page = await browser.newPage({ width: 1280, height: 900, colorScheme: 'light', reducedMotion: 'no-preference' });
    const base = `${server.url}/`;
    const saved = [];

    for (const width of [360, 1280]) {
        const height = width === 360 ? 800 : 900;
        await page.setViewport(width, height);
        for (const scheme of ['light', 'dark']) {
            await page.emulate({ colorScheme: scheme });
            for (const lang of ['en', 'es']) {
                if (lang === 'en') {
                    // A finished page may remember Spanish after a ?lang=es visit, so start clean.
                    await page.goto(base, { timeout: 15000 });
                    await page.evaluate(() => {
                        try { localStorage.clear(); } catch { /* storage may be blocked */ }
                        try { sessionStorage.clear(); } catch { /* storage may be blocked */ }
                    }).catch(() => {});
                    await page.goto(base, { timeout: 15000 });
                } else {
                    await page.goto(`${base}?lang=es`, { timeout: 15000 });
                }
                const tagline = content[lang].tagline;
                await page.waitFor((wanted) => (document.body.innerText || '').includes(wanted), tagline, { timeout: 6000 }).catch(() => {});
                await page.waitFor(() => document.readyState === 'complete', { timeout: 5000 }).catch(() => {});
                await page.evaluate(() => (document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : true)).catch(() => {});
                await delay(150);
                const file = join(outDir, `bilingual-page-${lang}-${scheme}-${width}.png`);
                await page.saveScreenshot(file, { fullPage: true });
                saved.push(file);
            }
        }
    }

    for (const file of saved) console.log(file);
} finally {
    await browser.close();
    await server.close();
}
