# Tests

This folder holds the measurements that decide whether Norma earns its place. They are not unit tests of a script: they run real coding agents and real builds, so read the cost note before starting one.

## Cost and accounts

Every trigger run and every design build calls a real tool signed in as the person running it. That uses the person's own paid or limited usage. `node tests/trigger/run.mjs --self-test` and `--help` call no model and cost nothing. For a quick check, narrow the run with `--only` and keep `--jobs` small. Treat a full run as a planned experiment, not as free continuous integration.

## What is here

| Path | Purpose |
| :--- | :--- |
| [`trigger/`](trigger/) | Twenty requests and the runner that measures whether an agent opens Norma without being asked (issue #12) |
| [`tasks/`](tasks/) | Twelve made-up design tasks in two sets, their starting projects and their checks, used by the blind design tests (issues #13 and #32) |
| [`blind/`](blind/) | Builds each task with and without Norma, makes the page for picking the better of two unlabeled results, and scores the picks (issues #13 and #32) |
| [`lib/`](lib/) | Shared helpers: the sealed box, the browser, and the detector of an opened skill |

## Trigger requests

[`tests/trigger/requests.json`](trigger/requests.json) has twenty requests: ten that should make an agent open Norma and ten near misses that should not. Each request has an `id`, `should_open`, the request text and a `project`. Every project points at one of four small made-up projects in [`tests/trigger/projects/`](trigger/projects/): `web`, `gtk`, `shell` and `game`. The request text never names Norma, a skill or a design skill.

For each request, [`tests/trigger/run.mjs`](trigger/run.mjs) does the following:

1. Creates a fresh temporary folder and copies the request's project there.
2. Copies `skills/norma` to `.agents/skills/norma` and links it from `.claude/skills/norma`.
3. Unless `--no-rule` is given, writes [`rules/global.md`](../rules/global.md) as both `AGENTS.md` and `CLAUDE.md` in that folder. If `rules/global.md` does not exist it stops with a clear message. With `--no-rule`, both files are left out to measure the skill description alone.
4. Runs the tool there without a window, in its planning mode and inside a sealed box.
5. Stops the run as soon as the skill has been opened, or after the time limit (90 seconds by default).
6. Removes the temporary folder when the request finishes.

Each request gets one of three outcomes:

- `opened`: the skill was opened. This means a skill tool call for Norma, or a read of the skill's `SKILL.md`.
- `not opened`: the tool finished with an answer and did not open the skill.
- `no result`: the run failed, was refused, hit a usage limit, or timed out without an answer. These are counted apart and never as `not opened`.

### Running trigger requests

```sh
node tests/trigger/run.mjs --self-test
node tests/trigger/run.mjs --tool claude
node tests/trigger/run.mjs --tool opencode --model <provider/model> --only web-dark-theme,web-sql-query --jobs 2 --out trigger-opencode.json
node tests/trigger/run.mjs --tool claude --no-rule --out trigger-claude-no-rule.json
```

Options:

| Option | Meaning |
| :--- | :--- |
| `--tool claude\|opencode\|agy` | The tool to run (required) |
| `--model NAME` | Model passed to the tool; agy uses `gemini-4-carbon-low` by default |
| `--only ID,ID` | Run only these request ids |
| `--jobs N` | Requests to run at once (default 4, at most 16) |
| `--out FILE` | Where to write the JSON results |
| `--timeout SEC` | Stop a run after this many seconds (default 90) |
| `--no-rule` | Leave out `AGENTS.md` and `CLAUDE.md` |
| `--self-test` | Check `requests.json` and the output detectors without calling a tool |

The runner prints one line per request, then a summary such as `opened 9 of 10 wanted, 0 of 10 unwanted`, then writes a JSON file with the tool, tool version, model, date and every result. Without `--out` the file goes to `tests/trigger/results/`, which Git ignores.

The self-test checks that `requests.json` has ten wanted and ten unwanted requests, unique ids, existing projects and no forbidden words. It also runs each detector on short samples of opened, not opened and failed output taken from real tool output.

Tool notes:

- **Claude Code** runs with `--output-format stream-json --verbose --permission-mode plan`. Plan mode saves its plan file under the home folder by default, so the runner passes a session `plansDirectory` setting inside the temporary folder, which keeps plan files inside it. The tool still keeps its own session records in its user data folder, as it does for any run.
- **OpenCode** runs with `--format json --agent plan`, the read-only plan agent. The skill tool is named `skill`.
- **Antigravity** runs in planning mode. That mode still runs commands and writes files, so it is safe only inside the box.

All three run inside the sealed box from [`tests/lib/sandbox.mjs`](lib/sandbox.mjs): the home folder is read only, personal folders look empty, and only the work folder and the tool's own state folders can be written. It needs `bwrap`, and `xdg-dbus-proxy` for Antigravity.

## Design tasks

[`tests/tasks/`](tasks/) holds twelve made-up design tasks in two sets of six, one task for each kind of job. The tasks are separate from the trigger projects and are never private projects. Each task folder has the same shape:

- `request.md`: the exact request given to the agent. It describes the project and what must keep working, and it does not mention Norma.
- `checks.md`: the checks for the evaluator, both automatic checks and what to look at by eye. Do not show it to the agent doing the task.
- `start/`: the made-up project copied into a fresh temporary folder before each build. It starts and builds before any agent touches it.
- `check.sh`: the hard checks on a result folder. Run `tests/tasks/<task>/check.sh DIR`. It prints one line per check and exits nonzero if any check fails, so a broken build or a lost link, button or shortcut is not accepted.
- `shot.sh`: the screenshots used for the blind comparison. Run `tests/tasks/<task>/shot.sh DIR OUT`.

| Kind of job | First set (issue #13) | Second set (issue #32) |
| :--- | :--- | :--- |
| Bilingual web page | `bilingual-page` | `studio-page` |
| Report | `html-report` | `energy-report` |
| Web app screen | `react-restyle` | `bakery-orders` |
| GTK program | `gtk-dialog` | `gtk-books` |
| GNOME Shell popup | `shell-popup` | `shell-water` |
| Browser game screen | `game-pause` | `game-levels` |

The first set is practice now: the second version of the skill was written with its results in view, so it can no longer give a fair answer. The second set was written before that version was frozen and the skill was never tried on it before the test. A task that has been used to improve the skill does not count as a test again.

Some tasks also have small `check.mjs` and `shot.mjs` helpers that `check.sh` and `shot.sh` call. Shared browser helpers live in `tests/lib/`.

The blind test runs them with `tests/blind/build.mjs`, then `pairs.mjs` and `score.mjs`; each prints its options with `--help`. To run a task by hand, copy its `start/` folder to a fresh temporary folder, give the agent the text of `request.md` there, then run `check.sh` and `shot.sh` on that folder. For a Norma build, set up the skill and global rule as the trigger runner does; for a baseline build, leave both out. One blind test builds the six tasks of one set (`--task` picks them) in Claude Code, OpenCode and Antigravity, with and without Norma: six tasks, three tools and two conditions give 36 builds and 18 pairs. The owner picks the better result of each pair without knowing which side used Norma.

## Pass marks

The marks below were set in the issues before any run.

- **Trigger requests (issue #12):** in each tool, the skill opens in at least 9 of 10 wanted requests and in at most 1 of 10 unwanted requests. Below that, add about five core rules to the global rule and run again.
- **Blind design tests (issues #13 and #32):** at least 13 of 18 pairs won against no skill. A skill that does nothing reaches that mark about 5% of the time. Only if that passes, build the three web tasks (report, React screen, bilingual page) with Anthropic's `frontend-design` too: 9 more builds, and at least 5 of 9 pairs won against `frontend-design`. That comparison is rough, since luck alone reaches it half the time. There must be no broken build and no lost link, button or shortcut. Cost is recorded, and if Norma more than doubles it, that is fixed before a release.

## Recording results

Every result is recorded in the issue that owns the run, good and bad alike, with the tool, its version, the model, the number of runs and the outcome. Trigger results go in issue #12. Blind design test results go in issue #13 for the first version and issue #32 for the second, with the decision to go on or stop, and a failed blind test is also published in the project README. Do not hide a failed or `no result` run, and do not describe the skill as proven until the marks are met and recorded.
