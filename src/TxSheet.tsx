import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Category, type Tx, type TxType } from './db'
import { dayLabel, everyLabel, money, occurrence, today, totals, type Every } from './lib'
import { CategoryBadge, Glyph } from './icons'
import { guessCategory } from './quick'
import { Segmented, Sheet, useMoneyFields, useSubmit } from './ui'

export const useCategories = () =>
  useLiveQuery(async () => new Map((await db.categories.toArray()).map((c) => [c.id, c])))

/** Past notes and their categories, newest first, so a repeated note lands in the same place. */
export const noteHistory = async () => (await db.txs.reverse().limit(500).toArray()).filter((t) => t.note)

/** "Food › Chai & snacks" for a subcategory, "Food" for a main one. */
export function categoryPath(categories: Map<number, Category>, id: number) {
  const c = categories.get(id)
  const parent = c?.parentId ? categories.get(c.parentId) : undefined
  return parent ? `${parent.name} › ${c!.name}` : (c?.name ?? '')
}

export function CategoryPicker({ categories, type, value, onChange, error }: {
  categories?: Map<number, Category>; type: TxType; value?: number; onChange: (id: number) => void; error: boolean
}) {
  const list = [...(categories?.values() ?? [])].filter((c) => c.type === type)
  const chosen = value ? categories?.get(value) : undefined
  const main = chosen?.parentId || chosen?.id
  const subs = list.filter((c) => main && c.parentId === main)
  const subsRef = useRef<HTMLDivElement>(null)
  const tapped = useRef(false)
  useEffect(() => {
    if (tapped.current) subsRef.current?.scrollIntoView({ block: 'nearest' })
    tapped.current = false
  }, [main])
  const chip = (c: Category, on: boolean, next = c.id) => (
    <button key={c.id} type="button" aria-pressed={on} onClick={() => { tapped.current = true; onChange(next) }}>
      {c.parentId ? <Glyph emoji={c.emoji} /> : <CategoryBadge category={c} />}<span>{c.name}</span>
    </button>
  )
  const tiles = list.filter((c) => !c.parentId).map((c) => chip(c, c.id === main))
  // Subcategories open right under the row of the chosen category (rows are 4 wide), where the eye already is.
  if (subs.length) tiles.splice(Math.ceil((list.filter((c) => !c.parentId).findIndex((c) => c.id === main) + 1) / 4) * 4, 0, (
    <div key="subs" ref={subsRef} className="chips subs" role="group" aria-label="Subcategory, optional">
      {/* Tapping the chosen one again goes back to the main category. */}
      {subs.map((c) => chip(c, c.id === value, c.id === value ? main : c.id))}
    </div>
  ))
  return (
    <fieldset className="chips tiles">
      <legend>Category</legend>
      {tiles}
      {error && !chosen && <em role="alert">Choose a category</em>}
    </fieldset>
  )
}

export function TxSheet({ tx, draft, onClose }: { tx?: Tx; draft?: Partial<Tx>; onClose: () => void }) {
  const initial = tx ?? draft
  const categories = useCategories()
  const history = useLiveQuery(noteHistory)
  const [chosenType, setType] = useState<TxType | undefined>(initial?.type)
  const [picked, setPicked] = useState(initial?.categoryId)
  const [catError, setCatError] = useState(false)
  const [every, setEvery] = useState<Every | ''>('')
  const fields = useMoneyFields(initial)
  const type = chosenType ?? 'expense'
  // Until a category is picked by hand, the note picks one.
  const guess = picked ? undefined : guessCategory(fields.note, [...(categories?.values() ?? [])].filter((c) => c.type === type), history ?? [])
  const categoryId = picked ?? guess?.id

  const save = async () => {
    const v = fields.read()
    if (!categoryId) setCatError(true)
    if (!v || !categoryId) return false
    const { due: _, ...money } = v
    const row = { ...money, type, categoryId }
    if (tx) await db.txs.update(tx.id, row)
    else await db.transaction('rw', db.txs, db.recurring, async () => {
      if (!every) return void (await db.txs.add(row))
      const { date, ...rule } = row
      // Catch up straight away when the first date is in the past.
      const id = (await db.recurring.add({ ...rule, every, start: date, done: 0 })) as number
      let done = 0
      for (let d; (d = occurrence(date, every, done)) <= today(); done++) await db.txs.add({ ...row, date: d, recurringId: id })
      await db.recurring.update(id, { done })
    })
    onClose()
    return true
  }
  const onSubmit = useSubmit(save)
  const remove = async () => {
    if (!confirm('Delete this transaction?')) return
    await db.txs.delete(tx!.id)
    onClose()
  }

  return (
    <Sheet title={tx ? 'Edit transaction' : 'Add transaction'} onClose={onClose}>
      <form onSubmit={onSubmit}>
        <Segmented label="Type" value={type} options={[['expense', 'Expense'], ['income', 'Income']]}
          onChange={(t) => { setType(t); setPicked(undefined) }} />
        {fields.amountField()}
        {fields.noteField('Optional, like chai or petrol')}
        <CategoryPicker categories={categories} type={type} value={categoryId} error={catError} onChange={setPicked} />
        <div className="field-row">
          {fields.dateField}
          {!tx && (
            <label className="field grow"><span>Repeat</span>
              <select value={every} onChange={(e) => setEvery(e.target.value as Every | '')}>
                <option value="">Does not repeat</option>
                {Object.entries(everyLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
          )}
        </div>
        <div className="actions">
          {tx && <button type="button" className="btn danger" onClick={remove}>Delete</button>}
          <button className="btn primary">Save</button>
        </div>
      </form>
    </Sheet>
  )
}

/** Transactions as one list, or grouped by day with each day's spending. Tapping a row opens it for editing. */
export function TxList({ txs, categories, byDay = false }: { txs: Tx[]; categories: Map<number, Category>; byDay?: boolean }) {
  const [editing, setEditing] = useState<Tx>()
  const list = (rows: Tx[]) => (
    <ul className="rows">
      {rows.map((t) => {
        const c = categories.get(t.categoryId)
        const detail = [(t.note || c?.parentId) && categoryPath(categories, t.categoryId), !byDay && dayLabel(t.date), t.recurringId && 'Repeats']
          .filter(Boolean).join(' · ')
        return (
          <li key={t.id}>
            <button className="row" onClick={() => setEditing(t)}>
              <CategoryBadge category={c} />
              <span className="row-main"><b>{t.note || c?.name}</b>{detail && <small>{detail}</small>}</span>
              <span className={t.type === 'income' ? 'num in' : 'num'}>{t.type === 'income' ? '+' : '−'}{money(t.amount)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
  return (
    <>
      {!byDay ? list(txs) : [...Map.groupBy(txs, (t) => t.date)].map(([date, rows]) => {
        const { expense } = totals(rows)
        return (
          <section key={date} className="day">
            <div className="day-head"><h3>{dayLabel(date)}</h3>{rows.length > 1 && expense > 0 && <span>{money(expense)}</span>}</div>
            {list(rows)}
          </section>
        )
      })}
      {editing && <TxSheet tx={editing} onClose={() => setEditing(undefined)} />}
    </>
  )
}
