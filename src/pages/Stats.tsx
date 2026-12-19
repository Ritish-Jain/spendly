import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { addMonths, money, monthLabel, thisMonth, totals } from '../lib'
import { CategoryBadge } from '../icons'
import { categoryName, t } from '../prefs'
import { useCategories } from '../TxSheet'
import { Empty, MonthPicker } from '../ui'

/** A small spend still counts for something, so it never reads as 0%. */
const share = (part: number) => (part < 0.005 ? t('under 1%') : `${Math.round(part * 100)}%`)

export function Stats() {
  const [month, setMonth] = useState(thisMonth)
  // The six-month window stays put while you tap months inside it.
  const [end, setEnd] = useState(thisMonth)
  const categories = useCategories()
  const months = Array.from({ length: 6 }, (_, i) => addMonths(end, i - 5))
  const txs = useLiveQuery(() => db.txs.where('date').between(months[0], end + '\uffff').toArray(), [end])
  if (!txs || !categories) return null

  const pick = (m: string) => {
    setMonth(m)
    if (m > end) setEnd(m)
    else if (m < months[0]) setEnd(addMonths(m, 5))
  }
  const byMonth = months.map((m) => ({ m, ...totals(txs.filter((x) => x.date.startsWith(m))) }))
  const current = byMonth.find((r) => r.m === month) ?? { income: 0, expense: 0 }
  const top = Math.max(1, ...byMonth.flatMap((r) => [r.income, r.expense]))

  // Subcategories add up into their main category, which also lists them.
  const spend = new Map<number, { amount: number; subs: Map<string, number> }>()
  for (const { type, date, amount, categoryId } of txs) {
    if (type !== 'expense' || !date.startsWith(month)) continue
    const c = categories.get(categoryId)
    const main = c?.parentId || categoryId
    const row = spend.get(main) ?? { amount: 0, subs: new Map() }
    row.amount += amount
    if (c?.parentId) row.subs.set(c.name, (row.subs.get(c.name) ?? 0) + amount)
    spend.set(main, row)
  }
  const ranked = [...spend].sort((a, b) => b[1].amount - a[1].amount)
  const saved = current.income - current.expense

  return (
    <>
      <header className="page-head"><h1>{t('Stats')}</h1></header>
      <MonthPicker month={month} onChange={pick} />
      <section className="card">
        <dl className="legend-values">
          <div><dt><i className="key expense" />{t('Spent')}</dt><dd>{money(current.expense)}</dd></div>
          <div><dt><i className="key income" />{t('Income')}</dt><dd>{money(current.income)}</dd></div>
          <div><dt>{t(saved < 0 ? 'Spent extra' : 'Saved')}</dt><dd>{money(Math.abs(saved))}</dd></div>
        </dl>
        <div className="columns" role="group" aria-label={t('Last six months. Choose a month to see its amounts.')}>
          {byMonth.map((r) => (
            <button key={r.m} aria-pressed={r.m === month} onClick={() => pick(r.m)}
              title={t('{date}: spent {spent}, income {income}', { date: monthLabel(r.m), spent: money(r.expense), income: money(r.income) })}>
              <span className="pair">
                <i className="expense" style={{ height: `${(r.expense / top) * 100}%` }} />
                <i className="income" style={{ height: `${(r.income / top) * 100}%` }} />
              </span>
              {monthLabel(r.m, 'short')}
              <span className="visually-hidden">{t('Spent')} {money(r.expense)}, {t('Income')} {money(r.income)}</span>
            </button>
          ))}
        </div>
        <details>
          <summary>{t('Show as table')}</summary>
          <table>
            <thead><tr><th>{t('Month')}</th><th>{t('Spent')}</th><th>{t('Income')}</th></tr></thead>
            <tbody>{byMonth.map((r) => <tr key={r.m}><td>{monthLabel(r.m)}</td><td>{money(r.expense)}</td><td>{money(r.income)}</td></tr>)}</tbody>
          </table>
        </details>
      </section>

      <div className="section-head"><h2>{t('Where your money went')}</h2></div>
      {ranked.length ? (
        <ul className="card bars">
          {ranked.map(([id, { amount, subs }]) => {
            const c = categories.get(id)
            return (
              <li key={id}>
                <CategoryBadge category={c} />
                <span>{categoryName(c?.name ?? '')}<small>{share(amount / current.expense)}</small></span>
                <b>{money(amount)}</b>
                <div><i style={{ width: `${(amount / ranked[0][1].amount) * 100}%` }} /></div>
                {subs.size > 0 && <small className="sub-lines">{[...subs].sort((a, b) => b[1] - a[1]).map(([name, sum]) => `${categoryName(name)}\u00a0${money(sum)}`).join(' · ')}</small>}
              </li>
            )
          })}
        </ul>
      ) : <Empty title={t('No spends in this month')} />}
    </>
  )
}
