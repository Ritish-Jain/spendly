import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, runRecurring, type Recurring, type TxType } from '../db'
import { everyLabel, fullDate, money, occurrence, type Every } from '../lib'
import { CategoryPicker, useCategories } from '../TxSheet'
import { CategoryBadge, Icon } from '../icons'
import { Empty, Segmented, Sheet, useMoneyFields, useSubmit } from '../ui'
import { categoryName, t } from '../prefs'

const nextDate = (r: Recurring) => occurrence(r.start, r.every, r.done)

export function RecurringPage() {
  const [open, setOpen] = useState<Recurring | 'new'>()
  const categories = useCategories()
  const rules = useLiveQuery(() => db.recurring.toArray())
  if (!rules || !categories) return null
  return (
    <>
      <header className="page-head">
        <a className="icon-btn" href="#/transactions" aria-label={t('Back to Spends')}><Icon name="left" /></a>
        <h1>{t('Repeat entries')}</h1>
        <button className="btn small" onClick={() => setOpen('new')}>{t('Add')}</button>
      </header>
      {rules.length ? (
        <ul className="rows">
          {[...rules].sort((a, b) => nextDate(a).localeCompare(nextDate(b))).map((r) => (
            <li key={r.id}>
              <button className="row" onClick={() => setOpen(r)}>
                <CategoryBadge category={categories.get(r.categoryId)} />
                <span className="row-main"><b>{r.note || categoryName(categories.get(r.categoryId)?.name ?? '')}</b><small>{t(everyLabel[r.every])} · {t('next {date}', { date: fullDate(nextDate(r)) })}</small></span>
                <span className={r.type === 'income' ? 'num in' : 'num'}>{r.type === 'income' ? '+' : '−'}{money(r.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title={t('Rent, EMI, Netflix, salary')}>
          <p>{t('Add it one time. After the date comes, Spendly adds it by itself when you open the app.')}</p>
          <button className="btn primary" onClick={() => setOpen('new')}>{t('Add repeat entry')}</button>
        </Empty>
      )}
      {open && <RecurringSheet rule={open === 'new' ? undefined : open} onClose={() => setOpen(undefined)} />}
    </>
  )
}

function RecurringSheet({ rule, onClose }: { rule?: Recurring; onClose: () => void }) {
  const categories = useCategories()
  const [type, setType] = useState<TxType>(rule?.type ?? 'expense')
  const [categoryId, setCategoryId] = useState(rule?.categoryId)
  const [every, setEvery] = useState<Every>(rule?.every ?? 'month')
  const [catError, setCatError] = useState(false)
  const next = rule && nextDate(rule)
  const fields = useMoneyFields(rule && { ...rule, date: next }, { upcoming: true })

  const onSubmit = useSubmit(async () => {
    const v = fields.read()
    if (!categoryId) setCatError(true)
    if (!v || !categoryId) return false
    const row = { type, categoryId, amount: v.amount, note: v.note, every }
    // The count restarts only when the schedule itself changes, so 31st-of-month rules keep their day.
    const schedule = v.date !== next || every !== rule?.every ? { start: v.date, done: 0 } : {}
    if (rule) await db.recurring.update(rule.id, { ...row, ...schedule })
    else await db.recurring.add({ ...row, start: v.date, done: 0 })
    await runRecurring()
    onClose()
    return true
  })
  const remove = async () => {
    if (!confirm(t('Stop this repeat entry? Old entries will stay.'))) return
    await db.recurring.delete(rule!.id)
    onClose()
  }
  return (
    <Sheet title={t(rule ? 'Edit repeat entry' : 'Add repeat entry')} onClose={onClose}>
      <form onSubmit={onSubmit}>
        <Segmented label={t('Type')} value={type} options={[['expense', t('Expense')], ['income', t('Income')]]}
          onChange={(v) => { setType(v); setCategoryId(undefined) }} />
        {fields.amountField()}
        {fields.noteField(t('Like rent or Netflix'))}
        <CategoryPicker categories={categories} type={type} value={categoryId} error={catError} onChange={setCategoryId} />
        <div className="field-row">
          {fields.dateField}
          <label className="field grow"><span>{t('Repeat')}</span>
            <select value={every} onChange={(e) => setEvery(e.target.value as Every)}>
              {Object.entries(everyLabel).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
            </select></label>
        </div>
        <div className="actions">
          {rule && <button type="button" className="btn danger" onClick={remove}>{t('Stop')}</button>}
          <button className="btn primary">{t('Save')}</button>
        </div>
      </form>
    </Sheet>
  )
}
