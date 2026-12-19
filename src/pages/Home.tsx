import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Tx } from '../db'
import { addMonths, dueLabel, ledger, money, monthLabel, newestFirst, openDue, thisMonth, today, daysBetween, totals } from '../lib'
import { guessCategory, parseQuick } from '../quick'
import { categoryName, t } from '../prefs'
import { categoryPath, noteHistory, TxList, TxSheet, useCategories } from '../TxSheet'
import { CategoryBadge, Icon } from '../icons'
import { SpendLine } from '../SpendLine'
import { Empty, useSubmit } from '../ui'

export function Home() {
  const month = thisMonth()
  const categories = useCategories()
  const data = useLiveQuery(async () => {
    const [both, recent, entries, people, budget] = await Promise.all([
      db.txs.where('date').between(addMonths(month, -1), month + '\uffff').toArray(),
      db.txs.orderBy('date').reverse().limit(50).toArray(),
      db.entries.toArray(),
      db.people.toArray(),
      db.settings.get('budget'),
    ])
    const txs = both.filter((x) => x.date.startsWith(month))
    const byPerson = Map.groupBy(entries, (e) => e.personId)
    let toGet = 0, toPay = 0
    const dues = []
    for (const p of people) {
      const list = byPerson.get(p.id) ?? []
      const { balance } = ledger(list)
      balance > 0 ? (toGet += balance) : (toPay -= balance)
      const due = openDue(list)
      if (due && daysBetween(today(), due.due) <= 7) dues.push({ ...p, ...due, balance })
    }
    dues.sort((a, b) => a.due.localeCompare(b.due))
    return { both, txs, ...totals(txs), recent: recent.sort(newestFirst).slice(0, 6), toGet, toPay, dues, budget: budget?.value ?? 0 }
  }, [month])
  if (!data || !categories) return null
  const { both, txs, income, expense, recent, toGet, toPay, dues, budget } = data
  const left = budget - expense
  const spent = (id: number) => txs.reduce((sum, x) => {
    const c = categories.get(x.categoryId)
    return c?.id === id || c?.parentId === id ? sum + x.amount : sum
  }, 0)
  const budgets = [...categories.values()].filter((c) => c.budget).map((c) => ({ ...c, budget: c.budget!, spent: spent(c.id) }))
    .sort((a, b) => b.spent / b.budget - a.spent / a.budget)

  return (
    <>
      <header className="page-head">
        <h1>Spendly</h1>
        <a className="icon-btn" href="#/settings" aria-label={t('Settings')}><Icon name="gear" /></a>
      </header>

      <QuickAdd />

      <section className="hero">
        <p>{t('Spent in {month}', { month: monthLabel(month, 'name') })}</p>
        <strong className="big">{money(expense)}</strong>
        {budget > 0 ? (
          <>
            <div className={left < 0 ? 'meter over' : 'meter'}><i style={{ width: `${Math.min(100, (expense / budget) * 100)}%` }} /></div>
            <p>{t(left >= 0 ? '{amount} left of {budget} budget' : '{amount} more than your {budget} budget', { amount: money(Math.abs(left)), budget: money(budget) })}</p>
          </>
        ) : <p><a href="#/settings">{t('Set a monthly budget')}</a></p>}
        <p className="hero-foot">{t('Income this month')} <b>{money(income)}</b></p>
      </section>

      <a className="split" href="#/udhaar">
        <span><small>{t('You will get')}</small><b className="in">{money(toGet)}</b></span>
        <span><small>{t('You will give')}</small><b className="out">{money(toPay)}</b></span>
        <Icon name="right" />
      </a>

      {dues.length > 0 && <>
        <div className="section-head"><h2>{t('Udhaar dates')}</h2></div>
        <ul className="rows dues">
          {dues.map((d) => (
            <li key={d.id}>
              <a className="row" href={`#/udhaar/${d.id}`}>
                <span className="row-main"><b>{d.name}</b><small className={d.late ? 'out' : undefined}>{dueLabel(d.due)}</small></span>
                <span className="row-end"><span className="num">{money(d.late || Math.abs(d.balance))}</span><small>{t(d.balance > 0 ? 'to get' : 'to pay')}</small></span>
              </a>
            </li>
          ))}
        </ul>
      </>}

      {budgets.length > 0 && <>
        <div className="section-head"><h2>{t('Category budgets')}</h2><a href="#/categories">{t('Edit')}</a></div>
        <ul className="card budgets">
          {budgets.map((c) => (
            <li key={c.id}>
              <CategoryBadge category={c} />
              <b>{categoryName(c.name)}</b>
              <small className={c.spent > c.budget ? 'out' : undefined}>
                {t(c.spent > c.budget ? '{amount} more than {budget}' : '{amount} left of {budget}', { amount: money(Math.abs(c.budget - c.spent)), budget: money(c.budget) })}
              </small>
              <div className={c.spent > c.budget ? 'meter over' : 'meter'}><i style={{ width: `${Math.min(100, (c.spent / c.budget) * 100)}%` }} /></div>
            </li>
          ))}
        </ul>
      </>}

      <SpendLine txs={both} month={month} />

      <div className="section-head"><h2>{t('Recent')}</h2>{recent.length > 0 && <a href="#/transactions">{t('See all')}</a>}</div>
      {recent.length ? <TxList txs={recent} categories={categories} />
        : <Empty title={t('No spends yet')}><p>{t('Write “chai 20” above, or press + to add your first spend.')}</p></Empty>}
    </>
  )
}

/** "chai 20" saves at once when both the amount and the category are clear; otherwise the form opens, filled in. */
function QuickAdd() {
  const categories = useCategories()
  const [text, setText] = useState('')
  const [draft, setDraft] = useState<Partial<Tx>>()
  const [added, setAdded] = useState<Tx>()
  const [editing, setEditing] = useState(false)

  const onSubmit = useSubmit(async () => {
    if (!text.trim() || !categories) return
    const { amount, note, date, time } = parseQuick(text)
    const c = guessCategory(note, [...categories.values()], await noteHistory())
    const known = { note, date, ...(time && { time }), ...(amount && { amount }), ...(c && { categoryId: c.id, type: c.type }) }
    setText('')
    setAdded(undefined)
    if (!amount || !c) return setDraft(known)
    const row = { amount, note, date, ...(time && { time }), categoryId: c.id, type: c.type }
    const id = (await db.txs.add(row)) as number
    setAdded({ ...row, id })
  })
  return (
    <div className="quick">
      <form className="inline-form" onSubmit={onSubmit}>
        <input aria-label={t('Quick add, for example chai 20')} placeholder={t('Quick add: chai 20')} autoComplete="off" enterKeyHint="done"
          value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn primary">{t('Add')}</button>
      </form>
      <div className="quick-done" role="status">
        {added && categories && <>
          <span>{t('Added {amount} in {category}', { amount: money(added.amount), category: categoryPath(categories, added.categoryId) })}</span>
          <button type="button" onClick={() => setEditing(true)}>{t('Change')}</button>
        </>}
      </div>
      {draft && <TxSheet draft={draft} onClose={() => setDraft(undefined)} />}
      {editing && added && <TxSheet tx={added} onClose={() => { setEditing(false); setAdded(undefined) }} />}
    </div>
  )
}
