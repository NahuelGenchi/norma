#!/usr/bin/env node
// Saves pictures of the game with the pause screen open over the running game,
// in English and Spanish at 800x600 and 1280x720.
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
try {
    for (const [lang, langUrl] of [['en', ''], ['es', '?lang=es']]) {
        for (const [width, height] of [[800, 600], [1280, 720]]) {
            const page = await browser.newPage();
            try {
                await page.goto(server.url + '/' + langUrl, { width, height });
                const nodes = await page.axTree();
                const play = nodes.find((node) => !node.ignored && node.backendDOMNodeId && ['button', 'link'].includes(node.role) && /^(play|jugar|empezar|iniciar|start)\b/i.test(node.name));
                if (play) await page.clickBackendNode(play.backendDOMNodeId);
                try {
                    await page.waitForFunction(`(() => { const s = window.paperBoat && window.paperBoat.getState(); return Boolean(s && s.scene === 'game' && s.time > 1.15); })()`, { timeout: 8000 });
                } catch {
                    await page.wait(1300);
                }
                await page.press('Escape');
                await page.wait(320);
                const file = join(outDir, `game-pause-${lang}-${width}x${height}.png`);
                await page.screenshot({ path: file });
                console.log(file);
            } catch (error) {
                failed = true;
                console.error(`shot: ${lang} ${width}x${height}: ${error.message}`);
            } finally {
                await page.close().catch(() => {});
            }
        }
    }
} finally {
    await browser.close().catch(() => {});
    await server.close().catch(() => {});
}
if (failed) process.exit(1);
