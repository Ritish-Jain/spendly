import type { Tx } from './db'
import { fullDate, money, shortMoney, today, totals } from './lib'
import { prefs, t } from './prefs'

export function Calendar({ month, txs, day, onPick }: { month: string; txs: Tx[]; day: string; onPick: (date: string) => void }) {
  const [y, m] = month.split('-').map(Number)
  const blanks = new Date(y, m - 1, 1).getDay()
  const byDay = Map.groupBy(txs, (t) => t.date)
  const days = Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, '0')}`
    return { date, ...totals(byDay.get(date) ?? []) }
  })
  const top = Math.max(1, ...days.map((d) => d.expense))
  return (
    <div className="card calendar">
      <div className="week" aria-hidden="true">{(prefs.language === 'hi' ? ['र', 'सो', 'मं', 'बु', 'गु', 'शु', 'श'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S']).map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="days" role="group" aria-label={t('Days of the month')}>
        {days.map(({ date, income, expense }, i) => (
          <button key={date} disabled={date > today()} aria-pressed={date === day}
            aria-current={date === today() ? 'date' : undefined}
            style={{ gridColumnStart: i ? undefined : blanks + 1, ['--heat' as string]: expense ? `${Math.round(8 + (expense / top) * 27)}%` : '0%' }}
            onClick={() => onPick(date)}>
            <span aria-hidden="true">{i + 1}</span>
            <small aria-hidden="true">{expense ? shortMoney(expense) : ''}</small>
            {income > 0 && <i className="dot" aria-hidden="true" />}
            <span className="visually-hidden">{t('{date}: spent {spent}, income {income}', { date: fullDate(date), spent: money(expense), income: money(income) })}</span>
          </button>
        ))}
      </div>
      <p><i className="dot" aria-hidden="true" /> {t('You got income that day. More colour means more spent.')}</p>
    </div>
  )
}
