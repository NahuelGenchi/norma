# Credits

[Back to README](../README.md) · [Contributing](../CONTRIBUTING.md)

Norma's rules are written from scratch. The projects below helped shape them, and they deserve the credit. No text, code, font or image from any of them is included here.

## Projects studied

Their main text files were read at the versions listed, without installing or running anything. That is not a security review of any of them.

| Project | Version read | Licence | The idea that helped |
| :--- | :--- | :--- | :--- |
| [gwevans/skills](https://github.com/gwevans/skills), `deslop-ui` | `2eed0ee` | MIT | Short, direct rules, and removing what a person does not need |
| [felipebasurto/unslop-ui](https://github.com/felipebasurto/unslop-ui) | `073666a` | MIT | Every rule says what to fix and what to keep, and the skill is tested |
| [erkamyaman/unslop-anything](https://github.com/erkamyaman/unslop-anything) | `58d60eb` | MIT | Making sure no link, field or action is lost in a redesign |
| [heydamir/unslop](https://github.com/heydamir/unslop), by Damir Sokolovsky | `86c7e48` | CC BY 4.0 | Finding a direction in the product itself, and one rich moment on a quiet screen |
| [febbhav/signs-of-ai-design](https://github.com/febbhav/signs-of-ai-design) | `854b46f` | CC BY-SA 4.0 | The generic look comes from many defaults together, not from any single one |
| [anthropics/skills](https://github.com/anthropics/skills), `frontend-design` | `719bc4d` | Apache 2.0 | Grounding a design in its subject. Also the skill Norma is compared with on web tasks |
| [Slop Sans](https://github.com/context-dot-dev/slopsans) | `af4222c` | None found for the project; its bundled fonts have their own | Stock phrases are easier to fix once they are visible |

Two websites were also looked at: [Anti Web Slop](https://antiwebslop.com), whose front page describes a score for generic design, and [Sujin's gradient styles](https://www.sujin.tech/prompts/gradients), where only the names of the textures could be read. Neither page stated a licence.

## What the licences mean here

- **MIT and Apache 2.0** allow reuse when their notices are kept. Norma still copies nothing, so there is no notice to carry.
- **CC BY 4.0** asks for credit, which this page gives.
- **CC BY-SA 4.0** asks that adaptations keep the same licence. Norma is MIT, so no wording from that guide may be copied or lightly reworded.
- **No licence** means no permission to reuse. Nothing is taken.

If a later change does include someone else's work, it must say so here, with the licence notice that work requires.

## Research

- [Vercel's comparison of skills and always-loaded instructions](https://vercel.com/blog/agents-md-outperforms-skills-in-our-agent-evals), January 2026: agents never opened an available skill in 56% of cases. It tested Next.js tasks, not design.
- [The shared skill format](https://agentskills.io/specification), which sets the limits that `tools/check.mjs` enforces.
- [The Cloud Security Alliance on fake agent skills](https://labs.cloudsecurityalliance.org/research/csa-research-note-leaderboardcoup-skills-sh-fake-agent-skill/), December 2026: why Norma has no scripts and never asks an agent to download anything.
