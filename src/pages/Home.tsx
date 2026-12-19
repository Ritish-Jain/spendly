import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Tx } from '../db'
import { dueLabel, ledger, money, monthLabel, newestFirst, openDue, thisMonth, today, daysBetween, totals } from '../lib'
import { guessCategory, parseQuick } from '../quick'
import { categoryPath, noteHistory, TxList, TxSheet, useCategories } from '../TxSheet'
import { CategoryBadge, Icon } from '../icons'
import { Empty, useSubmit } from '../ui'

export function Home() {
  const month = thisMonth()
  const categories = useCategories()
  const data = useLiveQuery(async () => {
    const [txs, recent, entries, people, budget] = await Promise.all([
      db.txs.where('date').startsWith(month).toArray(),
      db.txs.orderBy('date').reverse().limit(50).toArray(),
      db.entries.toArray(),
      db.people.toArray(),
      db.settings.get('budget'),
    ])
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
    return { txs, ...totals(txs), recent: recent.sort(newestFirst).slice(0, 6), toGet, toPay, dues, budget: budget?.value ?? 0 }
  }, [month])
  if (!data || !categories) return null
  const { txs, income, expense, recent, toGet, toPay, dues, budget } = data
  const left = budget - expense
  const spent = (id: number) => txs.reduce((sum, t) => {
    const c = categories.get(t.categoryId)
    return c?.id === id || c?.parentId === id ? sum + t.amount : sum
  }, 0)
  const budgets = [...categories.values()].filter((c) => c.budget).map((c) => ({ ...c, budget: c.budget!, spent: spent(c.id) }))
    .sort((a, b) => b.spent / b.budget - a.spent / a.budget)

  return (
    <>
      <header className="page-head">
        <h1>Spendly</h1>
        <a className="icon-btn" href="#/settings" aria-label="Settings"><Icon name="gear" /></a>
      </header>

      <QuickAdd />

      <section className="hero">
        <p>Spent in {monthLabel(month).split(' ')[0]}</p>
        <strong className="big">{money(expense)}</strong>
        {budget > 0 ? (
          <>
            <div className={left < 0 ? 'meter over' : 'meter'}><i style={{ width: `${Math.min(100, (expense / budget) * 100)}%` }} /></div>
            <p>{left >= 0 ? `${money(left)} left of ${money(budget)} budget` : `${money(-left)} over your ${money(budget)} budget`}</p>
          </>
        ) : <p><a href="#/settings">Set a monthly budget</a></p>}
        <p className="hero-foot">Income this month <b>{money(income)}</b></p>
      </section>

      <a className="split" href="#/udhaar">
        <span><small>You will get</small><b className="in">{money(toGet)}</b></span>
        <span><small>You owe</small><b className="out">{money(toPay)}</b></span>
        <Icon name="right" />
      </a>

      {dues.length > 0 && <>
        <div className="section-head"><h2>Udhaar due</h2></div>
        <ul className="rows dues">
          {dues.map((d) => (
            <li key={d.id}>
              <a className="row" href={`#/udhaar/${d.id}`}>
                <span className="row-main"><b>{d.name}</b><small className={d.late ? 'out' : undefined}>{dueLabel(d.due)}</small></span>
                <span className="row-end"><span className="num">{money(d.late || Math.abs(d.balance))}</span><small>{d.balance > 0 ? 'to get' : 'to pay'}</small></span>
              </a>
            </li>
          ))}
        </ul>
      </>}

      {budgets.length > 0 && <>
        <div className="section-head"><h2>Category budgets</h2><a href="#/categories">Edit</a></div>
        <ul className="card budgets">
          {budgets.map((c) => (
            <li key={c.id}>
              <CategoryBadge category={c} />
              <b>{c.name}</b>
              <small className={c.spent > c.budget ? 'out' : undefined}>
                {c.spent > c.budget ? `${money(c.spent - c.budget)} over` : `${money(c.budget - c.spent)} left`} of {money(c.budget)}
              </small>
              <div className={c.spent > c.budget ? 'meter over' : 'meter'}><i style={{ width: `${Math.min(100, (c.spent / c.budget) * 100)}%` }} /></div>
            </li>
          ))}
        </ul>
      </>}

      <div className="section-head"><h2>Recent</h2>{recent.length > 0 && <a href="#/transactions">See all</a>}</div>
      {recent.length ? <TxList txs={recent} categories={categories} />
        : <Empty title="No spends yet"><p>Type “chai 20” above, or tap + to add your first expense.</p></Empty>}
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
    const { amount, note, date } = parseQuick(text)
    const c = guessCategory(note, [...categories.values()], await noteHistory())
    const known = { note, date, ...(amount && { amount }), ...(c && { categoryId: c.id, type: c.type }) }
    setText('')
    setAdded(undefined)
    if (!amount || !c) return setDraft(known)
    const row = { amount, note, date, categoryId: c.id, type: c.type }
    const id = (await db.txs.add(row)) as number
    setAdded({ ...row, id })
  })
  return (
    <div className="quick">
      <form className="inline-form" onSubmit={onSubmit}>
        <input aria-label="Quick add, for example chai 20" placeholder="Quick add: chai 20" autoComplete="off" enterKeyHint="done"
          value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn primary">Add</button>
      </form>
      <div className="quick-done" role="status">
        {added && categories && <>
          <span>Added {money(added.amount)} in {categoryPath(categories, added.categoryId)}</span>
          <button type="button" onClick={() => setEditing(true)}>Change</button>
        </>}
      </div>
      {draft && <TxSheet draft={draft} onClose={() => setDraft(undefined)} />}
      {editing && added && <TxSheet tx={added} onClose={() => { setEditing(false); setAdded(undefined) }} />}
    </div>
  )
}
