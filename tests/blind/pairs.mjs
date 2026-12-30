#!/usr/bin/env node
// Makes a blind picking page from built results. Node 22 alone, no packages.
//
//   node tests/blind/pairs.mjs --results DIR --against none|frontend-design \
//        --out PAGE_DIR --key KEY_FILE
//
// Each pair compares a norma result with the --against condition for one tool and
// task. Pairs are shuffled, the side of each pair is random, and the page and its
// pictures are named without tool, condition or task names. Only KEY_FILE records
// which side is which. The page is one index.html with inline CSS and JS plus the
// copied pictures, so it works when opened as a plain file with no server.
// A pair where either side has no finished result or no pictures is left out and
// reported without saying which side is missing.

import { randomBytes, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TOOL_NAMES = ['claude', 'opencode', 'agy', 'antigravity'];
const CONDITIONS = ['none', 'norma', 'frontend-design'];
const IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;

const USAGE = `Usage:
  node tests/blind/pairs.mjs --results DIR --against none|frontend-design \\
       --out PAGE_DIR --key KEY_FILE

Options:
  --results DIR    folder holding <tool>/<task>/<condition>/result.json builds
  --against NAME   none or frontend-design
  --out PAGE_DIR   folder for index.html and the copied pictures
  --key KEY_FILE   where the side key is saved; must be outside PAGE_DIR
  --help           show this message
`;

class UsageError extends Error {}

function parseArgs(argv) {
    const options = { results: null, against: null, out: null, key: null, help: false };
    for (let i = 0; i < argv.length; i += 1) {
        const raw = argv[i];
        let flag = raw;
        let inline = null;
        if (raw.startsWith('--') && raw.includes('=')) {
            const at = raw.indexOf('=');
            flag = raw.slice(0, at);
            inline = raw.slice(at + 1);
        }
        const value = () => {
            if (inline !== null) return inline;
            if (i + 1 >= argv.length) throw new UsageError(`${flag} needs a value`);
            i += 1;
            return argv[i];
        };
        switch (flag) {
            case '--results': options.results = value(); break;
            case '--against': options.against = value(); break;
            case '--out': options.out = value(); break;
            case '--key': options.key = value(); break;
            case '--help':
            case '-h': options.help = true; break;
            default: throw new UsageError(`unknown option: ${raw}`);
        }
    }
    return options;
}

// ---------------------------------------------------------------------------
// Reading results

function listDirs(folder) {
    if (!existsSync(folder) || !statSync(folder).isDirectory()) return [];
    return readdirSync(folder, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
        .map((entry) => entry.name)
        .sort();
}

function readResult(dir) {
    const file = join(dir, 'result.json');
    if (!existsSync(file)) return null;
    try {
        const data = JSON.parse(readFileSync(file, 'utf8'));
        return data && typeof data === 'object' ? { ...data, dir, resultFile: file } : null;
    } catch {
        return null;
    }
}

function finished(result) {
    return Boolean(result && result.status === 'result');
}

function shotPaths(result) {
    const shotsRoot = resolve(result.dir, 'shots');
    const found = [];
    const fromJson = result.shot && Array.isArray(result.shot.files) ? result.shot.files : [];
    for (const rel of fromJson) {
        const abs = resolve(result.dir, String(rel));
        if (!abs.startsWith(resolve(result.dir) + sep)) continue;
        if (existsSync(abs) && statSync(abs).isFile() && IMAGE_EXT.test(abs)) found.push(abs);
    }
    if (!found.length && existsSync(shotsRoot) && statSync(shotsRoot).isDirectory()) {
        const walk = (dir) => {
            for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
                const path = join(dir, entry.name);
                if (entry.isDirectory()) walk(path);
                else if (IMAGE_EXT.test(entry.name)) found.push(path);
            }
        };
        walk(shotsRoot);
    }
    const unique = [...new Set(found)];
    return unique
        .map((abs) => ({ abs, key: relative(result.dir, abs).split(sep).join('/') }))
        .sort((a, b) => a.key.localeCompare(b.key));
}

function oneSentence(text) {
    let value = String(text || '')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/^\s{0,3}#{1,6}\s+/gm, '')
        .replace(/^\s*[-*+]\s+/gm, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (!value) return '';
    const sentence = /^(.{1,240}?[.!?])(?=\s|$)/.exec(value);
    let out = sentence ? sentence[1] : value;
    if (out.length > 240) out = `${out.slice(0, 237).replace(/\s+\S*$/, '')}...`;
    return out;
}

// ---------------------------------------------------------------------------
// Pictures: copy with random names and without metadata

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'bKGD', 'pHYs', 'sBIT']);

function stripPng(buffer) {
    if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIG)) return buffer;
    const parts = [PNG_SIG];
    let offset = 8;
    while (offset + 12 <= buffer.length) {
        const length = buffer.readUInt32BE(offset);
        const type = buffer.toString('latin1', offset + 4, offset + 8);
        const end = offset + 12 + length;
        if (end > buffer.length) return buffer;
        if (PNG_KEEP.has(type)) parts.push(buffer.subarray(offset, end));
        offset = end;
    }
    return Buffer.concat(parts.map((part) => Buffer.from(part)));
}

function stripJpeg(buffer) {
    if (buffer.length < 2 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return buffer;
    const parts = [buffer.subarray(0, 2)];
    let offset = 2;
    while (offset + 1 < buffer.length) {
        if (buffer[offset] !== 0xff) { parts.push(buffer.subarray(offset)); break; }
        const marker = buffer[offset + 1];
        if (marker === 0xda || marker === 0xd9) { parts.push(buffer.subarray(offset)); break; }
        if (marker === 0xff || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
            parts.push(buffer.subarray(offset, offset + 2));
            offset += 2;
            continue;
        }
        if (offset + 4 > buffer.length) { parts.push(buffer.subarray(offset)); break; }
        const length = buffer.readUInt16BE(offset + 2);
        const end = offset + 2 + length;
        if (end > buffer.length) { parts.push(buffer.subarray(offset)); break; }
        const isMeta = marker === 0xfe || (marker >= 0xe1 && marker <= 0xef);
        if (!isMeta) parts.push(buffer.subarray(offset, end));
        offset = end;
    }
    return Buffer.concat(parts.map((part) => Buffer.from(part)));
}

function stripWebp(buffer) {
    if (buffer.length < 12 || buffer.toString('latin1', 0, 4) !== 'RIFF' || buffer.toString('latin1', 8, 12) !== 'WEBP') return buffer;
    const parts = [];
    let offset = 12;
    while (offset + 8 <= buffer.length) {
        const id = buffer.toString('latin1', offset, offset + 4);
        const size = buffer.readUInt32LE(offset + 4);
        const end = offset + 8 + size + (size % 2);
        if (end > buffer.length) return buffer;
        if (id !== 'EXIF' && id !== 'XMP ') parts.push(buffer.subarray(offset, end));
        offset = end;
    }
    const body = Buffer.concat(parts.map((part) => Buffer.from(part)));
    const head = Buffer.from('RIFF\0\0\0\0WEBP', 'latin1');
    head.writeUInt32LE(body.length + 4, 4);
    return Buffer.concat([head, body]);
}

function stripPicture(buffer, ext) {
    try {
        if (ext === '.png' || buffer.subarray(0, 8).equals(PNG_SIG)) return stripPng(buffer);
        if (ext === '.jpg' || ext === '.jpeg') return stripJpeg(buffer);
        if (ext === '.webp') return stripWebp(buffer);
    } catch {
        // leave the bytes as they are if a picture does not parse
    }
    return buffer;
}

function randomName(forbidden, ext) {
    for (let attempt = 0; attempt < 50; attempt += 1) {
        const name = randomBytes(12).toString('hex');
        if (forbidden.some((word) => word && name.toLowerCase().includes(word.toLowerCase()))) continue;
        return `${name}${ext}`;
    }
    throw new Error('could not make a random picture name');
}

function copyPicture(source, imagesDir, forbidden) {
    const ext = extname(source).toLowerCase().replace('.jpeg', '.jpg');
    const name = randomName(forbidden, ext === '' ? '.png' : ext);
    const raw = readFileSync(source);
    writeFileSync(join(imagesDir, name), stripPicture(raw, ext));
    return `images/${name}`;
}

// ---------------------------------------------------------------------------
// Page

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function jsonForScript(value) {
    return JSON.stringify(value)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');
}

const PAGE_CSS = `
:root {
  color-scheme: light dark;
  --bg: #f4f3ef;
  --surface: #ffffff;
  --text: #191c1e;
  --muted: #545c63;
  --line: #d5d3cc;
  --accent: #24577c;
  --accent-ink: #ffffff;
  --focus: #17659c;
  --selected-bg: #e3eef6;
  --selected-line: #24577c;
  --btn-bg: #ffffff;
  --btn-hover: #eae8e1;
  --backdrop: rgba(10, 12, 14, 0.9);
  --shadow: 0 8px 28px rgba(20, 24, 28, 0.14);
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #131517;
    --surface: #1b1e21;
    --text: #eef1f3;
    --muted: #a7b0b7;
    --line: #343a40;
    --accent: #8fc1ec;
    --accent-ink: #0d141a;
    --focus: #9dcdf6;
    --selected-bg: #223442;
    --selected-line: #8fc1ec;
    --btn-bg: #202428;
    --btn-hover: #2a3036;
    --shadow: 0 8px 28px rgba(0, 0, 0, 0.5);
  }
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  font-size: 16px;
  line-height: 1.45;
}
button, input { font: inherit; color: inherit; }
button { cursor: pointer; }
button:disabled { cursor: default; opacity: 0.5; }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
main { max-width: 1440px; margin: 0 auto; padding: 12px 16px 40px; }
.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 2px 0 12px;
  color: var(--muted);
  font-size: 14px;
}
.progress { font-variant-numeric: tabular-nums; }
.nav { display: flex; gap: 8px; }
.nav-btn {
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--btn-bg);
  color: var(--text);
  font-size: 14px;
}
.nav-btn:hover:not(:disabled) { background: var(--btn-hover); }
.request {
  margin: 4px 0 16px;
  max-width: 68ch;
  font-size: clamp(18px, 2.1vw, 24px);
  font-weight: 600;
  line-height: 1.3;
  text-wrap: balance;
}
.shots { display: grid; gap: 12px; }
.row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: start; }
.cell {
  min-width: 0;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 10px;
  overflow: hidden;
  box-shadow: var(--shadow);
}
.cell-head {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  font-size: 15px;
  font-weight: 600;
}
.label { letter-spacing: 0.02em; }
.shot {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: var(--surface);
  cursor: zoom-in;
  line-height: 0;
  max-height: 1500px;
  overflow: hidden;
}
.cut { margin: 0; padding: 10px 12px; border-top: 1px solid var(--line); color: var(--muted); font-size: 14px; }
.shot:focus-visible { outline-offset: -3px; }
.shot img { display: block; max-width: 100%; height: auto; margin: 0 auto; }
.view { margin-left: auto; color: var(--muted); font-size: 14px; font-weight: 400; }
.empty-cell {
  padding: 24px 12px;
  color: var(--muted);
  font-size: 14px;
  text-align: center;
}
#pairView { padding-bottom: 104px; }
.choices {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 5;
  padding: 10px 12px calc(10px + env(safe-area-inset-bottom));
  background: var(--bg);
  border-top: 1px solid var(--line);
}
.choices-inner {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  max-width: 920px;
  margin: 0 auto;
}
.choice {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 48px;
  padding: 8px 6px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--btn-bg);
  color: var(--text);
  font-size: clamp(14px, 3.7vw, 16px);
  font-weight: 600;
  text-align: center;
}
.choice:hover { background: var(--btn-hover); }
.choice[aria-pressed="true"] {
  border-color: var(--selected-line);
  background: var(--selected-bg);
  box-shadow: inset 0 0 0 1px var(--selected-line);
}
.choice .mark { display: inline-block; min-width: 1em; color: var(--accent); }
#endView { padding: 24px 0 40px; max-width: 760px; }
.end-title { margin: 0 0 8px; font-size: clamp(22px, 3vw, 30px); font-weight: 600; line-height: 1.2; }
.end-note { margin: 0 0 20px; color: var(--muted); font-size: 17px; }
.copy-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: stretch; }
.code {
  flex: 1 1 260px;
  min-height: 48px;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 18px;
  letter-spacing: 0.04em;
}
.copy-btn {
  min-height: 48px;
  padding: 8px 20px;
  border: 1px solid var(--accent);
  border-radius: 10px;
  background: var(--accent);
  color: var(--accent-ink);
  font-weight: 600;
}
.copy-status { min-height: 1.45em; margin: 10px 0 18px; color: var(--muted); font-size: 15px; }
.end-nav { margin-top: 8px; }
.lightbox {
  position: fixed;
  inset: 0;
  z-index: 20;
  overflow: auto;
  background: var(--backdrop);
}
.lightbox-inner {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100%;
  padding: 16px;
}
.lightbox img {
  display: block;
  max-width: 100%;
  max-height: calc(100vh - 32px);
  width: auto;
  height: auto;
  margin: 0 auto;
  border-radius: 6px;
  background: #ffffff;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45);
}
/* A long page is read by scrolling, not shrunk to the height of the window. */
.lightbox img.tall { max-height: unset; }
.lightbox-close {
  position: fixed;
  top: 10px;
  right: 10px;
  z-index: 21;
  min-width: 44px;
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 999px;
  background: rgba(15, 18, 21, 0.85);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
@media (max-width: 640px) {
  main { padding: 8px 10px 32px; }
  .row { gap: 8px; }
  .shots { gap: 8px; }
  .cell-head { padding: 6px 8px; font-size: 14px; }
  .cell { border-radius: 8px; }
  .choices { padding-left: 8px; padding-right: 8px; }
  .choices-inner { gap: 6px; }
  .choice { padding: 8px 4px; gap: 4px; }
  .lightbox-inner { padding: 8px; }
  .lightbox img { max-height: calc(100vh - 16px); }
}
`;

const PAGE_JS = `
(function () {
  var data = __PAGE_DATA__;
  var STORAGE_KEY = __STORAGE_KEY__;
  var pairs = data.pairs;
  var picks = loadPicks();
  var current = 0;
  var lastPair = 0;

  var progress = document.getElementById('progress');
  var prevBtn = document.getElementById('prevBtn');
  var nextBtn = document.getElementById('nextBtn');
  var pairView = document.getElementById('pairView');
  var endView = document.getElementById('endView');
  var requestEl = document.getElementById('request');
  var shotsEl = document.getElementById('shots');
  var choiceButtons = Array.prototype.slice.call(document.querySelectorAll('.choice'));
  var endNote = document.getElementById('endNote');
  var codeInput = document.getElementById('codeInput');
  var copyBtn = document.getElementById('copyBtn');
  var copyStatus = document.getElementById('copyStatus');
  var backBtn = document.getElementById('backBtn');
  var lightbox = document.getElementById('lightbox');
  var lightboxImg = document.getElementById('lightboxImg');
  var lightboxClose = document.getElementById('lightboxClose');
  var lightboxSource = null;

  function isPick(value) {
    return value === 'A' || value === 'B' || value === '-';
  }

  function loadPicks() {
    var out = {};
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return out;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return out;
      for (var i = 0; i < pairs.length; i += 1) {
        var value = parsed[pairs[i].n];
        if (isPick(value)) out[pairs[i].n] = value;
      }
    } catch (error) {
      return out;
    }
    return out;
  }

  function savePicks() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(picks));
    } catch (error) {
      // the choices still last for this visit
    }
  }

  function answeredCount() {
    var count = 0;
    for (var i = 0; i < pairs.length; i += 1) {
      if (isPick(picks[pairs[i].n])) count += 1;
    }
    return count;
  }

  function firstUnanswered() {
    for (var i = 0; i < pairs.length; i += 1) {
      if (!isPick(picks[pairs[i].n])) return i;
    }
    return -1;
  }

  function codeLine() {
    return pairs.map(function (pair) {
      return pair.n + (isPick(picks[pair.n]) ? picks[pair.n] : '?');
    }).join(' ');
  }

  function renderChoices() {
    var pair = pairs[current];
    var value = pair ? picks[pair.n] : '';
    for (var i = 0; i < choiceButtons.length; i += 1) {
      var button = choiceButtons[i];
      var on = Boolean(pair) && button.getAttribute('data-pick') === value;
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      var mark = button.querySelector('.mark');
      if (mark) mark.textContent = on ? '\\u2713' : '';
    }
  }

  function renderPair() {
    var pair = pairs[current];
    requestEl.textContent = pair.request;
    progress.textContent = 'Pair ' + (current + 1) + ' of ' + pairs.length;
    shotsEl.textContent = '';
    pair.rows.forEach(function (row, index) {
      var rowEl = document.createElement('div');
      rowEl.className = 'row';
      ['a', 'b'].forEach(function (side) {
        var cell = document.createElement('div');
        cell.className = 'cell';
        var head = document.createElement('div');
        head.className = 'cell-head';
        var label = document.createElement('span');
        label.className = 'label';
        label.textContent = side === 'a' ? 'A' : 'B';
        head.appendChild(label);
        if (row.view) {
          var view = document.createElement('span');
          view.className = 'view';
          view.textContent = row.view;
          head.appendChild(view);
        }
        cell.appendChild(head);
        var src = row[side];
        if (src) {
          var button = document.createElement('button');
          button.type = 'button';
          button.className = 'shot';
          var letter = side === 'a' ? 'A' : 'B';
          button.setAttribute('aria-label', 'Open result ' + letter + ', view ' + (index + 1) + ' full size');
          var img = document.createElement('img');
          img.src = src;
          img.alt = 'Result ' + letter + ', view ' + (index + 1);
          img.decoding = 'async';
          img.addEventListener('load', function () {
            if (img.offsetHeight <= button.offsetHeight + 1) return;
            var cut = document.createElement('p');
            cut.className = 'cut';
            cut.textContent = 'The page goes on. Click the picture to see all of it.';
            cell.appendChild(cut);
          });
          button.appendChild(img);
          button.addEventListener('click', function () { openLightbox(src, img.alt, button); });
          cell.appendChild(button);
        } else {
          var empty = document.createElement('div');
          empty.className = 'empty-cell';
          empty.textContent = 'No picture for this view.';
          cell.appendChild(empty);
        }
        rowEl.appendChild(cell);
      });
      shotsEl.appendChild(rowEl);
    });
    renderChoices();
  }

  function renderEnd() {
    var all = answeredCount() === pairs.length;
    endNote.textContent = all ? 'All pairs answered. Copy this line and send it back.' : 'Some pairs still need a choice.';
    codeInput.value = codeLine();
    copyBtn.disabled = !all;
    copyStatus.textContent = '';
    backBtn.textContent = 'Back to pair ' + (lastPair + 1);
  }

  function render() {
    if (current === 'end') {
      pairView.hidden = true;
      endView.hidden = false;
      progress.textContent = 'All pairs';
      prevBtn.disabled = false;
      nextBtn.disabled = true;
      renderEnd();
    } else {
      endView.hidden = true;
      pairView.hidden = false;
      prevBtn.disabled = current === 0;
      nextBtn.disabled = false;
      renderPair();
    }
  }

  function goTo(index) {
    if (index === 'end') {
      current = 'end';
    } else {
      current = Math.max(0, Math.min(pairs.length - 1, index));
      lastPair = current;
    }
    closeLightbox();
    render();
    window.scrollTo(0, 0);
  }

  function step(delta) {
    if (current === 'end') {
      if (delta < 0) goTo(lastPair);
      return;
    }
    if (current + delta >= pairs.length) {
      goTo('end');
      return;
    }
    goTo(current + delta);
  }

  function choose(value) {
    if (current === 'end' || !pairs[current]) return;
    picks[pairs[current].n] = value;
    savePicks();
    if (current === pairs.length - 1) {
      goTo('end');
    } else {
      current += 1;
      lastPair = current;
      render();
      window.scrollTo(0, 0);
    }
  }

  function openLightbox(src, alt, source) {
    lightboxSource = source || null;
    var small = source && source.querySelector('img');
    lightboxImg.classList.toggle('tall', Boolean(small && small.naturalHeight > small.naturalWidth * 1.3));
    lightboxImg.src = src;
    lightboxImg.alt = alt || '';
    lightbox.hidden = false;
    lightbox.scrollTop = 0;
    document.body.style.overflow = 'hidden';
    lightboxClose.focus();
  }

  function closeLightbox() {
    if (lightbox.hidden) return;
    lightbox.hidden = true;
    lightboxImg.removeAttribute('src');
    lightboxImg.alt = '';
    document.body.style.overflow = '';
    if (lightboxSource && document.contains(lightboxSource)) lightboxSource.focus();
    lightboxSource = null;
  }

  for (var i = 0; i < choiceButtons.length; i += 1) {
    choiceButtons[i].addEventListener('click', function (event) {
      choose(event.currentTarget.getAttribute('data-pick'));
    });
  }
  prevBtn.addEventListener('click', function () { step(-1); });
  nextBtn.addEventListener('click', function () { step(1); });
  backBtn.addEventListener('click', function () { goTo(lastPair); });
  lightbox.addEventListener('click', function () { closeLightbox(); });
  lightboxClose.addEventListener('click', function (event) { event.stopPropagation(); closeLightbox(); });

  copyBtn.addEventListener('click', function () {
    if (copyBtn.disabled) return;
    codeInput.focus();
    codeInput.select();
    var text = codeInput.value;
    var finish = function (ok) {
      copyStatus.textContent = ok ? 'Copied.' : 'Selected. Press Control+C or Command+C to copy.';
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { finish(true); }, function () {
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (error) { ok = false; }
        finish(ok);
      });
    } else {
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (error) { ok = false; }
      finish(ok);
    }
  });
  codeInput.addEventListener('focus', function () { codeInput.select(); });

  document.addEventListener('keydown', function (event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!lightbox.hidden) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeLightbox();
      }
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      step(-1);
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      step(1);
      return;
    }
    var tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (current === 'end') return;
    if (event.key === 'a' || event.key === 'A') {
      event.preventDefault();
      choose('A');
      return;
    }
    if (event.key === 'b' || event.key === 'B') {
      event.preventDefault();
      choose('B');
    }
  });

  var start = firstUnanswered();
  if (start < 0) {
    lastPair = Math.max(0, pairs.length - 1);
    current = 'end';
  } else {
    current = start;
    lastPair = start;
  }
  render();
}());
`;

function renderPage(pageData, storageKey) {
    const script = PAGE_JS
        .replace('__PAGE_DATA__', () => jsonForScript(pageData))
        .replace('__STORAGE_KEY__', () => JSON.stringify(storageKey));
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Which is better?</title>
<style>${PAGE_CSS}</style>
</head>
<body>
<main>
  <header class="bar">
    <div class="progress" id="progress" aria-live="polite">Pair 1 of 1</div>
    <div class="nav">
      <button type="button" id="prevBtn" class="nav-btn" aria-label="Previous pair">Previous</button>
      <button type="button" id="nextBtn" class="nav-btn" aria-label="Next pair">Next</button>
    </div>
  </header>
  <section id="pairView" aria-label="Compare two results">
    <h1 class="request" id="request"></h1>
    <div class="shots" id="shots"></div>
    <div class="choices" role="group" aria-label="Which result is better?">
      <div class="choices-inner">
        <button type="button" class="choice" data-pick="A" aria-pressed="false"><span class="mark" aria-hidden="true"></span><span>A is better</span></button>
        <button type="button" class="choice" data-pick="B" aria-pressed="false"><span class="mark" aria-hidden="true"></span><span>B is better</span></button>
        <button type="button" class="choice" data-pick="-" aria-pressed="false"><span class="mark" aria-hidden="true"></span><span>Can't decide</span></button>
      </div>
    </div>
  </section>
  <section id="endView" hidden aria-labelledby="endTitle">
    <h1 class="end-title" id="endTitle">Summary</h1>
    <p class="end-note" id="endNote"></p>
    <div class="copy-row">
      <label class="sr-only" for="codeInput">Choice line</label>
      <input class="code" id="codeInput" type="text" readonly spellcheck="false" autocomplete="off">
      <button class="copy-btn" id="copyBtn" type="button">Copy line</button>
    </div>
    <p class="copy-status" id="copyStatus" role="status" aria-live="polite"></p>
    <div class="end-nav">
      <button class="nav-btn" id="backBtn" type="button">Back to pair 1</button>
    </div>
  </section>
</main>
<div class="lightbox" id="lightbox" hidden role="dialog" aria-modal="true" aria-label="Full size picture">
  <div class="lightbox-inner">
    <img id="lightboxImg" alt="">
  </div>
  <button class="lightbox-close" id="lightboxClose" type="button" aria-label="Close full size view">Close</button>
</div>
<script>${script}</script>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// Forbidden words in the page

function forbiddenWords(tools, tasks, against) {
    const words = new Set();
    for (const word of [...TOOL_NAMES, ...CONDITIONS, against]) words.add(word);
    for (const tool of tools) words.add(tool);
    for (const task of tasks) words.add(task);
    return [...words].filter(Boolean).map((word) => word.toLowerCase());
}

// The bytes that could hold readable text. Compressed pixels are left out, because a
// three-letter word turns up in them by chance.
function readableBytes(buffer) {
    if (!buffer.subarray(0, 8).equals(PNG_SIG)) return buffer;
    const parts = [];
    let offset = 8;
    while (offset + 12 <= buffer.length) {
        const end = offset + 12 + buffer.readUInt32BE(offset);
        if (buffer.toString('latin1', offset + 4, offset + 8) !== 'IDAT') parts.push(buffer.subarray(offset, end));
        offset = end;
    }
    return Buffer.concat(parts);
}

function scanPage(pageDir, words, requestSummaries = []) {
    const found = [];
    const index = join(pageDir, 'index.html');
    let html = readFileSync(index, 'utf8').toLowerCase();
    for (const summary of requestSummaries) {
        if (summary) html = html.split(String(summary).toLowerCase()).join('');
    }
    for (const word of words) if (html.includes(word)) found.push(`page text: ${word}`);
    const entries = [];
    const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const path = join(dir, entry.name);
            if (entry.isDirectory()) walk(path);
            else entries.push(path);
        }
    };
    walk(pageDir);
    const forbidden = words.filter((word) => word.length >= 2);
    for (const path of entries) {
        if (path === index) continue;
        const rel = relative(pageDir, path).split(sep).join('/').toLowerCase();
        for (const word of forbidden) if (rel.includes(word)) found.push(`file name: ${word}`);
        if (IMAGE_EXT.test(path)) {
            const bytes = readableBytes(readFileSync(path)).toString('latin1').toLowerCase();
            for (const word of forbidden) if (bytes.includes(word)) found.push(`picture data: ${word}`);
        }
    }
    return found;
}

// ---------------------------------------------------------------------------
// Building the page and key

function walkResults(resultsDir, against) {
    const pairs = [];
    const leftOut = [];
    const tools = listDirs(resultsDir);
    const allTasks = new Set();
    // Only tasks that have at least one build of this baseline are part of its comparison.
    // The none baseline covers every task; frontend-design covers only the tasks built for it.
    let scopeTasks = null;
    if (against !== 'none') {
        scopeTasks = new Set();
        for (const tool of tools) {
            for (const task of listDirs(join(resultsDir, tool))) {
                if (existsSync(join(resultsDir, tool, task, against))) scopeTasks.add(task);
            }
        }
    }
    for (const tool of tools) {
        const toolDir = join(resultsDir, tool);
        for (const task of listDirs(toolDir)) {
            if (scopeTasks && !scopeTasks.has(task)) continue;
            const skillDir = join(toolDir, task, 'norma');
            const otherDir = join(toolDir, task, against);
            const skillExists = existsSync(skillDir);
            const otherExists = existsSync(otherDir);
            if (!skillExists && !otherExists) continue;
            allTasks.add(task);
            const skillResult = readResult(skillDir);
            const otherResult = readResult(otherDir);
            if (!finished(skillResult) || !finished(otherResult)) {
                leftOut.push({ tool, task, reason: 'one side has no result' });
                continue;
            }
            const skillShots = shotPaths(skillResult);
            const otherShots = shotPaths(otherResult);
            if (!skillShots.length || !otherShots.length) {
                leftOut.push({ tool, task, reason: 'one side has no pictures' });
                continue;
            }
            const summary = oneSentence(skillResult.summary || skillResult.request) || oneSentence(otherResult.summary || otherResult.request);
            pairs.push({ tool, task, skillResult, otherResult, skillShots, otherShots, summary });
        }
    }
    return { pairs, leftOut, tools, tasks: [...allTasks] };
}

// What each picture shows, read from its file name, and the order that helps a person most:
// English before Spanish, light before dark, desktop before phone, the main view first.
const VIEW_WORDS = [
    { test: /(?:^|-)print(?:-|$)/, text: 'Printed page', rank: 200 },
    { test: /(?:^|-)es(?:-|$)/, text: 'Spanish', rank: 100 },
    { test: /(?:^|-)en(?:-|$)/, text: 'English', rank: 0 },
    { test: /(?:^|-)empty(?:-|$)/, text: 'Empty list', rank: 40 },
    { test: /(?:^|-)dialog-\d/, text: 'Details open', rank: 20 },
    { test: /(?:^|-)dark(?:-|$)/, text: 'Dark', rank: 10 },
    { test: /(?:^|-)light(?:-|$)/, text: 'Light', rank: 0 },
    { test: /(?:^|-)360(?:-|$)/, text: 'Phone', rank: 1 },
    { test: /(?:^|-)800x600(?:-|$)/, text: 'Small window', rank: 1 },
    { test: /(?:^|-)1280(?:x720)?(?:-|$)/, text: 'Desktop', rank: 0 },
];

function viewOf(shot) {
    if (!shot) return { label: '', rank: 0 };
    const name = shot.key.split('/').pop().replace(/\.[a-z]+$/i, '');
    const found = VIEW_WORDS.filter((word) => word.test.test(name));
    return { label: found.map((word) => word.text).reverse().join(', '), rank: found.reduce((sum, word) => sum + word.rank, 0) };
}

function alignShots(skillShots, otherShots) {
    const otherByKey = new Map(otherShots.map((shot) => [shot.key, shot]));
    const allOtherKeys = new Set(otherShots.map((shot) => shot.key));
    const same = skillShots.length === otherShots.length && skillShots.every((shot) => allOtherKeys.has(shot.key));
    if (same) {
        return skillShots.map((shot) => ({ skill: shot, other: otherByKey.get(shot.key) }));
    }
    const count = Math.max(skillShots.length, otherShots.length);
    return Array.from({ length: count }, (_, index) => ({
        skill: skillShots[index] || null,
        other: otherShots[index] || null,
    }));
}

function shuffle(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
        const j = randomInt(i + 1);
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

function generate({ resultsDir, against, pageDir, keyFile }) {
    const found = walkResults(resultsDir, against);
    for (const item of found.leftOut) {
        console.log(`left out: ${item.tool} / ${item.task} (${item.reason})`);
    }
    if (!found.pairs.length) {
        throw new Error(`no pairs to compare against ${against}; ${found.leftOut.length} pair(s) left out`);
    }
    const words = forbiddenWords(found.tools, found.tasks, against);

    mkdirSync(pageDir, { recursive: true });
    rmSync(join(pageDir, 'images'), { recursive: true, force: true });
    const imagesDir = join(pageDir, 'images');
    mkdirSync(imagesDir, { recursive: true });

    let storageKey = '';
    for (let attempt = 0; attempt < 50; attempt += 1) {
        storageKey = `c${randomBytes(8).toString('hex')}`;
        if (!words.some((word) => storageKey.toLowerCase().includes(word))) break;
    }

    const ordered = shuffle(found.pairs);
    const keyPairs = [];
    const pagePairs = ordered.map((pair, index) => {
        const swap = randomInt(2) === 1;
        const views = alignShots(pair.skillShots, pair.otherShots)
            .map((row) => ({ ...row, ...viewOf(row.skill || row.other) }))
            .sort((a, b) => a.rank - b.rank);
        const rows = views.map((row) => {
            const skill = row.skill ? copyPicture(row.skill.abs, imagesDir, words) : null;
            const other = row.other ? copyPicture(row.other.abs, imagesDir, words) : null;
            const sides = swap ? { a: other, b: skill } : { a: skill, b: other };
            return { ...sides, view: row.label };
        });
        const id = index + 1;
        const skillSide = swap ? 'B' : 'A';
        const otherSide = swap ? 'A' : 'B';
        keyPairs.push({
            id,
            tool: pair.tool,
            task: pair.task,
            skill: { condition: 'norma', side: skillSide, path: `${pair.tool}/${pair.task}/norma` },
            other: { condition: against, side: otherSide, path: `${pair.tool}/${pair.task}/${against}` },
            pictures: rows.length,
            request: pair.summary,
        });
        return { n: id, request: pair.summary, rows };
    });

    const html = renderPage({ pairs: pagePairs }, storageKey);
    writeFileSync(join(pageDir, 'index.html'), html);

    const key = {
        version: 1,
        against,
        created: new Date().toISOString(),
        pairs: keyPairs,
    };
    mkdirSync(dirname(keyFile), { recursive: true });
    writeFileSync(keyFile, `${JSON.stringify(key, null, 2)}\n`, { mode: 0o600 });

    const problems = scanPage(pageDir, words, pagePairs.map((pair) => pair.request));
    if (problems.length) {
        throw new Error(`the generated page holds a forbidden word: ${problems.join(', ')}`);
    }
    return { key, included: pagePairs.length, leftOut: found.leftOut.length };
}

function keyInsidePage(pageDir, keyFile) {
    const rel = relative(resolve(pageDir), resolve(keyFile));
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

async function main() {
    let options;
    try {
        options = parseArgs(process.argv.slice(2));
    } catch (error) {
        console.error(`pairs: ${error.message}`);
        console.error(USAGE);
        process.exit(2);
    }
    if (options.help) {
        process.stdout.write(USAGE);
        return;
    }
    try {
        if (!options.results) throw new UsageError('--results DIR is required');
        if (!options.against) throw new UsageError('--against none|frontend-design is required');
        if (!['none', 'frontend-design'].includes(options.against)) throw new UsageError('--against must be none or frontend-design');
        if (!options.out) throw new UsageError('--out PAGE_DIR is required');
        if (!options.key) throw new UsageError('--key KEY_FILE is required');
        const resultsDir = resolve(options.results);
        const pageDir = resolve(options.out);
        const keyFile = resolve(options.key);
        if (!existsSync(resultsDir) || !statSync(resultsDir).isDirectory()) throw new UsageError(`results folder is missing: ${resultsDir}`);
        if (keyInsidePage(pageDir, keyFile)) throw new UsageError('refuse to write the key inside the page folder; choose a key file outside PAGE_DIR');
        const outcome = generate({ resultsDir, against: options.against, pageDir, keyFile });
        console.log(`pairs: ${outcome.included} pair(s) in ${pageDir} against ${options.against}${outcome.leftOut ? `, ${outcome.leftOut} left out` : ''}`);
        console.log(`pairs: key saved in ${keyFile}`);
    } catch (error) {
        if (error instanceof UsageError) {
            console.error(`pairs: ${error.message}`);
            process.exit(2);
        }
        console.error(`pairs: ${error && error.message ? error.message : String(error)}`);
        process.exit(1);
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

export { generate, scanPage, forbiddenWords, renderPage, keyInsidePage };
