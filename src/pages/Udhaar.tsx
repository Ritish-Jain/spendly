import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, deletePerson, type Entry, type Person } from '../db'
import { shareOrDownload } from '../files'
import { statementFiles } from '../statement'
import { dayLabel, dueLabel, fullDate, ledger, openDue, money, whatsappLink, withRunningBalance } from '../lib'
import { Icon } from '../icons'
import { Empty, offerUndo, Segmented, Sheet, useMoneyFields, useSubmit } from '../ui'
import { t } from '../prefs'

type Direction = Entry['type']
const directions = (): [Direction, string][] => [['gave', t('I gave')], ['got', t('I received')]]

const status = (balance: number) => t(balance > 0 ? 'to get' : balance < 0 ? 'to pay' : 'all clear')
const tone = (balance: number) => (balance > 0 ? 'in' : balance < 0 ? 'out' : 'muted')

export function People() {
  const [adding, setAdding] = useState(false)
  const people = useLiveQuery(async () => {
    const [list, entries] = await Promise.all([db.people.toArray(), db.entries.toArray()])
    const by = Map.groupBy(entries, (e) => e.personId)
    return list
      .map((p) => ({ ...p, ...ledger(by.get(p.id) ?? []), due: openDue(by.get(p.id) ?? []) }))
      // Late people first, then the largest balance; settled people sink to the bottom.
      .sort((a, b) => Number(!!b.due?.late) - Number(!!a.due?.late) || Math.abs(b.balance) - Math.abs(a.balance) || a.name.localeCompare(b.name))
  })
  if (!people) return null
  const toGet = people.reduce((s, p) => s + Math.max(0, p.balance), 0)
  const toPay = people.reduce((s, p) => s + Math.max(0, -p.balance), 0)

  return (
    <>
      <header className="page-head">
        <h1>{t('Udhaar')}</h1>
        <button className="btn small" onClick={() => setAdding(true)}>{t('Add person')}</button>
      </header>
      {people.length ? (
        <>
          <div className="split">
            <span><small>{t('You will get')}</small><b className="in">{money(toGet)}</b></span>
            <span><small>{t('You will give')}</small><b className="out">{money(toPay)}</b></span>
          </div>
          <ul className="rows">
            {people.map((p) => (
              <li key={p.id}>
                <a className="row" href={`#/udhaar/${p.id}`}>
                  <span className="badge initial" aria-hidden="true">{[...p.name][0].toUpperCase()}</span>
                  <span className="row-main"><b>{p.name}</b><small>{t('Gave {gave} · Received {got}', { gave: money(p.gave), got: money(p.got) })}</small>{p.due && <small className={p.due.late ? 'out' : undefined}>{dueLabel(p.due.due)}</small>}</span>
                  <span className="row-end"><span className={`num ${tone(p.balance)}`}>{money(Math.abs(p.balance))}</span><small>{status(p.balance)}</small></span>
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty title={t('Who did you give money to?')}>
          <p>{t('Add a person. Write how much you gave and how much came back. Spendly counts what is left.')}</p>
          <button className="btn primary" onClick={() => setAdding(true)}>{t('Add person')}</button>
        </Empty>
      )}
      {adding && <PersonSheet onClose={() => setAdding(false)} />}
    </>
  )
}

export function PersonSheet({ person, onClose }: { person?: Person; onClose: () => void }) {
  const [name, setName] = useState(person?.name ?? '')
  const [phone, setPhone] = useState(person?.phone ?? '')
  const [type, setType] = useState<Direction>('gave')
  const fields = useMoneyFields(undefined, { optionalAmount: true })

  const save = async () => {
    const who = { name: name.trim(), phone: phone.trim() }
    if (!who.name) return false
    if (person) {
      await db.people.update(person.id, who)
      onClose()
      return true
    }
    const v = fields.read()
    if (!v) return false
    const id = await db.transaction('rw', db.people, db.entries, async () => {
      const personId = (await db.people.add(who)) as number
      if (v.amount) await db.entries.add({ ...v, personId, type })
      return personId
    })
    onClose()
    location.hash = `#/udhaar/${id}`
    return true
  }
  const onSubmit = useSubmit(save)
  const remove = async () => {
    if (!confirm(t('Delete {name} and all their entries? You cannot get them back.', { name: person!.name }))) return
    await deletePerson(person!.id)
    location.hash = '#/udhaar'
  }

  return (
    <Sheet title={t(person ? 'Edit person' : 'Add person')} onClose={onClose}>
      <form onSubmit={onSubmit}>
        <label className="field"><span>{t('Name')}</span>
          <input data-autofocus required pattern=".*\S.*" maxLength={60} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>{t('Phone (optional, for WhatsApp reminders)')}</span>
          <input type="tel" autoComplete="off" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        {!person && <>
          <Segmented label={t('Gave or received')} value={type} options={directions()} onChange={setType} />
          {fields.amountField(false)}
          <div className="field-row">{fields.dateField}{fields.dueField(t(type === 'gave' ? 'They return by' : 'You return by'))}</div>
          {fields.noteField()}
        </>}
        <div className="actions">
          {person && <button type="button" className="btn danger" onClick={remove}>{t('Delete')}</button>}
          <button className="btn primary">{t('Save')}</button>
        </div>
      </form>
    </Sheet>
  )
}

type Draft = { type: Direction; amount?: number; entry?: Entry }

function EntrySheet({ person, draft, balance, onClose }: { person: Person; draft: Draft; balance: number; onClose: () => void }) {
  const { entry } = draft
  const [type, setType] = useState(draft.type)
  const fields = useMoneyFields(entry ?? { amount: draft.amount })
  // A due date makes sense on new lending or borrowing, not on a repayment.
  const others = balance - (entry ? (entry.type === 'gave' ? entry.amount : -entry.amount) : 0)
  const lending = type === 'gave' ? others >= 0 : others <= 0
  const save = async () => {
    const v = fields.read()
    if (!v) return false
    if (entry) await db.entries.update(entry.id, { ...v, type })
    else await db.entries.add({ ...v, type, personId: person.id })
    onClose()
    return true
  }
  const onSubmit = useSubmit(save)
  const remove = async () => {
    // The entry on screen also carries its running balance, so the stored one is what comes back.
    const stored = await db.entries.get(entry!.id)
    await db.entries.delete(entry!.id)
    onClose()
    if (stored) offerUndo(() => db.entries.add(stored))
  }
  return (
    <Sheet title={entry ? t('Edit entry') : person.name} onClose={onClose}>
      <form onSubmit={onSubmit}>
        <Segmented label={t('Gave or received')} value={type} options={directions()} onChange={setType} />
        {fields.amountField()}
        <div className="field-row">{fields.dateField}{(lending || entry?.due) && fields.dueField(t(type === 'gave' ? 'They return by' : 'You return by'))}</div>
        {fields.noteField()}
        <div className="actions">
          {entry && <button type="button" className="btn danger" onClick={remove}>{t('Delete')}</button>}
          <button className="btn primary">{t('Save')}</button>
        </div>
      </form>
    </Sheet>
  )
}

export function PersonPage({ id }: { id: number }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Draft>()
  const [sharing, setSharing] = useState(false)
  const data = useLiveQuery(async () => ({
    person: await db.people.get(id),
    entries: await db.entries.where({ personId: id }).toArray(),
  }), [id])
  if (!data) return null
  const { person, entries } = data
  if (!person) return <Empty title={t('This person was deleted')}><a href="#/udhaar">{t('Back to Udhaar')}</a></Empty>

  const { gave, got, balance } = ledger(entries)
  const due = openDue(entries)
  return (
    <>
      <header className="page-head">
        <a className="icon-btn" href="#/udhaar" aria-label={t('Back to Udhaar')}><Icon name="left" /></a>
        <h1>{person.name}</h1>
        <button className="btn small" onClick={() => setEditing(true)}>{t('Edit')}</button>
      </header>

      <section className="hero">
        <p>{t(balance > 0 ? 'You will get' : balance < 0 ? 'You will give' : 'All clear')}</p>
        <strong className="big">{money(Math.abs(balance))}</strong>
        {due && <p className={due.late ? 'due late' : 'due'}>{t(due.late ? '{amount} is {when}' : 'Next payment: {when}', { amount: money(due.late), when: dueLabel(due.due) })}</p>}
        {balance > 0 && <div className="meter" aria-hidden="true"><i style={{ width: `${(got / gave) * 100}%` }} /></div>}
        <dl className="pair-values">
          <div><dt>{t('You gave')}</dt><dd>{money(gave)}</dd></div>
          <div><dt>{t('You received')}</dt><dd>{money(got)}</dd></div>
        </dl>
      </section>

      <div className="actions">
        <button className="btn" onClick={() => setDraft({ type: 'gave' })}><Icon name="gave" />{t('I gave')}</button>
        <button className="btn" onClick={() => setDraft({ type: 'got' })}><Icon name="got" />{t('I received')}</button>
      </div>
      {balance !== 0 && (
        <div className="quiet-actions">
          <button onClick={() => setDraft({ type: balance > 0 ? 'got' : 'gave', amount: Math.abs(balance) })}>{t('Clear full amount')}</button>
          {balance > 0 && person.phone && <a href={whatsappLink(person.name, person.phone, balance, due?.due)} target="_blank" rel="noreferrer">{t('Remind on WhatsApp')}</a>}
        </div>
      )}

      <div className="section-head"><h2>{t('History')}</h2>{entries.length > 0 && <button className="link" onClick={() => setSharing(true)}><Icon name="share" />{t('Share statement')}</button>}</div>
      {entries.length ? (
        <ul className="rows">
          {withRunningBalance(entries).map((e) => (
            <li key={e.id}>
              <button className="row" onClick={() => setDraft({ type: e.type, entry: e })}>
                <span className={`badge ${e.type === 'got' ? 'in' : ''}`}><Icon name={e.type} /></span>
                <span className="row-main"><b>{t(e.type === 'gave' ? 'You gave' : 'You received')}</b><small>{dayLabel(e.date)}{e.note && ` · ${e.note}`}</small>{e.due && <small>{t('Return by {date}', { date: fullDate(e.due) })}</small>}</span>
                <span className="row-end"><span className={e.type === 'got' ? 'num in' : 'num'}>{money(e.amount)}</span>
                  <small>{t(e.after < 0 ? 'to give {amount}' : 'balance {amount}', { amount: money(Math.abs(e.after)) })}</small></span>
              </button>
            </li>
          ))}
        </ul>
      ) : <Empty title={t('No entries yet')} />}

      {editing && <PersonSheet person={person} onClose={() => setEditing(false)} />}
      {draft && <EntrySheet person={person} draft={draft} balance={balance} onClose={() => setDraft(undefined)} />}
      {sharing && <StatementSheet person={person} entries={entries} onClose={() => setSharing(false)} />}
    </>
  )
}

function StatementSheet({ person, entries, onClose }: { person: Person; entries: Entry[]; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const share = async (kind: 'pdf' | 'image') => {
    setBusy(true)
    setError('')
    try {
      await shareOrDownload(await statementFiles(person, entries, kind))
      onClose()
    } catch {
      setError(t('Could not make the statement. Please try again.'))
      setBusy(false)
    }
  }
  return (
    <Sheet title={t('Share statement')} onClose={onClose}>
      <div className="sheet-stack">
        <p>{t('This has all entries with {name}, your notes and the balance. {name} can read your notes.', { name: person.name })}</p>
        {error && <em role="alert">{error}</em>}
        <div className="actions">
          <button className="btn primary" disabled={busy} onClick={() => share('pdf')}>PDF</button>
          <button className="btn" disabled={busy} onClick={() => share('image')}>{t('Image')}</button>
        </div>
      </div>
    </Sheet>
  )
}
