import type { Entry, Tx } from './db'

// All money is stored as whole paise so sums never pick up floating-point error.
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const inrPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 })

export const money = (paise: number) => (paise % 100 === 0 ? inr : inrPaise).format(paise / 100)

/** "1,250.50" -> 125050. Returns null unless it is a positive amount with at most 2 decimals. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[,\s₹]/g, '')
  const m = /^(\d{0,10})(?:\.(\d{0,2}))?$/.exec(clean)
  if (!m) return null
  const paise = Number(m[1] || 0) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return paise > 0 ? paise : null
}

export const amountText = (paise: number) => (paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2))

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date, not UTC: at 1am in India the UTC date is still yesterday. */
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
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

export const monthLabel = (month: string, style: 'long' | 'short' = 'long') =>
  toDate(month).toLocaleDateString('en-IN', style === 'long' ? { month: 'long', year: 'numeric' } : { month: 'short' })

export function dayLabel(date: string) {
  if (date === today()) return 'Today'
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (date === today(y)) return 'Yesterday'
  const sameYear = date.slice(0, 4) === today().slice(0, 4)
  return toDate(date).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', ...(sameYear ? { weekday: 'short' } : { year: 'numeric' }),
  })
}

export const newestFirst = <T extends { date: string; id: number }>(a: T, b: T) =>
  b.date.localeCompare(a.date) || b.id - a.id

export function totals(txs: Pick<Tx, 'type' | 'amount'>[]) {
  let income = 0, expense = 0
  for (const t of txs) t.type === 'income' ? (income += t.amount) : (expense += t.amount)
  return { income, expense }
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
export const everyLabel: Record<Every, string> = { week: 'Every week', month: 'Every month', year: 'Every year' }

/** The n-th repeat, counted from the start: 31 Jan gives 28 Feb, then 31 Mar rather than drifting to 28 Mar. */
export function occurrence(start: string, every: Every, n: number) {
  const [y, m, d] = start.split('-').map(Number)
  if (every === 'week') return today(new Date(y, m - 1, d + 7 * n))
  const months = m - 1 + n * (every === 'year' ? 12 : 1)
  const lastDay = new Date(y, months + 1, 0).getDate()
  return today(new Date(y, months, Math.min(d, lastDay)))
}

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
  if (n < 0) return `${-n} day${n === -1 ? '' : 's'} late`
  if (n === 0) return 'due today'
  if (n === 1) return 'due tomorrow'
  return n <= 30 ? `due in ${n} days` : `due ${fullDate(due)}`
}
export const fullDate = (iso: string) => toDate(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

/** Short enough for a calendar cell: 950, 1.2k, 3.5L, 2Cr. */
export function shortMoney(paise: number) {
  const r = paise / 100
  const [size, unit] = r >= 9_995_000 ? [1e7, 'Cr'] : r >= 99_950 ? [1e5, 'L'] : r >= 999.5 ? [1e3, 'k'] : [1, '']
  const n = r / size
  return `${unit && n < 9.95 ? +n.toFixed(1) : Math.round(n)}${unit}`
}

export function whatsappLink(name: string, phone: string, balance: number, due?: string) {
  const digits = phone.replace(/\D/g, '').replace(/^0+/, '')
  const to = digits.length === 10 ? '91' + digits : digits
  const when = due ? ` It ${due < today() ? 'was' : 'is'} due on ${fullDate(due)}.` : ''
  const text = `Hi ${name}, a small reminder: ${money(balance)} is still pending from the money I gave you.${when} Thanks!`
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`
}
