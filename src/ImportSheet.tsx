import type { Parsed } from './csv'
import { runImport, type Added, type Plan } from './importer'
import { fullDate, money } from './lib'
import { Sheet, useSubmit } from './ui'

const few = (list: (string | number)[], n: number) => list.slice(0, n).join(', ') + (list.length > n ? ` and ${list.length - n} more` : '')
const sum = (rows: { type: string; amount: number }[], type: string) => rows.reduce((t, r) => (r.type === type ? t + r.amount : t), 0)

/** Shows what a file would add, so wrong dates or amounts are caught before anything is stored. */
export function ImportSheet({ parsed, plan, onDone, onClose }: { parsed: Parsed; plan: Plan; onDone: (a: Added) => void; onClose: () => void }) {
  const udhaar = parsed.kind === 'udhaar'
  const rows = udhaar ? plan.entries : plan.txs
  const dates = rows.map((r) => r.date).sort()
  const totals: [string, number][] = udhaar
    ? [['I gave', sum(rows, 'gave')], ['I received', sum(rows, 'got')]]
    : [['Spent', sum(rows, 'expense')], ['Income', sum(rows, 'income')]]
  const names = (udhaar ? plan.people : plan.categories).map((x) => x.name)
  const title = (r: Plan['txs'][number] | Plan['entries'][number]) =>
    'personId' in r ? plan.names.get(r.personId) : r.note
  const onSubmit = useSubmit(async () => {
    onDone(await runImport(plan))
    return true
  })
  return (
    <Sheet title={udhaar ? 'Import udhaar' : 'Import spends'} onClose={onClose}>
      <form className="sheet-stack" onSubmit={onSubmit}>
        {rows.length ? (
          <>
            <p className="preview-total"><b>{rows.length} new {rows.length === 1 ? 'entry' : 'entries'}</b><br />{fullDate(dates[0])}{dates[0] !== dates.at(-1) && ` to ${fullDate(dates.at(-1)!)}`}</p>
            <dl className="pair-values">{totals.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}</dl>
            <div className="day">
              <h3 className="day-head">First few, to check</h3>
              <ul className="rows">
                {rows.slice(0, 3).map((r, i) => (
                  <li key={i} className="row">
                    <span className="row-main"><b>{title(r) || 'No note'}</b><small>{fullDate(r.date)}</small></span>
                    <span className="num">{r.type === 'income' || r.type === 'got' ? '+' : '−'}{money(r.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : <p className="preview-total"><b>Nothing new to add</b></p>}
        {names.length > 0 && <p>New {udhaar ? 'people' : 'categories'}: {few(names, 8)}</p>}
        {plan.repeats > 0 && <p>{plan.repeats} already in the app, left out</p>}
        {[...parsed.skipped].map(([why, at]) => <p key={why}>{at.length} left out, {why} (row {few(at, 5)})</p>)}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>{rows.length ? 'Cancel' : 'Close'}</button>
          {rows.length > 0 && <button className="btn primary">Import</button>}
        </div>
      </form>
    </Sheet>
  )
}
