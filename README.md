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
- `src/prefs.ts`, `src/hi.ts`: country, currency, formats and language. Every text goes through `t()`; a text without Hindi fails the type check.
- `src/csv.ts`, `src/importer.ts`: reading a CSV, and planning, storing and undoing an import.
- `src/pages/`: one file per screen.

Installing to a phone's home screen with offline support needs `dist/` hosted over HTTPS.

## CSV import

The first row names the columns; order does not matter and extra columns are ignored.

- Spends: `Date`, `Amount`, and optionally `Type` (expense or income), `Category`, `Subcategory`, `Note`, `Time`. Separate `Debit` and `Credit` columns also work, as in bank statements, and so does Cashew's own export.
- Udhaar: `Person`, `Date`, `Amount`, `Type` (gave or got), and optionally `Note`, `Due`. Separate `Gave` and `Got` columns also work.

Category names from other apps join the matching starter category (Dining is Food, Metro is Bus & train). The preview lists every match; other names become new categories.

Dates like 05/12/2026 are read day first, unless the file can only be month first or a month-first date style is chosen in settings.
