# Spendly

Expense tracker and udhaar (money lent) ledger. Installable web app, works offline, data stays on the device.

    npm install
    npm run dev      # development
    npm test         # money and ledger logic
    npm run test:e2e # iPhone (WebKit) and Android (Chrome) browser tests
    npm run build    # production files in dist/

Before the first browser test run: `npx playwright install webkit`. Google Chrome must be installed.

- `src/lib.ts`: money, dates and ledger maths. Amounts are whole paise.
- `src/db.ts`: IndexedDB tables, backup and restore.
- `src/pages/`: one file per screen.

Installing to a phone's home screen with offline support needs `dist/` hosted over HTTPS.
