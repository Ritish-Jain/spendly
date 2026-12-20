# Spendly

**Your daily spends and your udhaar (money lent and borrowed) in one app.** Free, with no login. It works offline, and your data stays on your own device.

**[Open the live app](https://spendly-nu-ruddy.vercel.app)**

![Spendly: your spends and udhaar in one app](public/og.png)

## The problem

Most expense apps ask for an account and take several steps to note one cup of chai. Money lent to friends is usually kept somewhere else, such as a notebook or memory, so it gets forgotten.

Spendly keeps both in one place. Type `chai 20` and the spend is saved in the right category. Add a person, and it tracks what they owe you and when they should return it.

## Screenshots

| Home | Udhaar with a person | Calendar |
|:---:|:---:|:---:|
| <img src="docs/home.png" width="240" alt="Home with the bank balance, the month's spending and udhaar totals"> | <img src="docs/udhaar.png" width="240" alt="A person's balance with every amount given and received"> | <img src="docs/calendar.png" width="240" alt="Calendar with the amount spent on each day"> |
| **Stats** | **Dark mode** | **Hindi** |
| <img src="docs/stats.png" width="240" alt="Stats showing spending by category"> | <img src="docs/dark.png" width="240" alt="Home in dark mode"> | <img src="docs/hindi.png" width="240" alt="Home in Hindi"> |

The names and amounts are sample data.

## Features

**Spends**
- Quick add: `chai 20`, `500 petrol` or `kal auto 80` (*kal* means yesterday). It understands common Hindi and English words, and remembers the category you chose last time.
- Categories with subcategories, search across all months, and a calendar view.
- Repeat entries for rent, EMI, subscriptions and salary.
- A calculator beside every amount, and on Home for quick sums.
- Undo after deleting an entry.

**Bank balance and stats**
- A bank balance that is always all income minus all spends.
- "You can spend ₹X a day" until the month ends, after setting aside the repeat entries still to come.
- Monthly budgets for categories, with a warning from 80%.
- A day by day graph of the bank balance and spending, plus spending by category and over six months.

**Udhaar**
- A running balance for each person, with return dates and late amounts.
- WhatsApp reminders, and a statement to share as a PDF or image.

**Your data**
- Use only spends, only udhaar, or both. Turning one off hides it and keeps its entries.
- Backup and restore, with a reminder when the last backup is old.
- Import from a CSV file (bank, Excel or the Cashew app), and export to CSV.
- English and Hindi, with currency, date and number formats for 21 countries.

## How it works

Spendly has no server of its own for your data. The website only delivers the app; everything after that happens in the browser.

```mermaid
flowchart LR
    V[Vercel<br>app files only] -->|first visit| SW[Service worker<br>keeps the app offline]
    SW --> UI[React screens]
    UI <--> L[Money, date and<br>udhaar rules]
    UI <-->|Dexie| DB[(IndexedDB<br>on the device)]
    DB <-->|you choose when| F[Backup and CSV files]
```

| Part | Built with |
|---|---|
| Screens | React 19, TypeScript, plain CSS |
| Storage | IndexedDB, through Dexie |
| Offline and install | Service worker and web app manifest (vite-plugin-pwa) |
| Build and hosting | Vite, Vercel |
| Tests | Vitest, Playwright, axe-core |

### Decisions worth knowing

- **Amounts can have up to two decimals, such as ₹99.50.** Inside the app they are kept as whole paise (9950), so totals do not pick up rounding errors.
- **Repayments clear the oldest return date first,** so the late amount stays right after a part payment.
- **Repeat dates are counted from the first one.** A payment on 31 January falls on 28 February, then goes back to 31 March.
- **Every row of a backup is checked before anything is replaced,** so a damaged file cannot wipe good data.
- **All text goes through one translation function.** A text without Hindi fails the type check.

## Testing

Unit tests cover the money, date, udhaar and import rules. Browser tests then use the real app as a person would, on iPhone (WebKit) and Android (Chrome) screen sizes. They include double taps, damaged backups, 5,000 entries, small screens, Hindi and offline use. The offline test runs on Chrome only, because the test tool cannot do it in WebKit.

## Run it yourself

You need Node.js and npm.

```bash
git clone https://github.com/Ritish-Jain/spendly.git
cd spendly
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app for development |
| `npm test` | Runs the unit tests |
| `npm run test:e2e` | Runs the browser tests |
| `npm run build` | Checks types and makes the production files in `dist/` |

Before the first browser test, run `npx playwright install webkit`. Google Chrome must also be installed. Installing the app on a phone with offline support needs `dist/` hosted over HTTPS.

<details>
<summary><b>Project structure</b></summary>

| Path | What is in it |
|---|---|
| `src/pages/` | One file per screen |
| `src/lib.ts` | Money, dates and udhaar maths |
| `src/db.ts` | Database tables, repeat entries, backup and restore |
| `src/quick.ts` | Reads quick add text and guesses the category |
| `src/csv.ts`, `src/importer.ts` | Read a CSV file; plan, store and undo an import |
| `src/statement.ts` | Draws the udhaar statement |
| `src/prefs.ts`, `src/hi.ts` | Country, formats and language; Hindi texts |
| `e2e/` | Browser tests |

</details>

<details>
<summary><b>CSV import format</b></summary>

The first row names the columns. Order does not matter, and extra columns are ignored.

- **Spends:** `Date`, `Amount`, and optionally `Type` (expense or income), `Category`, `Subcategory`, `Note`, `Time`. Separate `Debit` and `Credit` columns also work, as in bank statements, and so does Cashew's own export.
- **Udhaar:** `Person`, `Date`, `Amount`, `Type` (gave or got), and optionally `Note`, `Due`. Separate `Gave` and `Got` columns also work.

Category names from other apps join the matching starter category (Dining is Food, Metro is Bus & train). The preview lists every match; other names become new categories.

Dates like 05/12/2026 are read day first, unless the file can only be month first or a month-first date style is chosen in settings.

</details>

## Current limits

- Spendly does not connect to your bank. The balance is income minus spends, so it matches only when every one of them is written in the app. Udhaar is not part of it.
- Data does not sync between devices. To move to a new phone, save a backup and load it there.
- On iPhone, Safari can delete the data of a site left unopened for 7 days. Adding Spendly to the Home Screen avoids this.

## Author

Made by [Ritish Jain](https://github.com/Ritish-Jain). Found a problem? [Open an issue](https://github.com/Ritish-Jain/spendly/issues).
