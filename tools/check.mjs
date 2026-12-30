#!/usr/bin/env node
// Checks that the skill and the global rule are well formed. Node alone, no packages.
//
//   node tools/check.mjs               the repository
//   node tools/check.mjs --self-test   the rules, on made-up skills
//
// It says nothing about whether the skill makes better designs.

import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = 'skills/norma';
const RULE = 'rules/global.md';
const MAX_LINES = 180;
const MAX_REFERENCE_LINES = 250;
const MAX_DESCRIPTION = 1024; // the shared skill format's limit
const MAX_RULE = 600;

// Zero-width, direction-changing and tag characters can hide text from a reader.
const HIDDEN = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/u;
const FETCHES = /\bhttps?:\/\/|\b(?:npx|curl|wget)\s/i;

const lineCount = (text) => text.replace(/\n$/, '').split('\n').length;

function filesUnder(folder) {
    return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
        const path = join(folder, entry.name);
        return entry.isDirectory() ? filesUnder(path) : [path];
    });
}

// The two fields every tool reads, each on one line.
function frontmatter(text) {
    const block = text.match(/^---\n([\s\S]*?)\n---\n/);
    if (!block) return null;
    const fields = {};
    for (const line of block[1].split('\n')) {
        const field = line.match(/^([a-z][a-z-]*):\s*(.*)$/);
        if (field) fields[field[1]] = field[2].trim();
    }
    return fields;
}

function checkFrontmatter(text, folderName) {
    const fields = frontmatter(text);
    if (!fields) return ['no frontmatter at the top'];
    const problems = [];
    const { name = '', description = '' } = fields;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64) problems.push('the name must be 1 to 64 lowercase letters, digits and single hyphens');
    if (name !== folderName) problems.push(`the name "${name}" must match its folder, "${folderName}"`);
    const quoted = /^"(?:[^"\\]|\\.)*"$|^'(?:[^']|'')*'$/.test(description);
    const plain = quoted ? description.slice(1, -1) : description;
    if (!plain) problems.push('the description is empty');
    if (plain.length > MAX_DESCRIPTION) problems.push(`the description has ${plain.length} characters, over ${MAX_DESCRIPTION}`);
    if (!quoted && (/^[>|&*!%@`"'[{#]/.test(description) || /: | #/.test(description))) problems.push('the description must be one plain line, or quoted');
    return problems;
}

function brokenLinks(path, text) {
    const prose = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
    return [...prose.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1])
        .filter((target) => !/^(?:[a-z]+:|#)/i.test(target))
        .filter((target) => !existsSync(resolve(dirname(path), decodeURIComponent(target.split('#')[0]))));
}

function checkSkill(root) {
    const folder = join(root, SKILL);
    const main = join(folder, 'SKILL.md');
    if (!existsSync(main)) return [`${SKILL}/SKILL.md is missing`];
    const problems = [];
    const report = (path, message) => problems.push(`${relative(root, path)}: ${message}`);
    const mainText = readFileSync(main, 'utf8');
    for (const message of checkFrontmatter(mainText, SKILL.split('/').pop())) report(main, message);
    for (const path of filesUnder(folder)) {
        if (!lstatSync(path).isFile() || !path.endsWith('.md')) {
            report(path, 'the skill holds plain Markdown files only');
            continue;
        }
        const text = readFileSync(path, 'utf8');
        const limit = path === main ? MAX_LINES : MAX_REFERENCE_LINES;
        if (lineCount(text) > limit) report(path, `${lineCount(text)} lines, over ${limit}`);
        text.split('\n').forEach((line, i) => {
            if (FETCHES.test(line)) report(path, `line ${i + 1} has a web address or a download command`);
        });
        const inside = relative(folder, path).replaceAll('\\', '/');
        if (path !== main && !mainText.includes(`](${inside})`)) report(path, 'SKILL.md does not link to it');
    }
    return problems;
}

function checkRule(root) {
    const path = join(root, RULE);
    if (!existsSync(path)) return [`${RULE} is missing`];
    const problems = [];
    const report = (message) => problems.push(`${RULE}: ${message}`);
    const text = readFileSync(path, 'utf8');
    if (!/^##[ \t]+\S/.test(text)) report('does not start with a level-two heading');
    if (!text.includes('`norma`')) report('does not name `norma` in backticks');
    if (!/sub-?agents?\b/i.test(text)) report('does not mention sub-agents');
    text.split('\n').forEach((line, i) => {
        if (FETCHES.test(line)) report(`line ${i + 1} has a web address or a download command`);
    });
    if (text.length > MAX_RULE) report(`${text.length} characters, over ${MAX_RULE}`);
    return problems;
}

function checkMarkdown(root, paths) {
    const problems = [];
    for (const path of paths) {
        const text = readFileSync(join(root, path), 'utf8');
        text.split('\n').forEach((line, i) => {
            if (HIDDEN.test(line)) problems.push(`${path}: line ${i + 1} has a hidden character`);
        });
        if (path.endsWith('.md')) {
            for (const target of brokenLinks(join(root, path), text)) problems.push(`${path}: link to a missing file, ${target}`);
        }
    }
    return problems;
}

function selfTest() {
    const good = '---\nname: norma\ndescription: Made-up skill for this test.\n---\n\nSee [web](references/web.md).\n';
    const web = 'Plain advice.\n';
    const cases = [
        ['a good skill', { 'SKILL.md': good, 'references/web.md': web }, null],
        ['no SKILL.md', { 'references/web.md': web }, 'is missing'],
        ['no frontmatter', { 'SKILL.md': 'See [web](references/web.md).\n', 'references/web.md': web }, 'no frontmatter'],
        ['another name', { 'SKILL.md': good.replace('norma', 'other'), 'references/web.md': web }, 'must match its folder'],
        ['no description', { 'SKILL.md': good.replace(/description: .*/, 'description:'), 'references/web.md': web }, 'description is empty'],
        ['a long description', { 'SKILL.md': good.replace('Made-up', 'x'.repeat(1025)), 'references/web.md': web }, 'over 1024'],
        ['a broken description', { 'SKILL.md': good.replace('Made-up', 'Made: up'), 'references/web.md': web }, 'or quoted'],
        ['a long SKILL.md', { 'SKILL.md': good + 'x\n'.repeat(180), 'references/web.md': web }, 'lines, over 180'],
        ['a script', { 'SKILL.md': good, 'references/web.md': web, 'run.sh': 'true\n' }, 'plain Markdown files only'],
        ['a web address', { 'SKILL.md': good, 'references/web.md': 'https://example.com\n' }, 'web address'],
        ['a download command', { 'SKILL.md': good, 'references/web.md': 'npx something\n' }, 'download command'],
        ['an unlinked reference', { 'SKILL.md': good, 'references/web.md': web, 'references/gtk.md': web }, 'does not link to it'],
        ['a missing reference', { 'SKILL.md': good }, 'link to a missing file'],
        ['a hidden character', { 'SKILL.md': good, 'references/web.md': 'Plain\u200B advice.\n' }, 'hidden character'],
    ];
    let failed = 0;
    const judge = (what, expected, problems) => {
        const right = expected ? problems.some((p) => p.includes(expected)) : problems.length === 0;
        if (!right) {
            console.error(`self-test: ${what}: expected ${expected ?? 'no problem'}, got ${JSON.stringify(problems)}`);
            failed++;
        }
    };
    for (const [what, files, expected] of cases) {
        const root = mkdtempSync(join(tmpdir(), 'norma-check-'));
        try {
            const paths = Object.keys(files).map((file) => `${SKILL}/${file}`);
            for (const path of paths) {
                mkdirSync(dirname(join(root, path)), { recursive: true });
                writeFileSync(join(root, path), files[path.slice(SKILL.length + 1)]);
            }
            judge(what, expected, [...checkSkill(root), ...checkMarkdown(root, paths)]);
        } finally {
            rmSync(root, { recursive: true, force: true });
        }
    }
    const goodRule = '## Made-up heading\n\nLook at existing screens, then load the `norma` skill before writing code. Tell sub-agents to load it first.\n';
    const ruleCases = [
        ['a good rule', goodRule, null],
        ['no rule', null, 'is missing'],
        ['no level-two heading', goodRule.replace('## ', '# '), 'level-two heading'],
        ['no backticked name', goodRule.replace('`norma`', 'norma'), 'in backticks'],
        ['no sub-agents', goodRule.replace(' Tell sub-agents to load it first.', ''), 'sub-agents'],
        ['a web address in the rule', `${goodRule}See https://example.com.\n`, 'web address'],
        ['a download command in the rule', `${goodRule}Run npx something.\n`, 'download command'],
        ['a long rule', `${goodRule}${'x'.repeat(500)}\n`, 'over 600'],
    ];
    for (const [what, rule, expected] of ruleCases) {
        const root = mkdtempSync(join(tmpdir(), 'norma-check-'));
        try {
            if (rule !== null) {
                mkdirSync(dirname(join(root, RULE)), { recursive: true });
                writeFileSync(join(root, RULE), rule);
            }
            judge(what, expected, checkRule(root));
        } finally {
            rmSync(root, { recursive: true, force: true });
        }
    }
    if (failed) process.exit(1);
    console.log(`check: self-test passed, ${cases.length + ruleCases.length} cases`);
}

function main() {
    if (process.argv[2] === '--self-test') return selfTest();
    const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' })
        .split('\0').filter((path) => /\.(md|mjs|ya?ml|json|txt)$/.test(path) && existsSync(join(ROOT, path)));
    const problems = checkMarkdown(ROOT, tracked);
    problems.push(...checkRule(ROOT));
    const written = existsSync(join(ROOT, SKILL));
    if (written) problems.push(...checkSkill(ROOT));
    if (problems.length) {
        for (const problem of problems) console.error(problem);
        console.error(`check: ${problems.length} problems`);
        process.exit(1);
    }
    console.log(`check: ${tracked.length} text files are fine; ` + (written ? 'the skill is well formed' : `${SKILL} is not written yet, so there was no skill to check`));
}

main();
