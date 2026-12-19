import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Calendar } from '../Calendar'
import { db } from '../db'
import { dayLabel, money, newestFirst, thisMonth, today, totals } from '../lib'
import { categoryPath, TxList, TxSheet, useCategories } from '../TxSheet'
import { Empty, MonthPicker, Segmented } from '../ui'

export function Transactions() {
  const [month, setMonth] = useState(thisMonth)
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const [day, setDay] = useState(today)
  const [adding, setAdding] = useState(false)
  const [type, setType] = useState<'all' | 'expense' | 'income'>('all')
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const calendar = view === 'calendar' && !q
  const categories = useCategories()
  // A search looks through every month; otherwise only the chosen month is loaded.
  const all = useLiveQuery(() => (q ? db.txs.toArray() : db.txs.where('date').startsWith(month).toArray()), [month, !!q])

  const shown = categories && all
    ?.filter((t) => (calendar ? t.date === day : type === 'all' || t.type === type) &&
      (!q || t.note.toLowerCase().includes(q) || categoryPath(categories, t.categoryId).toLowerCase().includes(q)))
    .sort(newestFirst)
  const sum = totals(shown ?? [])
  const dayName = day === today() ? 'today' : dayLabel(day)
  const changeMonth = (m: string) => {
    setMonth(m)
    setDay(m === thisMonth() ? today() : `${m}-01`)
  }

  return (
    <>
      <header className="page-head"><h1>Spends</h1><a className="btn small" href="#/recurring">Recurring</a></header>
      <input className="search" type="search" placeholder="Search all months" aria-label="Search all months"
        value={query} onChange={(e) => setQuery(e.target.value)} />
      {!q && <>
        <Segmented label="View" value={view} onChange={setView} options={[['list', 'List'], ['calendar', 'Calendar']]} />
        <MonthPicker month={month} onChange={changeMonth} />
      </>}
      {calendar ? <Calendar month={month} txs={all ?? []} day={day} onPick={setDay} />
        : <Segmented label="Show" value={type} onChange={setType} options={[['all', 'All'], ['expense', 'Expense'], ['income', 'Income']]} />}
      {shown && categories && (shown.length ? (
        <>
          <p className="summary">Spent <b>{money(sum.expense)}</b> · Income <b>{money(sum.income)}</b></p>
          <h2 className="visually-hidden">Transactions</h2>
          <TxList byDay txs={shown} categories={categories} />
        </>
      ) : <Empty title={q ? `Nothing matches “${query.trim()}”` : calendar ? `Nothing for ${dayName}` : 'Nothing in this month'} />)}
      {calendar && <button className="btn" onClick={() => setAdding(true)}>Add for {dayName}</button>}
      {adding && <TxSheet draft={{ date: day }} onClose={() => setAdding(false)} />}
    </>
  )
}
