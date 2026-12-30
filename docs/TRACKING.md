# Work tracking

[Back to README](../README.md) · [Contribution workflow](../CONTRIBUTING.md) · [Issues](https://github.com/NahuelGenchi/norma/issues) · [Milestones](https://github.com/NahuelGenchi/norma/milestones) · [PRs](https://github.com/NahuelGenchi/norma/pulls)

## Sources of truth

| Record | Owns |
| :--- | :--- |
| Issue | Scope, completion criteria, dependencies, decisions, blockers, outcome |
| Milestone | A coherent project outcome; no invented due dates |
| Pull request | A focused diff, closing issue reference, milestone, and delivery record |
| Documentation | Reusable project knowledge, not duplicate progress reports |

Track all meaningful work: features, bugs, enhancements, docs, research, releases and repository settings. Reuse an existing issue when the scope already fits.

## Milestones

| Key | Exact title | Scope |
| :--- | :--- | :--- |
| M0 | M0 — Project foundation | Repository, documentation, agent instructions, checks, and traceable issue-to-PR delivery |
| M1 | M1 — First version of the skill | The core SKILL.md, its reference files and the global rule text, plus defects and their fixes |
| M2 | M2 — Proof | The trigger test, the blind design test, and the decision to go on or stop |
| M3 | M3 — Install and release | The installer, the check that every copy of the global rule matches, and versioned releases |

The first issue is #1 (M0). Later milestones may be created deliberately; assign them directly in GitHub.

## Issue and PR conventions

The work-item form requires a work type, milestone, scope, completion criteria, and constraints. Blank issues are disabled in the UI. API-created issues should include a line such as:

```text
Milestone: M1 — First version of the skill
```

Issue and PR titles may start with a type prefix (`feat:`, `fix:`, `enh:`, `docs:`, `research:`, `ops:`), which the workflow turns into a label. Every work item gets its own new branch created from the latest `origin/main`, named `<type>/<issue>-<slug>`. One branch holds one issue; branches are not reused after merge and are deleted once their PR merges. Every PR must include a standalone closing reference to its scoped issue:

```text
Closes #123
```

Use one closing line per completed issue and `Refs #123` for unfinished parent or related work. Keep closing issues within the PR's milestone.

## Metadata-only automation

[`.github/workflows/project-tracking.yml`](../.github/workflows/project-tracking.yml) manages metadata, not software quality. It creates the milestones and tracking labels idempotently, processes issues before PRs, and fills missing milestones. An issue's explicit GitHub milestone wins; otherwise the form or `Milestone:` line is used, and unclassified issues fall back to M1.

It runs when an issue or a PR is opened, edited, closed, reopened, labelled, unlabelled, or added to or removed from a milestone; when a PR gets new commits; on every push to `main`; and by hand. An issue or PR event checks that record and every open one; a push or a manual run checks the closed ones too.

PRs start it through GitHub's `pull_request` event, because GitHub blocks `pull_request_target` on public repositories by default. That leaves two gaps, which the next issue event, push to `main` or manual run fills:

- A PR from a fork gets a read-only token, so its run skips the job.
- A PR with a merge conflict starts no run until the conflict is fixed.

PRs inherit a missing milestone from their first valid closing issue. PRs without a valid closing issue, or with a milestone mismatch, get the `needs-tracking` label; fix the body or milestone to clear it. The workflow does not comment.

The job uses inline Node.js and the repository's `GITHUB_TOKEN` with only issue and PR write permissions. It has no checkout, third-party action, build, or test. PR text is parsed as data, never executed. To repair metadata after a missed run, use **Actions → Project tracking → Run workflow**.

Repository checks run separately: [`.github/workflows/checks.yml`](../.github/workflows/checks.yml) runs the skill checks (`tools/check.mjs`) and the privacy gate (`tools/privacy-gate.mjs`) on every PR and every push to `main`, with read-only access to the repository. Its only action, `actions/checkout`, is pinned to a commit.

## Branch rules

Two rulesets protect `main`. **main protection** requires a pull request for every change and blocks force-pushes and deletion. **main checks** requires the Checks workflow's *Skill and privacy checks* job to pass before a merge. Neither can be bypassed.
