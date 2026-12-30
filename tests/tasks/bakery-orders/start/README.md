# Horno del Puerto orders

Counter screen for a small bakery. It shows the 12 orders for one fixed day, with filters, search, status changes, undo and order details. There are no packages and no build step; it is plain HTML, CSS and JavaScript modules.

## Run it

Serve this folder with any static file server, for example:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/` in a browser.

## What it does

- Filter by status: All, New, Baking, Ready, Collected.
- Search by customer or item.
- Move an order to its next status with Start baking, Mark ready or Mark collected.
- Undo the last change.
- Open an order's details with Details; close them with Close or Escape.
- Press `/` to jump to the search box.
- `?state=loading`, `?state=empty` and `?state=error` show the other states. The Try again button in the error state brings the list back.

The order data and the fixed day and time are in `orders.js`.
