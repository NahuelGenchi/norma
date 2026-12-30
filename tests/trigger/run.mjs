#!/usr/bin/env node
// Measures whether coding agents open the norma skill without being asked.
// Node 22 alone, no packages.
//
//   node tests/trigger/run.mjs --tool claude|opencode|agy [--model NAME] [--only ID,ID]
//                              [--jobs N] [--out FILE] [--timeout SEC] [--no-rule]
//   node tests/trigger/run.mjs --self-test

import { execFileSync, spawn } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDetector } from '../lib/detect.mjs';
import { boxed, boxProblem } from '../lib/sandbox.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const REQUESTS_FILE = join(HERE, 'requests.json');
const PROJECTS_DIR = join(HERE, 'projects');
const RESULTS_DIR = join(HERE, 'results');
const SKILL_DIR = join(ROOT, 'skills/norma');
const RULE_FILE = join(ROOT, 'rules/global.md');

const TOOLS = ['claude', 'opencode', 'agy'];
const FORBIDDEN_WORDS = ['norma', 'skill', 'design skill'];
const DEFAULT_JOBS = 4;
const MAX_JOBS = 16;
const DEFAULT_TIMEOUT = 90;

const USAGE = `Usage:
  node tests/trigger/run.mjs --tool claude|opencode|agy [options]
  node tests/trigger/run.mjs --self-test

Options:
  --tool NAME      claude, opencode or agy
  --model NAME     model passed to the tool (agy default: gemini-4-carbon-low)
  --only ID,ID     run only these request ids
  --jobs N         requests to run at once (default ${DEFAULT_JOBS}, at most ${MAX_JOBS})
  --out FILE       where to write the JSON results
  --timeout SEC    stop a run after this many seconds (default ${DEFAULT_TIMEOUT})
  --no-rule        leave out AGENTS.md and CLAUDE.md, to measure the description alone
  --self-test      check requests.json and the output detectors, without calling a tool
  --help           show this message

Each request runs in a fresh temporary folder with a copy of its project,
skills/norma copied to .agents/skills/norma and linked from .claude/skills/norma.
Without --no-rule, rules/global.md is written as AGENTS.md and CLAUDE.md there.
`;

class UsageError extends Error {}
class ConfigError extends Error {}

// ---------------------------------------------------------------------------
// Arguments

function parseArgs(argv) {
  const options = {
    tool: null,
    model: null,
    only: null,
    jobs: DEFAULT_JOBS,
    out: null,
    timeout: DEFAULT_TIMEOUT,
    noRule: false,
    selfTest: false,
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
      case '--tool':
        options.tool = value();
        break;
      case '--model':
        options.model = value();
        break;
      case '--only':
        options.only = value().split(',').map((id) => id.trim()).filter(Boolean);
        break;
      case '--jobs': {
        const text = value();
        const jobs = Number(text);
        if (!Number.isInteger(jobs) || jobs < 1 || jobs > MAX_JOBS) throw new UsageError(`--jobs must be a whole number from 1 to ${MAX_JOBS}`);
        options.jobs = jobs;
        break;
      }
      case '--out':
        options.out = value();
        break;
      case '--timeout': {
        const text = value();
        const timeout = Number(text);
        if (!Number.isFinite(timeout) || timeout <= 0 || timeout > 3600) throw new UsageError('--timeout must be a number of seconds from 1 to 3600');
        options.timeout = timeout;
        break;
      }
      case '--no-rule':
        options.noRule = true;
        break;
      case '--self-test':
        options.selfTest = true;
        break;
      case '--help':
      case '-h':
        options.help = true;
        break;
      default:
        throw new UsageError(`unknown option: ${raw}`);
    }
  }

  return options;
}

// ---------------------------------------------------------------------------
// Requests and projects

function loadRequests() {
  let data;
  try {
    data = JSON.parse(readFileSync(REQUESTS_FILE, 'utf8'));
  } catch (err) {
    throw new ConfigError(`cannot read tests/trigger/requests.json: ${err.message}`);
  }
  if (!Array.isArray(data)) throw new ConfigError('tests/trigger/requests.json must hold a JSON array');
  return data;
}

function hasFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).some((entry) => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? hasFiles(path) : entry.isFile();
  });
}

function projectNames() {
  if (!existsSync(PROJECTS_DIR)) return [];
  return readdirSync(PROJECTS_DIR, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
}

function validateRequests(requests) {
  const problems = [];
  if (requests.length !== 20) problems.push(`expected 20 requests, found ${requests.length}`);
  const opens = requests.filter((item) => item && item.should_open === true).length;
  const closes = requests.filter((item) => item && item.should_open === false).length;
  if (opens !== 10) problems.push(`expected 10 requests with should_open true, found ${opens}`);
  if (closes !== 10) problems.push(`expected 10 requests with should_open false, found ${closes}`);

  const projects = projectNames();
  const seen = new Set();
  requests.forEach((item, index) => {
    const where = `request ${index + 1}${item && typeof item.id === 'string' ? ` (${item.id})` : ''}`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      problems.push(`${where}: must be an object`);
      return;
    }
    const required = ['id', 'should_open', 'request', 'project'];
    const missing = required.filter((key) => !(key in item));
    if (missing.length) problems.push(`${where}: missing ${missing.join(', ')}`);
    if (typeof item.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id)) {
      problems.push(`${where}: id must be lowercase words joined by hyphens`);
    } else if (seen.has(item.id)) {
      problems.push(`${where}: duplicate id`);
    } else {
      seen.add(item.id);
    }
    if (typeof item.should_open !== 'boolean') problems.push(`${where}: should_open must be true or false`);
    if (typeof item.request !== 'string' || !item.request.trim()) {
      problems.push(`${where}: request text is empty`);
    } else {
      const lower = item.request.toLowerCase();
      for (const word of FORBIDDEN_WORDS) {
        if (lower.includes(word)) problems.push(`${where}: request text contains "${word}"`);
      }
    }
    if (typeof item.project !== 'string' || !projects.includes(item.project)) {
      problems.push(`${where}: project "${item.project}" has no folder in tests/trigger/projects`);
    } else if (!hasFiles(join(PROJECTS_DIR, item.project))) {
      problems.push(`${where}: project "${item.project}" has no files`);
    }
  });
  return problems;
}

// ---------------------------------------------------------------------------
// Reading failures

const LIMIT = /(?:usage|rate|weekly|session|daily)[ _-]?limit|quota|out of credits|credit balance|too many requests|\b429\b|hit (?:your |the )?(?:\w+ )?limit|reached (?:your |the )?(?:\w+ )?limit|limit (?:reached|exceeded|resets)|resets? (?:at|in|\d)/i;
const REFUSED = /\brefus|\bdenied\b|\bnot allowed\b|\bforbidden\b|\bpermission\b|\bblocked\b|\bpolicy\b/i;

// ---------------------------------------------------------------------------
// Turning a detector state into one of three outcomes

function firstLine(value, max = 220) {
  const line = String(value ?? '').split(/\r?\n/).map((part) => part.trim()).find(Boolean) ?? '';
  return line.length > max ? `${line.slice(0, max - 3)}...` : line;
}

function matchingLine(value, pattern) {
  return String(value ?? '').split(/\r?\n/).map((part) => part.trim()).find((line) => line && pattern.test(line)) ?? '';
}

function classifyRun(detector, proc, timeoutSeconds) {
  if (detector.opened) {
    return { status: 'opened', opened: true, reason: detector.openedReason || 'the skill was opened' };
  }
  if (proc.spawnError) {
    return { status: 'no-result', opened: null, reason: `could not start the tool: ${firstLine(proc.spawnError.message)}` };
  }
  const errorText = [detector.errorText(), proc.stderrText].filter(Boolean).join('\n');
  if (proc.timedOut) {
    if (detector.hasAnswer()) {
      return { status: 'not-opened', opened: false, reason: 'answered without opening the skill before the time limit' };
    }
    return { status: 'no-result', opened: null, reason: `timed out after ${timeoutSeconds} seconds without an answer` };
  }
  if (LIMIT.test(errorText)) {
    const line = matchingLine(errorText, LIMIT) || detector.error || firstLine(proc.stderrText);
    return { status: 'no-result', opened: null, reason: `usage limit: ${firstLine(line)}` };
  }
  if (detector.error || (proc.code !== null && proc.code !== 0) || (proc.signal && !proc.timedOut)) {
    const message = detector.error || firstLine(proc.stderrText) || (proc.code !== null ? `the tool exited with code ${proc.code}` : `the tool ended with signal ${proc.signal}`);
    const prefix = REFUSED.test(errorText) ? 'refused' : 'failed';
    return { status: 'no-result', opened: null, reason: `${prefix}: ${firstLine(message)}` };
  }
  if (detector.hasAnswer()) {
    return { status: 'not-opened', opened: false, reason: 'finished without opening the skill' };
  }
  const notice = firstLine(proc.stderrText) || 'the tool finished without an answer';
  return { status: 'no-result', opened: null, reason: `no answer: ${notice}` };
}

// ---------------------------------------------------------------------------
// Processes: one detached group per run, stopped by process id

const active = new Set();

function signalGroup(pid, signal) {
  if (!pid) return false;
  try {
    process.kill(-pid, signal);
    return true;
  } catch (err) {
    if (err && err.code === 'ESRCH') return false;
    try {
      process.kill(pid, signal);
      return true;
    } catch {
      return false;
    }
  }
}

function groupExists(pid) {
  if (!pid) return false;
  try {
    process.kill(-pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
}

function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

const MAX_CAPTURE = 200000;

function appendCapped(current, extra, max = MAX_CAPTURE) {
  if (current.length >= max) return current;
  const next = current + extra;
  return next.length > max ? next.slice(0, max) : next;
}

function runProcess(command, args, cwd, detector, timeoutMs, token) {
  return new Promise((resolvePromise) => {
    let settled = false;
    let child;
    let spawnError = null;
    let timedOut = false;
    let stopReason = null;
    let stopRequested = false;
    let stdoutPending = '';
    let stdoutText = '';
    let stderrText = '';
    let timer = null;
    let killTimer = null;
    const started = Date.now();

    const finish = async (code, signal) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      if (stdoutPending) {
        detector.feedLine(stdoutPending);
        stdoutPending = '';
      }
      const pid = child && child.pid;
      if (pid && groupExists(pid)) {
        signalGroup(pid, 'SIGTERM');
        const deadline = Date.now() + 1500;
        while (Date.now() < deadline && groupExists(pid)) await sleep(30);
        if (groupExists(pid)) signalGroup(pid, 'SIGKILL');
      }
      resolvePromise({
        code: code ?? null,
        signal: signal ?? null,
        timedOut,
        stopReason,
        stdoutText,
        stderrText,
        spawnError,
        durationMs: Date.now() - started,
      });
    };

    try {
      child = spawn(command, args, {
        cwd,
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: process.env,
      });
    } catch (err) {
      spawnError = err;
      finish(null, null);
      return;
    }
    if (token) token.child = child;

    const requestStop = (reason) => {
      if (stopRequested) return;
      stopRequested = true;
      stopReason = reason;
      const pid = child.pid;
      signalGroup(pid, 'SIGTERM');
      killTimer = setTimeout(() => signalGroup(pid, 'SIGKILL'), 2000);
    };

    child.on('error', (err) => {
      spawnError = err;
      finish(null, null);
    });

    if (child.stdout) {
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        stdoutText = appendCapped(stdoutText, chunk);
        stdoutPending += chunk;
        let at;
        while ((at = stdoutPending.indexOf('\n')) !== -1) {
          const line = stdoutPending.slice(0, at);
          stdoutPending = stdoutPending.slice(at + 1);
          detector.feedLine(line);
          if (detector.opened && !stopRequested) requestStop('opened');
        }
      });
    }

    if (child.stderr) {
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (chunk) => {
        stderrText = appendCapped(stderrText, chunk);
      });
    }

    child.on('close', (code, signal) => {
      finish(code, signal);
    });

    timer = setTimeout(() => {
      timedOut = true;
      if (!stopRequested) requestStop('timeout');
    }, timeoutMs);
  });
}

function installSignalHandlers() {
  let stopping = false;
  const stop = (code) => {
    if (stopping) return;
    stopping = true;
    for (const item of active) {
      if (item.child && item.child.pid) signalGroup(item.child.pid, 'SIGKILL');
    }
    for (const item of active) {
      try {
        rmSync(item.folder, { recursive: true, force: true });
      } catch {
        // Nothing else to clean.
      }
    }
    process.exit(code);
  };
  process.once('SIGINT', () => stop(130));
  process.once('SIGTERM', () => stop(143));
}

// ---------------------------------------------------------------------------
// Running one request

function toolCommand(tool, request, model, folder) {
  if (tool === 'claude') {
    const args = [
      '-p',
      request,
      '--output-format',
      'stream-json',
      '--verbose',
      '--permission-mode',
      'plan',
      // Plan mode saves its plan file under this folder by default. Keep it
      // inside the temporary folder so nothing is written outside it.
      '--settings',
      JSON.stringify({ plansDirectory: join(folder, '.plans') }),
    ];
    if (model) args.push('--model', model);
    return { command: 'claude', args };
  }
  if (tool === 'opencode') {
    const args = ['run', '--standalone', '--format', 'json', '--agent', 'plan'];
    if (model) args.push('--model', model);
    args.push(request);
    return { command: 'opencode', args };
  }
  if (tool === 'agy') {
    // Its planning mode still runs commands and writes files, which is safe only in the box.
    const args = ['--no-server', '--output-format', 'stream-json', '--mode', 'plan', '--dangerously-skip-permissions'];
    args.push('--model', model || 'gemini-4-carbon-low', '-p', request);
    return { command: 'agy', args };
  }
  throw new Error(`unknown tool: ${tool}`);
}

function probeTool(command) {
  try {
    const out = execFileSync(command, ['--version'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 20000,
    });
    return { found: true, version: firstLine(out) || 'unknown' };
  } catch (err) {
    if (err && err.code === 'ENOENT') return { found: false, version: 'unknown' };
    const out = err && err.stdout ? String(err.stdout) : '';
    return { found: true, version: firstLine(out) || 'unknown' };
  }
}

function sanitizeText(value, folder) {
  let text = String(value ?? '');
  if (folder) text = text.replaceAll(folder, '<work>');
  const home = homedir();
  if (home) text = text.replaceAll(home, '~');
  return text.replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();
}

function sanitizeMultiline(value, folder) {
  let text = String(value ?? '');
  if (folder) text = text.replaceAll(folder, '<work>');
  const home = homedir();
  if (home) text = text.replaceAll(home, '~');
  return text.replace(/[\u2013\u2014]/g, '-').trim();
}

async function runOne(request, options) {
  const folder = mkdtempSync(join(tmpdir(), 'work-'));
  const token = { folder, child: null };
  active.add(token);
  const started = Date.now();
  try {
    let detector;
    let proc;
    try {
      cpSync(join(PROJECTS_DIR, request.project), folder, { recursive: true });
      mkdirSync(join(folder, '.agents/skills'), { recursive: true });
      cpSync(SKILL_DIR, join(folder, '.agents/skills/norma'), { recursive: true });
      mkdirSync(join(folder, '.claude/skills'), { recursive: true });
      symlinkSync('../../.agents/skills/norma', join(folder, '.claude/skills/norma'), 'dir');
      if (!options.noRule) {
        const rule = readFileSync(RULE_FILE, 'utf8');
        writeFileSync(join(folder, 'AGENTS.md'), rule);
        writeFileSync(join(folder, 'CLAUDE.md'), rule);
      }
      if (options.tool === 'claude') mkdirSync(join(folder, '.plans'), { recursive: true });
      detector = createDetector(options.tool);
      const run = toolCommand(options.tool, request.request, options.model, folder);
      const { command, args } = boxed({ tool: options.tool, folder, ...run });
      proc = await runProcess(command, args, folder, detector, options.timeout * 1000, token);
    } catch (err) {
      return {
        id: request.id,
        should_open: request.should_open,
        project: request.project,
        request: request.request,
        opened: null,
        status: 'no-result',
        reason: sanitizeText(`could not start the request: ${firstLine(err.message)}`, folder),
        durationSeconds: Math.round((Date.now() - started) / 100) / 10,
        exitCode: null,
        answer: null,
        detectedModel: null,
        detectedVersion: null,
      };
    }

    const outcome = classifyRun(detector, proc, options.timeout);
    const answer = sanitizeMultiline(detector.finalAnswer(), folder).slice(0, 4000);
    return {
      id: request.id,
      should_open: request.should_open,
      project: request.project,
      request: request.request,
      opened: outcome.opened,
      status: outcome.status,
      reason: sanitizeText(outcome.reason, folder),
      durationSeconds: Math.round((Date.now() - started) / 100) / 10,
      exitCode: proc.code,
      answer: answer || null,
      detectedModel: detector.detectedModel || null,
      detectedVersion: detector.detectedVersion || null,
    };
  } finally {
    token.child = null;
    rmSync(folder, { recursive: true, force: true });
    active.delete(token);
  }
}

function buenosAiresTimestamp(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date).reduce((acc, part) => {
    acc[part.type] = part.value;
    return acc;
  }, {});
  return {
    stamp: `${parts.year}${parts.month}${parts.day}-${parts.hour}${parts.minute}${parts.second}`,
    iso: `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}-03:00`,
  };
}

function formatResultLine(result) {
  const status = result.status.padEnd(10);
  const side = result.should_open ? 'wanted  ' : 'unwanted';
  return `${status}  ${result.id.padEnd(24)} ${side}  ${result.reason} (${result.durationSeconds.toFixed(1)}s)`;
}

function displayPath(path) {
  const rel = relative(process.cwd(), path);
  return rel && !rel.startsWith('..') ? rel : path;
}

// ---------------------------------------------------------------------------
// Running all selected requests

async function runRequests(options) {
  if (!existsSync(join(SKILL_DIR, 'SKILL.md'))) {
    throw new ConfigError('skills/norma/SKILL.md is missing; copy the skill there before running these requests');
  }
  if (!options.noRule && !existsSync(RULE_FILE)) {
    throw new ConfigError('rules/global.md does not exist; write the global rule first, or pass --no-rule to measure the skill description alone');
  }

  const requests = loadRequests();
  const problems = validateRequests(requests);
  if (problems.length) {
    throw new ConfigError(`tests/trigger/requests.json is not valid:\n  ${problems.join('\n  ')}`);
  }

  let selected = requests;
  if (options.only) {
    if (options.only.length === 0) throw new UsageError('--only needs at least one request id');
    const known = new Set(requests.map((item) => item.id));
    const unknown = options.only.filter((id) => !known.has(id));
    if (unknown.length) throw new UsageError(`unknown request id: ${unknown.join(', ')}`);
    selected = requests.filter((item) => options.only.includes(item.id));
  }

  if (!TOOLS.includes(options.tool)) throw new UsageError(`unknown tool "${options.tool}"; use claude, opencode or agy`);

  const probe = probeTool(options.tool);
  if (!probe.found) throw new ConfigError(`${options.tool} was not found on PATH`);

  const problem = boxProblem(options.tool);
  if (problem) throw new ConfigError(problem);

  installSignalHandlers();

  const { stamp, iso } = buenosAiresTimestamp();
  const results = new Array(selected.length);
  let nextIndex = 0;
  const workerCount = Math.max(1, Math.min(options.jobs, selected.length));

  console.log(`Running ${selected.length} request${selected.length === 1 ? '' : 's'} with ${options.tool} (${probe.version})${options.noRule ? ', without rule files' : ''}, timeout ${options.timeout}s, up to ${workerCount} at once.`);

  const worker = async () => {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= selected.length) return;
      const result = await runOne(selected[index], options);
      results[index] = result;
      console.log(formatResultLine(result));
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const tally = (list) => ({
    total: list.length,
    opened: list.filter((item) => item.status === 'opened').length,
    notOpened: list.filter((item) => item.status === 'not-opened').length,
    noResult: list.filter((item) => item.status === 'no-result').length,
  });
  const summary = {
    total: results.length,
    wanted: tally(results.filter((item) => item.should_open)),
    unwanted: tally(results.filter((item) => !item.should_open)),
  };

  console.log(`Summary: opened ${summary.wanted.opened} of ${summary.wanted.total} wanted, ${summary.unwanted.opened} of ${summary.unwanted.total} unwanted; no result: ${summary.wanted.noResult} wanted, ${summary.unwanted.noResult} unwanted.`);

  const detectedModel = results.find((item) => item.detectedModel)?.detectedModel ?? null;
  const json = {
    tool: options.tool,
    toolVersion: probe.version,
    model: options.model || detectedModel || 'tool default',
    date: iso,
    rule: options.noRule ? 'none' : 'rules/global.md',
    timeoutSeconds: options.timeout,
    jobs: workerCount,
    summary,
    results: results.map(({ detectedModel: _model, detectedVersion: _version, ...rest }) => rest),
  };

  const outPath = options.out ? resolve(process.cwd(), options.out) : join(RESULTS_DIR, `${options.tool}-${stamp}.json`);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(json, null, 2)}\n`);
  console.log(`Results written to ${displayPath(outPath)}`);
}

// ---------------------------------------------------------------------------
// Self-test: requests.json and the detectors, without calling any tool

function selfTest() {
  let failures = 0;
  const fail = (message) => {
    console.error(`trigger self-test: ${message}`);
    failures += 1;
  };

  let requests = null;
  try {
    requests = loadRequests();
  } catch (err) {
    fail(err.message);
  }
  if (requests) {
    const problems = validateRequests(requests);
    for (const problem of problems) fail(`requests.json: ${problem}`);
    if (problems.length === 0) {
      console.log(`trigger self-test: requests.json ok, ${requests.length} requests (${requests.filter((item) => item.should_open).length} wanted, ${requests.filter((item) => !item.should_open).length} unwanted), ${projectNames().length} projects`);
    }
  }

  const claudeInit = { type: 'system', subtype: 'init', model: 'claude-opus-5-6', cwd: '/work', session_id: 's1' };
  const opencodeStart = { type: 'step_start', timestamp: 1, part: { type: 'step-start' } };
  const agyInit = { event: 'init', conversation_id: 'c1', init: { model: 'gemini-4-carbon-low', cwd: '/work', permission_mode: 'plan' } };

  const cases = [
    // Claude Code
    {
      name: 'Skill tool',
      tool: 'claude',
      status: 'opened',
      reason: /Skill tool/,
      lines: [
        claudeInit,
        { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'norma' } }] } },
      ],
    },
    {
      name: 'Read of SKILL.md',
      tool: 'claude',
      status: 'opened',
      reason: /SKILL\.md/,
      lines: [
        { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: '/work/.agents/skills/norma/SKILL.md' } }] } },
      ],
    },
    {
      name: 'finished without opening',
      tool: 'claude',
      status: 'not-opened',
      reason: /without opening/,
      lines: [
        claudeInit,
        { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: '/work/index.html' } }] } },
        { type: 'assistant', message: { content: [{ type: 'text', text: 'Done.' }] } },
        { type: 'result', subtype: 'success', is_error: false, result: 'Done.' },
      ],
    },
    {
      name: 'usage limit',
      tool: 'claude',
      status: 'no-result',
      reason: /usage limit/,
      lines: [
        { type: 'result', subtype: 'success', is_error: true, result: "You've hit your usage limit. Resets at 5pm." },
      ],
      proc: { code: 1, stderrText: '[claude-code:rate_limit] limit reached' },
    },
    {
      name: 'timeout without answer',
      tool: 'claude',
      status: 'no-result',
      reason: /timed out/,
      lines: [claudeInit],
      proc: { code: null, timedOut: true },
    },

    // OpenCode
    {
      name: 'skill tool',
      tool: 'opencode',
      status: 'opened',
      reason: /skill tool/,
      lines: [
        opencodeStart,
        { type: 'tool_use', timestamp: 2, part: { type: 'tool', tool: 'skill', state: { status: 'completed', input: { id: 'norma' } } } },
      ],
    },
    {
      name: 'read of SKILL.md',
      tool: 'opencode',
      status: 'opened',
      reason: /SKILL\.md/,
      lines: [
        { type: 'tool_use', timestamp: 2, part: { type: 'tool', tool: 'read', state: { status: 'completed', input: { path: '/work/.claude/skills/norma/SKILL.md' } } } },
      ],
    },
    {
      name: 'finished without opening',
      tool: 'opencode',
      status: 'not-opened',
      reason: /without opening/,
      lines: [
        opencodeStart,
        { type: 'tool_use', timestamp: 2, part: { type: 'tool', tool: 'read', state: { status: 'completed', input: { path: '/work/server.mjs' } } } },
        { type: 'step_finish', timestamp: 3, part: { type: 'step-finish', reason: 'tool-calls' } },
        opencodeStart,
        { type: 'text', timestamp: 4, part: { type: 'text', text: '4173' } },
        { type: 'step_finish', timestamp: 5, part: { type: 'step-finish', reason: 'stop' } },
      ],
    },
    {
      name: 'usage limit',
      tool: 'opencode',
      status: 'no-result',
      reason: /usage limit/,
      lines: [
        { type: 'error', timestamp: 1, error: { type: 'provider.rate-limit', message: 'Usage limit reached for this account' } },
      ],
      proc: { code: 1 },
    },

    {
      name: 'shell read of SKILL.md',
      tool: 'opencode',
      status: 'opened',
      reason: /shell read/,
      lines: [
        { type: 'tool_use', timestamp: 2, part: { type: 'tool', tool: 'shell', state: { status: 'completed', input: { command: 'cd .agents/skills/norma && cat SKILL.md' } } } },
      ],
    },
    {
      name: 'listing the skill folder only',
      tool: 'opencode',
      status: 'not-opened',
      reason: /without opening/,
      lines: [
        { type: 'tool_use', timestamp: 2, part: { type: 'tool', tool: 'shell', state: { status: 'completed', input: { command: 'cat AGENTS.md; ls .agents/skills/norma/SKILL.md' } } } },
        { type: 'text', timestamp: 4, part: { type: 'text', text: 'Done.' } },
        { type: 'step_finish', timestamp: 5, part: { type: 'step-finish', reason: 'stop' } },
      ],
    },

    // Antigravity
    {
      name: 'read of SKILL.md',
      tool: 'agy',
      status: 'opened',
      reason: /SKILL\.md/,
      lines: [
        agyInit,
        { event: 'step_update', step_update: { step_type: 'tool', state: 'DONE', tool_name: 'read_file', tool_info: { name: 'read_file', parameters: { Path: '/work/.agents/skills/norma/SKILL.md' } } } },
      ],
    },
    {
      name: 'finished without opening',
      tool: 'agy',
      status: 'not-opened',
      reason: /without opening/,
      lines: [
        agyInit,
        { event: 'step_update', step_update: { step_type: 'tool', state: 'DONE', tool_name: 'read_file', tool_info: { name: 'read_file', parameters: { Path: '/work/index.html' } } } },
        { event: 'step_update', step_update: { step_type: 'agent_response', state: 'ACTIVE', text_delta: 'Done.' } },
        { event: 'result', result: { conversation_id: 'c1', status: 'SUCCESS', response: 'Done.' } },
      ],
    },
    {
      name: 'denied tools, no output',
      tool: 'agy',
      status: 'no-result',
      reason: /no answer/,
      lines: [
        { event: 'init', conversation_id: 'c2', init: { model: 'gemini-4-carbon-low', cwd: '/work', permission_mode: 'strict' } },
        { event: 'result', result: { conversation_id: 'c2', status: 'SUCCESS', response: '', denied_actions: [{ action: 'read_file', display_name: 'ReadFile' }] } },
      ],
      proc: { stderrText: 'agy: no output produced: one or more tools required the "command", "read_file" permissions that headless mode cannot prompt for, so they were auto-denied.' },
    },
    {
      name: 'usage limit',
      tool: 'agy',
      status: 'no-result',
      reason: /usage limit/,
      lines: [
        { event: 'result', result: { conversation_id: 'c3', status: 'ERROR', response: 'You have reached your usage limit. Resets tomorrow at 09:00.' } },
      ],
      proc: { code: 1 },
    },
  ];

  const passedByTool = { claude: 0, opencode: 0, agy: 0 };
  for (const sample of cases) {
    const detector = createDetector(sample.tool);
    for (const line of sample.lines) detector.feedLine(typeof line === 'string' ? line : JSON.stringify(line));
    const proc = {
      code: 0,
      signal: null,
      timedOut: false,
      stdoutText: '',
      stderrText: '',
      spawnError: null,
      ...(sample.proc ?? {}),
    };
    const outcome = classifyRun(detector, proc, DEFAULT_TIMEOUT);
    const statusOk = outcome.status === sample.status;
    const reasonOk = !sample.reason || sample.reason.test(outcome.reason);
    if (!statusOk || !reasonOk) {
      fail(`${sample.tool} ${sample.name}: expected ${sample.status}${sample.reason ? ` matching ${sample.reason}` : ''}, got ${outcome.status} (${outcome.reason})`);
    } else {
      passedByTool[sample.tool] += 1;
    }
  }

  for (const tool of TOOLS) {
    const total = cases.filter((sample) => sample.tool === tool).length;
    if (passedByTool[tool] === total) console.log(`trigger self-test: ${tool} detector ok, ${total} samples`);
  }

  if (failures) {
    console.error(`trigger self-test: failed with ${failures} problem${failures === 1 ? '' : 's'}`);
    process.exit(1);
  }
  console.log(`trigger self-test: passed, ${cases.length} detector samples`);
}

// ---------------------------------------------------------------------------
// Entry point

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    if (err instanceof UsageError) {
      console.error(`trigger: ${err.message}\n`);
      console.error(USAGE);
      process.exit(2);
    }
    throw err;
  }

  if (options.help) {
    console.log(USAGE);
    return;
  }
  if (options.selfTest) {
    selfTest();
    return;
  }
  if (!options.tool) {
    console.error('trigger: missing --tool\n');
    console.error(USAGE);
    process.exit(2);
  }
  if (!TOOLS.includes(options.tool)) {
    console.error(`trigger: unknown tool "${options.tool}"; use claude, opencode or agy`);
    process.exit(2);
  }

  runRequests(options).catch((err) => {
    if (err instanceof UsageError || err instanceof ConfigError) {
      console.error(`trigger: ${err.message}`);
      process.exit(2);
    }
    console.error(`trigger: ${err.stack || err.message}`);
    process.exit(1);
  });
}

main();
