# Barro Norte page content

This folder holds the page content for Barro Norte, a small neighborhood pottery studio. `content.json` has the studio name, one-line description, about text, four weekly classes, five things included in the price, three steps to join, address area and opening hours, a booking link, a note about reviews and four questions with answers, in English and in Spanish. `index.html` is a bare page that prints everything in `content.json`.

## Run it

There are no packages to install. Serve this folder with any static file server, for example:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/` in a browser.
