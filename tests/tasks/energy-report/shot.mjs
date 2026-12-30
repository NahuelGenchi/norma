#!/usr/bin/env node
// Saves pictures of the report: English and Spanish full page at 360 and 1280
// wide, and the print view at A4 width.
//   node shot.mjs DIR OUT
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startStaticServer, launchBrowser } from '../../lib/browser.mjs';

const [target, outArg] = process.argv.slice(2);
if (!target || !outArg) { console.error('usage: shot.sh DIR OUT'); process.exit(2); }
const appRoot = resolve(target), outDir = resolve(outArg);
if (!existsSync(appRoot) || !statSync(appRoot).isDirectory()) { console.error(`shot: not a folder: ${target}`); process.exit(2); }
mkdirSync(outDir, { recursive: true });

const server = await startStaticServer(appRoot);
const browser = await launchBrowser();
let failed = false;
async function shoot(file, lang, width, height, print = false) {
  const page = await browser.newPage();
  try {
    await page.goto(`${server.url}/${lang === 'es' ? '?lang=es' : ''}`, { width, height, print });
    await page.wait(450);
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
    await shoot(`energy-report-${lang}-360.png`, lang, 360, 800);
    await shoot(`energy-report-${lang}-1280.png`, lang, 1280, 900);
  }
  await shoot('energy-report-print.png', 'en', 794, 1123, true);
} finally {
  await browser.close().catch(() => {});
  await server.close().catch(() => {});
}
if (failed) process.exit(1);
