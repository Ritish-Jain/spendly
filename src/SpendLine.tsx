import { useState, type PointerEvent } from 'react'
import type { Tx } from './db'
import { addMonths, formatDate, money, monthLabel, runningSpend, shortMoney } from './lib'
import { t } from './prefs'

/** Spending as it adds up through a month, against the month before. Dragging or the arrow keys choose a day. */
export function SpendLine({ txs, month }: { txs: Tx[]; month: string }) {
  const [picked, setPicked] = useState(31)
  const before = addMonths(month, -1)
  const now = runningSpend(txs, month), then = runningSpend(txs, before)
  const peak = Math.max(now.at(-1)!, then.at(-1)!)
  if (!peak) return null

  const day = Math.min(picked, now.length), thenDay = Math.min(day, then.length)
  const spent = now[day - 1], diff = spent - then[thenDay - 1]
  const by = (m: string, d: number) => t('by {date}', { date: formatDate(`${m}-${String(d).padStart(2, '0')}`, false) })
  const unit = 10 ** Math.floor(Math.log10(peak))
  const top = [1, 2, 3, 4, 5, 6, 8, 10].find((n) => n * unit >= peak)! * unit
  // Every month is drawn on the same 31 days, so the two lines can be compared.
  const points = (days: number[]) => days.map((v, i) => `${i},${100 - (v / top) * 100}`).join(' ')
  const x = `${((day - 1) / 30) * 100}%`
  const scrub = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    setPicked(Math.min(31, Math.max(1, Math.round(((e.clientX - box.left) / box.width) * 30) + 1)))
  }
  return (
    <section className="card">
      <h2>{t('Spending day by day')}</h2>
      {then.at(-1)! > 0 && diff !== 0 && <p>{t(diff > 0 ? '{amount} more than {month}' : '{amount} less than {month}', { amount: money(Math.abs(diff)), month: monthLabel(before, 'name') })}</p>}
      <dl className="legend-values">
        <div><dt><i className="key expense" />{by(month, day)}</dt><dd>{money(spent)}</dd></div>
        <div><dt><i className="key before" />{by(before, thenDay)}</dt><dd>{money(then[thenDay - 1])}</dd></div>
        <div><dt>{t('Average a day')}</dt><dd>{money(Math.round(spent / day / 100) * 100)}</dd></div>
      </dl>
      <div>
        <label className="plot" onPointerDown={scrub} onPointerMove={scrub}>
          <input type="range" className="visually-hidden" aria-label={t('Day')} min={1} max={now.length} value={day}
            aria-valuetext={`${by(month, day)} ${money(spent)}`} onChange={(e) => setPicked(+e.target.value)} />
          <small aria-hidden="true">{shortMoney(top)}</small><small aria-hidden="true">{shortMoney(top / 2)}</small>
          <svg viewBox="0 0 30 100" preserveAspectRatio="none" aria-hidden="true">
            <polygon points={`0,100 ${points(now)} ${now.length - 1},100`} />
            <polyline className="before" points={points(then)} />
            <polyline points={points(now)} />
          </svg>
          <i className="cross" style={{ left: x }} /><i className="mark" style={{ left: x, top: `${100 - (spent / top) * 100}%` }} />
        </label>
        <div className="axis" aria-hidden="true">{[1, 11, 21, 31].map((d) => <span key={d}>{d}</span>)}</div>
      </div>
    </section>
  )
}
