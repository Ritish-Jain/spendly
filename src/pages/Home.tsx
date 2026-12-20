import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { bankBalance, db, type Tx } from '../db'
import { saveBackup } from '../files'
import { addMonths, dayLabel, dueLabel, amountText, ledger, money, monthEnd, monthLabel, newestFirst, openDue, parseAmount, perDay, thisMonth, today, daysBetween, totals, upcoming } from '../lib'
import { guessCategory, parseQuick } from '../quick'
import { categoryName, prefs, t } from '../prefs'
import { categoryPath, noteHistory, TxList, TxSheet, useCategories } from '../TxSheet'
import { CategoryBadge, Icon } from '../icons'
import { Calculator } from '../Calculator'
import { SpendLine } from '../SpendLine'
import { Empty, Sheet, useSubmit } from '../ui'

const nearLimit = (spent: number, budget: number) => spent <= budget && spent >= budget * 0.8
function Meter({ spent, budget }: { spent: number; budget: number }) {
  return <div className={spent > budget ? 'meter over' : nearLimit(spent, budget) ? 'meter near' : 'meter'}><i style={{ width: `${Math.min(100, (spent / budget) * 100)}%` }} /></div>
}
/** " · 85% used" once a budget is nearly finished. */
const usedNote = (spent: number, budget: number) => (nearLimit(spent, budget) ? ` · ${t('{n}% used', { n: Math.floor((spent / budget) * 100) })}` : '')

export function Home() {
  const month = thisMonth()
  const categories = useCategories()
  const [calculating, setCalculating] = useState(false)
  const data = useLiveQuery(async () => {
    const [both, recent, entries, people, balance, rules, lastBackup] = await Promise.all([
      db.txs.where('date').between(addMonths(month, -1), month + '\uffff').toArray(),
      db.txs.orderBy('date').reverse().limit(50).toArray(),
      db.entries.toArray(),
      db.people.toArray(),
      bankBalance(),
      db.recurring.toArray(),
      db.settings.get('lastBackup'),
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
    const now = new Date()
    const soon = upcoming(rules, today(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7)))
    const bills = totals(upcoming(rules, monthEnd())).expense
    // A new app gets a few entries in before it asks.
    const backupAge = lastBackup ? daysBetween(today(new Date(lastBackup.value)), today()) : undefined
    const askBackup = backupAge === undefined ? recent.length + entries.length >= 10 : backupAge >= 14
    return { isNew: !recent.length && !people.length, soon, bills, backupAge, askBackup, both, txs, ...totals(txs), recent: recent.sort(newestFirst).slice(0, 6), toGet, toPay, dues, balance }
  }, [month])
  if (!data || !categories) return null
  const { isNew, both, txs, income, expense, recent, toGet, toPay, dues, balance, soon, bills, backupAge, askBackup } = data
  const daily = perDay(balance - bills)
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
        <button className="icon-btn" aria-label={t('Calculator')} onClick={() => setCalculating(true)}><Icon name="calc" /></button>
        <a className="icon-btn" href="#/settings" aria-label={t('Settings')}><Icon name="gear" /></a>
      </header>
      {calculating && <CalculatorSheet onClose={() => setCalculating(false)} />}

      {isNew && (
        <section className="card welcome">
          <h2>{t('See where your money goes')}</h2>
          <ul>
            {prefs.spends && <li><Icon name="list" />{t('Write your spends in a few seconds')}</li>}
            {prefs.udhaar && <li><Icon name="people" />{t('Remember who has to return your money, and when')}</li>}
            <li><Icon name="lock" />{t('No login. Your data stays on this device')}</li>
          </ul>
          <div className="quiet-actions"><a href="#/region">{t('Country and language')}</a><a href="#/settings">{t('Load backup')}</a></div>
        </section>
      )}

      {prefs.spends && <>
      <QuickAdd />

      <section className="hero">
        <p>{t('Bank balance')}</p>
        <strong className="big">{money(balance)}</strong>
        {daily > 0 && <p><b>{t(bills ? 'You can spend {amount} a day, after {bills} of repeat entries' : 'You can spend {amount} a day', { amount: money(daily), bills: money(bills) })}</b></p>}
        <p className="hero-foot">{t('Spent in {month}', { month: monthLabel(month, 'name') })} <b>{money(expense)}</b></p>
        <p className="hero-foot">{t('Income this month')} <b>{money(income)}</b></p>
      </section>
      </>}

      {prefs.udhaar && <a className="split" href="#/udhaar">
        <span><small>{t('You will get')}</small><b className="in">{money(toGet)}</b></span>
        <span><small>{t('You will give')}</small><b className="out">{money(toPay)}</b></span>
        <Icon name="right" />
      </a>}

      {askBackup && (
        <section className="card backup">
          <p><b>{backupAge === undefined ? t('You have not saved a backup yet') : t('Last backup: {n} days ago', { n: backupAge })}</b> {t('Your data is only on this device.')}</p>
          <button className="btn small" onClick={saveBackup}>{t('Save backup')}</button>
        </section>
      )}

      {prefs.udhaar && dues.length > 0 && <>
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

      {prefs.spends && <>
      {soon.length > 0 && <>
        <div className="section-head"><h2>{t('Next 7 days')}</h2></div>
        <ul className="rows">
          {soon.map((r) => (
            <li key={`${r.id} ${r.date}`}>
              <a className="row" href="#/recurring">
                <CategoryBadge category={categories.get(r.categoryId)} />
                <span className="row-main"><b>{r.note || categoryName(categories.get(r.categoryId)?.name ?? '')}</b><small>{dayLabel(r.date)}</small></span>
                <span className={r.type === 'income' ? 'num in' : 'num'}>{r.type === 'income' ? '+' : '−'}{money(r.amount)}</span>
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
                {t(c.spent > c.budget ? '{amount} more than {budget}' : '{amount} left of {budget}', { amount: money(Math.abs(c.budget - c.spent)), budget: money(c.budget) })}{usedNote(c.spent, c.budget)}
              </small>
              <Meter spent={c.spent} budget={c.budget} />
            </li>
          ))}
        </ul>
      </>}

      <SpendLine txs={both} month={month} opening={balance - income + expense} />

      <div className="section-head"><h2>{t('Recent')}</h2>{recent.length > 0 && <a href="#/transactions">{t('See all')}</a>}</div>
      {recent.length ? <TxList txs={recent} categories={categories} />
        : <Empty title={t('No spends yet')}><p>{t('Write “chai 20” above, or press + to add your first spend.')}</p></Empty>}
      </>}
    </>
  )
}

/** For a quick sum on its own. The answer can be kept as a spend. */
function CalculatorSheet({ onClose }: { onClose: () => void }) {
  const [answer, setAnswer] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  if (adding) return <TxSheet draft={{ amount: answer! }} onClose={onClose} />
  // The amount box takes only amounts above zero, up to ten digits.
  const fits = answer !== null && answer > 0 && parseAmount(amountText(answer)) !== null
  return (
    <Sheet title={t('Calculator')} onClose={onClose}>
      <div className="sheet-stack">
        <output className="big" aria-label={t('Answer')}>{answer === null ? '–' : money(answer)}</output>
        <Calculator onAnswer={setAnswer} />
        {prefs.spends && <div className="actions"><button className="btn primary" disabled={!fits} onClick={() => setAdding(true)}>{t('Add as spend')}</button></div>}
      </div>
    </Sheet>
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
