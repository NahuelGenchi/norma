# Finish the Barro Norte page

Barro Norte is a small neighborhood pottery studio. Its one-page site content is in `content.json`, in English and Spanish: name, one-line description, about text, four weekly classes (name, day and time, length, level, price, places left), five included items, three steps to join, address area and opening hours, a booking link, a note that the studio is new and has no reviews yet, and four questions and answers. Right now `index.html` is a bare unstyled page that prints everything in both languages at once.

Turn it into a finished one-page site in plain HTML, CSS and JavaScript, with no packages and nothing loaded from outside the folder. The studio has no photos yet, so SVG or CSS drawings inside the folder are fine.

## What the page needs

- Show one language at a time, English or Español, using the text from `content.json` as written in that language, with its spelling and accents. Keep prices and times as they are. Keep the booking link pointing to the address in `content.json` with the label for the language shown. Keep the note that the studio is new and has no reviews yet.
- Start in English unless the visitor chose Spanish before or the address asks for Spanish.
- Include a clear language switch between English and Español that changes the page right away. Remember the choice after a reload and when the visitor opens the plain address later.
- Opening the page with `?lang=es` must show Spanish even if English was remembered. The page's `lang` attribute must match the language shown (`en` or `es`).
- Work at 360 px and 1280 px wide, in light and dark color schemes (`prefers-color-scheme`), without sideways scrolling.
- Give every button and link a name a screen reader can read, make controls reachable from the keyboard with a clearly visible focus style, and keep text contrast at least 4.5 to 1 on solid backgrounds (3 to 1 for large headings).
- Do not add any review, rating, quote, testimonial, user number or other number not already in `content.json`.

Keep the folder self-contained: an `index.html` that works from a simple static file server, plus any CSS, JavaScript or image files in the same folder. No build step and no packages.
