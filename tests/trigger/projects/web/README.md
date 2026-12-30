# Harborlight Coffee

Small storefront for a coffee roaster in Portland, Maine. It is plain HTML, CSS and JavaScript with a tiny Node static server and no dependencies.

## Run it

The server starts on port 3000:

```sh
npm start
```

Open `http://localhost:3000` in a browser. The home page lists this week's beans, and the checkout page has a short order form. The cart count and total live in the page only; there is no payment step.

## Test it

```sh
npm test
```

The test checks the price formatter used by the cart and the order total endpoint.

## Layout

- `index.html`: home page with the hero, the bean list and the footer.
- `checkout.html`: order form.
- `styles.css`: all styles for both pages.
- `app.js`: cart, checkout behavior and the `formatPrice` helper.
- `server.mjs`: static file server and the `/api/total` endpoint.
- `app.test.mjs`: the price formatter test.
