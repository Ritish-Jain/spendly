import { useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { bankBalance, db, parseBackup, restoreBackup, setBankBalance } from '../db'
import { download, saveBackup } from '../files'
import { amountText, money, newestFirst, parseAmount, today, fullDate } from '../lib'
import { readCsvFile, parseCsv, type Parsed } from '../csv'
import { planImport, undoImport, type Added, type Plan } from '../importer'
import { ImportSheet } from '../ImportSheet'
import { Icon } from '../icons'
import { Segmented, useSubmit } from '../ui'
import { prefs, setPrefs, t } from '../prefs'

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
    .map((x) => [x.date, x.type, ...names(x.categoryId).map(cell), (x.amount / 100).toFixed(2), cell(x.note), x.time ?? ''].join(','))
  download(new File(['\ufeff' + ['Date,Type,Category,Subcategory,Amount,Note,Time', ...rows].join('\n')], `spendly-${today()}.csv`, { type: 'text/csv' }))
}

const reportLink = () => `https://github.com/Ritish-Jain/spendly/issues/new?title=${encodeURIComponent('Problem: ')}&body=${encodeURIComponent(
  `${t('What went wrong?')}\n\n\n${t('What did you press before that?')}\n\n\n---\n${navigator.userAgent}`)}`

export function Settings() {
  const bank = useLiveQuery(async () => ({ balance: await bankBalance() }))
  const [theme, setTheme] = useState(localStorage.getItem('theme') ?? 'auto')
  const [message, setMessage] = useState('')

  const changeTheme = (v: string) => {
    setTheme(v)
    if (v === 'auto') { localStorage.removeItem('theme'); delete document.documentElement.dataset.theme }
    else { localStorage.setItem('theme', v); document.documentElement.dataset.theme = v }
  }
  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    try {
      const backup = parseBackup(await file.text())
      if (confirm(t('Load this backup? Everything in the app now will be removed.'))) {
        await restoreBackup(backup)
        setMessage(t('Backup loaded.'))
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t('Could not load this file.'))
    }
    input.value = ''
  }

  return (
    <>
      <header className="page-head">
        <a className="icon-btn" href="#/" aria-label={t('Back to Home')}><Icon name="left" /></a>
        <h1>{t('Settings')}</h1>
      </header>
      {prefs.spends && bank && <BalanceForm initial={bank.balance} />}
      <section className="card">
        <h2>{t('What do you want to use?')}</h2>
        {(['spends', 'udhaar'] as const).map((part) => (
          <label key={part} className="toggle">
            <span><b id={`${part}-name`}>{t(part === 'spends' ? 'Spends' : 'Udhaar')}</b><small id={`${part}-about`}>{t(part === 'spends' ? 'Spends, income, bank balance and stats' : 'Money you gave or took')}</small></span>
            <input type="checkbox" role="switch" aria-labelledby={`${part}-name`} aria-describedby={`${part}-about`} checked={prefs[part]} disabled={prefs[part] && !prefs[part === 'spends' ? 'udhaar' : 'spends']}
              onChange={(e) => setPrefs({ [part]: e.target.checked })} />
          </label>
        ))}
        <p>{t('Turning one off only hides it. Your entries stay, and come back when you turn it on. One always stays on.')}</p>
      </section>
      <section className="card">
        <h2>{t('Light or dark')}</h2>
        <Segmented label={t('Theme')} value={theme} onChange={changeTheme} options={[['auto', t('Auto')], ['light', t('Light')], ['dark', t('Dark')]]} />
      </section>
      <ul className="rows">
        <li><a className="row" href="#/region"><span className="badge"><Icon name="globe" /></span><span className="row-main"><b>{t('Country and language')}</b><small>{prefs.language === 'hi' ? 'हिन्दी' : 'English'} · {money(10000)} · {fullDate(today())}</small></span><Icon name="right" /></a></li>
        {prefs.spends && <>
        <li><a className="row" href="#/categories"><span className="badge"><Icon name="shapes" /></span><span className="row-main"><b>{t('Categories and budgets')}</b><small>{t('Subcategories, icons, monthly limits')}</small></span><Icon name="right" /></a></li>
        <li><a className="row" href="#/recurring"><span className="badge"><Icon name="repeat" /></span><span className="row-main"><b>{t('Repeat entries')}</b><small>{t('Rent, EMI, subscriptions, salary')}</small></span><Icon name="right" /></a></li>
        </>}
      </ul>
      <ImportCard />
      <section className="card">
        <h2>{t('Backup')}</h2>
        <p>{t('Your data is saved only on this device. Save a backup often, and always before you change your phone.')}</p>
        {/* Only iOS browsers have `standalone`; it is false until the app is opened from the Home Screen. */}
        {'standalone' in navigator && !navigator.standalone && <p>{t('On iPhone, your data can get deleted if you do not open Spendly for 7 days. To stop this, save a backup, add Spendly to your Home Screen, open it from there and load the backup.')}</p>}
        <div className="actions">
          <button className="btn primary" onClick={saveBackup}>{t('Save backup')}</button>
          <label className="btn">{t('Load backup')}<input type="file" accept=".json,application/json" className="visually-hidden" onChange={restore} /></label>
        </div>
        {prefs.spends && <div className="quiet-actions"><button onClick={exportCsv}>{t('Download spends for Excel (CSV)')}</button></div>}
        <p role="status">{message}</p>
      </section>
      <ul className="rows">
        <li><a className="row" href={reportLink()} target="_blank" rel="noreferrer"><span className="badge"><Icon name="report" /></span><span className="row-main"><b>{t('Report a problem')}</b><small>{t('Opens GitHub, where you need an account. Everyone can read it, so do not write names or amounts.')}</small></span><Icon name="right" /></a></li>
      </ul>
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
      setMessage(err instanceof Error ? err.message : t('Could not read this file.'))
    }
    input.value = ''
  }
  const undo = async () => {
    const undoing = added!
    setAdded(undefined)
    await undoImport(undoing)
    setMessage(t('Entries removed.'))
  }
  return (
    <section className="card">
      <h2>{t('Add from file')}</h2>
      <p>{t('Bring your old spends or udhaar from a CSV file. It can be from your bank, Excel or the Cashew app. The file must have Date and Amount columns. For udhaar, also Person and Type (gave or got).')}</p>
      <div className="actions">
        <label className="btn">{t('Choose CSV file')}<input type="file" className="visually-hidden" onChange={choose}
          accept=".csv,.txt,text/csv,text/plain,text/comma-separated-values,application/csv,application/vnd.ms-excel" /></label>
      </div>
      <p role="status">{message}</p>
      {added && <div className="quiet-actions"><button onClick={undo}>{t('Remove these entries')}</button></div>}
      {open && <ImportSheet {...open} onClose={() => setOpen(undefined)} onDone={(a) => {
        const n = a.txs.length + a.entries.length
        // What was just added should not land in a part that is turned off.
        setPrefs({ ...(a.txs.length > 0 && { spends: true }), ...(a.entries.length > 0 && { udhaar: true }) })
        setOpen(undefined)
        setAdded(a)
        setMessage(n === 1 ? t('1 entry added.') : t('{n} entries added.', { n }))
      }} />}
    </section>
  )
}

function BalanceForm({ initial }: { initial?: number }) {
  const [text, setText] = useState(initial === undefined ? '' : amountText(initial))
  const [message, setMessage] = useState('')
  const onSubmit = useSubmit(async () => {
    if (!text.trim()) {
      await db.settings.bulkDelete(['balance', 'balanceDate'])
      return setMessage(t('Balance removed'))
    }
    // An account can be empty, which parseAmount does not accept.
    const value = Number(text) === 0 ? 0 : parseAmount(text)
    if (value === null) return setMessage(t('Write an amount, like 20000'))
    await setBankBalance(value)
    setMessage(t('Balance saved'))
  })
  return (
    <form className="card" onSubmit={onSubmit}>
      <h2>{t('Bank balance')}</h2>
      <p>{t('Write the amount your bank shows now. After that, every spend, income and udhaar entry changes it. Entries with an older date do not.')}</p>
      <div className="inline-form">
        <input inputMode="decimal" aria-label={t('Bank balance')} placeholder={money(2000000)} value={text}
          onChange={(e) => { setText(e.target.value); setMessage('') }} />
        <button className="btn primary">{t('Save')}</button>
      </div>
      <p role="status">{message}</p>
    </form>
  )
}
