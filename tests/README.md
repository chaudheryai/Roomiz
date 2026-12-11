# Roomiz tests

Automated checks for the site. They're only for development: the site still needs no build or install.

## Run them

You need [Node.js](https://nodejs.org) 22 or newer and Google Chrome.

```bash
cd tests
npm install      # first time only
npm test         # everything, about 5 seconds
```

To run one part only, use `npm run test:demo`, `npm run test:backend` or `npm run test:database`.

If Chrome is installed somewhere unusual, point to it with `CHROME_PATH`. For example, `CHROME_PATH=/path/to/chrome npm test`. In PowerShell: `$env:CHROME_PATH="C:\path\to\chrome.exe"; npm test`.

## What's tested

| File | What it checks | How |
|---|---|---|
| `demo.test.mjs` | The demo site: matching scores and filters, the 3-priority limit, Found elsewhere (scoring levels, filters, add/edit/delete, duplicates, link/unlink), the connection flow (interest, telling candidates, automatic matches, no handles or links shown to students), Demo admin, early access in demo mode, Reset, the movers line fitting its box, no JavaScript errors | Headless Chrome |
| `backend.test.mjs` | The site connected to a backend: exactly what is sent for sign-ups, questionnaires, intro requests and package interest; error handling; the staff page (sign-in, lists, status changes, adding outside candidates, sign-out); demo mode sending nothing | Headless Chrome and a fake Supabase |
| `database.test.mjs` | `backend/schema.sql`: visitors can only add rows, non-staff accounts see nothing, staff can do their job, bad data is rejected, and the schema can be run twice | Real Postgres in WebAssembly (PGlite) |

## How it's organized

```
tests/
├── demo.test.mjs         # demo site tests
├── backend.test.mjs      # connected site + staff page tests
├── database.test.mjs     # database rules tests
└── lib/
    ├── browser.mjs       # starts headless Chrome and runs code in the page
    ├── server.mjs        # serves the site (/demo and /live) and a fake Supabase
    └── supabase-stub.sql # the bits of Supabase the schema needs, for PGlite
```

- Each test starts from a fresh page with empty storage, so tests don't depend on each other. The database tests are the exception: they share one database and run in order.
- `/demo/` serves the site exactly as it is in the repo. `/live/` serves the same files, but `config.js` points at the fake Supabase.
- The tests use Node's built-in test runner (`node:test`). The only package installed is PGlite, for the database tests.

## When you change the site

- **A test fails after an intended change** (for example, new wording): update the test to match.
- **A test fails after a change that wasn't meant to affect it:** you've probably broken something.
- **Matching:** the first test compares scores with the original formula, written out separately. If you change scoring on purpose, update `referenceScore()` in `demo.test.mjs` too.
