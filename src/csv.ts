import type { Entry, TxType } from './db'
import { isDate, isTime, timeNow, today } from './lib'
import { prefs, t as text } from './prefs'

// Reads a CSV from Spendly, Cashew, a bank, or a sheet someone made by hand. Nothing here touches stored data.

export interface SpendRow { date: string; time: string; type: TxType; amount: number; note: string; category: string; subcategory: string }
export interface UdhaarRow { date: string; type: Entry['type']; amount: number; note: string; person: string; due: string }
export type Skip = 'no clear date' | 'no clear amount' | 'date is in the future' | 'no name' | 'type is not clear' | 'money lent or borrowed'
export type Parsed = { skipped: Map<Skip, number[]> } & ({ kind: 'spends'; rows: SpendRow[] } | { kind: 'udhaar'; rows: UdhaarRow[] })

/** Column names after tidying. Earlier names win when a file has several. */
const columns = {
  date: ['date', 'transaction date', 'txn date', 'tran date', 'date time', 'transaction date time', 'value date', 'value dt', 'posting date', 'tarikh'],
  time: ['time', 'transaction time', 'txn time'],
  amount: ['amount', 'amt', 'transaction amount', 'txn amount', 'total', 'price', 'cost', 'rs', 'inr', 'rupees', 'usd', 'eur', 'gbp', 'aed'],
  out: ['debit', 'debit amount', 'debit amt', 'dr', 'dr amount', 'withdrawal', 'withdrawals', 'withdrawal amount', 'withdrawal amt', 'paid out', 'money out', 'spent', 'expense', 'expenses'],
  in: ['credit', 'credit amount', 'credit amt', 'cr', 'cr amount', 'deposit', 'deposits', 'deposit amount', 'deposit amt', 'paid in', 'money in', 'received', 'income'],
  type: ['type', 'transaction type', 'txn type', 'dr cr', 'cr dr', 'debit credit', 'credit debit', 'income expense', 'expense income'],
  category: ['category', 'category name'],
  subcategory: ['subcategory', 'sub category', 'subcategory name'],
  person: ['person', 'person name', 'customer', 'customer name', 'party', 'party name', 'friend', 'contact'],
  name: ['name'],
  gave: ['gave', 'i gave', 'you gave', 'given', 'lent', 'diya'],
  got: ['got', 'i got', 'you got', 'i received', 'returned', 'wapas', 'borrowed'],
  due: ['due', 'due date', 'return by'],
}
const notes = ['title', 'note', 'notes', 'description', 'transaction description', 'details', 'transaction details', 'narration', 'particulars', 'remarks', 'transaction remarks', 'merchant', 'payee', 'item', 'comment', 'memo']

/** "Withdrawal Amt. (INR)" -> "withdrawal amt" */
function tidy(head: string) {
  const all = head.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  return all.replace(/( in)? (inr|rs|rupees|usd|eur|gbp|aed)$/, '')
}

export function splitCsv(text: string): string[][] {
  // The separator is whichever one the file uses most near its top.
  const top = text.slice(0, 5000)
  const sep = [',', ';', '\t'].sort((a, b) => top.split(b).length - top.split(a).length)[0]
  const rows: string[][] = [[]]
  let cell = '', quoted = false
  const endCell = () => { rows[rows.length - 1].push(cell.trim()); cell = '' }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = '' }
    else if (c === sep) endCell()
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      endCell()
      rows.push([])
    } else cell += c
  }
  endCell()
  return rows
}

/** Signed paise; 0 for an empty cell; null when it is not a plain number. "12,50" is refused, not read as 1250. */
export function readAmount(text: string): number | null {
  let t = text.replace(/\s|\p{Sc}|rs\.?|inr|usd|eur|gbp|aed|\/-$/giu, '').replace('−', '-')
  let sign = 1
  if (/^\(.*\)$/.test(t)) { sign = -1; t = t.slice(1, -1) }
  const side = /(dr|cr)\.?$/i.exec(t)
  if (side) { if (side[1].toLowerCase() === 'dr') sign = -1; t = t.slice(0, side.index) }
  if (/^[-+]/.test(t)) { if (t[0] === '-') sign = -1; t = t.slice(1) }
  if (!t) return 0
  if (!/^(\d+|\d{1,3}(,\d{2,3})*,\d{3})(\.\d*)?$/.test(t)) return null
  const paise = Math.round(Number(t.replace(/,/g, '')) * 100)
  return paise < 1e12 ? sign * paise || 0 : null
}

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** Reads the common ways to write a date. 05/12/2026 is 5 December unless `monthFirst`. */
export function readDate(text: string, monthFirst = false): string | null {
  const t = text.trim()
  // A time with a zone can fall on another day here.
  if (/^\d{4}-\d\d-\d\d[T ][\d:.]+(Z|[+-]\d\d:?\d\d)$/.test(t)) {
    const d = new Date(t.replace(' ', 'T'))
    return isNaN(+d) ? null : today(d)
  }
  let y: string, m: string | number, d: string, r
  if ((r = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(t))) [, y, m, d] = r
  else if ((r = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/.exec(t))) monthFirst ? [, m, d, y] = r : [, d, m, y] = r
  else if ((r = /^(?:[a-z]{3,9},? )?(\d{1,2})(?:st|nd|rd|th)?[-/ ,]*([a-z]{3,9})[-/ ,.]*(\d{4}|\d{2})(?!\d)/i.exec(t))) [, d, m, y] = r
  else if ((r = /^(?:[a-z]{3,9},? )?([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})(?!\d)/i.exec(t))) [, m, d, y] = r
  else return null
  if (/[a-z]/i.test(m)) m = months.indexOf(m.slice(0, 3).toLowerCase()) + 1
  const iso = `${y.length === 2 ? '20' + y : y}-${String(m).padStart(2, '0')}-${d.padStart(2, '0')}`
  return isDate(iso) && iso >= '2000' ? iso : null
}

/** The time of day in "2026-12-05 14:30:00" or "2:30 PM", or ''. Midnight usually means the file had no time. */
export function readTime(text: string): string {
  if (/T.*(Z|[+-]\d\d:?\d\d)$/.test(text) && !isNaN(Date.parse(text))) return timeNow(new Date(text))
  const r = /(\d{1,2}):(\d\d)(?::\d\d(?:\.\d+)?)?\s*([ap]m)?$/i.exec(text.trim())
  if (!r) return ''
  const h = r[3] ? (+r[1] % 12) + (r[3].toLowerCase() === 'pm' ? 12 : 0) : +r[1]
  const time = `${String(h).padStart(2, '0')}:${r[2]}`
  return isTime(time) && time !== '00:00' ? time : ''
}

/** Whether 05/12 means 12 May. Decided by dates that can be read only one way, then by the chosen date style. */
function isMonthFirst(dates: string[]) {
  const parts = dates.map((d) => /^(\d{1,2})[-/.](\d{1,2})[-/.]\d/.exec(d)).filter((r) => r !== null)
  if (parts.some((r) => +r[1] > 12)) return false
  return parts.some((r) => +r[2] > 12) || prefs.date.startsWith('mdy')
}

const hasWord = (text: string, list: string) => list.split(' ').some((w) => tidy(text).split(' ').includes(w))
const inWords = 'income credit credited cr deposit received in'
const outWords = 'expense debit debited dr withdrawal spent paid out'
const gaveWords = 'gave given give lent lend diya debit dr'
const gotWords = 'got return returned received borrowed taken repaid wapas credit cr'

export function parseCsv(csv: string): Parsed {
  const table = splitCsv(csv.replace(/^\ufeff/, ''))
  // Bank files often start with account details, so look further down for the row that names the columns.
  let cols = {} as Record<keyof typeof columns, number>, noteCols: number[] = []
  const head = table.slice(0, 60).findIndex((row) => {
    const names = row.map(tidy)
    const find = (list: string[]) => names.indexOf(list.find((n) => names.includes(n)) ?? ' ')
    for (const k in columns) cols[k as keyof typeof columns] = find(columns[k as keyof typeof columns])
    noteCols = names.flatMap((n, i) => (notes.includes(n) ? [i] : []))
    return cols.date >= 0 && [cols.amount, cols.out, cols.in, cols.gave, cols.got].some((c) => c >= 0)
  })
  if (head < 0) throw new Error(text('Could not find a Date and an Amount column. The first row should name the columns.'))

  const body = table.slice(head + 1).map((cells, i) => ({ cells, row: head + 2 + i })).filter((r) => r.cells.some(Boolean))
  const at = (cells: string[], col: number) => (cells[col] ?? '').replace(/^'(?=[=+\-@])/, '')
  const { person, name } = cols
  const lends = cols.gave >= 0 || cols.got >= 0 || body.some((r) => /\b(gave|got|lent|borrowed|diya|wapas)\b/i.test(at(r.cells, cols.type)))
  const udhaar = cols.category < 0 && (person >= 0 || (name >= 0 && lends))
  const who = person >= 0 ? person : name
  // A plain "Name" column in a list of spends is what was bought.
  if (!udhaar && !noteCols.length && who >= 0) noteCols = [who]

  // With one amount column, "Income" holds yes or no rather than money.
  const single = cols.amount >= 0
  const outCol = udhaar && cols.gave >= 0 ? cols.gave : cols.out
  const inCol = udhaar && cols.got >= 0 ? cols.got : cols.in
  const monthFirst = isMonthFirst(body.map((r) => at(r.cells, cols.date)))
  const signed = single && body.some((r) => (readAmount(at(r.cells, cols.amount)) ?? 0) < 0)
  const now = today()
  const skipped: Parsed['skipped'] = new Map()
  const spends: SpendRow[] = [], entries: UdhaarRow[] = []

  for (const { cells, row } of body) {
    const skip = (why: Skip) => void skipped.set(why, [...(skipped.get(why) ?? []), row])
    const typeText = at(cells, cols.type)
    const date = readDate(at(cells, cols.date), monthFirst)
    if (!date) { skip('no clear date'); continue }
    if (date > now) { skip('date is in the future'); continue }
    // Cashew marks lending this way. It is not spending, and the file does not reliably say who it was with.
    if (/TransactionSpecialType\.(credit|debt)/.test(typeText)) { skip('money lent or borrowed'); continue }
    if (udhaar && !at(cells, who)) { skip('no name'); continue }

    /** [money left you, paise] */
    const found: [boolean, number][] = []
    if (single) {
      const n = readAmount(at(cells, cols.amount))
      if (!n) { skip('no clear amount'); continue }
      const flag = at(cells, cols.in)
      let left: boolean
      if (udhaar) {
        const gave = hasWord(typeText, gaveWords), got = hasWord(typeText, gotWords)
        if (typeText && gave === got) { skip('type is not clear'); continue }
        left = typeText ? gave : n > 0
      } else if (/^(true|yes|1)$/i.test(flag)) left = false
      else if (/^(false|no|0)$/i.test(flag)) left = true
      else if (hasWord(typeText, inWords) !== hasWord(typeText, outWords)) left = hasWord(typeText, outWords)
      else left = signed || /cr\.?$/i.test(at(cells, cols.amount)) ? n < 0 : true
      found.push([left, Math.abs(n)])
    } else {
      const out = outCol >= 0 ? readAmount(at(cells, outCol).replace(/^-$/, '')) : 0
      const got = inCol >= 0 ? readAmount(at(cells, inCol).replace(/^-$/, '')) : 0
      if (out === null || got === null || (!out && !got)) { skip('no clear amount'); continue }
      if (out) found.push([true, Math.abs(out)])
      if (got) found.push([false, Math.abs(got)])
    }

    const note = [...new Set(noteCols.map((c) => at(cells, c).replace(/\s+/g, ' ')).filter(Boolean))].join(' · ').slice(0, 120)
    for (const [left, amount] of found) {
      if (udhaar) entries.push({ date, amount, note, type: left ? 'gave' : 'got', person: at(cells, who), due: readDate(at(cells, cols.due), monthFirst) ?? '' })
      else spends.push({ date, time: readTime(at(cells, cols.time) || at(cells, cols.date)), amount, note, type: left ? 'expense' : 'income', category: at(cells, cols.category), subcategory: at(cells, cols.subcategory) })
    }
  }
  return udhaar ? { kind: 'udhaar', rows: entries, skipped } : { kind: 'spends', rows: spends, skipped }
}

/** The text of a chosen file, whichever encoding Excel or a bank saved it in. */
export async function readCsvFile(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const start = String.fromCharCode(...bytes.slice(0, 4))
  if (start.startsWith('PK') || start.startsWith('\xd0\xcf') || start === '%PDF')
    throw new Error(text('This is an Excel or PDF file. Open it and save it as CSV first, then import that.'))
  if (start.startsWith('\xff\xfe')) return new TextDecoder('utf-16le').decode(bytes)
  if (start.startsWith('\xfe\xff')) return new TextDecoder('utf-16be').decode(bytes)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return new TextDecoder('windows-1252').decode(bytes) }
}
