import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Calculator } from './Calculator'
import { Icon } from './icons'
import { addMonths, amountText, monthLabel, parseAmount, symbol, thisMonth, timeNow, today } from './lib'
import { t } from './prefs'

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    d.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} className="sheet" aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onPointerDown={(e) => e.target === ref.current && onClose()}>
      <div className="sheet-body">
        <header className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label={t('Close')} onClick={onClose}><Icon name="close" /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string; options: [T, string][]; value: T; onChange: (v: T) => void
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  )
}

export function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <div className="month-picker">
      <button className="icon-btn" aria-label={t('Previous month')} onClick={() => onChange(addMonths(month, -1))}><Icon name="left" /></button>
      <span aria-live="polite">{monthLabel(month)}</span>
      <button className="icon-btn" aria-label={t('Next month')} disabled={month >= thisMonth()} onClick={() => onChange(addMonths(month, 1))}><Icon name="right" /></button>
    </div>
  )
}

type MoneyValues = { amount?: number; date?: string; time?: string; note?: string; due?: string }
/** Amount, date, note and due date: the parts money forms are built from. `upcoming` asks for a date from today on. */
export function useMoneyFields(initial?: MoneyValues, { optionalAmount = false, upcoming = false } = {}) {
  const [amount, setAmount] = useState(initial?.amount ? amountText(initial.amount) : '')
  const [date, setDate] = useState(initial?.date ?? today())
  const [pickedTime, setTime] = useState(initial?.time)
  const [now] = useState(timeNow)
  // Until a time is set by hand it is the time now, but only for today: for another day it is not known.
  const time = pickedTime ?? (date === today() ? now : '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [due, setDue] = useState(initial?.due ?? '')
  const [error, setError] = useState('')
  const [calculating, setCalculating] = useState(false)
  return {
    note,
    time,
    /** null when invalid (and shows why). An optional amount may be empty, read as 0, unless a note or due date would be lost. */
    read() {
      if (optionalAmount && !amount.trim() && !note.trim() && !due) return { amount: 0, date, note: note.trim(), due }
      const paise = parseAmount(amount)
      if (!paise) { setError(t('Write an amount, like 250 or 99.50')); return null }
      return { amount: paise, date, note: note.trim(), due }
    },
    amountField: (focus = true) => (<>
      <div className="amount-row">
      <label className="amount-field">
        <span>{t(optionalAmount ? 'Amount (optional)' : 'Amount')}</span>
        <div><b>{symbol()}</b>
          <input data-autofocus={focus || undefined} inputMode="decimal" autoComplete="off" placeholder="0" value={amount}
            aria-invalid={!!error} onChange={(e) => { setAmount(e.target.value); setError('') }} />
        </div>
        {error && <em role="alert">{error}</em>}
      </label>
      <button type="button" className="icon-btn" aria-label={t('Calculator')} aria-expanded={calculating} onClick={() => setCalculating(!calculating)}><Icon name="calc" /></button>
      </div>
      {/* The answer goes straight into the amount, so Save always stores what is shown. */}
      {calculating && <Calculator start={amount} onAnswer={(paise) => { setAmount(paise && paise > 0 ? amountText(paise) : ''); setError('') }} />}
    </>),
    noteField: (placeholder = t('Optional')) => (
      <label className="field grow"><span>{t('Note')}</span>
        <input value={note} maxLength={120} autoComplete="off" placeholder={placeholder} onChange={(e) => setNote(e.target.value)} /></label>
    ),
    dateField: (
      <label className="field"><span>{t(upcoming ? 'Next date' : 'Date')}</span>
        <input type="date" value={date} min={upcoming ? today() : '2000-01-01'} max={upcoming ? '2100-12-31' : today()} required onChange={(e) => setDate(e.target.value)} /></label>
    ),
    timeField: (
      <label className="field"><span>{t('Time')}</span>
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
    ),
    dueField: (label: string) => (
      <label className="field"><span>{label}</span>
        <input type="date" value={due} min={date} max="2100-12-31" onChange={(e) => setDue(e.target.value)} /></label>
    ),
  }
}

/**
 * Runs a form's save once at a time, so a double tap cannot store the same money twice.
 * A save that returns true has closed its form, so it stays locked.
 */
export function useSubmit(save: () => Promise<boolean | void>) {
  const locked = useRef(false)
  return async (e: FormEvent) => {
    e.preventDefault()
    if (locked.current) return
    locked.current = true
    try {
      locked.current = (await save()) === true
    } catch {
      locked.current = false
      alert(t('Could not save. Please try again.'))
    }
  }
}

const UNDO = 'spendly-undo'
/** Shows "Entry deleted" with an Undo button that puts it back. */
export const offerUndo = (undo: () => Promise<unknown>) => dispatchEvent(new CustomEvent(UNDO, { detail: undo }))

export function UndoBar() {
  // In an object, because a bare function given to setState would be called.
  const [offer, setOffer] = useState<{ undo: () => Promise<unknown> }>()
  useEffect(() => {
    const show = (e: Event) => setOffer({ undo: (e as CustomEvent).detail })
    addEventListener(UNDO, show)
    return () => removeEventListener(UNDO, show)
  }, [])
  useEffect(() => {
    if (!offer) return
    const timer = setTimeout(() => setOffer(undefined), 10_000)
    return () => clearTimeout(timer)
  }, [offer])
  const press = async () => {
    setOffer(undefined)
    try { await offer!.undo() } catch { alert(t('Could not save. Please try again.')) }
  }
  return (
    <div className="undo" role="status">
      {offer && <><span>{t('Entry deleted')}</span><button type="button" onClick={press}>{t('Undo')}</button></>}
    </div>
  )
}

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="empty"><strong>{title}</strong>{children}</div>
)
