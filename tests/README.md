# Tests

This folder holds the measurements that decide whether Norma earns its place. They are not unit tests of a script: they run real coding agents and real builds, so read the cost note before starting one.

## Cost and accounts

Every trigger run and every design build calls a real tool signed in as the person running it. That uses the person's own paid or limited usage. Treat a full run as a planned experiment, not as free continuous integration. Running a task's `check.sh` or `shot.sh` calls no model and costs nothing.

## What is here

| Path | Purpose |
| :--- | :--- |
| [`trigger/`](trigger/) | Twenty requests, for measuring whether an agent opens Norma without being asked (issue #12) |
| [`tasks/`](tasks/) | Six made-up design tasks, their starting projects and their checks, used by the blind design test (issue #13) |
| [`lib/`](lib/) | Shared browser helpers |

## Trigger requests

[`tests/trigger/requests.json`](trigger/requests.json) has twenty requests: ten that should make an agent open Norma and ten near misses that should not. Each request has an `id`, `should_open`, the request text and a `project`. Every project points at one of four small made-up projects in [`tests/trigger/projects/`](trigger/projects/): `web`, `gtk`, `shell` and `game`. The request text never names Norma, a skill or a design skill.

## Design tasks

[`tests/tasks/`](tasks/) holds six made-up design tasks for the blind test in issue #13. The tasks are separate from the trigger projects and are never private projects. Each task folder has the same shape:

- `request.md`: the exact request given to the agent. It describes the project and what must keep working, and it does not mention Norma.
- `checks.md`: the checks for the evaluator, both automatic checks and what to look at by eye. Do not show it to the agent doing the task.
- `start/`: the made-up project copied into a fresh temporary folder before each build. It starts and builds before any agent touches it.
- `check.sh`: the hard checks on a result folder. Run `tests/tasks/<task>/check.sh DIR`. It prints one line per check and exits nonzero if any check fails, so a broken build or a lost link, button or shortcut is not accepted.
- `shot.sh`: the screenshots used for the blind comparison. Run `tests/tasks/<task>/shot.sh DIR OUT`.

Some tasks also have small `check.mjs` and `shot.mjs` helpers that `check.sh` and `shot.sh` call. Shared browser helpers live in `tests/lib/`.

To run a task by hand, copy its `start/` folder to a fresh temporary folder, give the agent the text of `request.md` there, then run `check.sh` and `shot.sh` on that folder. For a Norma build, put the skill in the project's `.agents/skills/` and `.claude/skills/`, and the text of `rules/global.md` in its `AGENTS.md` and `CLAUDE.md`; for a baseline build, leave them out. The blind test builds each task in Claude Code, OpenCode and Antigravity, with and without Norma: six tasks, three tools and two conditions give 36 builds and 18 pairs. The owner picks the better result of each pair without knowing which side used Norma.

## Pass marks

The marks below were set in the issues before any run.

- **Trigger requests (issue #12):** in each tool, the skill opens in at least 9 of 10 wanted requests and in at most 1 of 10 unwanted requests. Below that, add about five core rules to the global rule and run again.
- **Blind design test (issue #13):** at least 13 of 18 pairs won against no skill. A skill that does nothing reaches that mark about 5% of the time. Only if that passes, build the three web tasks (report, React screen, bilingual page) with Anthropic's `frontend-design` too: 9 more builds, and at least 5 of 9 pairs won against `frontend-design`. That comparison is rough, since luck alone reaches it half the time. There must be no broken build and no lost link, button or shortcut. Cost is recorded, and if Norma more than doubles it, that is fixed before a release.

## Recording results

Every result is recorded in the issue that owns the run, good and bad alike, with the tool, its version, the model, the number of runs and the outcome. Trigger results go in issue #12. Blind design test results go in issue #13, with the decision to go on or stop, and a failed blind test is also published in the project README. Do not hide a failed or `no result` run, and do not describe the skill as proven until the marks are met and recorded.
