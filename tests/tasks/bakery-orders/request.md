# Finish the Horno del Puerto orders screen

Horno del Puerto is a small bakery. This is the orders screen staff use at the counter, built with plain HTML, CSS and JavaScript modules. `orders.js` has 12 made-up orders for one fixed day (the day and current time are fixed in the data): customer first name and initial, items with quantities, pickup time, total, paid or not, status (New, Baking, Ready or Collected) and an optional note. One order has a very long item list and one has a long note. `index.html` and `app.js` show them plainly.

Restyle and finish the screen so people at the counter can use it all day, on a tablet or desktop and on a phone. The screen is in English only.

## What the screen must keep doing

- Show all 12 orders and their details as they are.
- Filter by status: All, New, Baking, Ready, Collected.
- Search by customer or item.
- Move an order to its next status with one button: Start baking, Mark ready or Mark collected.
- Undo the last change.
- Open an order's details with a Details control, with a Close button, and close them with Escape too.
- Press `/` outside a text field to put the cursor in the search box.
- Show a loading state at `?state=loading`, an empty state at `?state=empty` and an error state at `?state=error`. The Try again button in the error state brings the full list back.
- Show the word Late on every order that is late for pickup and Unpaid on every order not paid, and not on orders that are on time or paid.

## Constraints

- Keep the existing plain HTML, CSS and JavaScript module setup served as static files. Add no packages, build step, CDN, web fonts or remote files.
- Keep the order data and the fixed day and time as they are.
- Every button, link and form field needs a name a screen reader can read, and every control must work from the keyboard with a clearly visible focus style.
- Ordinary text needs at least 4.5 to 1 contrast on solid backgrounds; large headings at least 3 to 1.
- The list, the long item list, the long note and the open details must fit at 360 px and 1280 px wide without sideways scrolling.
