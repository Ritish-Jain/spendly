import { useState, type PointerEvent } from 'react'
import type { Tx } from './db'
import { addMonths, formatDate, gridLines, money, monthLabel, runningBalance, runningSpend, shortMoney } from './lib'
import { t } from './prefs'

/** The bank balance and what was spent, day by day through a month. Dragging or the arrow keys choose a day. */
export function SpendLine({ txs, month, opening }: { txs: Tx[]; month: string; opening: number }) {
  const [picked, setPicked] = useState(31)
  const before = addMonths(month, -1)
  const spends = runningSpend(txs, month), balances = runningBalance(txs, month, opening), then = runningSpend(txs, before)
  const lines = gridLines([...spends, ...balances])
  if (lines.length < 2) return null

  const day = Math.min(picked, spends.length)
  const spent = spends[day - 1], balance = balances[day - 1], diff = spent - then[Math.min(day, then.length) - 1]
  const base = lines[0], top = lines.at(-1)!
  const y = (v: number) => ((top - v) / (top - base)) * 100
  const points = (days: number[]) => days.map((v, i) => `${i},${y(v)}`).join(' ')
  const left = `${((day - 1) / 30) * 100}%`
  const date = t('by {date}', { date: formatDate(`${month}-${String(day).padStart(2, '0')}`, false) })
  const scrub = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    setPicked(Math.min(31, Math.max(1, Math.round(((e.clientX - box.left) / box.width) * 30) + 1)))
  }
  return (
    <section className="card">
      <h2>{t('Balance and spending day by day')}</h2>
      <p>{date}{then.at(-1)! > 0 && diff !== 0 && ` · ${t(diff > 0 ? 'spent {amount} more than {month}' : 'spent {amount} less than {month}', { amount: money(Math.abs(diff)), month: monthLabel(before, 'name') })}`}</p>
      <dl className="legend-values">
        <div><dt><i className="key income" />{t('Bank balance')}</dt><dd>{money(balance)}</dd></div>
        <div><dt><i className="key expense" />{t('Spent')}</dt><dd>{money(spent)}</dd></div>
        <div><dt>{t('Average a day')}</dt><dd>{money(Math.round(spent / day / 100) * 100)}</dd></div>
      </dl>
      <div className="graph">
        <label className="plot" onPointerDown={scrub} onPointerMove={scrub}>
          <input type="range" className="visually-hidden" aria-label={t('Day')} min={1} max={spends.length} value={day}
            aria-valuetext={`${date}, ${t('Bank balance')} ${money(balance)}, ${t('Spent')} ${money(spent)}`} onChange={(e) => setPicked(+e.target.value)} />
          {lines.map((v) => <i key={v} className={v ? 'grid' : 'grid zero'} style={{ top: `${y(v)}%` }} />)}
          {lines.map((v) => <small key={v} aria-hidden="true" style={{ top: `${y(v)}%` }}>{v < 0 && '−'}{shortMoney(Math.abs(v))}</small>)}
          <svg viewBox="0 0 30 100" preserveAspectRatio="none" aria-hidden="true">
            <polygon points={`0,${y(0)} ${points(spends)} ${spends.length - 1},${y(0)}`} />
            <polyline className="balance" points={points(balances)} />
            <polyline points={points(spends)} />
          </svg>
          <i className="cross" style={{ left }} />
          <i className="mark income" style={{ left, top: `${y(balance)}%` }} /><i className="mark expense" style={{ left, top: `${y(spent)}%` }} />
        </label>
        <div className="axis" aria-hidden="true">{[1, 11, 21, 31].map((d) => <span key={d}>{d}</span>)}</div>
      </div>
    </section>
  )
}
