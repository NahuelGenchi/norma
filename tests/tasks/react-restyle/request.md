# Restyle the Loans screen

This is the Loans screen for our community tool library, where volunteers keep track of the tools people have borrowed: drills, ladders, saws, garden tools and so on. The app is built with React and Vite. The screen works, but it looks like a generic template: a purple gradient header, three equal cards with emoji icons, glowing badges, a small capital label above every heading, uneven spacing, some hard-to-read text and a couple of clickable divs.

Please restyle the screen so it looks like it belongs to a neighborhood workshop and is easy to use at the front counter. It should be clear at a glance what is late, what is due soon and what is back, and it should work well on a phone at the counter as well as on a desktop.

## What the screen does now, and must still do

- Show one list of 14 loans, including the late ones, one with a very long tool name and one with a very long borrower name. Keep all 14 loans and their details as they are, with today fixed at May 14, 2025.
- Filter the list by status: All, Overdue, Due soon, On loan, Returned.
- Search loans by tool name or borrower name.
- Sort by due date. Clicking the sort control again reverses the order.
- Mark a loan as returned.
- Extend a loan by one week.
- Open a loan's details in a dialog with a Close button. The dialog also closes with Escape.
- Press `/` outside a text field to put the cursor in the search box.
- Show a loading state at `?state=loading`, an empty state at `?state=empty` and an error state at `?state=error`. The Try again button in the error state brings back the normal list.

Keep the wording for statuses and actions: All, Overdue, Due soon, On loan, Returned, Mark returned, Extend 1 week, Details, Close, Sort by due date, Try again. You can rearrange the layout and change colors, type, spacing, icons and styling as you see fit.

## Constraints

- Use the existing React and Vite setup, keep `npm run build` working, use plain CSS, and do not add other packages or load anything from outside the app (no web fonts, CDN scripts or remote images).
- Every button and link needs a name a screen reader can read.
- Every interactive control must work from the keyboard and show a clearly visible focus style.
- If the summary cards stay clickable, make them real buttons that work with the keyboard.
- Ordinary text needs at least 4.5 to 1 contrast on solid backgrounds. Large headings need at least 3 to 1.
- The page must not scroll sideways at 360 px or 1280 px wide, and the long tool and borrower names must wrap cleanly.
