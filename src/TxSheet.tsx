import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Category, type Tx, type TxType } from './db'
import { dayLabel, everyLabel, formatTime, money, occurrence, today, totals, type Every } from './lib'
import { categoryName, t } from './prefs'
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
  return parent ? `${categoryName(parent.name)} › ${categoryName(c!.name)}` : categoryName(c?.name ?? '')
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
      {c.parentId ? <Glyph emoji={c.emoji} /> : <CategoryBadge category={c} />}<span>{categoryName(c.name)}</span>
    </button>
  )
  const tiles = list.filter((c) => !c.parentId).map((c) => chip(c, c.id === main))
  // Subcategories open right under the row of the chosen category (rows are 4 wide), where the eye already is.
  if (subs.length) tiles.splice(Math.ceil((list.filter((c) => !c.parentId).findIndex((c) => c.id === main) + 1) / 4) * 4, 0, (
    <div key="subs" ref={subsRef} className="chips subs" role="group" aria-label={t('Subcategory, optional')}>
      {/* Tapping the chosen one again goes back to the main category. */}
      {subs.map((c) => chip(c, c.id === value, c.id === value ? main : c.id))}
    </div>
  ))
  return (
    <fieldset className="chips tiles">
      <legend>{t('Category')}</legend>
      {tiles}
      {error && !chosen && <em role="alert">{t('Choose a category')}</em>}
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
  const fields = useMoneyFields(tx ? { ...tx, time: tx.time ?? '' } : draft)
  const type = chosenType ?? 'expense'
  // Until a category is picked by hand, the note picks one.
  const guess = picked ? undefined : guessCategory(fields.note, [...(categories?.values() ?? [])].filter((c) => c.type === type), history ?? [])
  const categoryId = picked ?? guess?.id

  const save = async () => {
    const v = fields.read()
    if (!categoryId) setCatError(true)
    if (!v || !categoryId) return false
    const { due: _, ...money } = v
    // An entry saved without a time has no time at all, rather than an empty one.
    const row = { ...money, time: fields.time || undefined, type, categoryId }
    if (tx) await db.txs.update(tx.id, row)
    else await db.transaction('rw', db.txs, db.recurring, async () => {
      if (!every) return void (await db.txs.add(row))
      const { date, time: _, ...rule } = row
      // Catch up straight away when the first date is in the past.
      const id = (await db.recurring.add({ ...rule, every, start: date, done: 0 })) as number
      let done = 0
      for (let d; (d = occurrence(date, every, done)) <= today(); done++) await db.txs.add({ ...rule, date: d, recurringId: id })
      await db.recurring.update(id, { done })
    })
    onClose()
    return true
  }
  const onSubmit = useSubmit(save)
  const remove = async () => {
    if (!confirm(t('Delete this transaction?'))) return
    await db.txs.delete(tx!.id)
    onClose()
  }

  return (
    <Sheet title={t(tx ? 'Edit transaction' : 'Add transaction')} onClose={onClose}>
      <form onSubmit={onSubmit}>
        <Segmented label={t('Type')} value={type} options={[['expense', t('Expense')], ['income', t('Income')]]}
          onChange={(v) => { setType(v); setPicked(undefined) }} />
        {fields.amountField()}
        {fields.noteField(t('Optional, like chai or petrol'))}
        <CategoryPicker categories={categories} type={type} value={categoryId} error={catError} onChange={setPicked} />
        <div className="field-row">{fields.dateField}{fields.timeField}</div>
        {!tx && (
          <label className="field"><span>{t('Repeat')}</span>
            <select value={every} onChange={(e) => setEvery(e.target.value as Every | '')}>
              <option value="">{t('Does not repeat')}</option>
              {Object.entries(everyLabel).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
            </select></label>
        )}
        <div className="actions">
          {tx && <button type="button" className="btn danger" onClick={remove}>{t('Delete')}</button>}
          <button className="btn primary">{t('Save')}</button>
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
      {rows.map((x) => {
        const c = categories.get(x.categoryId)
        const detail = [(x.note || c?.parentId) && categoryPath(categories, x.categoryId), byDay ? x.time && formatTime(x.time) : dayLabel(x.date), x.recurringId && t('Repeats')]
          .filter(Boolean).join(' · ')
        return (
          <li key={x.id}>
            <button className="row" onClick={() => setEditing(x)}>
              <CategoryBadge category={c} />
              <span className="row-main"><b>{x.note || categoryName(c?.name ?? '')}</b>{detail && <small>{detail}</small>}</span>
              <span className={x.type === 'income' ? 'num in' : 'num'}>{x.type === 'income' ? '+' : '−'}{money(x.amount)}</span>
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
