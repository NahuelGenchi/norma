#!/usr/bin/env node
// Saves pictures of the report: English and Spanish at 360 and 1280 wide,
// and the print view at A4 width.
//
//   node shot.mjs DIR OUT

import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startStaticServer, launchBrowser } from '../../lib/browser.mjs';

const [target, outArg] = process.argv.slice(2);
if (!target || !outArg) {
    console.error('usage: shot.sh DIR OUT');
    process.exit(2);
}
const appRoot = resolve(target);
const outDir = resolve(outArg);
if (!existsSync(appRoot) || !statSync(appRoot).isDirectory()) {
    console.error(`shot: not a folder: ${target}`);
    process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const server = await startStaticServer(appRoot);
const browser = await launchBrowser();
let failed = false;
async function shoot(file, options, viewport) {
    const page = await browser.newPage();
    try {
        await page.goto(server.url + '/' + (options.lang === 'es' ? '?lang=es' : ''), {
            width: viewport.width,
            height: viewport.height,
            print: Boolean(options.print),
        });
        await page.wait(220);
        const path = join(outDir, file);
        await page.screenshot({ path, fullPage: true });
        console.log(path);
    } catch (error) {
        failed = true;
        console.error(`shot: ${file}: ${error.message}`);
    } finally {
        await page.close().catch(() => {});
    }
}
try {
    for (const lang of ['en', 'es']) {
        await shoot(`report-${lang}-360.png`, { lang }, { width: 360, height: 800 });
        await shoot(`report-${lang}-1280.png`, { lang }, { width: 1280, height: 900 });
    }
    await shoot('report-print.png', { lang: 'en', print: true }, { width: 794, height: 1123 });
} finally {
    await browser.close().catch(() => {});
    await server.close().catch(() => {});
}
if (failed) process.exit(1);
