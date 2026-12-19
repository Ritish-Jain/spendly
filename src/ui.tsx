import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { addMonths, amountText, monthLabel, parseAmount, thisMonth, today } from './lib'

const paths = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 010 6M18 14.5c2.2.8 3.5 2.800 3.500 5.500',
  stats: 'M5 20v-7M12 20V5M19 20v-10',
  plus: 'M12 5v14M5 12h14',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12M18 6L6 18',
}
export const Icon = ({ name }: { name: keyof typeof paths }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>
)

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
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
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
      <button className="icon-btn" aria-label="Previous month" onClick={() => onChange(addMonths(month, -1))}><Icon name="left" /></button>
      <span aria-live="polite">{monthLabel(month)}</span>
      <button className="icon-btn" aria-label="Next month" disabled={month >= thisMonth()} onClick={() => onChange(addMonths(month, 1))}><Icon name="right" /></button>
    </div>
  )
}

type MoneyValues = { amount?: number; date?: string; note?: string; due?: string }
/** Amount, date, note and due date: the parts money forms are built from. `upcoming` asks for a date from today on. */
export function useMoneyFields(initial?: MoneyValues, { optionalAmount = false, upcoming = false } = {}) {
  const [amount, setAmount] = useState(initial?.amount ? amountText(initial.amount) : '')
  const [date, setDate] = useState(initial?.date ?? today())
  const [note, setNote] = useState(initial?.note ?? '')
  const [due, setDue] = useState(initial?.due ?? '')
  const [error, setError] = useState('')
  return {
    note,
    /** null when invalid (and shows why). An optional, empty amount reads as 0. */
    read() {
      if (optionalAmount && !amount.trim()) return { amount: 0, date, note: note.trim(), due }
      const paise = parseAmount(amount)
      if (!paise) { setError('Enter an amount above 0, like 250 or 99.50'); return null }
      return { amount: paise, date, note: note.trim(), due }
    },
    amountField: (focus = true) => (
      <label className="amount-field">
        <span>{optionalAmount ? 'Amount (optional)' : 'Amount'}</span>
        <div><b>₹</b>
          <input data-autofocus={focus || undefined} inputMode="decimal" autoComplete="off" placeholder="0" value={amount}
            aria-invalid={!!error} onChange={(e) => { setAmount(e.target.value); setError('') }} />
        </div>
        {error && <em role="alert">{error}</em>}
      </label>
    ),
    noteField: (placeholder = 'Optional') => (
      <label className="field grow"><span>Note</span>
        <input value={note} maxLength={120} autoComplete="off" placeholder={placeholder} onChange={(e) => setNote(e.target.value)} /></label>
    ),
    dateField: (
      <label className="field"><span>{upcoming ? 'Next date' : 'Date'}</span>
        <input type="date" value={date} min={upcoming ? today() : '2000-01-01'} max={upcoming ? '2100-12-31' : today()} required onChange={(e) => setDate(e.target.value)} /></label>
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
      alert('Could not save. Please try again.')
    }
  }
}

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="empty"><strong>{title}</strong>{children}</div>
)
