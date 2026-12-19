import { db, type Category, type Entry, type Person, type Tx, type TxType } from './db'
import type { Parsed } from './csv'
import { guessCategory, starterName, starterSub, words } from './quick'

/**
 * What an import would add, worked out before anything is stored.
 * New categories and people carry ids below 0 until then.
 */
export interface Plan {
  txs: Omit<Tx, 'id'>[]
  entries: Omit<Entry, 'id'>[]
  categories: Category[]
  people: Person[]
  /** Everyone's name, for showing the entries. */
  names: Map<number, string>
  /** Names from the file and the category each was put in. */
  matched: Map<string, string>
  /** Rows that match something already in the app. */
  repeats: number
}
export type Added = Record<'txs' | 'entries' | 'categories' | 'people', number[]>

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** Says whether a row is already stored. Two equal rows in a file need two equal records to both count as repeats. */
function repeatCheck(existing: string[]) {
  const left = new Map<string, number>()
  for (const k of existing) left.set(k, (left.get(k) ?? 0) + 1)
  return (key: string) => {
    const n = left.get(key) ?? 0
    if (n) left.set(key, n - 1)
    return n > 0
  }
}

export async function planImport(parsed: Parsed): Promise<Plan> {
  const plan: Plan = { txs: [], entries: [], categories: [], people: [], names: new Map(), matched: new Map(), repeats: 0 }

  if (parsed.kind === 'udhaar') {
    const people = await db.people.toArray()
    const key = (e: Omit<Entry, 'id'>) => [e.personId, e.date, e.type, e.amount, e.note.toLowerCase()].join('|')
    const isRepeat = repeatCheck((await db.entries.toArray()).map(key))
    for (const { person, ...row } of parsed.rows) {
      const name = person.slice(0, 60).trim()
      let p = people.find((p) => same(p.name, name))
      const entry = { ...row, personId: p?.id ?? 0 }
      if (p && isRepeat(key(entry))) { plan.repeats++; continue }
      if (!p) {
        p = { id: -1 - plan.people.length, name, phone: '' }
        people.push(p)
        plan.people.push(p)
      }
      plan.names.set(p.id, p.name)
      plan.entries.push({ ...entry, personId: p.id })
    }
    return plan
  }

  const categories = await db.categories.toArray()
  const stored = await db.txs.toArray()
  const key = (t: Pick<Tx, 'date' | 'type' | 'amount' | 'note'>) => [t.date, t.type, t.amount, t.note.toLowerCase()].join('|')
  const isRepeat = repeatCheck(stored.map(key))
  const noteKey = (type: TxType, note: string) => `${type}|${words(note).join(' ')}`
  // Later records overwrite earlier ones, so the last choice for a note wins.
  const learned = new Map(stored.filter((t) => t.note).map((t) => [noteKey(t.type, t.note), t.categoryId]))

  const findOrAdd = (type: TxType, raw: string, parentId = 0) => {
    const name = raw.slice(0, 24).trim()
    let c = categories.find((c) => c.type === type && c.parentId === parentId && same(c.name, name))
    if (!c) {
      c = { id: -1 - plan.categories.length, name, emoji: '🏷️', type, parentId }
      categories.push(c)
      plan.categories.push(c)
    }
    return c.id
  }
  const categoryFor = (type: TxType, main: string, sub: string, note: string) => {
    if (!main) [main, sub] = [sub, '']
    if (main) {
      const isMain = categories.some((c) => c.type === type && !c.parentId && same(c.name, main))
      const child = !isMain && !sub && categories.find((c) => c.type === type && c.parentId && same(c.name, main))
      if (child) return child.id
      const find = (name: string, parentId = 0) => categories.find((c) => c.type === type && c.parentId === parentId && same(c.name, name))
      const own = find(main)
      const parent = own ?? find(starterName(main))
      if (parent && !own) plan.matched.set(main, parent.name)
      const id = parent?.id ?? findOrAdd(type, main)
      if (!sub) return id
      const hint = !find(sub, id) && parent && starterSub(parent.name, sub)
      const group = hint && find(hint.main)
      const known = group && find(hint.sub, group.id)
      if (!known) return findOrAdd(type, sub, id)
      plan.matched.set(sub, known.name)
      return known.id
    }
    return learned.get(noteKey(type, note)) ?? guessCategory(note, categories.filter((c) => c.type === type), [])?.id ?? findOrAdd(type, 'Other')
  }
  for (const { category, subcategory, time, ...row } of parsed.rows) {
    if (isRepeat(key(row))) plan.repeats++
    else plan.txs.push({ ...row, ...(time && { time }), categoryId: categoryFor(row.type, category, subcategory, row.note) })
  }
  return plan
}

const importTables = [db.categories, db.txs, db.people, db.entries, db.recurring]

/** Stores a plan, all of it or none of it, and returns what was added so it can be undone. */
export const runImport = (plan: Plan): Promise<Added> =>
  db.transaction('rw', importTables, async () => {
    const categoryIds = new Map<number, number>(), personIds = new Map<number, number>()
    // A main category always comes before its subcategories.
    for (const { id, ...c } of plan.categories)
      categoryIds.set(id, (await db.categories.add({ ...c, parentId: categoryIds.get(c.parentId) ?? c.parentId })) as number)
    for (const { id, ...p } of plan.people) personIds.set(id, (await db.people.add(p)) as number)
    const txs = plan.txs.map((t) => ({ ...t, categoryId: categoryIds.get(t.categoryId) ?? t.categoryId }))
    const entries = plan.entries.map((e) => ({ ...e, personId: personIds.get(e.personId) ?? e.personId }))
    return {
      categories: [...categoryIds.values()],
      people: [...personIds.values()],
      txs: (await db.txs.bulkAdd(txs, { allKeys: true })) as number[],
      entries: (await db.entries.bulkAdd(entries, { allKeys: true })) as number[],
    }
  })

/** Takes an import back out. A new category or person that something else now uses stays. */
export const undoImport = (added: Added) =>
  db.transaction('rw', importTables, async () => {
    await db.txs.bulkDelete(added.txs)
    await db.entries.bulkDelete(added.entries)
    for (const id of added.people) if (!(await db.entries.where({ personId: id }).count())) await db.people.delete(id)
    // Subcategories first, so a main category that is left empty can go too.
    for (const id of added.categories.toReversed()) {
      const used = (await db.txs.where({ categoryId: id }).count()) + (await db.recurring.where({ categoryId: id }).count()) + (await db.categories.where({ parentId: id }).count())
      if (!used) await db.categories.delete(id)
    }
  })
