#!/usr/bin/env node
// Pictures for the bakery-orders task. Run through shot.sh DIR OUT.
// Saves the normal screen and the details open at 1280 and 360 px wide,
// and the empty state at 1280 px wide.

import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startStaticServer, launchBrowser } from '../../lib/browser.mjs';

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
mkdirSync(outDir, { recursive: true });

const server = await startStaticServer(dir);
const browser = await launchBrowser();
let failed = false;
const base = `${server.url}/`;

async function openPage(width, height, path = '') {
    const page = await browser.newPage();
    await page.goto(base + path, { width, height, timeout: 15000 });
    await page.wait(250);
    return page;
}

async function settle(page, text) {
    if (text) await page.waitForFunction(`(document.body.innerText || '').includes(${JSON.stringify(text)})`, { timeout: 8000 }).catch(() => {});
    await page.evaluate(() => (document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : true)).catch(() => {});
    await page.wait(150);
}

try {
    for (const width of [360, 1280]) {
        const height = width === 360 ? 800 : 900;
        const page = await openPage(width, height);
        try {
            await settle(page, 'Ana R.');
            const file = join(outDir, `bakery-orders-en-light-${width}.png`);
            await page.screenshot({ path: file, fullPage: true });
            console.log(file);

            const point = await page.evaluate(() => {
                const lower = (s) => (s || '').replace(/\s+/g, ' ').trim();
                const rows = Array.from(document.querySelectorAll('li, article, tr, [role="listitem"], [role="row"], div, section'))
                    .filter((el) => !el.matches('button, a, [role="button"], [role="link"]') && lower(el.innerText).includes('Carmen V.') && el.querySelector('button, a, [role="button"], [role="link"]'));
                rows.sort((a, b) => lower(a.innerText).length - lower(b.innerText).length);
                const row = rows[0];
                if (!row) return null;
                const controls = Array.from(row.querySelectorAll('button, a, [role="button"], [role="link"]'));
                const control = controls.find((el) => !el.disabled && /details|view/i.test((el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || '').trim()));
                if (!control) return null;
                control.scrollIntoView({ block: 'center', inline: 'center' });
                const rect = control.getBoundingClientRect();
                return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
            });
            if (!point) throw new Error('could not find a Details control for Carmen V.');
            await page.mouseClick(point.x, point.y);
            await page.waitForFunction('Boolean(document.querySelector(\'dialog[open], [role="dialog"], [role="alertdialog"]\'))', { timeout: 3000 });
            await page.wait(250);
            const dialogFile = join(outDir, `bakery-orders-dialog-${width}-en-light.png`);
            await page.screenshot({ path: dialogFile, fullPage: false });
            console.log(dialogFile);
        } catch (error) {
            failed = true;
            console.error(`shot: ${width}: ${error.message}`);
        } finally {
            await page.close().catch(() => {});
        }
    }
    const emptyPage = await openPage(1280, 900, '?state=empty');
    try {
        await settle(emptyPage);
        const file = join(outDir, 'bakery-orders-empty-en-light-1280.png');
        await emptyPage.screenshot({ path: file, fullPage: true });
        console.log(file);
    } catch (error) {
        failed = true;
        console.error(`shot: empty: ${error.message}`);
    } finally {
        await emptyPage.close().catch(() => {});
    }
} finally {
    await browser.close().catch(() => {});
    await server.close().catch(() => {});
}
if (failed) process.exit(1);
