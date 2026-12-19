import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Calendar } from '../Calendar'
import { db } from '../db'
import { dayLabel, money, newestFirst, thisMonth, today, totals } from '../lib'
import { categoryPath, TxList, TxSheet, useCategories } from '../TxSheet'
import { Empty, MonthPicker, Segmented } from '../ui'
import { t } from '../prefs'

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
    ?.filter((x) => (calendar ? x.date === day : type === 'all' || x.type === type) &&
      (!q || [x.note, categoryPath(categories, x.categoryId), categories.get(x.categoryId)?.name ?? ''].some((s) => s.toLowerCase().includes(q))))
    .sort(newestFirst)
  const sum = totals(shown ?? [])
  const dayName = day === today() ? t('today') : dayLabel(day)
  const changeMonth = (m: string) => {
    setMonth(m)
    setDay(m === thisMonth() ? today() : `${m}-01`)
  }

  return (
    <>
      <header className="page-head"><h1>{t('Spends')}</h1><a className="btn small" href="#/recurring">{t('Repeat entries')}</a></header>
      <input className="search" type="search" placeholder={t('Search all months')} aria-label={t('Search all months')}
        value={query} onChange={(e) => setQuery(e.target.value)} />
      {!q && <>
        <Segmented label={t('View')} value={view} onChange={setView} options={[['list', t('List')], ['calendar', t('Calendar')]]} />
        <MonthPicker month={month} onChange={changeMonth} />
      </>}
      {calendar ? <Calendar month={month} txs={all ?? []} day={day} onPick={setDay} />
        : <Segmented label={t('Show')} value={type} onChange={setType} options={[['all', t('All')], ['expense', t('Expense')], ['income', t('Income')]]} />}
      {shown && categories && (shown.length ? (
        <>
          <p className="summary">{t('Spent')} <b>{money(sum.expense)}</b> · {t('Income')} <b>{money(sum.income)}</b></p>
          <h2 className="visually-hidden">{t('Entries')}</h2>
          <TxList byDay txs={shown} categories={categories} />
        </>
      ) : <Empty title={q ? t('Nothing found for “{query}”', { query: query.trim() }) : calendar ? t('No entry for {day}', { day: dayName }) : t('No entry in this month')} />)}
      {calendar && <button className="btn" onClick={() => setAdding(true)}>{t('Add for {day}', { day: dayName })}</button>}
      {adding && <TxSheet draft={{ date: day }} onClose={() => setAdding(false)} />}
    </>
  )
}
