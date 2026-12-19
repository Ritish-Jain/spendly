import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Category, type Tx, type TxType } from './db'
import { dayLabel, everyLabel, money, occurrence, today, type Every } from './lib'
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
  const chip = (c: Category, on: boolean, next = c.id) => (
    <button key={c.id} type="button" aria-pressed={on} onClick={() => onChange(next)}>
      <span aria-hidden="true">{c.emoji}</span> {c.name}
    </button>
  )
  return (
    <>
      <fieldset className="chips">
        <legend>Category</legend>
        {list.filter((c) => !c.parentId).map((c) => chip(c, c.id === main))}
        {error && !chosen && <em role="alert">Choose a category</em>}
      </fieldset>
      {subs.length > 0 && (
        <fieldset className="chips subs">
          <legend>Subcategory (optional)</legend>
          {/* Tapping the chosen one again goes back to the main category. */}
          {subs.map((c) => chip(c, c.id === value, c.id === value ? main : c.id))}
        </fieldset>
      )}
    </>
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

/** Transactions grouped by day. Tapping a row opens it for editing. */
export function TxList({ txs, categories }: { txs: Tx[]; categories: Map<number, Category> }) {
  const [editing, setEditing] = useState<Tx>()
  const days = Map.groupBy(txs, (t) => t.date)
  return (
    <>
      {[...days].map(([date, rows]) => (
        <section key={date} className="day">
          <h3>{dayLabel(date)}</h3>
          <ul className="rows">
            {rows.map((t) => {
              const c = categories.get(t.categoryId)
              const path = categoryPath(categories, t.categoryId)
              const detail = [(t.note || c?.parentId) && path, t.recurringId && 'Repeats'].filter(Boolean).join(' · ')
              return (
                <li key={t.id}>
                  <button className="row" onClick={() => setEditing(t)}>
                    <span className="badge" aria-hidden="true">{c?.emoji}</span>
                    <span className="row-main"><b>{t.note || c?.name}</b>{detail && <small>{detail}</small>}</span>
                    <span className={t.type === 'income' ? 'num in' : 'num'}>{t.type === 'income' ? '+' : '−'}{money(t.amount)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {editing && <TxSheet tx={editing} onClose={() => setEditing(undefined)} />}
    </>
  )
}
