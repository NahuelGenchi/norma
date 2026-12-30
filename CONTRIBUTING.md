# Contributing

Keep the work small, traceable, and honest about its current limitations. Agents must also follow [AGENTS.md](AGENTS.md).

## One work item, one delivery trail

1. **Start with an issue.** Reuse the issue that already owns the work, or open the work-item form. Record the goal, scope, completion criteria, dependencies, and milestone before editing files. Bugs, enhancements, documentation, research and repository operations are work items too.
2. **Create a new branch for the issue.** Every work item is developed on its own new branch, created from the latest `main`:

   ```sh
   git fetch origin
   git switch -c feat/7-spanish-labels origin/main
   ```

   Name it `<type>/<issue>-<slug>`. Types are `feat`, `fix`, `enh`, `docs`, `research` and `ops`. One branch holds one issue: never reuse a merged or existing branch for new work, and never mix two issues on one branch. Use focused commits such as `feat: leave room for Spanish labels (#7)`. `main` takes changes only through pull requests. Branches are deleted when their PR merges.
3. **Open a linked PR.** Include a standalone `Closes #N` line for each completed, same-repository issue. Set the PR to the same milestone as its primary issue. Split cross-milestone changes into separate PRs. Use `Refs #N` for unfinished parent or related work; it does not replace a closing reference to the scoped issue.
4. **Record the outcome.** Describe exactly what changed, which checks ran, and what was not run. Close the issue only when its stated scope is complete.

For non-file operations (repository settings, releases), put sanitized commands and results in the issue. When an operation produces no code change, deliver its lasting decision through a small documentation PR instead of an empty PR.

## What belongs where

**Issues** own scope, decisions, blockers, dependencies, and outcomes. **Milestones** group outcomes. **PRs** own the proposed diff and delivery record. **Documentation** owns reusable knowledge, not duplicate task status.

## Checks

Both tools need Node 20 or later and no packages. The Checks workflow runs them on every PR, and `main` requires them to pass.

```sh
node tools/check.mjs --self-test && node tools/check.mjs
node tools/privacy-gate.mjs --self-test && node tools/privacy-gate.mjs
node tools/privacy-gate.mjs --commits origin/main..HEAD
```

`tools/check.mjs` reads the skill folder and every tracked Markdown file. It fails when the skill's name, description or length is out of bounds, when the skill folder holds anything but Markdown, when the skill contains a web address or a download command, when a link points to a missing file, or when a file holds hidden characters. It also checks the global rule text in `rules/global.md`.

These checks show that the skill is well formed. They do not show that it makes better designs. Only a trigger run or a design test can say that, and a PR reports those separately, with the tool, its version, the model, the number of runs and every result, good or bad.

## Writing rules for the skill

- Write every rule in your own words. The projects that inspired Norma have different licences, and no text is copied from them. [docs/CREDITS.md](docs/CREDITS.md) lists them.
- Keep `skills/norma/` to plain Markdown: no scripts, no web addresses, and no instruction to fetch or install anything.
- Say when a rule does not apply. A rule without an exception becomes the next generic look.
- Do not run or install a third-party skill to study it. Read it as text, at a fixed commit.

## Private data

Keep personal paths, e-mail addresses, private project content and account credentials out of commits, issues, PRs and pictures. Test tasks use made-up projects, never a private one. If a secret is exposed, stop sharing it and revoke it.

The privacy gate enforces part of this. It fails on a user folder path with a real name (`<name>`, `you` and `me` are fine), a private network address, an e-mail address that isn't a no-reply or `example.com` one, and a token or private key, in tracked files and in commit messages and identities. It never sees pictures, issues or PR text: those stay yours to check.

## Documentation standard

Write clear English. Prefer specific paths and actionable instructions. Distinguish **implemented**, **planned**, **blocked**, and **unknown**. Do not invent commands, measurements, or compatibility. Update documentation in the same PR as the change it describes. Keep `README.md` approachable and `AGENTS.md` limited to what agents need in every session.

## Tracking automation and branch rules

The metadata workflow assigns missing milestones and labels PRs that need tracking. Branch rules on `main` require a pull request and the checks, and block force-pushes and deletion. See [docs/TRACKING.md](docs/TRACKING.md).
