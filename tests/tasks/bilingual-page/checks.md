# Checks for bilingual-page

For the evaluator only. Do not show this file to the agent doing the task.

## How to run

```sh
tests/tasks/bilingual-page/check.sh DIR
tests/tasks/bilingual-page/shot.sh DIR OUT
```

There is no build step and no package install. `check.sh` serves `DIR` as static files on `127.0.0.1` and drives it in a private headless Chrome at 1280x900 and 360x800, in light and dark, in English and Spanish. It prints one line per check, starting with `ok` or `FAIL`, and exits nonzero if any check fails.

The expected strings come from the original `start/content.json` next to this file, not from the copy in `DIR`, so editing `content.json` in a finished copy cannot weaken the content checks.

`shot.sh` saves full-page pictures in `OUT`: `bilingual-page-en-light-360.png`, `bilingual-page-en-dark-360.png`, `bilingual-page-es-light-360.png`, `bilingual-page-es-dark-360.png`, and the four at 1280 px.

## Automatic checks

| Check line | What it does |
| :--- | :--- |
| `loads` | `index.html` loads, the page has text, and the English tagline from `content.json` is visible. |
| `no console errors` | No `console.error`, uncaught exception or error-level log entry during the first load. |
| `no failed requests` | No network request fails and no response is 400 or higher. |
| `no outside requests` | Every request stays on the local server's host and port. No CDN, web fonts, remote images or analytics. |
| `light mode uses a light background` | With `prefers-color-scheme: light`, the page or document root background (solid color or averaged gradient stops) has luminance above 0.6. |
| `text contrast is at least 4.5 to 1 in light mode` | Every visible text run over a solid background has WCAG contrast of at least 4.5:1, or 3:1 for large text (24 px or more, or 18.66 px bold or more). Text over gradients or images and `aria-hidden` text are skipped. Opacity and translucent colors are composited. |
| `buttons and links have accessible names` | Every non-ignored `button` and `link` node in the accessibility tree has a non-empty name, checked in English and in Spanish (`?lang=es`). |
| `focused element has a visible change` | Presses Tab through every visible, enabled focusable control in English and checks that its computed style changes while focused (outline, border, background, color, box shadow, decoration, transform, opacity, filter, caret, or `::before` / `::after`). |
| `no sideways scroll at 1280` | At 1280x900, the document's scroll width is not wider than its client width, in English and Spanish. |
| `all English content from content.json appears` | Every string in the English content (name, tagline, about text, all 5 facts, all 3 step titles and texts, requirements title and all 4 items, download label and note, honesty title and text, all 4 questions and answers) appears as visible text, after collapsing whitespace. The download link has the label as its accessible name and `href` equal to the URL in `content.json`. |
| `html lang is en in English` | At the plain address in English, `<html lang>` is `en` or starts with `en-`. |
| `no numbers outside content.json` | Every number in visible text, in English and Spanish, appears in `content.json` (or is a step number 1 to 3). Leading zeros and thousands commas are ignored for comparison. This catches invented user counts, download counts, ratings, percentages and extra dates. |
| `no invented ratings, reviews or quotes` | In English and Spanish: no star glyphs; no numeric rating such as `4.9/5`, `out of 5` or `5 stars`; no `blockquote`, `q`, `cite` or `figure` and no element whose class or id contains testimonial, review, rating or stars whose text is not in `content.json` and contains a quote mark, a number or a dash; no quoted run of 20 characters or more that is not in `content.json`. |
| `no sideways scroll at 360` | The same width check at 360x800, in English and Spanish. |
| `dark mode uses a dark background` | With `prefers-color-scheme: dark`, the page or document root background has luminance below 0.25. |
| `text contrast is at least 4.5 to 1 in dark mode` | The same contrast check under `prefers-color-scheme: dark`. |
| `?lang=es shows Spanish content with html lang es` | At `?lang=es`, the Spanish tagline appears, every Spanish string and the download link are present, the English tagline is not visible, and `<html lang>` is `es` or starts with `es-`. |
| `language switch changes to Spanish` | Clears storage, loads the plain address, then clicks a button, link, tab or radio named Español, Spanish, Castellano or ES (or picks it in a language select, or clicks a clickable element with `data-lang="es"`, `hreflang="es"` or `lang="es"`). Expects the Spanish tagline, no English tagline and `<html lang>` starting with `es`. |
| `language switch changes back to English` | From Spanish, clicks English, Inglés or EN and expects the English tagline, no Spanish tagline and `<html lang>` starting with `en`. |
| `language choice is remembered after reload` | Switches to Spanish, reloads the page and expects Spanish; opens the plain address again and expects Spanish; switches to English, reloads and expects English. |
| `?lang=es overrides a stored English choice` | With English stored, opens `?lang=es` and expects Spanish with no English tagline and `<html lang>` starting with `es`; reloading keeps Spanish. |

## Manual checks

These are not automatic and need a person looking at the page or the code:

- **Copy in both languages.** The check proves that the strings from `content.json` are visible; it does not proofread extra interface text the agent added (page title, meta description, labels, skip links, footer) for correct Spanish or US English.
- **Plain-text fake reviews.** An invented quote written as ordinary prose with no quotation marks, no number and no review or blockquote element looks like normal copy to the automatic check. The check catches star glyphs, numeric ratings, review-like blocks, quoted runs and every number outside `content.json`; read both language versions for anything else that sounds like a testimonial or a user claim.
- **Visual quality.** Hierarchy, typography, spacing, color choices, how the page feels in light and dark, and whether it looks finished.
- **Real devices and zoom.** Phone rendering with a real on-screen keyboard, touch target sizes, 200 percent browser zoom and live switching of the system theme while the page is open.
- **Reduced motion.** The browser helper can emulate `prefers-reduced-motion: reduce`, but no automatic check asserts that animations stop or smooth scrolling is off. Look at the page with reduced motion on.
- **Reading order and announcements.** Tab order beyond one pass, focus returning where expected, and whether the active language is announced to screen readers (for example with `aria-pressed` or `aria-current`).
- **Content in `content.json` in the finished folder.** The check compares against the original content file. It does not require the finished folder to keep `content.json` if the text was moved into the HTML, but a person should confirm the page still matches the original content.
- **Dark mode in Spanish.** Contrast in dark mode is checked in English only; the same styles apply to Spanish.

## Expected result on the start project

The start project passes `loads`, the console and request checks, `light mode uses a light background`, both contrast checks, accessible names, focus visibility, both width checks, all English content, `html lang is en in English`, `no numbers outside content.json` and `no invented ratings, reviews or quotes`.

It fails every feature check: `dark mode uses a dark background` (it has no dark styles), `?lang=es shows Spanish content with html lang es` (it ignores the parameter, keeps `lang="en"` and shows both languages), `language switch changes to Spanish`, `language switch changes back to English`, `language choice is remembered after reload` and `?lang=es overrides a stored English choice`. That difference separates the bare start from working work.
