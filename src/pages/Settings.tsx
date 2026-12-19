import { useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, exportBackup, parseBackup, restoreBackup } from '../db'
import { download } from '../files'
import { amountText, newestFirst, parseAmount, today } from '../lib'
import { readCsvFile, parseCsv, type Parsed } from '../csv'
import { planImport, undoImport, type Added, type Plan } from '../importer'
import { ImportSheet } from '../ImportSheet'
import { Icon } from '../icons'
import { Segmented, useSubmit } from '../ui'

// A leading = + - @ would be run as a formula by Excel and Sheets.
const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`

async function exportCsv() {
  const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c]))
  const names = (id: number) => {
    const c = cats.get(id)
    const parent = c?.parentId ? cats.get(c.parentId) : undefined
    return [parent?.name ?? c?.name ?? '', parent ? c!.name : '']
  }
  const rows = (await db.txs.toArray()).sort(newestFirst)
    .map((t) => [t.date, t.type, ...names(t.categoryId).map(cell), (t.amount / 100).toFixed(2), cell(t.note)].join(','))
  download(new File(['\ufeff' + ['Date,Type,Category,Subcategory,Amount,Note', ...rows].join('\n')], `spendly-${today()}.csv`, { type: 'text/csv' }))
}

export function Settings() {
  const budget = useLiveQuery(async () => (await db.settings.get('budget'))?.value ?? 0)
  const [theme, setTheme] = useState(localStorage.getItem('theme') ?? 'auto')
  const [message, setMessage] = useState('')

  const changeTheme = (t: string) => {
    setTheme(t)
    if (t === 'auto') { localStorage.removeItem('theme'); delete document.documentElement.dataset.theme }
    else { localStorage.setItem('theme', t); document.documentElement.dataset.theme = t }
  }
  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    try {
      const backup = parseBackup(await file.text())
      if (confirm('Replace everything in the app with this backup?')) {
        await restoreBackup(backup)
        setMessage('Backup restored.')
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not restore this file.')
    }
    input.value = ''
  }

  return (
    <>
      <header className="page-head">
        <a className="icon-btn" href="#/" aria-label="Back to Home"><Icon name="left" /></a>
        <h1>Settings</h1>
      </header>
      {budget !== undefined && <BudgetForm initial={budget} />}
      <section className="card">
        <h2>Appearance</h2>
        <Segmented label="Theme" value={theme} onChange={changeTheme} options={[['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]} />
      </section>
      <ul className="rows">
        <li><a className="row" href="#/categories"><span className="badge"><Icon name="shapes" /></span><span className="row-main"><b>Categories and budgets</b><small>Subcategories, icons, monthly limits</small></span><Icon name="right" /></a></li>
        <li><a className="row" href="#/recurring"><span className="badge"><Icon name="repeat" /></span><span className="row-main"><b>Recurring</b><small>Rent, EMI, subscriptions, salary</small></span><Icon name="right" /></a></li>
      </ul>
      <ImportCard />
      <section className="card">
        <h2>Backup</h2>
        <p>Your data lives only on this device. Save a backup file now and then, and before changing phones.</p>
        <div className="actions">
          <button className="btn primary" onClick={async () => download(new File([await exportBackup()], `spendly-backup-${today()}.json`, { type: 'application/json' }))}>Save backup</button>
          <label className="btn">Restore<input type="file" accept=".json,application/json" className="visually-hidden" onChange={restore} /></label>
        </div>
        <div className="quiet-actions"><button onClick={exportCsv}>Export spends to Excel (CSV)</button></div>
        <p role="status">{message}</p>
      </section>
    </>
  )
}

function ImportCard() {
  const [open, setOpen] = useState<{ parsed: Parsed; plan: Plan }>()
  const [added, setAdded] = useState<Added>()
  const [message, setMessage] = useState('')
  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    setMessage('')
    setAdded(undefined)
    try {
      const parsed = parseCsv(await readCsvFile(file))
      setOpen({ parsed, plan: await planImport(parsed) })
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not read this file.')
    }
    input.value = ''
  }
  const undo = async () => {
    const undoing = added!
    setAdded(undefined)
    await undoImport(undoing)
    setMessage('Import undone.')
  }
  return (
    <section className="card">
      <h2>Import</h2>
      <p>Add spends or udhaar from a CSV file: from Cashew, a bank statement, or your own Excel sheet. It needs a Date and an Amount column. For udhaar, also Person and Type (gave or got).</p>
      <div className="actions">
        <label className="btn">Choose CSV file<input type="file" className="visually-hidden" onChange={choose}
          accept=".csv,.txt,text/csv,text/plain,text/comma-separated-values,application/csv,application/vnd.ms-excel" /></label>
      </div>
      <p role="status">{message}</p>
      {added && <div className="quiet-actions"><button onClick={undo}>Undo import</button></div>}
      {open && <ImportSheet {...open} onClose={() => setOpen(undefined)} onDone={(a) => {
        const n = a.txs.length + a.entries.length
        setOpen(undefined)
        setAdded(a)
        setMessage(`${n} ${n === 1 ? 'entry' : 'entries'} added.`)
      }} />}
    </section>
  )
}

function BudgetForm({ initial }: { initial: number }) {
  const [text, setText] = useState(initial ? amountText(initial) : '')
  const [message, setMessage] = useState('')
  const save = async () => {
    if (!text.trim()) {
      await db.settings.delete('budget')
      return setMessage('Budget removed')
    }
    const value = parseAmount(text)
    if (!value) return setMessage('Enter an amount like 20000')
    await db.settings.put({ key: 'budget', value })
    setMessage('Budget saved')
  }
  const onSubmit = useSubmit(save)
  return (
    <form className="card" onSubmit={onSubmit}>
      <h2>Monthly budget</h2>
      <div className="inline-form">
        <input inputMode="decimal" aria-label="Monthly budget in rupees" placeholder="₹ 20,000" value={text}
          onChange={(e) => { setText(e.target.value); setMessage('') }} />
        <button className="btn primary">Save</button>
      </div>
      <p role="status">{message}</p>
    </form>
  )
}
