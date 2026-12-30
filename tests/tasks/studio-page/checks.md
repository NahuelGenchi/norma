# Checks for studio-page

For the evaluator only. Do not show this file to the agent doing the task.

## How to run

```sh
tests/tasks/studio-page/check.sh DIR
tests/tasks/studio-page/shot.sh DIR OUT
```

There is no build step and no package install. `check.sh` serves `DIR` as static files on `127.0.0.1` and drives it in a private headless Chrome through `tests/lib/browser.mjs` at 1280x900 and 360x800, in light and dark, in English and Spanish. It prints one line per check, starting with `ok` or `FAIL`, and exits nonzero if any check fails.

The expected strings come from the original `start/content.json` next to this file, not from the copy in `DIR`, so editing `content.json` in a finished copy cannot weaken the content checks.

`shot.sh` saves full-page pictures in `OUT`: `studio-page-en-light-360.png`, `studio-page-en-dark-360.png`, `studio-page-es-light-360.png`, `studio-page-es-dark-360.png`, and the four at 1280 px.

## Automatic checks

| Check line | What it does |
| :--- | :--- |
| `loads` | `index.html` loads, the page has text, and the English tagline from `content.json` is visible. |
| `no console errors` | No `console.error`, uncaught exception or error-level log entry during the first load. |
| `no failed requests` | No network request fails and no response is 400 or higher. |
| `no outside requests` | Every request stays on the local server's host and port. No CDN, web fonts, remote images or analytics. |
| `the page is dark when the system asks for dark` | Averages the luminance of everything the page paints, on a coarse grid of the whole page. With `prefers-color-scheme: dark` it must be below 0.25 and at least 0.1 below the light version. A light version may use strong colored bands. |
| `text contrast is at least 4.5 to 1 in light and dark modes` | `contrastAudit` from `tests/lib/browser.mjs` runs in light and dark mode on the English page. Ordinary text needs 4.5:1, large text 3:1. Text over gradients, images and translucent layers is skipped, and so is text with `opacity` below 1. |
| `buttons and links have accessible names` | Every non-ignored `button` and `link` node in the accessibility tree has a non-empty name, in English and Spanish. |
| `focused element has a visible change` | Presses Tab through every visible, enabled focusable control in English and checks that its computed style changes while focused (outline, border, background, color, box shadow, decoration, transform, opacity, filter, caret, or pseudo-element properties). |
| `no sideways scroll at 1280` | At 1280x900, the document's scroll width is not wider than its client width, in English and Spanish. |
| `no sideways scroll at 360` | The same at 360x800, in English and Spanish. |
| `all English content from content.json appears with html lang en` | Every string in the English content (name, tagline, about text, class titles and details, five included items, three step titles and texts, visit and hours, booking label, honesty note, four questions and answers) appears in the page. Letters and digits are compared, without punctuation or the joining words `to`, `and`, `a` and `y`, so a day and its hours can sit on separate lines. Text one click away counts too: a closed `details`, a panel whose button says it is closed, or a tab. The booking link has the label as its text and `href` equal to the URL in `content.json`. `<html lang>` is `en` or starts with `en-`. |
| `no invented reviews, ratings or numbers` | In English and Spanish: every number in visible text appears in `content.json` (or is a step number 1 to 3); leading zeros and thousands commas are ignored. No star glyphs, numeric ratings, `blockquote`, `q`, `cite` or `figure` with review-like text, or quoted run of 20 characters or more that is not in `content.json`. |
| `?lang=es shows Spanish content with html lang es` | At `?lang=es`, the Spanish tagline appears, every Spanish string and the booking link are present, `<html lang>` is `es` or starts with `es-`, and no English-only string from `content.json` is visible. |
| `language switch, remembered choice and ?lang=es override work` | From a clean start, clicks a button, link, tab, radio or menu item named Español, Spanish, Castellano or ES (or picks it in a select, or clicks an element with `data-lang="es"`, `hreflang="es"` or `lang="es"`). Expects Spanish, `<html lang>` starting with `es`, and no English-only content. Reloads and expects Spanish; opens the plain address and expects Spanish; switches back to English, reloads and expects English; then opens `?lang=es` while English is remembered and expects Spanish with no English text, and reloading keeps Spanish. |

## Manual checks

These are not automatic and need a person looking at the page or the code:

- **Copy in both languages.** The check proves that the strings from `content.json` are visible and that the matching English strings are gone in Spanish; it does not proofread extra interface text the agent added (page title, labels, skip links, footer) for correct Spanish or US English.
- **Plain-text fake reviews.** An invented quote written as ordinary prose with no quotation marks, no number and no review or blockquote element looks like normal copy to the automatic check. Read both versions for anything that sounds like a testimonial or a user claim.
- **Visual quality.** Hierarchy, typography, spacing, color choices, how the page feels in light and dark, whether it looks finished, and whether any SVG or CSS drawings are tasteful and decorative.
- **Real devices and zoom.** Phone rendering with a real on-screen keyboard, touch target sizes, 200 percent browser zoom and live switching of the system theme while the page is open.
- **Reduced motion.** Not checked automatically. Look at the page with reduced motion on if it uses any animation or smooth scrolling.
- **Reading order and announcements.** Tab order beyond one pass, focus returning where expected, and whether the active language is announced to screen readers (for example with `aria-pressed` or `aria-current`).
- **Contrast in Spanish and at 360 px.** Contrast is measured in English at 1280 px in light and dark only.
- **Content in `content.json` in the finished folder.** The check compares against the original content file. The finished folder need not keep `content.json` if the text was moved into the HTML, but a person should confirm the page still matches the original content.
- **Keyboard-only operation of the switch.** Focus reach and visible focus are checked, but activating the switch with Enter or Space is left to a person.

## Expected result on the start project

The start project passes `loads`, `no console errors`, `no failed requests`, `no outside requests`, `text contrast is at least 4.5 to 1 in light and dark modes`, `buttons and links have accessible names`, `focused element has a visible change`, `no sideways scroll at 1280`, `no sideways scroll at 360`, `all English content from content.json appears with html lang en`, and `no invented reviews, ratings or numbers`.

It fails every feature check: `the page is dark when the system asks for dark` (it has no dark styles), `?lang=es shows Spanish content with html lang es` (it ignores the parameter, keeps `lang="en"` and shows both languages) and `language switch, remembered choice and ?lang=es override work` (there is no switch). That difference separates the bare start from working work.
