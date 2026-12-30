#!/usr/bin/env node
// Runs one task build, or every combination of tools, tasks and conditions, in a sealed box.
// Node 22 alone, no packages.
//
//   node tests/blind/build.mjs --out DIR --tool claude|opencode|agy --task ID \
//        --with none|norma|frontend-design [--model NAME] [--other-skill DIR] \
//        [--limit MINUTES] [--tasks DIR]
//   node tests/blind/build.mjs --all --out DIR --tool LIST --with LIST [--task LIST|all] \
//        [--jobs N] [--model NAME] [--other-skill DIR] [--limit MINUTES] [--tasks DIR]
//
// One build copies start/ to a neutral temporary folder, sets up the skill and rule
// for the condition, commits the starting point, runs the tool inside the box from
// tests/lib/sandbox.mjs, and saves the finished project, logs, checks, pictures and
// one result.json under DIR/<tool>/<task>/<condition>/.
// A run that was refused, hit a usage limit, never started or reached the time limit
// is saved as "no-result" and can be run again. A finished result is skipped.

import { spawn, spawnSync } from 'node:child_process';
import {
    closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync,
    readdirSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { createDetector } from '../lib/detect.mjs';
import { boxed, boxProblem } from '../lib/sandbox.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_TASKS = join(ROOT, 'tests/tasks');
const SKILL_SOURCE = join(ROOT, 'skills/norma');
const RULE_SOURCE = join(ROOT, 'rules/global.md');
const TOOLS = ['claude', 'opencode', 'agy'];
const CONDITIONS = ['none', 'norma', 'frontend-design'];
const DEFAULT_LIMIT_MINUTES = 20;
const DEFAULT_JOBS = 3;
const DEFAULT_AGY_MODEL = 'gemini-4-carbon-low';
const CHECK_TIMEOUT_MS = 10 * 60 * 1000;
const SHOT_TIMEOUT_MS = 5 * 60 * 1000;
const KILL_GRACE_MS = 5000;

const USAGE = `Usage:
  node tests/blind/build.mjs --out DIR --tool claude|opencode|agy --task ID \\
       --with none|norma|frontend-design [--model NAME] [--other-skill DIR] \\
       [--limit MINUTES] [--tasks DIR]
  node tests/blind/build.mjs --all --out DIR --tool LIST --with LIST [--task LIST|all] \\
       [--jobs N] [--model NAME] [--other-skill DIR] [--limit MINUTES] [--tasks DIR]

Options:
  --out DIR          where results are saved as DIR/<tool>/<task>/<condition>/
  --tool LIST        claude, opencode or agy; comma lists allowed with --all
  --task LIST        task folder id, or all to use every complete task; comma lists with --all
  --with LIST        none, norma or frontend-design; comma lists allowed with --all
  --all              run every combination of the given tools, tasks and conditions
  --jobs N           builds at once with --all (default ${DEFAULT_JOBS})
  --model NAME       model passed to every tool and condition (agy default: ${DEFAULT_AGY_MODEL})
  --other-skill DIR  folder copied as the frontend-design skill for the frontend-design condition
  --limit MINUTES    time limit for one tool run (default ${DEFAULT_LIMIT_MINUTES})
  --tasks DIR        task folders (default tests/tasks)
  --help             show this message
`;

class UsageError extends Error {}

// ---------------------------------------------------------------------------
// Arguments

function parseList(text, allowed, flag) {
    const list = String(text).split(',').map((part) => part.trim()).filter(Boolean);
    if (!list.length) throw new UsageError(`${flag} needs at least one value`);
    for (const item of list) {
        if (allowed && !allowed.includes(item)) throw new UsageError(`unknown value for ${flag}: ${item}; use ${allowed.join(', ')}`);
    }
    return [...new Set(list)];
}

function parseArgs(argv) {
    const options = {
        out: null, tool: null, task: null, with: null, all: false, jobs: DEFAULT_JOBS,
        model: null, otherSkill: null, limit: DEFAULT_LIMIT_MINUTES, tasks: DEFAULT_TASKS,
        help: false,
    };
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
            case '--out': options.out = value(); break;
            case '--tool': options.tool = value(); break;
            case '--task': options.task = value(); break;
            case '--with': options.with = value(); break;
            case '--all': options.all = true; break;
            case '--model': options.model = value(); break;
            case '--other-skill': options.otherSkill = value(); break;
            case '--tasks': options.tasks = value(); break;
            case '--limit': {
                const limit = Number(value());
                if (!Number.isFinite(limit) || limit <= 0 || limit > 1440) throw new UsageError('--limit must be a number of minutes from 0 to 1440');
                options.limit = limit;
                break;
            }
            case '--jobs': {
                const jobs = Number(value());
                if (!Number.isInteger(jobs) || jobs < 1 || jobs > 32) throw new UsageError('--jobs must be a whole number from 1 to 32');
                options.jobs = jobs;
                break;
            }
            case '--help':
            case '-h': options.help = true; break;
            default: throw new UsageError(`unknown option: ${raw}`);
        }
    }
    return options;
}

function completeTaskIds(tasksDir) {
    if (!existsSync(tasksDir) || !statSync(tasksDir).isDirectory()) return [];
    return readdirSync(tasksDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .filter((id) => {
            const folder = join(tasksDir, id);
            return existsSync(join(folder, 'request.md')) && existsSync(join(folder, 'start'))
                && existsSync(join(folder, 'check.sh')) && existsSync(join(folder, 'shot.sh'));
        })
        .sort();
}

function taskProblems(tasksDir, task) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(task)) return [`task id "${task}" has characters that are not safe for a folder name`];
    const folder = join(tasksDir, task);
    if (!existsSync(folder)) return [`task folder is missing: ${folder}`];
    const missing = ['request.md', 'start', 'check.sh', 'shot.sh'].filter((name) => !existsSync(join(folder, name)));
    return missing.length ? [`task ${task} is missing ${missing.join(', ')}`] : [];
}

// ---------------------------------------------------------------------------
// Neutral temporary folder

const NEUTRAL_BAD = /(norma|test|none|frontend|claude|opencode|agy)/i;

function makeNeutralRoot() {
    const base = NEUTRAL_BAD.test(tmpdir()) ? '/tmp' : tmpdir();
    for (let attempt = 0; attempt < 20; attempt += 1) {
        const path = join(base, `w-${randomBytes(8).toString('hex')}`);
        if (NEUTRAL_BAD.test(path)) continue;
        try {
            mkdirSync(path, { mode: 0o700 });
            return path;
        } catch (error) {
            if (error && error.code === 'EEXIST') continue;
            throw error;
        }
    }
    throw new Error('could not make a neutral temporary folder');
}

// ---------------------------------------------------------------------------
// Preparing the project

function appendRule(workDir, rule) {
    for (const name of ['AGENTS.md', 'CLAUDE.md']) {
        const target = join(workDir, name);
        if (existsSync(target)) {
            const old = readFileSync(target, 'utf8');
            const gap = old.endsWith('\n') ? '\n' : '\n\n';
            writeFileSync(target, old + gap + rule.trimEnd() + '\n');
        } else {
            writeFileSync(target, rule.endsWith('\n') ? rule : `${rule}\n`);
        }
    }
}

function installSkill(workDir, name, source) {
    const dest = join(workDir, '.agents', 'skills', name);
    mkdirSync(dirname(dest), { recursive: true });
    if (existsSync(dest)) rmSync(dest, { recursive: true, force: true });
    cpSync(source, dest, { recursive: true, dereference: false, verbatimSymlinks: true });
    const linkDir = join(workDir, '.claude', 'skills');
    mkdirSync(linkDir, { recursive: true });
    const link = join(linkDir, name);
    try {
        if (lstatSync(link)) rmSync(link, { recursive: true, force: true });
    } catch {
        // no old link
    }
    symlinkSync(join('..', '..', '.agents', 'skills', name), link);
}

function git(workDir, args) {
    const result = spawnSync('git', args, {
        cwd: workDir,
        encoding: 'utf8',
        env: {
            PATH: process.env.PATH || '/usr/bin:/bin',
            HOME: homedir(),
            LANG: 'C.UTF-8',
            TERM: 'xterm-256color',
            GIT_TERMINAL_PROMPT: '0',
        },
    });
    if (result.error) throw new Error(`git ${args[0]} failed to start: ${result.error.message}`);
    if (result.status !== 0) {
        throw new Error(`git ${args.join(' ')} failed: ${String(result.stderr || result.stdout || '').trim().split('\n')[0] || `code ${result.status}`}`);
    }
}

function prepareWorkdir({ taskDir, workDir, condition, otherSkill }) {
    mkdirSync(workDir, { recursive: true });
    cpSync(join(taskDir, 'start'), workDir, {
        recursive: true,
        filter: (src) => {
            const name = basename(src);
            return name !== '.git' && name !== 'node_modules';
        },
    });
    if (condition === 'norma' || condition === 'frontend-design') {
        const name = condition === 'norma' ? 'norma' : 'frontend-design';
        const source = condition === 'norma' ? SKILL_SOURCE : otherSkill;
        if (!source || !existsSync(join(source, 'SKILL.md'))) {
            throw new Error(`${condition} needs a skill folder with SKILL.md${source ? `: ${source}` : ''}`);
        }
        installSkill(workDir, name, source);
        const rule = readFileSync(RULE_SOURCE, 'utf8').replaceAll('norma', name);
        appendRule(workDir, rule);
    }
    git(workDir, ['init', '-q', '-b', 'main']);
    git(workDir, ['config', 'user.name', 'Sample Builder']);
    git(workDir, ['config', 'user.email', 'sample-builder@users.noreply.github.com']);
    git(workDir, ['config', 'core.hooksPath', '.git/hooks']);
    git(workDir, ['config', 'commit.gpgsign', 'false']);
    git(workDir, ['add', '--', '.']);
    git(workDir, ['commit', '-q', '--no-verify', '-m', 'Start project']);
}

// ---------------------------------------------------------------------------
// Commands and versions

function toolCommand(tool, request, model) {
    if (tool === 'claude') {
        const args = [
            '-p', request,
            '--output-format', 'stream-json',
            '--verbose',
            '--permission-mode', 'acceptEdits',
            '--allowedTools', 'Bash,Edit,Write,Read,Skill,Glob,Grep',
            '--strict-mcp-config',
        ];
        if (model) args.push('--model', model);
        return { command: 'claude', args };
    }
    if (tool === 'opencode') {
        const args = ['run', '--standalone', '--format', 'json', '--auto'];
        if (model) args.push('--model', model);
        args.push(request);
        return { command: 'opencode', args };
    }
    if (tool === 'agy') {
        const args = [
            '--no-server',
            '--output-format', 'stream-json',
            '--model', model || DEFAULT_AGY_MODEL,
            '--dangerously-skip-permissions',
            '-p', request,
        ];
        return { command: 'agy', args };
    }
    throw new Error(`unknown tool: ${tool}`);
}

const versionCache = new Map();

function hostEnv() {
    return {
        HOME: homedir(),
        USER: userInfo().username,
        LOGNAME: userInfo().username,
        SHELL: '/bin/sh',
        PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
        LANG: process.env.LANG || 'C.UTF-8',
        TERM: 'xterm-256color',
        TMPDIR: '/tmp',
    };
}

function toolVersion(tool) {
    if (versionCache.has(tool)) return versionCache.get(tool);
    const result = spawnSync(tool, ['--version'], { encoding: 'utf8', timeout: 15000, env: hostEnv() });
    let version = null;
    if (!result.error && result.status === 0) {
        const text = `${result.stdout || ''}\n${result.stderr || ''}`.split('\n').map((line) => line.trim()).find(Boolean);
        if (text) version = text.slice(0, 120);
    }
    versionCache.set(tool, version);
    return version;
}

// ---------------------------------------------------------------------------
// Reading the tool transcript

const LIMIT_RE = /\b(?:usage|rate|session|weekly|monthly|daily|token) limit\b|\blimit (?:reached|exceeded|resets)\b|\bhit (?:your |the )?limit\b|\bout of (?:extra )?usage\b|\bquota (?:exceeded|reached)\b|\btoo many requests\b|\bcredit balance is too low\b|\binsufficient (?:credits|quota)\b|\bupgrade to (?:continue|keep)\b|\b429\b[^\n]{0,80}(?:rate|limit|error)|(?:rate|limit|quota)[^\n]{0,40}\b429\b/i;
const AUTH_RE = /\bnot logged in\b|\bplease log in\b|\blogin required\b|\bauthentication (?:required|failed|timed out|error)\b|\bnot authenticated\b|\bunauthorized\b|\binvalid api key\b|\boauth\b|\bno credentials\b|\bnot signed in\b/i;
const REFUSAL_RE = /^\s*(?:i(?:'m| am) (?:sorry|unable)|i apologize|i (?:can(?:'t|not)|won'?t|must decline|must refuse)|sorry,? (?:but )?i (?:can(?:'t|not)|won'?t)|as an ai\b|i(?:'m| am) not able to)/i;

function firstLine(value, max = 220) {
    const line = String(value ?? '').split(/\r?\n/).map((part) => part.trim()).find(Boolean) ?? '';
    return line.length > max ? `${line.slice(0, max - 3)}...` : line;
}

function lineMatching(text, pattern) {
    return String(text ?? '').split(/\r?\n/).map((part) => part.trim()).find((line) => line && pattern.test(line)) ?? '';
}

function numberOr(value, fallback = 0) {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function parseTranscript(tool, text) {
    const result = {
        events: 0, hasFinal: false, isError: false, finalText: '', errorText: '', model: null,
        usageSeen: false, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
        cost: null,
    };
    const lines = String(text || '').split(/\r?\n/);
    const texts = [];
    let sawCost = false;
    for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        let event;
        try {
            event = JSON.parse(line);
        } catch {
            continue;
        }
        if (!event || typeof event !== 'object') continue;
        result.events += 1;
        if (tool === 'claude') {
            if (event.type === 'system' && event.subtype === 'init') {
                if (event.model) result.model = event.model;
            } else if (event.type === 'assistant') {
                const content = event.message && event.message.content;
                if (Array.isArray(content)) {
                    for (const block of content) if (block && block.type === 'text' && block.text) texts.push(block.text);
                }
                if (event.message && event.message.model && !result.model) result.model = event.message.model;
            } else if (event.type === 'result') {
                result.hasFinal = true;
                result.isError = Boolean(event.is_error);
                result.finalText = typeof event.result === 'string' ? event.result : '';
                if (event.is_error && !result.errorText) result.errorText = result.finalText || event.subtype || 'error';
                if (typeof event.total_cost_usd === 'number' && Number.isFinite(event.total_cost_usd)) {
                    result.cost = event.total_cost_usd;
                    sawCost = true;
                }
                const usage = event.usage;
                if (usage && typeof usage === 'object') {
                    result.usageSeen = true;
                    result.tokens.input += numberOr(usage.input_tokens);
                    result.tokens.output += numberOr(usage.output_tokens);
                    result.tokens.cacheRead += numberOr(usage.cache_read_input_tokens);
                    result.tokens.cacheWrite += numberOr(usage.cache_creation_input_tokens);
                    result.tokens.reasoning += numberOr(usage.output_tokens_details && usage.output_tokens_details.thinking_tokens);
                }
                if (!result.model && event.modelUsage && typeof event.modelUsage === 'object') {
                    const key = Object.keys(event.modelUsage)[0];
                    if (key) result.model = key;
                }
            }
        } else if (tool === 'opencode') {
            const part = event.part || {};
            if (event.type === 'step_finish') {
                if (typeof part.cost === 'number' && Number.isFinite(part.cost)) {
                    result.cost = numberOr(result.cost) + part.cost;
                    sawCost = true;
                }
                if (part.tokens && typeof part.tokens === 'object') {
                    result.usageSeen = true;
                    result.tokens.input += numberOr(part.tokens.input);
                    result.tokens.output += numberOr(part.tokens.output);
                    result.tokens.reasoning += numberOr(part.tokens.reasoning);
                    result.tokens.cacheRead += numberOr(part.tokens.cache && part.tokens.cache.read);
                    result.tokens.cacheWrite += numberOr(part.tokens.cache && part.tokens.cache.write);
                }
                if (part.reason === 'stop') result.hasFinal = true;
                if (part.reason === 'error' && !result.errorText) result.errorText = part.error || part.message || 'error';
            } else if (event.type === 'text') {
                if (typeof part.text === 'string' && part.text) texts.push(part.text);
            } else if (event.type === 'error') {
                if (!result.errorText) result.errorText = event.error && (event.error.message || event.error.data && event.error.data.message) || event.message || 'error';
            }
            if (!result.model) {
                const model = part.model || (part.state && part.state.model) || event.model;
                if (typeof model === 'string' && model) result.model = model;
            }
        } else if (tool === 'agy') {
            if (event.event === 'init') {
                if (event.init && event.init.model) result.model = event.init.model;
            } else if (event.event === 'step_update') {
                const step = event.step_update || {};
                if (step.state === 'ERROR' && step.tool_info && step.tool_info.error && !result.errorText) {
                    result.errorText = step.tool_info.error.message || 'tool error';
                }
                if (step.text_delta) texts.push(String(step.text_delta));
            } else if (event.event === 'result') {
                const payload = event.result || {};
                result.hasFinal = payload.status !== 'ERROR';
                result.isError = payload.status === 'ERROR';
                result.finalText = typeof payload.response === 'string' ? payload.response : '';
                if (payload.error && !result.errorText) result.errorText = String(payload.error);
                const usage = payload.usage;
                if (usage && typeof usage === 'object') {
                    result.usageSeen = true;
                    result.tokens.input += numberOr(usage.input_tokens);
                    result.tokens.output += numberOr(usage.output_tokens);
                    result.tokens.cacheRead += numberOr(usage.cache_read_tokens);
                    result.tokens.reasoning += numberOr(usage.thinking_tokens);
                }
            }
        }
    }
    if (!result.finalText && texts.length) result.finalText = tool === 'opencode' ? texts.join('\n') : texts.join('');
    if (!sawCost) result.cost = null;
    if (result.usageSeen) {
        // OpenCode counts its reasoning apart from its output; the others include it.
        result.tokens.total = result.tokens.input + result.tokens.output + result.tokens.cacheRead + result.tokens.cacheWrite + (tool === 'opencode' ? result.tokens.reasoning : 0);
    } else {
        result.tokens = null;
    }
    return result;
}

function detectSkillOpened(tool, text, condition) {
    if (condition === 'none') return false;
    const detector = createDetector(tool, condition);
    for (const line of String(text || '').split('\n')) detector.feedLine(line);
    return detector.opened;
}

// ---------------------------------------------------------------------------
// Processes and time limits

function signalGroup(pid, signal) {
    if (!pid) return false;
    try {
        process.kill(-pid, signal);
        return true;
    } catch (error) {
        if (error && error.code === 'ESRCH') return false;
        try {
            process.kill(pid, signal);
            return true;
        } catch {
            return false;
        }
    }
}

function runToFiles({ command, args, cwd, env, stdoutPath, stderrPath, timeoutMs }) {
    return new Promise((resolveRun) => {
        const started = Date.now();
        let outFd = null;
        let errFd = null;
        let child = null;
        let settled = false;
        let timedOut = false;
        let spawnError = null;
        let timer = null;
        let killTimer = null;
        const finish = (code, signal) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            if (killTimer) clearTimeout(killTimer);
            const pid = child && child.pid;
            if (pid) {
                if (signalGroup(pid, 0) || groupAlive(pid)) {
                    signalGroup(pid, 'SIGTERM');
                    killTimer = setTimeout(() => signalGroup(pid, 'SIGKILL'), 1500);
                    killTimer.unref?.();
                }
            }
            for (const fd of [outFd, errFd]) {
                if (fd !== null) { try { closeSync(fd); } catch { /* already closed */ } }
            }
            resolveRun({ code: code ?? null, signal: signal ?? null, timedOut, spawnError, durationMs: Date.now() - started });
        };
        try {
            outFd = openSync(stdoutPath, 'w');
            errFd = openSync(stderrPath, 'w');
            child = spawn(command, args, {
                cwd,
                detached: true,
                stdio: ['ignore', outFd, errFd],
                env,
            });
        } catch (error) {
            spawnError = error;
            finish(null, null);
            return;
        }
        const childRef = child;
        childRef.once('error', (error) => {
            spawnError = error;
            finish(null, null);
        });
        childRef.once('close', (code, signal) => finish(code, signal));
        timer = setTimeout(() => {
            timedOut = true;
            const pid = childRef.pid;
            signalGroup(pid, 'SIGTERM');
            killTimer = setTimeout(() => signalGroup(pid, 'SIGKILL'), KILL_GRACE_MS);
            killTimer.unref?.();
        }, Math.max(1, timeoutMs));
    });
}

function groupAlive(pid) {
    try {
        process.kill(-pid, 0);
        return true;
    } catch (error) {
        return Boolean(error && error.code === 'EPERM');
    }
}

function isExecutable(path) {
    try {
        return (statSync(path).mode & 0o111) !== 0;
    } catch {
        return false;
    }
}

function runScript({ script, args, folder, writable = [], cwd, logPath, timeoutMs }) {
    const viaShell = isExecutable(script) ? null : 'bash';
    // The scripts start code an agent wrote, so they run in the box as well.
    const box = boxed({
        tool: 'check', folder, writable, readable: [join(ROOT, 'tests'), dirname(dirname(script))],
        command: viaShell ? 'bash' : script, args: viaShell ? [script, ...args] : args,
    });
    return runToFiles({
        command: box.command,
        args: box.args,
        cwd,
        env: hostEnv(),
        stdoutPath: logPath,
        stderrPath: logPath,
        timeoutMs,
    });
}

function parseChecks(logPath) {
    const checks = [];
    if (!existsSync(logPath)) return checks;
    const text = readFileSync(logPath, 'utf8');
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        const match = /^(ok|FAIL)\s+(.*)$/i.exec(line);
        if (!match) continue;
        const ok = match[1].toLowerCase() === 'ok';
        checks.push({ ok, text: match[2].trim() });
    }
    return checks;
}

// ---------------------------------------------------------------------------
// One build

function oneSentence(text) {
    const title = /^#\s+(.+)$/m.exec(String(text || ''));
    if (title) return title[1].trim();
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

function copyProject(workDir, projectDir) {
    cpSync(workDir, projectDir, {
        recursive: true,
        dereference: false,
        verbatimSymlinks: true,
        filter: (src) => basename(src) !== 'node_modules',
    });
}

function listShots(resultDir, shotsRel) {
    const folder = join(resultDir, 'shots');
    if (!existsSync(folder)) return [];
    const out = [];
    const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
            const path = join(dir, entry.name);
            if (entry.isDirectory()) walk(path);
            else if (/\.(png|jpe?g|webp|gif)$/i.test(entry.name)) {
                const rel = relative(resultDir, path).split(sep).join('/');
                if (!shotsRel.includes(rel)) shotsRel.push(rel);
                out.push(rel);
            }
        }
    };
    walk(folder);
    return out;
}

async function buildOne({ options, tool, task, condition, resultsDir, tasksDir, otherSkill, model }) {
    const label = `${tool}/${task}/${condition}`;
    const taskDir = join(tasksDir, task);
    const resultDir = join(resultsDir, tool, task, condition);
    const problems = taskProblems(tasksDir, task);
    if (problems.length) throw new Error(problems.join('; '));
    if ((condition === 'norma' || condition === 'frontend-design') && !existsSync(RULE_SOURCE)) {
        throw new Error(`rule file is missing: ${RULE_SOURCE}`);
    }
    if (condition === 'norma' && !existsSync(join(SKILL_SOURCE, 'SKILL.md'))) {
        throw new Error(`skill folder is missing: ${SKILL_SOURCE}`);
    }
    if (condition === 'frontend-design') {
        if (!otherSkill) throw new Error('frontend-design needs --other-skill DIR');
        if (!existsSync(join(otherSkill, 'SKILL.md'))) throw new Error(`--other-skill has no SKILL.md: ${otherSkill}`);
    }
    rmSync(resultDir, { recursive: true, force: true });
    mkdirSync(resultDir, { recursive: true });

    const request = readFileSync(join(taskDir, 'request.md'), 'utf8').trim();
    const summary = oneSentence(request);
    const tempRoot = makeNeutralRoot();
    const workDir = join(tempRoot, `p-${randomBytes(6).toString('hex')}`);
    const startedAt = new Date();
    const started = Date.now();
    const limitMinutes = options.limit;
    const timeoutMs = Math.round(limitMinutes * 60 * 1000);
    const version = toolVersion(tool);
    const requestedModel = model || (tool === 'agy' ? DEFAULT_AGY_MODEL : null);
    const command = toolCommand(tool, request, model);
    const boxedCommand = boxed({ tool, folder: workDir, command: command.command, args: command.args });
    const logPath = join(resultDir, 'log.jsonl');
    const errPath = join(resultDir, 'log.err.txt');
    const result = {
        tool, task, condition, status: 'no-result', outcome: 'not-started', reason: null,
        startedAt: startedAt.toISOString(), endedAt: null, durationSeconds: null, timeLimitMinutes: limitMinutes,
        toolVersion: version, modelRequested: requestedModel, model: null,
        exit: { code: null, signal: null, timedOut: false },
        skillOpened: false, tokens: null, cost: null,
        request, summary,
        command: { program: command.command, args: command.args },
        check: { ran: false, exitCode: null, checks: [], failed: [], log: null },
        shot: { ran: false, exitCode: null, files: [], log: null },
        files: { log: 'log.jsonl', logErr: 'log.err.txt', project: null, checkLog: null, shotLog: null },
    };

    console.log(`[start] ${label}`);
    let run = null;
    try {
        prepareWorkdir({ taskDir, workDir, condition, otherSkill });
        run = await runToFiles({
            command: boxedCommand.command,
            args: boxedCommand.args,
            cwd: workDir,
            env: { PATH: process.env.PATH || '/usr/bin:/bin' },
            stdoutPath: logPath,
            stderrPath: errPath,
            timeoutMs,
        });
    } catch (error) {
        result.reason = `could not prepare or start: ${firstLine(error && error.message ? error.message : String(error))}`;
        result.outcome = 'not-started';
    }

    const durationMs = run ? run.durationMs : Date.now() - started;
    const stdout = existsSync(logPath) ? readFileSync(logPath, 'utf8') : '';
    const stderr = existsSync(errPath) ? readFileSync(errPath, 'utf8') : '';
    const transcript = parseTranscript(tool, stdout);
    result.durationSeconds = Math.round((durationMs / 1000) * 100) / 100;
    result.model = transcript.model || requestedModel;
    result.tokens = transcript.tokens;
    result.cost = transcript.cost;
    result.skillOpened = transcript.events > 0 ? detectSkillOpened(tool, stdout, condition) : false;

    if (run) {
        result.exit = { code: run.code, signal: run.signal, timedOut: run.timedOut };
        const everything = `${stdout}\n${stderr}`;
        let outcome = 'finished';
        let reason = null;
        if (run.spawnError) {
            outcome = 'not-started';
            reason = `could not start: ${firstLine(run.spawnError.message || run.spawnError)}`;
        } else if (run.timedOut) {
            outcome = 'timeout';
            reason = `time limit of ${limitMinutes} minutes reached`;
            result.exit.timedOut = true;
        } else if (!(transcript.hasFinal && !transcript.isError) && LIMIT_RE.test(everything)) {
            // Only when the run did not finish: a finished build may talk about limits.
            outcome = 'limit';
            reason = `usage limit: ${firstLine(lineMatching(everything, LIMIT_RE) || transcript.errorText || stderr)}`;
        } else if (AUTH_RE.test(`${stderr}\n${transcript.errorText}`) && !(transcript.hasFinal && !transcript.isError)) {
            outcome = 'not-started';
            reason = `sign-in or access problem: ${firstLine(lineMatching(`${stderr}\n${transcript.errorText}`, AUTH_RE) || transcript.errorText || stderr)}`;
        } else if (REFUSAL_RE.test(transcript.finalText)) {
            outcome = 'refused';
            reason = `refused: ${firstLine(transcript.finalText)}`;
        } else if (run.code !== 0 || run.signal) {
            const detail = transcript.errorText || firstLine(stderr) || (run.code !== null ? `the tool exited with code ${run.code}` : `the tool ended with signal ${run.signal}`);
            const auth = AUTH_RE.test(detail);
            outcome = auth ? 'not-started' : 'failed';
            reason = auth ? `sign-in or access problem: ${firstLine(detail)}` : `did not finish: ${firstLine(detail)}`;
        } else if (transcript.isError) {
            outcome = 'failed';
            reason = `tool reported an error: ${firstLine(transcript.errorText || transcript.finalText)}`;
        } else if (!transcript.events && !stdout.trim()) {
            outcome = 'not-started';
            reason = `the tool printed nothing${stderr.trim() ? `: ${firstLine(stderr)}` : ''}`;
        }
        if (outcome === 'finished') {
            result.status = 'result';
            result.outcome = 'finished';
            result.reason = null;
        } else {
            result.status = 'no-result';
            result.outcome = outcome;
            result.reason = reason;
        }
    } else if (!result.reason) {
        result.reason = 'the tool did not run';
    }

    result.endedAt = new Date(started + durationMs).toISOString();

    if (result.status === 'result') {
        // Save the project as the tool left it, without node_modules, then run checks and shots.
        const projectDir = join(resultDir, 'project');
        try {
            copyProject(workDir, projectDir);
            result.files.project = 'project';
        } catch (error) {
            result.status = 'no-result';
            result.outcome = 'failed';
            result.reason = `could not save the finished project: ${firstLine(error && error.message ? error.message : String(error))}`;
        }
    }

    if (result.status === 'result') {
        const checkLog = join(resultDir, 'check.log');
        const check = await runScript({
            script: join(taskDir, 'check.sh'),
            args: [workDir],
            folder: workDir,
            cwd: ROOT,
            logPath: checkLog,
            timeoutMs: CHECK_TIMEOUT_MS,
        });
        const checks = parseChecks(checkLog);
        result.check = {
            ran: true,
            exitCode: check.code,
            timedOut: check.timedOut,
            checks,
            failed: checks.filter((item) => !item.ok).map((item) => item.text),
            log: 'check.log',
            durationSeconds: Math.round((check.durationMs / 1000) * 100) / 100,
        };
        result.files.checkLog = 'check.log';

        const shotLog = join(resultDir, 'shot.log');
        const shotsDir = join(resultDir, 'shots');
        mkdirSync(shotsDir, { recursive: true });
        const shot = await runScript({
            script: join(taskDir, 'shot.sh'),
            args: [workDir, shotsDir],
            folder: workDir,
            writable: [shotsDir],
            cwd: ROOT,
            logPath: shotLog,
            timeoutMs: SHOT_TIMEOUT_MS,
        });
        const shotFiles = listShots(resultDir, []);
        result.shot = {
            ran: true,
            exitCode: shot.code,
            timedOut: shot.timedOut,
            files: shotFiles,
            log: 'shot.log',
            durationSeconds: Math.round((shot.durationMs / 1000) * 100) / 100,
        };
        result.files.shotLog = 'shot.log';
    }

    writeFileSync(join(resultDir, 'result.json'), `${JSON.stringify(result, null, 2)}\n`);
    rmSync(tempRoot, { recursive: true, force: true });
    if (result.status === 'result') {
        console.log(`[result] ${label} in ${result.durationSeconds}s, check ${result.check.failed.length ? `${result.check.failed.length} FAIL` : 'ok'}, ${result.shot.files.length} picture(s)`);
    } else {
        console.log(`[no-result] ${label} (${result.outcome}) ${result.reason || ''}`);
    }
    return result;
}

// ---------------------------------------------------------------------------
// Main

async function main() {
    let options;
    try {
        options = parseArgs(process.argv.slice(2));
    } catch (error) {
        console.error(`build: ${error.message}`);
        console.error(USAGE);
        process.exit(2);
    }
    if (options.help) {
        process.stdout.write(USAGE);
        return;
    }
    try {
        if (!options.out) throw new UsageError('--out DIR is required');
        if (!options.tool) throw new UsageError('--tool is required');
        if (!options.with) throw new UsageError('--with is required');
        const tools = parseList(options.tool, TOOLS, '--tool');
        const conditions = parseList(options.with, CONDITIONS, '--with');
        const tasksDir = resolve(options.tasks);
        if (!existsSync(tasksDir)) throw new UsageError(`tasks folder is missing: ${tasksDir}`);
        const resultsDir = resolve(options.out);
        let tasks;
        let ranTasks = [];
        if (options.all) {
            if (!options.task || options.task === 'all') {
                tasks = completeTaskIds(tasksDir);
                if (!tasks.length) throw new UsageError(`no complete tasks found in ${tasksDir}`);
            } else {
                tasks = parseList(options.task, null, '--task');
            }
            ranTasks = tasks;
        } else {
            if (!options.task) throw new UsageError('--task ID is required without --all');
            tasks = parseList(options.task, null, '--task');
            if (tasks.length !== 1 || tools.length !== 1 || conditions.length !== 1) {
                throw new UsageError('without --all, give exactly one tool, one task and one condition; use --all for combinations');
            }
            ranTasks = tasks;
        }
        const otherSkill = options.otherSkill ? resolve(options.otherSkill) : null;
        if (conditions.includes('frontend-design')) {
            if (!otherSkill) throw new UsageError('--other-skill DIR is required with frontend-design');
            if (!existsSync(join(otherSkill, 'SKILL.md'))) throw new UsageError(`--other-skill has no SKILL.md: ${otherSkill}`);
        }
        for (const tool of tools) {
            const problem = boxProblem(tool);
            if (problem) throw new UsageError(problem);
        }
        mkdirSync(resultsDir, { recursive: true });
        const jobs = [];
        for (const tool of tools) {
            for (const task of tasks) {
                for (const condition of conditions) {
                    jobs.push({ tool, task, condition });
                }
            }
        }
        const pending = [];
        let skipped = 0;
        for (const job of jobs) {
            const path = join(resultsDir, job.tool, job.task, job.condition, 'result.json');
            if (existsSync(path)) {
                try {
                    const old = JSON.parse(readFileSync(path, 'utf8'));
                    if (old && old.status === 'result') {
                        skipped += 1;
                        console.log(`[skip] ${job.tool}/${job.task}/${job.condition} already has a finished result`);
                        continue;
                    }
                } catch {
                    // an unreadable result is run again
                }
            }
            pending.push(job);
        }
        if (options.all) console.log(`build: ${jobs.length} combination(s), ${skipped} already finished, ${pending.length} to run, ${options.jobs} at a time`);
        let failures = 0;
        let next = 0;
        const worker = async () => {
            for (;;) {
                const index = next;
                next += 1;
                const job = pending[index];
                if (!job) return;
                try {
                    await buildOne({ options, tool: job.tool, task: job.task, condition: job.condition, resultsDir, tasksDir, otherSkill, model: options.model });
                } catch (error) {
                    failures += 1;
                    console.error(`[error] ${job.tool}/${job.task}/${job.condition}: ${error && error.message ? error.message : String(error)}`);
                }
            }
        };
        const workers = Array.from({ length: Math.min(options.jobs, Math.max(1, pending.length)) }, () => worker());
        await Promise.all(workers);
        if (failures) {
            console.error(`build: ${failures} combination(s) could not run`);
            process.exit(1);
        }
    } catch (error) {
        if (error instanceof UsageError) {
            console.error(`build: ${error.message}`);
            process.exit(2);
        }
        console.error(`build: ${error && error.message ? error.message : String(error)}`);
        process.exit(1);
    }
}

main();
