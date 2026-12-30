// Sealed box for running a coding tool, or the checks of what it built.
//
//   import { boxed, boxProblem } from '../lib/sandbox.mjs';
//   const { command, args } = boxed({ tool, folder, command: 'claude', args: [...] });
//
// tool is claude, opencode, agy, or check for running check.sh and shot.sh.
// Optional: readable, extra folders shown read only; writable, extra folders
// that can be written.
//
// The box is a bubblewrap (bwrap) sandbox:
//   - the whole system and the home folder are read only;
//   - the work folder is the only host folder that can be written, besides the
//     state folders below;
//   - /tmp and /run are private and empty. /run holds the control sockets of the
//     desktop, the service manager and containers, and a program that reaches one
//     of them can start work outside the box;
//   - personal folders and sign-in files (HIDDEN below) look empty;
//   - the environment is cleared, so session ids and passwords never reach the tool;
//   - it has its own process ids and dies with its parent.
// The network stays open, because the tools need it.
//
// State folders that stay writable for each tool, and why:
//   claude:   ~/.claude                 sign-in, settings, plugins and session files
//             ~/.claude.json            account and project state
//             ~/.local/state/claude     lock files
//   opencode: ~/.local/share/opencode   sign-in, database, logs and snapshots
//             ~/.local/state/opencode   locks and terminal state
//   agy:      ~/.gemini/antigravity-cli conversations, settings, logs and caches
//             ~/.config/antigravity     its credential scope file
//   check:    none
//
// agy keeps its sign-in in the desktop keyring, which is reached over the session
// bus. It gets a filtered bus (xdg-dbus-proxy) that can talk to the keyring and to
// nothing else. opencode needs --standalone and agy needs --no-server, or a shared
// service would do the work outside the box.

import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const STATE = {
    claude: ['.claude', '.claude.json', '.local/state/claude'],
    opencode: ['.local/share/opencode', '.local/state/opencode'],
    agy: ['.gemini/antigravity-cli', '.config/antigravity'],
    check: [],
};

const HIDDEN = [
    'Documents', 'Desktop', 'Downloads', 'Pictures', 'Videos', 'Music', '.t3',
    '.ssh', '.gnupg', '.config/gh', '.git-credentials', '.netrc', '.npmrc',
    '.local/share/keyrings', '.config/google-chrome', '.config/chromium', '.mozilla',
];

// Name lookups need these two; everything else in /run stays hidden.
const RUN_NEEDED = ['/run/systemd/resolve', '/run/NetworkManager/resolv.conf'];

// A private message bus (dbus-run-session) asks AppArmor here whether a call is allowed, by
// writing to this file. It answers questions only; it cannot change a policy.
const APPARMOR_QUERY = '/sys/kernel/security/apparmor/.access';

const START = 'mkdir -p "$XDG_RUNTIME_DIR" && chmod 700 "$XDG_RUNTIME_DIR" && exec "$@"';

// Runs outside the box: opens the filtered bus, starts the box, then cleans up.
const WITH_KEYRING = `
sock=$1; bus=$2; shift 2
xdg-dbus-proxy "$bus" "$sock" --filter --talk=org.freedesktop.secrets & proxy=$!
trap 'kill "$proxy" 2>/dev/null; rm -f "$sock"' EXIT
trap 'exit 143' TERM INT
n=0; while [ ! -S "$sock" ] && [ "$n" -lt 50 ]; do sleep 0.1; n=$((n + 1)); done
bwrap "$@" & box=$!
wait "$box"
`;

function environment(extra) {
    const env = {
        HOME: homedir(),
        USER: process.env.USER || '',
        LOGNAME: process.env.LOGNAME || process.env.USER || '',
        SHELL: '/bin/sh',
        PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
        LANG: process.env.LANG || 'C.UTF-8',
        TERM: 'xterm-256color',
        TMPDIR: '/tmp',
        XDG_RUNTIME_DIR: '/tmp/xdg-run',
        npm_config_cache: '/tmp/npm-cache',
        SEALED_BOX: '1', // the browser helper reads this
        CHROME_CONFIG_HOME: '/tmp/chrome', // Chrome's own folder is hidden and it will not start without one
        ...extra,
    };
    return Object.entries(env).filter(([, value]) => value !== '');
}

export function boxed({ tool, folder, command, args = [], readable = [], writable = [] } = {}) {
    if (!(tool in STATE)) throw new Error(`sandbox: unknown tool "${tool}"; use ${Object.keys(STATE).join(', ')}`);
    if (!folder) throw new Error('sandbox: folder is required');
    if (!command) throw new Error('sandbox: command is required');
    const program = basename(String(command));
    if (program === 'opencode' && args[0] !== '--version' && !args.includes('--standalone')) throw new Error('sandbox: opencode needs --standalone so its work stays inside the box');
    if (program === 'agy' && args[0] !== '--version' && !args.includes('--no-server')) throw new Error('sandbox: agy needs --no-server so its work stays inside the box');
    const work = resolve(folder);
    const out = [
        '--die-with-parent', '--unshare-pid',
        '--ro-bind', '/', '/',
        '--dev', '/dev', '--proc', '/proc',
        '--tmpfs', '/tmp', '--tmpfs', '/run',
    ];
    for (const path of RUN_NEEDED) if (existsSync(path)) out.push('--ro-bind', path, path);
    if (existsSync(APPARMOR_QUERY)) out.push('--bind', APPARMOR_QUERY, APPARMOR_QUERY);
    const hidden = HIDDEN.map((name) => join(homedir(), name)).filter((path) => existsSync(path));
    for (const path of hidden) {
        if (statSync(path).isDirectory()) out.push('--tmpfs', path);
        else out.push('--ro-bind', '/dev/null', path);
    }
    for (const path of readable) out.push('--ro-bind', resolve(path), resolve(path));
    for (const path of [work, ...writable]) out.push('--bind', resolve(path), resolve(path));
    for (const name of STATE[tool]) {
        const path = join(homedir(), name);
        if (existsSync(path)) out.push('--bind', path, path);
    }
    for (const path of hidden) if (statSync(path).isDirectory()) out.push('--remount-ro', path);

    const bus = tool === 'agy' ? process.env.DBUS_SESSION_BUS_ADDRESS : '';
    const socket = join(tmpdir(), `bus-${randomBytes(8).toString('hex')}`);
    if (bus) out.push('--ro-bind', socket, '/run/keyring-bus');
    out.push('--chdir', work, '--clearenv');
    for (const [key, value] of environment(bus ? { DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/keyring-bus' } : {})) out.push('--setenv', key, value);
    out.push('--', 'sh', '-c', START, 'sh', String(command), ...args.map(String));
    return bus ? { command: 'sh', args: ['-c', WITH_KEYRING, 'sh', socket, bus, ...out] } : { command: 'bwrap', args: out };
}

export function boxProblem(tool) {
    if (tool === 'agy' && spawnSync('xdg-dbus-proxy', ['--version'], { timeout: 5000 }).error) return 'xdg-dbus-proxy is missing; agy needs it to reach its sign-in without opening the box.';
    const run = spawnSync('bwrap', ['--unshare-pid', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--tmpfs', '/tmp', '--', 'true'], { encoding: 'utf8', timeout: 8000 });
    if (run.error?.code === 'ENOENT') return 'bwrap is missing; install bubblewrap so tools can run in the sealed box.';
    if (run.error || run.status !== 0) return `bwrap cannot start a box here: ${String(run.error?.message || run.stderr).trim().split('\n')[0]}`;
    return null;
}
