# Norma

Norma is one design skill for coding agents. It is meant to help them make interfaces that fit the project in front of them, whether that is a website, a GTK app, a GNOME Shell extension, a game screen or a report, in English and Spanish.

In Latin, a *norma* is the square a builder uses to check that things are true. In Spanish, it is a rule or a standard.

**The first version failed its test. It did not make designs better than using no skill at all, so there is nothing to install.**

## How it is built

The plan is one short skill file with the core rules, and a separate reference for each kind of project: web, GTK and GNOME Shell, games, and reports. An agent opens only what the job needs. The skill is plain text. It has no scripts and never asks an agent to download anything.

Before anyone installs it, it has to win a blind comparison against using no skill at all.

## The test

On 30 December 2026 the first version took that test. Three coding tools each did six jobs twice, once with Norma and once without, and the owner picked the better of each pair without knowing which was which.

| | Pairs |
| :--- | :--- |
| Norma was better | 7 |
| No skill was better | 9 |
| Undecided | 2 |
| Needed to pass | 13 of 18 |

It did well on the game pause screen and the GNOME Shell popup, winning five of six pairs with one undecided. It did badly on web pages, reports and a GTK dialog, where the results often came out too plain or too narrow. Three pairs per job is too few to call that proven.

Every pair, the checks and the cost are in [issue 13](https://github.com/NahuelGenchi/norma/issues/13).

## Milestones

| Milestone | Outcome |
| :--- | :--- |
| M0 — Project foundation | Repository, tracking, checks and credits |
| M1 — First version of the skill | The core rules and the reference files |
| M2 — Proof | Trigger test, blind design test, and the decision to go on or stop |
| M3 — Install and release | Installer and the first release |

Work is tracked in [issues](https://github.com/NahuelGenchi/norma/issues) and [milestones](https://github.com/NahuelGenchi/norma/milestones). [CONTRIBUTING.md](CONTRIBUTING.md) explains the workflow, and [docs/TRACKING.md](docs/TRACKING.md) the details.

## Credits and licence

Norma's rules are its own, shaped by several good projects. [docs/CREDITS.md](docs/CREDITS.md) names them, with the version read and the licence of each.

Norma is under the [MIT licence](LICENSE).
