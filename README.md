# Norma

Norma is one design skill for coding agents. It is meant to help them make interfaces that fit the project in front of them, whether that is a website, a GTK app, a GNOME Shell extension, a game screen or a report, in English and Spanish.

In Latin, a *norma* is the square a builder uses to check that things are true. In Spanish, it is a rule or a standard.

**It is a work in progress. The first version is being written, it has not been tested yet, and there is nothing to install.**

## How it is built

The plan is one short skill file with the core rules, and a separate reference for each kind of project: web, GTK and GNOME Shell, games, and reports. An agent opens only what the job needs. The skill is plain text. It has no scripts and never asks an agent to download anything.

Before anyone installs it, it has to win a blind comparison against using no skill at all. If it does not, that result will be written here too.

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
