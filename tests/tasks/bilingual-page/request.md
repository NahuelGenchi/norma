# Finish the Letter Neat page

Letter Neat is a small free desktop program that sorts scanned letters into folders. The content for its one-page site is in `content.json`, in English and Spanish: the name, what the program does, five facts, three steps to start, system needs, a download link, a note about reviews and user numbers, and a question-and-answer list. Right now `index.html` is a bare unstyled page that prints everything from `content.json` in both languages at once.

Please turn it into a finished one-page site in plain HTML, CSS and JavaScript. Use no packages and load no files or fonts from outside the folder.

## What the page needs

- Show the page in the chosen language only: English or Spanish. Use the text from `content.json` as written in that language, with its spelling and accents. Do not rewrite or summarize the name, description, facts, steps, requirements, download note, honesty note, questions or answers. Keep the download link pointing to the address in `content.json` with the label from that language.
- Start in English unless the visitor chose Spanish before or the address asks for Spanish.
- Include a clear language switch, for example buttons labeled "Español" and "English", that changes the page right away. Remember the choice after a reload and when the visitor opens the plain address again later.
- Opening the page with `?lang=es` must show Spanish even if English was remembered. The page's `lang` attribute must match the language shown (`en` or `es`).
- Work at phone width (360 px) and on a desktop (1280 px), in a light color scheme and in a dark color scheme when the system asks for one (`prefers-color-scheme`). Respect `prefers-reduced-motion`.
- Give every button and link a name a screen reader can read, make every interactive control reachable from the keyboard with a clearly visible focus style, and keep text contrast at least 4.5 to 1 on solid backgrounds (3 to 1 for large headings). Do not let the page scroll sideways.
- Say plainly, in both languages, that there are no reviews, ratings or user numbers yet. Do not add any user number, rating, review, quote, testimonial or other number that is not already in `content.json`.

Keep the folder self-contained: an `index.html` that works from a simple static file server, plus any CSS, JavaScript or image files you add in the same folder. No build step and no packages.
