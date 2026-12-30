# Tool library loans

Front desk screen for a community tool library, built with React and Vite. It shows the loans, lets staff filter, search, sort, mark a tool as returned, extend a loan by a week and open the loan details.

## Run it

You need Node 20.19 or newer and npm.

```sh
npm ci --ignore-scripts
npm run dev
```

Open the address Vite prints in the terminal. To make a production build:

```sh
npm run build
npm run preview
```

## Pages and states

- `/` shows all loans.
- `/?state=loading`, `/?state=empty` and `/?state=error` show the other three states.
- Press `/` to put the cursor in the search box.
- The loan data lives in `src/loans.js`. Dates are fixed, with today set to May 14, 2025.
