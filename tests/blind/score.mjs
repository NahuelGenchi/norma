#!/usr/bin/env node
// Scores a blind test from its key and choice line. Node 22 alone, no packages.
//
//   node tests/blind/score.mjs --key KEY_FILE --picks "1A 2B 3-" --results DIR
//   node tests/blind/score.mjs --self-test
//
// The score prints wins, losses and undecided, in total, by tool and by task, the
// pass mark, the exact binomial chance of that many wins by luck alone, every
// failed hard check on the skill side, and the cost and time ratios against the
// baseline (marked over the limit when the skill more than doubles them).

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { pageParts, scanPage } from './pairs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAIRS_SCRIPT = join(HERE, 'pairs.mjs');

const MARKS = {
    none: { pairs: 18, wins: 13 },
    'frontend-design': { pairs: 9, wins: 5 },
};

const USAGE = `Usage:
  node tests/blind/score.mjs --key KEY_FILE --picks "1A 2B 3-" --results DIR
  node tests/blind/score.mjs --self-test

Options:
  --key KEY_FILE   key written by pairs.mjs
  --picks LINE     choice line such as "1A 2B 3-", where - means undecided
  --results DIR    folder holding the built results
  --self-test      check the scorer on made-up keys, picks and pages
  --help           show this message
`;

class UsageError extends Error {}

function parseArgs(argv) {
    const options = { key: null, picks: null, results: null, selfTest: false, help: false };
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
            case '--key': options.key = value(); break;
            case '--picks': options.picks = value(); break;
            case '--results': options.results = value(); break;
            case '--self-test': options.selfTest = true; break;
            case '--help':
            case '-h': options.help = true; break;
            default: throw new UsageError(`unknown option: ${raw}`);
        }
    }
    return options;
}

// ---------------------------------------------------------------------------
// Exact binomial tail

function combination(n, k) {
    let result = 1n;
    const m = Math.min(k, n - k);
    for (let i = 1; i <= m; i += 1) {
        result = (result * BigInt(n - m + i)) / BigInt(i);
    }
    return result;
}

function binomialAtLeast(wins, n) {
    if (wins <= 0) return 1;
    if (wins > n) return 0;
    let sum = 0n;
    for (let k = wins; k <= n; k += 1) sum += combination(n, k);
    const denominator = 1n << BigInt(n);
    return Number(sum) / Number(denominator);
}

// ---------------------------------------------------------------------------
// Picks and scoring

function parsePicks(text, ids) {
    const picks = new Map();
    const tokens = String(text || '').trim().split(/\s+/).filter(Boolean);
    for (const token of tokens) {
        const match = /^(\d+)([AB-])$/i.exec(token);
        if (!match) throw new UsageError(`cannot read pick "${token}"; use forms like 1A, 2B or 3-`);
        const id = Number(match[1]);
        if (!ids.has(id)) throw new UsageError(`pick "${token}" names pair ${id}, which is not in the key`);
        picks.set(id, match[2].toUpperCase());
    }
    return picks;
}

function emptyStat() {
    return { total: 0, wins: 0, losses: 0, undecided: 0, unanswered: 0 };
}

function bump(stat, kind) {
    stat.total += 1;
    stat[kind] += 1;
}

function scoreKey(key, picksText) {
    if (!key || typeof key !== 'object' || !Array.isArray(key.pairs)) throw new UsageError('the key file has no pairs');
    const mark = MARKS[key.against];
    if (!mark) throw new UsageError('the key must be against none or frontend-design');
    const ids = new Set(key.pairs.map((pair) => pair.id));
    const picks = parsePicks(picksText, ids);
    const total = emptyStat();
    const byTool = new Map();
    const byTask = new Map();
    for (const pair of key.pairs) {
        const pick = picks.get(pair.id);
        let kind;
        if (pick === pair.skill.side) kind = 'wins';
        else if (pick === pair.other.side) kind = 'losses';
        else if (pick === undefined) { kind = 'undecided'; total.unanswered += 0; }
        else { kind = 'undecided'; }
        bump(total, kind);
        if (pick === undefined) total.unanswered += 1;
        if (!byTool.has(pair.tool)) byTool.set(pair.tool, emptyStat());
        if (!byTask.has(pair.task)) byTask.set(pair.task, emptyStat());
        bump(byTool.get(pair.tool), kind);
        bump(byTask.get(pair.task), kind);
        if (pick === undefined) {
            byTool.get(pair.tool).unanswered += 1;
            byTask.get(pair.task).unanswered += 1;
        }
    }
    const enoughPairs = total.total >= mark.pairs;
    const pass = enoughPairs && total.wins >= mark.wins;
    const chance = binomialAtLeast(total.wins, total.total);
    return {
        against: key.against,
        requiredPairs: mark.pairs,
        passWins: mark.wins,
        ...total,
        byTool,
        byTask,
        enoughPairs,
        pass,
        chance,
    };
}

// ---------------------------------------------------------------------------
// Results files: failed checks and ratios

function readResultFile(dir) {
    const file = join(dir, 'result.json');
    if (!existsSync(file)) return null;
    try {
        return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
        return null;
    }
}

function pairDirs(resultsDir, pair) {
    const skillRel = pair.skill && pair.skill.path ? pair.skill.path : `${pair.tool}/${pair.task}/norma`;
    const otherRel = pair.other && pair.other.path ? pair.other.path : `${pair.tool}/${pair.task}/${pair.other && pair.other.condition ? pair.other.condition : 'none'}`;
    return {
        skillDir: join(resultsDir, skillRel),
        otherDir: join(resultsDir, otherRel),
    };
}

function failedChecks(key, resultsDir) {
    const failed = [];
    const missing = [];
    for (const pair of key.pairs) {
        const { skillDir } = pairDirs(resultsDir, pair);
        const result = readResultFile(skillDir);
        let checks = [];
        if (result && result.check && Array.isArray(result.check.checks)) checks = result.check.checks;
        else if (result && Array.isArray(result.checks)) checks = result.checks;
        if (!checks.length) {
            const log = join(skillDir, 'check.log');
            if (existsSync(log)) {
                for (const raw of readFileSync(log, 'utf8').split(/\r?\n/)) {
                    const match = /^FAIL\s+(.*)$/i.exec(raw.trim());
                    if (match) checks.push({ ok: false, text: match[1].trim() });
                }
            }
        }
        if (result && result.check && result.check.ran === false) missing.push({ tool: pair.tool, task: pair.task });
        for (const item of checks) {
            const ok = typeof item === 'boolean' ? item : item && typeof item.ok === 'boolean' ? item.ok : item && item.status === 'ok';
            if (ok) continue;
            const text = typeof item === 'string' ? item : item && (item.text || item.name || item.line) ? String(item.text || item.name || item.line) : 'check failed';
            failed.push({ tool: pair.tool, task: pair.task, text });
        }
    }
    return { failed, missing };
}

// Two of the tools print no price, so their tokens are weighed the way providers
// usually price them against new input: cached input 0.1, stored input 1.25, output 5.
function weighedTokens(tool, tokens) {
    if (!tokens) return null;
    const count = (name) => Number(tokens[name]) || 0;
    // OpenCode counts its reasoning apart from its output; the others include it.
    const output = count('output') + (tool === 'opencode' ? count('reasoning') : 0);
    return count('input') + count('cacheRead') * 0.1 + count('cacheWrite') * 1.25 + output * 5;
}

function ratios(key, resultsDir) {
    let skillTime = 0;
    let otherTime = 0;
    let timePairs = 0;
    let skillCost = 0;
    let otherCost = 0;
    let costPairs = 0;
    const tokens = new Map();
    const totalPairs = key.pairs.length;
    for (const pair of key.pairs) {
        const { skillDir, otherDir } = pairDirs(resultsDir, pair);
        const skill = readResultFile(skillDir);
        const other = readResultFile(otherDir);
        if (!skill || !other) continue;
        const st = Number(skill.durationSeconds);
        const ot = Number(other.durationSeconds);
        if (Number.isFinite(st) && Number.isFinite(ot)) {
            skillTime += st;
            otherTime += ot;
            timePairs += 1;
        }
        const skillTokens = weighedTokens(pair.tool, skill.tokens);
        const otherTokens = weighedTokens(pair.tool, other.tokens);
        if (skillTokens !== null && otherTokens !== null) {
            const sum = tokens.get(pair.tool) || { skill: 0, other: 0, pairs: 0 };
            tokens.set(pair.tool, { skill: sum.skill + skillTokens, other: sum.other + otherTokens, pairs: sum.pairs + 1 });
        }
        const sc = skill.cost;
        const oc = other.cost;
        // A tool on a flat plan prints 0, which says nothing about cost.
        if (typeof sc === 'number' && Number.isFinite(sc) && typeof oc === 'number' && Number.isFinite(oc) && (sc > 0 || oc > 0)) {
            skillCost += sc;
            otherCost += oc;
            costPairs += 1;
        }
    }
    const timeAvailable = timePairs > 0 && otherTime > 0;
    const timeRatio = timeAvailable ? skillTime / otherTime : null;
    const timeOver = timeAvailable && skillTime > otherTime * 2;
    const costAvailable = costPairs > 0;
    const costRatio = costAvailable ? (otherCost > 0 ? skillCost / otherCost : (skillCost > 0 ? Infinity : 1)) : null;
    const costOver = costAvailable && skillCost > otherCost * 2;
    return {
        time: { available: timeAvailable, skill: skillTime, other: otherTime, ratio: timeRatio, overLimit: timeOver, pairs: timePairs, totalPairs },
        cost: { available: costAvailable, skill: skillCost, other: otherCost, ratio: costRatio, overLimit: costOver, pairs: costPairs, totalPairs },
        tokens: new Map([...tokens].map(([tool, sum]) => [tool, { ...sum, ratio: sum.other > 0 ? sum.skill / sum.other : Infinity, overLimit: sum.skill > sum.other * 2 }])),
    };
}

// ---------------------------------------------------------------------------
// Report

function ratioText(info) {
    if (!Number.isFinite(info.ratio)) return info.ratio === Infinity ? 'over 2x' : '1.00x';
    return `${info.ratio.toFixed(2)}x`;
}

function sortedEntries(map) {
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

function formatReport(key, score, failed, ratioInfo) {
    const lines = [];
    lines.push(`Blind test score: norma against ${key.against}`);
    lines.push('');
    lines.push(`Pairs: ${score.total} (pass mark is based on ${score.requiredPairs})`);
    if (!score.enoughPairs) lines.push(`not enough pairs: have ${score.total}, need ${score.requiredPairs}`);
    lines.push(`Wins: ${score.wins}`);
    lines.push(`Losses: ${score.losses}`);
    lines.push(`Undecided: ${score.undecided}${score.unanswered ? ` (${score.unanswered} with no pick)` : ''}`);
    lines.push('');
    lines.push('By tool:');
    for (const [tool, stat] of sortedEntries(score.byTool)) {
        lines.push(`  ${tool}: ${stat.wins} wins, ${stat.losses} losses, ${stat.undecided} undecided (${stat.total})`);
    }
    lines.push('');
    lines.push('By task:');
    for (const [task, stat] of sortedEntries(score.byTask)) {
        lines.push(`  ${task}: ${stat.wins} wins, ${stat.losses} losses, ${stat.undecided} undecided (${stat.total})`);
    }
    lines.push('');
    lines.push(`Pass mark: ${score.passWins} of ${score.requiredPairs} wins against ${key.against}; undecided counts as not a win`);
    if (!score.enoughPairs) lines.push('Result: not enough pairs');
    else lines.push(`Result: ${score.pass ? 'PASS' : 'FAIL'} (${score.wins} wins, need ${score.passWins})`);
    lines.push(`Chance by luck alone: ${(score.chance * 100).toFixed(2)}% (${score.wins} or more wins of ${score.total}, p = 0.5, exact binomial)`);
    lines.push('');
    lines.push('Failed hard checks on the skill side:');
    if (!failed.failed.length) lines.push('  No failed hard checks on the skill side.');
    else for (const item of failed.failed) lines.push(`  ${item.tool}/${item.task}: ${item.text}`);
    if (failed.missing.length) {
        for (const item of failed.missing) lines.push(`  ${item.tool}/${item.task}: check did not run`);
    }
    lines.push('');
    if (ratioInfo.cost.available) {
        lines.push(`Cost: skill ${ratioInfo.cost.skill.toFixed(2)} USD, baseline ${ratioInfo.cost.other.toFixed(2)} USD, ratio ${ratioText(ratioInfo.cost)} (${ratioInfo.cost.pairs} of ${ratioInfo.cost.totalPairs} pairs), ${ratioInfo.cost.overLimit ? 'over the limit' : 'within the limit'}`);
    } else {
        lines.push('Cost: not available (the tools did not print cost on both sides)');
    }
    for (const [tool, info] of sortedEntries(ratioInfo.tokens)) {
        lines.push(`Weighed tokens, ${tool}: skill ${Math.round(info.skill)}, baseline ${Math.round(info.other)}, ratio ${ratioText(info)} (${info.pairs} pairs), ${info.overLimit ? 'over the limit' : 'within the limit'}`);
    }
    if (ratioInfo.time.available) {
        lines.push(`Time: skill ${ratioInfo.time.skill.toFixed(1)} s, baseline ${ratioInfo.time.other.toFixed(1)} s, ratio ${ratioText(ratioInfo.time)} (${ratioInfo.time.pairs} of ${ratioInfo.time.totalPairs} pairs), ${ratioInfo.time.overLimit ? 'over the limit' : 'within the limit'}`);
    } else {
        lines.push('Time: not available');
    }
    return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Self-test helpers

function crc32(buffer) {
    let crc = 0xffffffff;
    for (const byte of buffer) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
    const typeBuf = Buffer.from(type, 'latin1');
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([length, typeBuf, data, crc]);
}

function makePng(color, text) {
    const width = 2;
    const height = 2;
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    const rows = [];
    for (let y = 0; y < height; y += 1) {
        rows.push(Buffer.from([0, ...color, ...color]));
    }
    const idat = deflateSync(Buffer.concat(rows));
    const chunks = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr)];
    if (text) chunks.push(pngChunk('tEXt', Buffer.from(`Comment\0${text}`, 'latin1')));
    chunks.push(pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0)));
    return Buffer.concat(chunks);
}

function writeFakeResult(resultsDir, tool, task, condition, options = {}) {
    const dir = join(resultsDir, tool, task, condition);
    const shotsDir = join(dir, 'shots');
    mkdirSync(shotsDir, { recursive: true });
    const result = {
        tool, task, condition,
        status: options.status || 'result',
        durationSeconds: options.durationSeconds ?? 10,
        cost: options.cost === undefined ? 0.5 : options.cost,
        tokens: options.tokens ?? null,
        request: options.request || 'A short page to compare.',
        summary: options.request || 'A short page to compare.',
        check: {
            ran: true,
            exitCode: 0,
            checks: options.checks || [{ ok: true, text: 'page loads' }],
            failed: [],
        },
        shot: { ran: true, exitCode: 0, files: (options.views || ['view-one.png', 'view-two.png']).map((name) => `shots/${name}`) },
    };
    writeFileSync(join(dir, 'result.json'), `${JSON.stringify(result, null, 2)}\n`);
    const views = options.views || ['view-one.png', 'view-two.png'];
    for (let i = 0; i < views.length; i += 1) {
        const color = condition === 'norma' ? [30 + i * 40, 90, 140] : [140, 90 + i * 40, 60];
        const bytes = options.plainPng ? makePng(color, '') : makePng(color, `claude norma frontend-design ${tool} ${task}`);
        writeFileSync(join(shotsDir, views[i]), bytes);
    }
    return dir;
}

function selfTest() {
    let checks = 0;
    let failed = 0;
    const check = (name, condition, detail = '') => {
        checks += 1;
        if (!condition) {
            failed += 1;
            console.error(`score self-test: FAIL ${name}${detail ? `: ${detail}` : ''}`);
        }
    };
    const root = mkdtempSync(join(tmpdir(), 'blind-score-'));
    try {
        // Exact binomial numbers from the issue.
        const chance13of18 = binomialAtLeast(13, 18);
        check('13 or more of 18 is about 4.8%', Math.abs(chance13of18 - 0.048126220703125) < 1e-9, String(chance13of18));
        check('5 or more of 9 is 50%', Math.abs(binomialAtLeast(5, 9) - 0.5) < 1e-12, String(binomialAtLeast(5, 9)));
        check('zero wins is certain by luck', binomialAtLeast(0, 18) === 1);

        // Made-up key against none: 18 pairs, 13 wins, 3 losses, 2 undecided.
        const makeKey = (against, count, tools = ['tool-one', 'tool-two'], tasks = ['task-a', 'task-b', 'task-c']) => {
            const pairs = [];
            for (let i = 1; i <= count; i += 1) {
                const flip = i % 2 === 0;
                pairs.push({
                    id: i,
                    tool: tools[(i - 1) % tools.length],
                    task: tasks[(i - 1) % tasks.length],
                    skill: { condition: 'norma', side: flip ? 'B' : 'A', path: `${tools[(i - 1) % tools.length]}/${tasks[(i - 1) % tasks.length]}/norma` },
                    other: { condition: against, side: flip ? 'A' : 'B', path: `${tools[(i - 1) % tools.length]}/${tasks[(i - 1) % tasks.length]}/${against}` },
                });
            }
            return { version: 1, against, pairs };
        };
        const makePicks = (key, wins, losses, undecided) => {
            const parts = [];
            let w = wins;
            let l = losses;
            let u = undecided;
            for (const pair of key.pairs) {
                if (w > 0) { parts.push(`${pair.id}${pair.skill.side}`); w -= 1; }
                else if (l > 0) { parts.push(`${pair.id}${pair.other.side}`); l -= 1; }
                else if (u > 0) { parts.push(`${pair.id}-`); u -= 1; }
            }
            return parts.join(' ');
        };
        const keyNone = makeKey('none', 18);
        const picks13 = makePicks(keyNone, 13, 3, 2);
        const score13 = scoreKey(keyNone, picks13);
        check('wins, losses and undecided are counted', score13.wins === 13 && score13.losses === 3 && score13.undecided === 2 && score13.total === 18, JSON.stringify(score13));
        check('13 of 18 passes against none', score13.enoughPairs && score13.pass);
        check('chance is about 4.8%', Math.abs(score13.chance - 0.048126220703125) < 1e-9, String(score13.chance));
        check('by tool adds up', [...score13.byTool.values()].reduce((sum, item) => sum + item.total, 0) === 18);
        check('by task adds up', [...score13.byTask.values()].reduce((sum, item) => sum + item.total, 0) === 18);
        const report13 = formatReport(keyNone, score13, failedChecks(keyNone, root), ratios(keyNone, root));
        check('report shows wins, losses and undecided', /Wins: 13/.test(report13) && /Losses: 3/.test(report13) && /Undecided: 2/.test(report13));
        check('report shows the chance', report13.includes('4.81%'), report13);
        check('report shows the pass mark', report13.includes('PASS') && report13.includes('13 of 18'));

        const key12 = makeKey('none', 18);
        const score12 = scoreKey(key12, makePicks(key12, 12, 6, 0));
        check('12 of 18 fails against none', score12.enoughPairs && !score12.pass);
        const key17 = makeKey('none', 17);
        const score17 = scoreKey(key17, makePicks(key17, 17, 0, 0));
        check('17 pairs is not enough pairs', !score17.enoughPairs && !score17.pass);
        check('report says not enough pairs', formatReport(key17, score17, { failed: [], missing: [] }, ratios(key17, root)).includes('not enough pairs'));
        const keyMissing = makeKey('none', 18);
        const scoreMissing = scoreKey(keyMissing, makePicks(keyMissing, 12, 3, 1));
        check('missing picks count as undecided, not wins', scoreMissing.wins === 12 && scoreMissing.undecided === 3 && scoreMissing.unanswered === 2, JSON.stringify(scoreMissing));

        const keyFront5 = makeKey('frontend-design', 9);
        const scoreFront5 = scoreKey(keyFront5, makePicks(keyFront5, 5, 4, 0));
        check('5 of 9 passes against frontend-design', scoreFront5.enoughPairs && scoreFront5.pass);
        check('5 of 9 chance is 50%', Math.abs(scoreFront5.chance - 0.5) < 1e-12);
        const keyFront4 = makeKey('frontend-design', 9);
        const scoreFront4 = scoreKey(keyFront4, makePicks(keyFront4, 4, 5, 0));
        check('4 of 9 fails against frontend-design', scoreFront4.enoughPairs && !scoreFront4.pass);
        const keyFront8 = makeKey('frontend-design', 8);
        const scoreFront8 = scoreKey(keyFront8, makePicks(keyFront8, 8, 0, 0));
        check('8 pairs is not enough pairs for frontend-design', !scoreFront8.enoughPairs);
        check('frontend report says not enough pairs', formatReport(keyFront8, scoreFront8, { failed: [], missing: [] }, ratios(keyFront8, root)).includes('not enough pairs'));

        // Failed hard checks and ratios from made-up results.
        const fakeResults = join(root, 'fake-results');
        writeFakeResult(fakeResults, 'tool-one', 'task-a', 'norma', {
            durationSeconds: 25, cost: 1.2,
            checks: [{ ok: true, text: 'page loads' }, { ok: false, text: 'keeps the Save button' }],
        });
        writeFakeResult(fakeResults, 'tool-one', 'task-a', 'none', { durationSeconds: 10, cost: 0.5 });
        const ratioKey = {
            version: 1, against: 'none',
            pairs: [{
                id: 1, tool: 'tool-one', task: 'task-a',
                skill: { condition: 'norma', side: 'A', path: 'tool-one/task-a/norma' },
                other: { condition: 'none', side: 'B', path: 'tool-one/task-a/none' },
            }],
        };
        const failedList = failedChecks(ratioKey, fakeResults);
        check('failed hard check is found', failedList.failed.length === 1 && failedList.failed[0].text === 'keeps the Save button', JSON.stringify(failedList));
        const ratioInfo = ratios(ratioKey, fakeResults);
        check('time ratio is computed', Math.abs(ratioInfo.time.ratio - 2.5) < 1e-9 && ratioInfo.time.overLimit);
        check('cost ratio is computed', Math.abs(ratioInfo.cost.ratio - 2.4) < 1e-9 && ratioInfo.cost.overLimit);
        const reportRatio = formatReport(ratioKey, scoreKey(ratioKey, '1A'), failedList, ratioInfo);
        check('report lists the failed hard check', reportRatio.includes('keeps the Save button'));
        check('report marks over the limit', (reportRatio.match(/over the limit/g) || []).length === 2, reportRatio);
        check('report marks not enough pairs', reportRatio.includes('not enough pairs'));

        const equalResults = join(root, 'equal-results');
        writeFakeResult(equalResults, 'tool-one', 'task-a', 'norma', { durationSeconds: 20, cost: 1 });
        writeFakeResult(equalResults, 'tool-one', 'task-a', 'none', { durationSeconds: 10, cost: 0.5 });
        const equalInfo = ratios(ratioKey, equalResults);
        check('doubling exactly is not over the limit', Math.abs(equalInfo.time.ratio - 2) < 1e-9 && !equalInfo.time.overLimit && Math.abs(equalInfo.cost.ratio - 2) < 1e-9 && !equalInfo.cost.overLimit);
        const noCostResults = join(root, 'nocost-results');
        writeFakeResult(noCostResults, 'tool-one', 'task-a', 'norma', { durationSeconds: 20, cost: null });
        writeFakeResult(noCostResults, 'tool-one', 'task-a', 'none', { durationSeconds: 10, cost: null });
        check('missing cost is reported as unavailable', !ratios(ratioKey, noCostResults).cost.available);
        writeFakeResult(noCostResults, 'tool-one', 'task-a', 'norma', { cost: 0, tokens: { input: 100, output: 50, cacheRead: 1000, cacheWrite: 40, reasoning: 10 } });
        writeFakeResult(noCostResults, 'tool-one', 'task-a', 'none', { cost: 0, tokens: { input: 100, output: 20 } });
        const tokenInfo = ratios(ratioKey, noCostResults);
        check('a flat plan that prints 0 is not a cost', !tokenInfo.cost.available);
        check('tokens are weighed and compared', tokenInfo.tokens.get('tool-one').skill === 500 && tokenInfo.tokens.get('tool-one').other === 200 && tokenInfo.tokens.get('tool-one').overLimit);
        check('reasoning counts as output where the tool splits it', weighedTokens('opencode', { output: 10, reasoning: 10 }) === 100 && weighedTokens('claude', { output: 10, reasoning: 10 }) === 50);

        // Pairs: two runs give different sides, page carries no forbidden words, key must stay out.
        const pairResults = join(root, 'pair-results');
        for (const tool of ['maker-a', 'maker-b']) {
            for (const task of ['sample-task', 'other-task']) {
                for (const condition of ['norma', 'none']) {
                    writeFakeResult(pairResults, tool, task, condition);
                }
            }
        }
        writeFakeResult(pairResults, 'maker-c', 'sample-task', 'norma');
        const runPairs = (outDir, keyFile) => spawnSync(process.execPath, [
            PAIRS_SCRIPT, '--results', pairResults, '--against', 'none', '--out', outDir, '--key', keyFile,
        ], { encoding: 'utf8', timeout: 30000 });
        const pageOne = join(root, 'page-one');
        const keyOneFile = join(root, 'key-one.json');
        const runOne = runPairs(pageOne, keyOneFile);
        check('pairs runs', runOne.status === 0, `${runOne.status}: ${runOne.stderr}${runOne.stdout}`);
        check('pairs reports the left out pair without its side', /left out: maker-c \/ sample-task/.test(runOne.stdout) && !/left out:.*(norma|none)/.test(runOne.stdout), runOne.stdout);
        const keyOne = JSON.parse(readFileSync(keyOneFile, 'utf8'));
        check('key has the four complete pairs', keyOne.pairs.length === 4 && keyOne.against === 'none');
        check('key ids are 1 to 4', keyOne.pairs.map((pair) => pair.id).join(',') === '1,2,3,4');
        let keyTwo = null;
        let sidesDiffer = false;
        for (let attempt = 0; attempt < 6 && !sidesDiffer; attempt += 1) {
            const pageTwo = join(root, `page-two-${attempt}`);
            const keyTwoFile = join(root, `key-two-${attempt}.json`);
            const runTwo = runPairs(pageTwo, keyTwoFile);
            check('second pairs run works', runTwo.status === 0, `${runTwo.status}: ${runTwo.stderr}`);
            keyTwo = JSON.parse(readFileSync(keyTwoFile, 'utf8'));
            const sidesOf = (key) => Object.fromEntries(key.pairs.map((pair) => [`${pair.tool}/${pair.task}`, pair.skill.side]));
            const a = sidesOf(keyOne);
            const b = sidesOf(keyTwo);
            sidesDiffer = Object.keys(a).some((name) => a[name] !== b[name]);
        }
        check('two runs of pairs give different sides', sidesDiffer);

        const forbidden = ['claude', 'opencode', 'agy', 'antigravity', 'none', 'norma', 'frontend-design', 'maker-a', 'maker-b', 'maker-c', 'sample-task', 'other-task'];
        const pageFiles = [];
        const walk = (dir) => {
            for (const entry of readdirSync(dir, { withFileTypes: true })) {
                const path = join(dir, entry.name);
                if (entry.isDirectory()) walk(path);
                else pageFiles.push(path);
            }
        };
        walk(pageOne);
        check('the page is one file', pageFiles.length === 1 && pageFiles[0].endsWith('index.html'), pageFiles.join(', '));
        const { text, pictures } = pageParts(readFileSync(join(pageOne, 'index.html'), 'utf8'));
        const html = text.toLowerCase();
        check('every picture is inside the page', pictures.length === keyOne.pairs.reduce((sum, pair) => sum + 2 * pair.pictures, 0) && !/images\//.test(html), `${pictures.length}`);
        const badInHtml = forbidden.filter((word) => html.includes(word));
        check('page source has none of the forbidden words', badInHtml.length === 0, badInHtml.join(', '));
        const badInPictures = pictures.flatMap((picture) => {
            const bytes = picture.toString('latin1').toLowerCase();
            return forbidden.filter((word) => bytes.includes(word));
        });
        check('picture metadata has none of the forbidden words', badInPictures.length === 0, badInPictures.join(', '));
        const planted = join(root, 'planted');
        mkdirSync(planted);
        writeFileSync(join(planted, 'index.html'), `<img src="data:image/gif;base64,${Buffer.from('GIF89a made by maker-a').toString('base64')}">`);
        check('scanPage finds a name planted in a picture', scanPage(planted, forbidden, []).join() === 'picture data: maker-a');
        check('scanPage finds no forbidden words', scanPage(pageOne, forbidden, []).length === 0, scanPage(pageOne, forbidden, []).join(', '));
        check('page has the three choices', html.includes('a is better') && html.includes('b is better') && html.includes("can't decide"));
        check('page has no outside addresses', !/https?:\/\//.test(html));
        const badKeyRun = runPairs(pageOne, join(pageOne, 'key.json'));
        check('key inside the page folder is refused', badKeyRun.status !== 0 && !existsSync(join(pageOne, 'key.json')) && /inside the page folder/.test(badKeyRun.stderr), `${badKeyRun.status}: ${badKeyRun.stderr}`);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
    if (failed) {
        console.error(`score: self-test failed, ${failed} of ${checks} checks`);
        process.exit(1);
    }
    console.log(`score: self-test passed, ${checks} checks`);
}

// ---------------------------------------------------------------------------
// Main

function main() {
    let options;
    try {
        options = parseArgs(process.argv.slice(2));
    } catch (error) {
        console.error(`score: ${error.message}`);
        console.error(USAGE);
        process.exit(2);
    }
    if (options.help) {
        process.stdout.write(USAGE);
        return;
    }
    if (options.selfTest) {
        selfTest();
        return;
    }
    try {
        if (!options.key) throw new UsageError('--key KEY_FILE is required');
        if (options.picks === null) throw new UsageError('--picks LINE is required');
        if (!options.results) throw new UsageError('--results DIR is required');
        const keyFile = resolve(options.key);
        const resultsDir = resolve(options.results);
        if (!existsSync(keyFile)) throw new UsageError(`key file is missing: ${keyFile}`);
        if (!existsSync(resultsDir) || !statSync(resultsDir).isDirectory()) throw new UsageError(`results folder is missing: ${resultsDir}`);
        let key;
        try {
            key = JSON.parse(readFileSync(keyFile, 'utf8'));
        } catch (error) {
            throw new UsageError(`cannot read key file: ${error.message}`);
        }
        const score = scoreKey(key, options.picks);
        const failed = failedChecks(key, resultsDir);
        const ratioInfo = ratios(key, resultsDir);
        console.log(formatReport(key, score, failed, ratioInfo));
    } catch (error) {
        if (error instanceof UsageError) {
            console.error(`score: ${error.message}`);
            process.exit(2);
        }
        console.error(`score: ${error && error.message ? error.message : String(error)}`);
        process.exit(1);
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

export { scoreKey, formatReport, failedChecks, ratios, binomialAtLeast, parsePicks };
