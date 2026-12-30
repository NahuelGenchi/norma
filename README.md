# Norma

Norma is one design skill for coding agents. It is meant to help them make interfaces that fit the project in front of them, whether that is a website, a GTK app, a GNOME Shell extension, a game screen or a report, in English and Spanish.

In Latin, a *norma* is the square a builder uses to check that things are true. In Spanish, it is a rule or a standard.

## Discontinued

**This project was discontinued on 30 December 2026, and nothing was released.**

Norma's second version was preferred in 14 of 18 blind comparisons, but two jobs done with it were left unfinished, one in the test and one in a later check. It is not known whether the skill caused that. The rules set beforehand required every job to be finished, so it was never released.

The text and the results stay here for anyone who wants to learn from them or continue the work.

## How it is built

The plan is one short skill file with the core rules, and a separate reference for each kind of project: web, GTK and GNOME Shell, games, and reports. An agent opens only what the job needs. The skill is plain text. It has no scripts and never asks an agent to download anything.

Before anyone installs it, it has to win a blind comparison against using no skill at all, without breaking any build.

## The tests

Each test has three coding tools do six jobs twice, once with Norma and once without. The owner picks the better of each pair without knowing which is which. The rules are published before the first build: at least 13 of 18 pairs won, and no broken build. The second test used a rewritten skill and six new jobs. Both were done on 30 December 2026.

| | First version | Second version |
| :--- | :--- | :--- |
| Norma was better | 7 | 14 |
| No skill was better | 9 | 4 |
| Undecided | 2 | 0 |
| Jobs never done, with Norma | 0 of 18 | 1 of 18 |
| Jobs never done, without it | 0 of 18 | 0 of 18 |
| Result | Failed | Failed |

**The job never done.** One tool opened the skill, wrote a plan for a report and ended without starting on it. It is not known whether the skill caused that. The rule was set before the run, so it is applied as written.

**The extra check.** The same report was to be built ten more times with the skill and ten without, in the same tool, and none with the skill could be left undone. One of the first three with it wrote its page, then waited on its own test script until the 20 minute limit, which counts as not done. The rest were not run, because they could not change the outcome. Whether the skill caused it is not known. The details are in [issue 39](https://github.com/NahuelGenchi/norma/issues/39).

**The picks.** Luck alone would win 14 or more of 18 about 1.5% of the time, and would reach the mark of 13 at least once in two tries about 9% of the time. One person picked, so the result shows that person's taste.

**The cost.** In Claude Code, the only one of the three with a price on record, the second version made a job about 1.4 times as expensive.

Every pair, the checks and the cost are in [issue 13](https://github.com/NahuelGenchi/norma/issues/13) for the first version and [issue 32](https://github.com/NahuelGenchi/norma/issues/32) for the second.

## Milestones

| Milestone | Outcome |
| :--- | :--- |
| M0 — Project foundation | Repository, tracking, checks and credits |
| M1 — First version of the skill | The core rules and the reference files |
| M2 — Proof | Trigger test, blind design test, and the decision to go on or stop |
| M3 — Install and release | Not done: the installer and the first release depended on passing the tests |

Work was tracked in [issues](https://github.com/NahuelGenchi/norma/issues) and [milestones](https://github.com/NahuelGenchi/norma/milestones). [CONTRIBUTING.md](CONTRIBUTING.md) explains the workflow, and [docs/TRACKING.md](docs/TRACKING.md) the details.

## Credits and licence

Norma's rules are its own, shaped by several good projects. [docs/CREDITS.md](docs/CREDITS.md) names them, with the version read and the licence of each.

Norma is under the [MIT licence](LICENSE).
