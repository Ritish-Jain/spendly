import type { Parsed } from './csv'
import { runImport, type Added, type Plan } from './importer'
import { fullDate, money } from './lib'
import { categoryName, t } from './prefs'
import { Sheet, useSubmit } from './ui'

const few = (list: (string | number)[], n: number) => {
  const shown = list.slice(0, n).join(', ')
  return list.length > n ? t('{list} and {n} more', { list: shown, n: list.length - n }) : shown
}
const sum = (rows: { type: string; amount: number }[], type: string) => rows.reduce((all, r) => (r.type === type ? all + r.amount : all), 0)

/** Shows what a file would add, so wrong dates or amounts are caught before anything is stored. */
export function ImportSheet({ parsed, plan, onDone, onClose }: { parsed: Parsed; plan: Plan; onDone: (a: Added) => void; onClose: () => void }) {
  const udhaar = parsed.kind === 'udhaar'
  const rows = udhaar ? plan.entries : plan.txs
  const dates = rows.map((r) => r.date).sort()
  const totals: [string, number][] = udhaar
    ? [[t('I gave'), sum(rows, 'gave')], [t('I received'), sum(rows, 'got')]]
    : [[t('Spent'), sum(rows, 'expense')], [t('Income'), sum(rows, 'income')]]
  const names = (udhaar ? plan.people : plan.categories).map((x) => x.name)
  const title = (r: Plan['txs'][number] | Plan['entries'][number]) =>
    'personId' in r ? plan.names.get(r.personId) : r.note
  const onSubmit = useSubmit(async () => {
    onDone(await runImport(plan))
    return true
  })
  return (
    <Sheet title={t(udhaar ? 'Add udhaar from file' : 'Add spends from file')} onClose={onClose}>
      <form className="sheet-stack" onSubmit={onSubmit}>
        {rows.length ? (
          <>
            <p className="preview-total"><b>{rows.length === 1 ? t('1 new entry') : t('{n} new entries', { n: rows.length })}</b><br />{dates[0] === dates.at(-1) ? fullDate(dates[0]) : t('{from} to {to}', { from: fullDate(dates[0]), to: fullDate(dates.at(-1)!) })}</p>
            <dl className="pair-values">{totals.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}</dl>
            <div className="day">
              <h3 className="day-head">{t('Please check these first few')}</h3>
              <ul className="rows">
                {rows.slice(0, 3).map((r, i) => (
                  <li key={i} className="row">
                    <span className="row-main"><b>{title(r) || t('No note')}</b><small>{fullDate(r.date)}</small></span>
                    <span className="num">{r.type === 'income' || r.type === 'got' ? '+' : '−'}{money(r.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : <p className="preview-total"><b>{t('Nothing new to add')}</b></p>}
        {plan.matched.size > 0 && <p>{t('Same as in Spendly: {list}', { list: [...plan.matched].map(([from, to]) => `${from} → ${categoryName(to)}`).join(', ') })}</p>}
        {names.length > 0 && <p>{t(udhaar ? 'New people: {list}' : 'New categories: {list}', { list: few(names, 8) })}</p>}
        {plan.repeats > 0 && <p>{t('{n} already in the app, not added again', { n: plan.repeats })}</p>}
        {[...parsed.skipped].map(([why, at]) => <p key={why}>{t('{n} not added: {why} (row {list})', { n: at.length, why: t(why), list: few(at, 5) })}</p>)}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>{t(rows.length ? 'Cancel' : 'Close')}</button>
          {rows.length > 0 && <button className="btn primary">{t('Add')}</button>}
        </div>
      </form>
    </Sheet>
  )
}
