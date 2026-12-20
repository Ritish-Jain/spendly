import Dexie, { type EntityTable, type Transaction } from 'dexie'
import { isDate, isTime, ledger, occurrence, today, totals, type Every } from './lib'
import { prefs, setPrefs, t as text } from './prefs'

export type TxType = 'expense' | 'income'
/** parentId 0 is a main category; otherwise it is a subcategory. Budgets are monthly and sit on main categories. */
export interface Category { id: number; name: string; emoji: string; type: TxType; parentId: number; budget?: number }
/** time: local time of day such as 14:05, when known. */
export interface Tx { id: number; type: TxType; amount: number; categoryId: number; date: string; time?: string; note: string; recurringId?: number }
export interface Person { id: number; name: string; phone: string }
/** gave: money left you. got: money came to you (returned, or borrowed). due: when it should be paid back, or ''. */
export interface Entry { id: number; personId: number; type: 'gave' | 'got'; amount: number; date: string; note: string; due?: string }
export interface Setting { key: string; value: number }
/** `done` entries have been added so far, so the next one falls on occurrence(start, every, done). */
export interface Recurring { id: number; type: TxType; amount: number; categoryId: number; note: string; every: Every; start: string; done: number }

export const db = new Dexie('spendly') as Dexie & {
  categories: EntityTable<Category, 'id'>
  txs: EntityTable<Tx, 'id'>
  people: EntityTable<Person, 'id'>
  entries: EntityTable<Entry, 'id'>
  settings: EntityTable<Setting, 'key'>
  recurring: EntityTable<Recurring, 'id'>
}

type Named = [emoji: string, name: string]
const starter: [TxType, ...Named, Named[]][] = [
  ['expense', '🍽️', 'Food', [['☕', 'Chai & snacks'], ['🍛', 'Restaurant'], ['🛵', 'Online order']]],
  ['expense', '🛒', 'Groceries', [['🥦', 'Vegetables & fruit'], ['🥛', 'Milk'], ['🧺', 'Kirana']]],
  ['expense', '🛺', 'Travel', [['⛽', 'Petrol'], ['🚕', 'Auto & cab'], ['🚆', 'Bus & train']]],
  ['expense', '🛍️', 'Shopping', [['👕', 'Clothes'], ['📱', 'Electronics']]],
  ['expense', '🧾', 'Bills', [['💡', 'Electricity'], ['📶', 'Mobile & internet'], ['🔥', 'Gas'], ['🏦', 'EMI']]],
  ['expense', '🏠', 'Rent', []],
  ['expense', '💊', 'Health', [['💉', 'Medicine'], ['🩺', 'Doctor']]],
  ['expense', '🎬', 'Fun', [['🍿', 'Movies'], ['📺', 'Subscriptions'], ['🧳', 'Trips']]],
  ['expense', '📚', 'Education', [['🎓', 'Fees'], ['📖', 'Books']]],
  ['expense', '📦', 'Other', []],
  ['income', '💼', 'Salary', []], ['income', '🏪', 'Business', []], ['income', '🎁', 'Gift', []], ['income', '💰', 'Other', []],
]

db.version(1).stores({
  categories: '++id, type',
  txs: '++id, date, categoryId',
  people: '++id',
  entries: '++id, personId',
  settings: 'key',
})
// Version 2: subcategories, category budgets, due dates and recurring entries.
db.version(2)
  .stores({ categories: '++id, type, parentId', recurring: '++id, categoryId' })
  .upgrade(async (t: Transaction) => {
    const table = t.table('categories')
    await table.toCollection().modify({ parentId: 0 })
    const existing: Category[] = await table.toArray()
    for (const [type, , name, subs] of starter) {
      const parent = existing.find((c) => c.type === type && c.name === name)
      // Skip any the person already made as a category of their own, such as "Petrol".
      const fresh = subs.filter(([, sub]) => !existing.some((c) => c.name.toLowerCase() === sub.toLowerCase()))
      if (parent) await table.bulkAdd(fresh.map(([emoji, sub]) => ({ type, emoji, name: sub, parentId: parent.id })))
    }
  })

db.on('populate', (t) => {
  const parents = starter.map(([type, emoji, name], i) => ({ id: i + 1, type, emoji, name, parentId: 0 }))
  const subs = starter.flatMap(([type, , , list], i) => list.map(([emoji, name]) => ({ type, emoji, name, parentId: i + 1 })))
  t.table('categories').bulkAdd([...parents, ...subs])
})

export const deletePerson = (id: number) =>
  db.transaction('rw', db.people, db.entries, async () => {
    await db.entries.where({ personId: id }).delete()
    await db.people.delete(id)
  })

/** Deletes a category and its subcategories. Returns how many records still use them; above 0, nothing is deleted. */
export const deleteCategory = (id: number) =>
  db.transaction('rw', db.categories, db.txs, db.recurring, async () => {
    const ids = [id, ...(await db.categories.where({ parentId: id }).primaryKeys())]
    const used = (await db.txs.where('categoryId').anyOf(ids).count()) + (await db.recurring.where('categoryId').anyOf(ids).count())
    if (!used) await db.categories.bulkDelete(ids)
    return used
  })

/** Adds every recurring entry that has fallen due. One transaction, so two open tabs cannot add the same one twice. */
export const runRecurring = () =>
  db.transaction('rw', db.recurring, db.txs, async () => {
    const now = today()
    for (const r of await db.recurring.toArray()) {
      const { type, amount, categoryId, note } = r
      const due: Omit<Tx, 'id'>[] = []
      let done = r.done
      for (let date; (date = occurrence(r.start, r.every, done)) <= now; done++)
        due.push({ type, amount, categoryId, note, date, recurringId: r.id })
      if (!due.length) continue
      await db.txs.bulkAdd(due)
      await db.recurring.update(r.id, { done })
    }
  })

/** How much every spend, income and udhaar entry dated on or after a day changed the money in the bank. */
async function movedSince(day: string) {
  const [txs, entries] = await Promise.all([db.txs.where('date').aboveOrEqual(day).toArray(), db.entries.filter((e) => e.date >= day).toArray()])
  const { income, expense } = totals(txs)
  return income - expense - ledger(entries).balance
}
/** The bank balance now, or undefined until the person has written it once. */
export async function bankBalance() {
  const [start, since] = await Promise.all([db.settings.get('balance'), db.settings.get('balanceDate')])
  return start && since && start.value + (await movedSince(today(new Date(since.value))))
}
/** Older entries are already part of what the bank shows, so only those from today on will change it. */
export const setBankBalance = (value: number) =>
  db.transaction('rw', db.settings, db.txs, db.entries, async () => {
    // Today's entries so far are in the amount too, so they are taken out before they get counted.
    await db.settings.bulkPut([{ key: 'balance', value: value - (await movedSince(today())) }, { key: 'balanceDate', value: Date.now() }])
  })

const tables = ['categories', 'txs', 'people', 'entries', 'settings', 'recurring'] as const
/** prefs: currency and formats, so amounts come back in the currency they were saved in. Older files have none. */
type Backup = { app: 'spendly'; version: 2; prefs?: unknown } & Record<(typeof tables)[number], unknown[]>

/** Also notes when it was made, inside the file too, so a restored app knows how old its backup is. */
export async function exportBackup(): Promise<string> {
  return db.transaction('rw', db.tables, async () => {
    await db.settings.put({ key: 'lastBackup', value: Date.now() })
    const out: Record<string, unknown> = { app: 'spendly', version: 2, prefs }
    for (const t of tables) out[t] = await db.table(t).toArray()
    return JSON.stringify(out)
  })
}

/** Checks every row first, so a damaged file can never replace good data. */
export function parseBackup(json: string): Backup {
  const bad = () => new Error(text('This is not a Spendly backup file.'))
  let b: any
  try { b = JSON.parse(json) } catch { throw bad() }
  // Version 1 files predate subcategories and recurring entries.
  if (b?.app === 'spendly' && b.version === 1 && Array.isArray(b.categories))
    b = { ...b, version: 2, recurring: [], categories: b.categories.map((c: any) => ({ ...c, parentId: 0 })) }
  if (b?.app !== 'spendly' || b.version !== 2 || !tables.every((t) => Array.isArray(b[t]))) throw bad()
  const id = (v: unknown) => Number.isInteger(v)
  const str = (v: unknown) => typeof v === 'string'
  const amount = (v: unknown) => Number.isSafeInteger(v) && (v as number) > 0
  const name = (v: unknown) => str(v) && (v as string).trim() !== ''
  const unique = (rows: any[]) => new Set(rows.map((r) => r?.id)).size === rows.length
  const txType = (v: unknown) => v === 'expense' || v === 'income'
  const cats = new Map<unknown, any>(b.categories.map((c: any) => [c?.id, c]))
  const people = new Set(b.people.map((p: any) => p?.id))
  const parentOk = (c: any) => c.parentId === 0 || (cats.get(c.parentId)?.parentId === 0 && cats.get(c.parentId).type === c.type)
  const ok =
    [b.categories, b.txs, b.people, b.entries, b.recurring].every(unique) &&
    b.categories.every((c: any) => c && id(c.id) && name(c.name) && str(c.emoji) && txType(c.type) && parentOk(c) && (c.budget === undefined || amount(c.budget))) &&
    b.people.every((p: any) => p && id(p.id) && name(p.name) && str(p.phone)) &&
    b.txs.every((t: any) => t && id(t.id) && txType(t.type) && amount(t.amount) && isDate(t.date) && str(t.note) && cats.has(t.categoryId) && (t.time === undefined || isTime(t.time))) &&
    b.entries.every((e: any) => e && id(e.id) && (e.type === 'gave' || e.type === 'got') && amount(e.amount) && isDate(e.date) && str(e.note) && people.has(e.personId) && (!e.due || isDate(e.due))) &&
    b.recurring.every((r: any) => r && id(r.id) && txType(r.type) && amount(r.amount) && str(r.note) && cats.has(r.categoryId) && ['week', 'month', 'year'].includes(r.every) && isDate(r.start) && id(r.done) && r.done >= 0) &&
    b.settings.every((s: any) => s && str(s.key) && typeof s.value === 'number')
  if (!ok) throw bad()
  return b
}

export const restoreBackup = async (b: Backup) => {
  await db.transaction('rw', db.tables, async () => {
    for (const t of tables) {
      await db.table(t).clear()
      await db.table(t).bulkAdd(b[t])
    }
  })
  if (b.prefs) setPrefs(b.prefs)
  await runRecurring()
}
