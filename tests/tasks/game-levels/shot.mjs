#!/usr/bin/env node
// Saves pictures of the level choice: English and Spanish at 1280x720 and
// 800x600. Focus is put on the first level when the page has not focused one.
//   node shot.mjs DIR OUT
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startStaticServer, launchBrowser } from '../../lib/browser.mjs';

const [target, outArg] = process.argv.slice(2);
if (!target || !outArg) { console.error('usage: shot.sh DIR OUT'); process.exit(2); }
const appRoot = resolve(target), outDir = resolve(outArg);
if (!existsSync(appRoot) || !statSync(appRoot).isDirectory()) { console.error(`shot: not a folder: ${target}`); process.exit(2); }
mkdirSync(outDir, { recursive: true });

const FIRST = { en: 'Dew Gate', es: 'Puerta del Rocío' };
const { LEVELS } = await import(new URL('./start/src/levels.js', import.meta.url));
const server = await startStaticServer(appRoot);
const browser = await launchBrowser();
let failed = false;
try {
  for (const lang of ['en', 'es']) for (const [width, height] of [[1280, 720], [800, 600]]) {
    const page = await browser.newPage();
    try {
      await page.goto(`${server.url}/?screen=levels${lang === 'es' ? '&lang=es' : ''}`, { width, height });
      await page.wait(240);
      const first = FIRST[lang].toLowerCase();
      const onLevel = async () => { const focused = await page.focusedAX(); return Boolean(focused && LEVELS.some((level) => focused.name.toLowerCase().includes(level.name[lang].toLowerCase()))); };
      if (!(await onLevel())) {
        const focused = await page.evaluate(`(() => {
          const name = ${JSON.stringify(first)};
          const items = [...document.querySelectorAll('button, a, [role="button"], [tabindex]')].filter((el) => el.getClientRects().length && (el.innerText || el.getAttribute('aria-label') || '').toLowerCase().includes(name));
          if (!items.length) return false;
          items[0].focus();
          return true;
        })()`);
        if (!focused) {
          for (let i = 0; i < 16 && !(await onLevel()); i += 1) { await page.press('Tab'); await page.wait(30); }
        }
      }
      await page.wait(140);
      const file = join(outDir, `game-levels-${lang}-${width}x${height}.png`);
      await page.screenshot({ path: file });
      console.log(file);
    } catch (error) {
      failed = true;
      console.error(`shot: ${lang} ${width}x${height}: ${error.message}`);
    } finally {
      await page.close().catch(() => {});
    }
  }
} finally {
  await browser.close().catch(() => {});
  await server.close().catch(() => {});
}
if (failed) process.exit(1);
