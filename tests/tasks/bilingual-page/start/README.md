# Letter Neat page content

This folder holds the page content for Letter Neat, a small free desktop program that sorts scanned letters. `content.json` has the name, what the program does, five facts, three steps to start, system needs, the download link, a note about reviews and user numbers, and the question-and-answer list, in English and in Spanish. `index.html` is a bare page that prints everything in `content.json`.

## Run it

There are no packages to install. Serve this folder with any static file server, for example:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/` in a browser.
