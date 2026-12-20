import type { Entry, Recurring, Tx } from './db'
import { dialling, prefs, t, type Prefs, type Text } from './prefs'

// All money is stored as whole paise so sums never pick up floating-point error.
// "Paise" below means hundredths of whichever currency is chosen.
const formats = new Map<string, Intl.NumberFormat>()
function currencyFormat(currency: string, numbers: Prefs['numbers'], digits: 0 | 2) {
  const key = currency + numbers + digits
  let f = formats.get(key)
  if (!f) {
    f = new Intl.NumberFormat(numbers === 'indian' ? 'en-IN' : 'en-US',
      { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits })
    formats.set(key, f)
  }
  return f
}
export const money = (paise: number, numbers = prefs.numbers) =>
  currencyFormat(prefs.currency, numbers, paise % 100 === 0 ? 0 : 2).format(paise / 100)
export const symbol = (currency = prefs.currency) =>
  currencyFormat(currency, 'western', 0).formatToParts(0).find((p) => p.type === 'currency')!.value

/** "1,250.50" -> 125050. Returns null unless it is a positive amount with at most 2 decimals. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[,\s]|\p{Sc}/gu, '')
  const m = /^(\d{0,10})(?:\.(\d{0,2}))?$/.exec(clean)
  if (!m) return null
  const paise = Number(m[1] || 0) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return paise > 0 ? paise : null
}

export const amountText = (paise: number) => (paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2))

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date, not UTC: at 1am in India the UTC date is still yesterday. */
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const yesterday = () => {
  const d = new Date()
  return today(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1))
}
/** Local time of day, such as 14:05. */
export const timeNow = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
export const thisMonth = () => today().slice(0, 7)

export function addMonths(month: string, n: number) {
  const [y, m] = month.split('-').map(Number)
  return today(new Date(y, m - 1 + n, 1)).slice(0, 7)
}

const toDate = (iso: string) => {
  const [y, m, d = 1] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
/** True only for a real calendar day, so 2026-02-31 fails. */
export const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && today(toDate(v)) === v

export const isTime = (v: unknown) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

const word = (iso: string, options: Intl.DateTimeFormatOptions) => toDate(iso).toLocaleDateString(prefs.language === 'hi' ? 'hi-IN' : 'en-IN', options)
export const monthLabel = (month: string, style: 'long' | 'name' | 'short' = 'long') =>
  word(month, style === 'long' ? { month: 'long', year: 'numeric' } : { month: style === 'name' ? 'long' : 'short' })

/** A date in the chosen style. Only the styles with a month name can leave the year out and stay clear. */
export function formatDate(iso: string, year = true, style = prefs.date) {
  const [y, m, d] = iso.split('-')
  if (style === 'ymd') return iso
  if (style === 'dmy') return `${d}/${m}/${y}`
  if (style === 'mdy') return `${m}/${d}/${y}`
  const month = word(iso, { month: 'short' })
  return style === 'mdy-text' ? `${month} ${+d}${year ? `, ${y}` : ''}` : `${+d} ${month}${year ? ` ${y}` : ''}`
}
export const fullDate = (iso: string) => formatDate(iso)

/** "14:05" as 2:05 pm or 14:05. */
export function formatTime(time: string, clock = prefs.clock) {
  if (clock === '24') return time
  const h = +time.slice(0, 2)
  return `${h % 12 || 12}${time.slice(2)} ${h < 12 ? 'am' : 'pm'}`
}

export function dayLabel(date: string) {
  if (date === today()) return t('Today')
  if (date === yesterday()) return t('Yesterday')
  const sameYear = date.slice(0, 4) === today().slice(0, 4)
  return sameYear ? `${word(date, { weekday: 'short' })}, ${formatDate(date, false)}` : formatDate(date)
}

export const newestFirst = <T extends { date: string; id: number; time?: string }>(a: T, b: T) =>
  b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '') || b.id - a.id

export function totals(txs: Pick<Tx, 'type' | 'amount'>[]) {
  let income = 0, expense = 0
  for (const t of txs) t.type === 'income' ? (income += t.amount) : (expense += t.amount)
  return { income, expense }
}

/** A total at the end of each day of a month; the current month stops at today. */
function running<T extends { date: string }>(txs: T[], month: string, change: (x: T) => number, start = 0) {
  const [y, m] = month.split('-').map(Number)
  const days = Array<number>(month === thisMonth() ? new Date().getDate() : new Date(y, m, 0).getDate()).fill(0)
  for (const x of txs) if (x.date.startsWith(month)) days[+x.date.slice(8) - 1] += change(x)
  let sum = start
  return days.map((d) => (sum += d))
}
type Dated = Pick<Tx, 'type' | 'amount' | 'date'>
export const runningSpend = (txs: Dated[], month: string) => running(txs, month, (x) => (x.type === 'expense' ? x.amount : 0))
/** opening: the bank balance before the month began. */
export const runningBalance = (txs: Dated[], month: string, opening: number) =>
  running(txs, month, (x) => (x.type === 'income' ? x.amount : -x.amount), opening)

/** Round gridline values from below the smallest to above the largest, always with 0, in at most four steps. */
export function gridLines(values: number[]) {
  const low = Math.min(0, ...values), high = Math.max(0, ...values)
  let step = 100
  for (let i = 0; Math.ceil(high / step) + Math.ceil(-low / step) > 4; i++) step = [1, 2, 5][(i + 1) % 3] * 10 ** (2 + Math.floor((i + 1) / 3))
  const from = -Math.ceil(-low / step), to = Math.ceil(high / step)
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step)
}

/** balance > 0: they owe you. balance < 0: you owe them. */
export function ledger(entries: Pick<Entry, 'type' | 'amount'>[]) {
  let gave = 0, got = 0
  for (const e of entries) e.type === 'gave' ? (gave += e.amount) : (got += e.amount)
  return { gave, got, balance: gave - got }
}

/** Newest first, each entry carrying the balance as it stood right after it. */
export function withRunningBalance<T extends Entry>(entries: T[]): (T & { after: number })[] {
  let after = 0
  return [...entries]
    .sort(newestFirst)
    .reverse()
    .map((e) => ({ ...e, after: (after += e.type === 'gave' ? e.amount : -e.amount) }))
    .reverse()
}

const DAY = 86_400_000
const utc = (iso: string) => Date.parse(iso + 'T00:00Z')
/** Whole days from one date to another. Counted in UTC so clock changes cannot shift it. */
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY)

export type Every = 'week' | 'month' | 'year'
export const everyLabel: Record<Every, Text> = { week: 'Every week', month: 'Every month', year: 'Every year' }

/** The n-th repeat, counted from the start: 31 Jan gives 28 Feb, then 31 Mar rather than drifting to 28 Mar. */
export function occurrence(start: string, every: Every, n: number) {
  const [y, m, d] = start.split('-').map(Number)
  if (every === 'week') return today(new Date(y, m - 1, d + 7 * n))
  const months = m - 1 + n * (every === 'year' ? 12 : 1)
  const lastDay = new Date(y, months + 1, 0).getDate()
  return today(new Date(y, months, Math.min(d, lastDay)))
}

/** Repeat entries still to be added, up to and including a day, soonest first. */
export const upcoming = <T extends Pick<Recurring, 'start' | 'every' | 'done'>>(rules: T[], until: string) =>
  rules.flatMap((r) => {
    const list: (T & { date: string })[] = []
    for (let n = r.done, date; (date = occurrence(r.start, r.every, n)) <= until; n++) list.push({ ...r, date })
    return list
  }).sort((a, b) => a.date.localeCompare(b.date))

export const monthEnd = (now = today()) => {
  const [y, m] = now.split('-').map(Number)
  return today(new Date(y, m, 0))
}
/** What can be spent each day until the month ends, today included, in whole rupees. */
export const perDay = (left: number, now = today()) => Math.floor(left / (daysBetween(now, monthEnd(now)) + 1) / 100) * 100

/**
 * The earliest unpaid due date for a person, and how much is already late.
 * Repayments clear whatever was due first; money without a due date is cleared last.
 */
export function openDue(entries: Pick<Entry, 'id' | 'type' | 'amount' | 'date' | 'due'>[], now = today()) {
  const { gave, got, balance } = ledger(entries)
  let paid = Math.min(gave, got)
  let due = '', late = 0
  const owed = entries
    .filter((e) => e.type === (balance > 0 ? 'gave' : 'got'))
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.date.localeCompare(b.date) || a.id - b.id)
  for (const e of owed) {
    const left = e.amount - Math.min(paid, e.amount)
    paid -= e.amount - left
    if (!left || !e.due) continue
    due ||= e.due
    if (e.due < now) late += left
  }
  return due ? { due, late } : null
}

export function dueLabel(due: string, now = today()) {
  const n = daysBetween(now, due)
  if (n < 0) return n === -1 ? t('1 day late') : t('{n} days late', { n: -n })
  if (n === 0) return t('last date is today')
  if (n === 1) return t('last date is tomorrow')
  return n <= 30 ? t('{n} days left', { n }) : t('by {date}', { date: fullDate(due) })
}

/** Short enough for a calendar cell: 950, 1.2k, 3.5L, 2Cr, or 1.2M where lakhs are not used. */
export function shortMoney(paise: number) {
  const r = paise / 100
  const thousand = r >= 999.5 ? [1e3, 'k'] as const : [1, ''] as const
  const [size, unit] = prefs.numbers === 'indian'
    ? (r >= 9_995_000 ? [1e7, 'Cr'] : r >= 99_950 ? [1e5, 'L'] : thousand)
    : (r >= 999_500_000 ? [1e9, 'B'] : r >= 999_500 ? [1e6, 'M'] : thousand)
  const n = r / size
  return `${unit && n < 9.95 ? +n.toFixed(1) : Math.round(n)}${unit}`
}

export function whatsappLink(name: string, phone: string, balance: number, due?: string) {
  const local = dialling()
  const digits = phone.replace(/\D/g, '').replace(/^0+/, '')
  // A number written with + or 00 already has its country code, and so does one too long to be local.
  const to = /^\s*(\+|00)/.test(phone) || digits.length > local.digits ? digits : local.code + digits
  const text = [
    t('Hi {name}, a small reminder: {amount} is still pending from the money I gave you.', { name, amount: money(balance) }),
    due && t(due < today() ? 'The last date was {date}.' : 'Please return it by {date}.', { date: fullDate(due) }),
    t('Thanks!'),
  ].filter(Boolean).join(' ')
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`
}
