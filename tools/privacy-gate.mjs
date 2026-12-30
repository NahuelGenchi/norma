#!/usr/bin/env node
// The privacy gate: fails when a tracked file or a commit holds a private
// detail. Node alone, no packages.
//
//   node tools/privacy-gate.mjs                  every tracked file
//   node tools/privacy-gate.mjs --commits A..B   messages and identities
//   node tools/privacy-gate.mjs --self-test      the rules, on made-up samples

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Folder names that stand for "whoever you are", not for a person.
const PLACEHOLDER_USERS = new Set(['user', 'username', 'name', 'you', 'me', 'public', 'default', 'shared', 'example', 'someone', 'runner']);
const USER_FOLDER = /(?<![A-Za-z0-9_-]\.[A-Za-z]{2,10})(?:[A-Za-z]:)?[\\/]{1,2}(?:Users|home)[\\/]{1,2}([^\\/\s"'`<>|:*?,;()[\]{}]+)/gi;
const IPV4 = /(?<![\d.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?!\.?\d)/g;
const EMAIL = /[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const SECRETS = [
    /\bgh[pousr]_[A-Za-z0-9]{36,}/g,
    /\bgithub_pat_[A-Za-z0-9_]{22,}/g,
    /\bAKIA[0-9A-Z]{16}\b/g,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/g,
    /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
    /\bAIza[0-9A-Za-z_-]{35}\b/g,
    /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/g,
    /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
];

function privateV4([a, b, c, d]) {
    if ([a, b, c, d].some((n) => n > 255)) return false;
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

function emailAllowed(address) {
    const [local, domain] = address.toLowerCase().split('@');
    return /^(no-?reply|do-?not-?reply)$/.test(local)
        || domain === 'users.noreply.github.com'
        || /(^|\.)example\.(com|org|net)$/.test(domain)
        || /\.(png|jpe?g|gif|svg|webp|ico)$/.test(domain); // icon@2x.png
}

// Every finding in one piece of text, as { rule, value }.
function findings(text) {
    const found = [];
    for (const m of text.matchAll(USER_FOLDER)) {
        if (!/^[<%${~.]/.test(m[1]) && !PLACEHOLDER_USERS.has(m[1].toLowerCase())) found.push({ rule: 'user-folder', value: m[0] });
    }
    for (const m of text.matchAll(IPV4)) {
        if (privateV4(m.slice(1, 5).map(Number))) found.push({ rule: 'private-address', value: m[0] });
    }
    for (const m of text.matchAll(EMAIL)) {
        if (!emailAllowed(m[0])) found.push({ rule: 'email', value: m[0] });
    }
    for (const pattern of SECRETS) {
        for (const m of text.matchAll(pattern)) found.push({ rule: 'secret', value: m[0] });
    }
    return found;
}

// The output of a failed run is public too, so no value is printed.
const problems = [];
const report = (where, { rule, value }) => problems.push(`${where}: ${rule} (${value.length} characters)`);

const git = (args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 << 20 });

function scanTracked() {
    const paths = git(['ls-files', '-z']).split('\0').filter((path) => path && existsSync(join(ROOT, path)));
    for (const path of paths) {
        const text = readFileSync(join(ROOT, path)).toString('utf8');
        text.split('\n').forEach((line, i) => findings(line).forEach((f) => report(`${path}:${i + 1}`, f)));
    }
    return `${paths.length} tracked files`;
}

function scanCommits(range) {
    const entries = git(['log', '--format=%H%x00%an%x00%ae%x00%cn%x00%ce%x00%B%x01', range]).split('\x01').map((e) => e.trimStart()).filter(Boolean);
    for (const entry of entries) {
        const [hash, author, authorMail, committer, committerMail, body] = entry.split('\0');
        const where = `commit ${hash.slice(0, 9)}`;
        for (const mail of [authorMail, committerMail]) {
            if (!emailAllowed(mail)) report(where, { rule: 'email', value: mail });
        }
        findings(`${author}\n${committer}\n${body}`).forEach((f) => report(where, f));
    }
    return `${entries.length} commits`;
}

// The samples are put together here so that no line of this file is a finding.
function selfTest() {
    const j = (...parts) => parts.join('');
    const mustFail = {
        'user-folder': [j('C:', '\\Users\\', 'jsmith', '\\notes.txt'), j('/home/', 'jsmith', '/.config'), j('/Users/', 'jsmith', '/Library')],
        'private-address': [j('192.168', '.1.20'), j('10.0', '.0.7'), j('172.16', '.4.1'), j('100.101', '.102.103')],
        email: [j('jane.doe', '@', 'gmail.com'), j('me', '@', 'my-company.co.uk')],
        secret: [j('ghp', '_', 'a'.repeat(36)), j('github', '_pat_', 'A1'.repeat(20)), j('AKIA', 'ABCDEFGHIJKLMNOP'), j('-----BEGIN', ' PRIVATE', ' KEY-----')],
    };
    const mustPass = ['/home/you/.local', '~/.agents/skills', 'C:\\Users\\<name>\\AppData', '127.0.0.1', '8.8.8.8',
        j('someone', '@', 'users.noreply.github.com'), j('noreply', '@', 'github.com'), j('jane', '@', 'example.com'), 'icon@2x.png'];
    let failed = 0;
    const fail = (message) => { console.error(`self-test: ${message}`); failed++; };
    for (const [rule, samples] of Object.entries(mustFail)) {
        samples.forEach((sample, i) => { if (!findings(sample).some((f) => f.rule === rule)) fail(`${rule} missed sample ${i + 1}`); });
    }
    for (const sample of mustPass) {
        const [first] = findings(sample);
        if (first) fail(`"${sample}" was taken for ${first.rule}`);
    }
    if (failed) process.exit(1);
    console.log('privacy gate: self-test passed');
}

const [option, value] = process.argv.slice(2);
if (option === '--self-test') {
    selfTest();
} else if (option && !(option === '--commits' && value)) {
    console.error('privacy gate: use no option, --self-test, or --commits with a range such as origin/main..HEAD');
    process.exit(2);
} else {
    const what = option ? scanCommits(value) : scanTracked();
    if (problems.length) {
        for (const problem of problems) console.error(problem);
        console.error(`privacy gate: ${problems.length} private details in ${what}`);
        process.exit(1);
    }
    console.log(`privacy gate: ${what} checked, nothing private found`);
}
