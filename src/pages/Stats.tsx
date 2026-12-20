import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { bankBalance, db, type Tx, type TxType } from '../db'
import { addMonths, money, monthLabel, shortMoney, thisMonth, totals } from '../lib'
import { CategoryBadge, Glyph, hue } from '../icons'
import { categoryName, t } from '../prefs'
import { SpendLine } from '../SpendLine'
import { useCategories } from '../TxSheet'
import { Empty, MonthPicker, Segmented } from '../ui'

/** A small spend still counts for something, so it never reads as 0%. */
const share = (part: number) => (part < 0.005 ? t('under 1%') : `${Math.round(part * 100)}%`)

export function Stats() {
  const [month, setMonth] = useState(thisMonth)
  // The six-month window stays put while you tap months inside it.
  const [end, setEnd] = useState(thisMonth)
  const [kind, setKind] = useState<TxType>('expense')
  const [chosen, setChosen] = useState<number>()
  const categories = useCategories()
  const months = Array.from({ length: 6 }, (_, i) => addMonths(end, i - 5))
  // One month more than is shown, to compare the oldest with the one before it.
  const data = useLiveQuery(async () => {
    const from = addMonths(months[0], -1)
    const [txs, before] = await Promise.all([db.txs.where('date').between(from, end + '\uffff').toArray(), bankBalance(from)])
    return { txs, before }
  }, [end])
  if (!data || !categories) return null
  const { txs, before: balanceBefore } = data

  const pick = (m: string) => {
    setMonth(m)
    if (m > end) setEnd(m)
    else if (m < months[0]) setEnd(addMonths(m, 5))
  }
  const byMonth = months.map((m) => ({ m, ...totals(txs.filter((x) => x.date.startsWith(m))) }))
  const current = byMonth.find((r) => r.m === month) ?? { income: 0, expense: 0 }
  const earlier = totals(txs.filter((x) => x.date < month))
  const top = Math.max(1, ...byMonth.flatMap((r) => [r.income, r.expense]))

  // Subcategories add up into their main category, which also lists them.
  const mainOf = (x: Tx) => categories.get(x.categoryId)?.parentId || x.categoryId
  const spend = new Map<number, { amount: number; subs: Map<string, number> }>()
  for (const x of txs) {
    if (x.type !== kind || !x.date.startsWith(month)) continue
    const { amount } = x, c = categories.get(x.categoryId), main = mainOf(x)
    const row = spend.get(main) ?? { amount: 0, subs: new Map() }
    row.amount += amount
    if (c?.parentId) row.subs.set(c.name, (row.subs.get(c.name) ?? 0) + amount)
    spend.set(main, row)
  }
  const ranked = [...spend].sort((a, b) => b[1].amount - a[1].amount)
  const saved = current.income - current.expense
  const total = current[kind]

  // The five largest, then everything else as one slice, so each is wide enough to see and press.
  const parts = ranked.map(([id, { amount }]) => ({ id, amount }))
  const slices = parts.length > 6 ? [...parts.slice(0, 5), { id: 0, amount: parts.slice(5).reduce((sum, p) => sum + p.amount, 0) }] : parts
  const focus = [...slices, ...parts].find((p) => p.id === chosen)
  const press = (id: number) => setChosen(id === chosen ? undefined : id)
  let before = 0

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

      <SpendLine key={month} txs={txs} month={month} opening={balanceBefore + earlier.income - earlier.expense} />

      <div className="section-head"><h2>{t(kind === 'expense' ? 'Where your money went' : 'Where your money came from')}</h2></div>
      <Segmented label={t('Show')} value={kind} onChange={(v) => { setKind(v); setChosen(undefined) }} options={[['expense', t('Expense')], ['income', t('Income')]]} />
      {ranked.length ? (
        <div className="card">
          <div className="donut">
            {/* Radius 15.915 makes the circle 100 long, so lengths are percentages. The list below says the same to screen readers. */}
            <svg viewBox="0 0 42 42" aria-hidden="true">
              {slices.map(({ id, amount }) => {
                const size = (amount / total) * 100
                const from = before
                before += size
                const turn = ((from + size / 2) / 100) * 2 * Math.PI
                return (
                  <g key={id} className={id ? undefined : 'rest'} style={hue(categories.get(id))} opacity={focus && focus.id !== id ? 0.35 : undefined} onClick={() => press(id)}>
                    <circle cx="21" cy="21" r="15.915" transform="rotate(-90 21 21)" strokeDashoffset={-from}
                      strokeDasharray={`${slices.length > 1 ? Math.max(0.2, size - 0.6) : 100} 100`} />
                    {id > 0 && size >= 7 && <g transform={`translate(${21 + 15.915 * Math.sin(turn) - 2} ${21 - 15.915 * Math.cos(turn) - 2}) scale(${4 / 24})`}><Glyph emoji={categories.get(id)?.emoji ?? '🏷️'} /></g>}
                  </g>
                )
              })}
            </svg>
            <p role="status">
              <span>{focus ? (focus.id ? categoryName(categories.get(focus.id)?.name ?? '') : t('All others')) : t(kind === 'expense' ? 'Spent' : 'Income')}</span>
              <b>{money(focus?.amount ?? total)}</b>
              {focus && <span>{share(focus.amount / total)}</span>}
            </p>
          </div>
          <p>{t('Press a category to see its last six months.')}</p>
          <ul className="bars">
            {ranked.map(([id, { amount, subs }]) => {
              const c = categories.get(id)
              return (
                <li key={id} style={hue(c)}>
                  <button aria-expanded={id === chosen} onClick={() => press(id)}>
                    <CategoryBadge category={c} />
                    <span>{categoryName(c?.name ?? '')}<small>{share(amount / total)}</small></span>
                    <b>{money(amount)}</b>
                    <span className="bar"><i style={{ width: `${(amount / ranked[0][1].amount) * 100}%` }} /></span>
                    {subs.size > 0 && <small className="sub-lines">{[...subs].sort((a, b) => b[1] - a[1]).map(([name, sum]) => `${categoryName(name)}\u00a0${money(sum)}`).join(' · ')}</small>}
                  </button>
                  {id === chosen && <Trend months={months} txs={txs.filter((x) => x.type === kind && mainOf(x) === id)} />}
                </li>
              )
            })}
          </ul>
        </div>
      ) : <Empty title={t(kind === 'expense' ? 'No spends in this month' : 'No entry in this month')} />}
    </>
  )
}

/** One category over the last six months. */
function Trend({ months, txs }: { months: string[]; txs: Tx[] }) {
  const sums = months.map((m) => txs.reduce((sum, x) => (x.date.startsWith(m) ? sum + x.amount : sum), 0))
  return (
    <ol className="trend">
      {months.map((m, i) => (
        <li key={m}><small>{shortMoney(sums[i])}</small><i style={{ height: `${(sums[i] / Math.max(...sums)) * 64}px` }} />{monthLabel(m, 'short')}</li>
      ))}
    </ol>
  )
}
