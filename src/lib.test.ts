import { describe, expect, it } from 'vitest'
import type { Category } from './db'
import { addMonths, daysBetween, dueLabel, isDate, ledger, money, occurrence, openDue, parseAmount, shortMoney, today, whatsappLink, withRunningBalance } from './lib'
import { guessCategory, parseQuick } from './quick'

describe('parseAmount', () => {
  it('reads rupees as paise', () => {
    expect(parseAmount('1,250.50')).toBe(125050)
    expect(parseAmount('0.1')).toBe(10)
    expect(parseAmount('19.99')).toBe(1999)
    expect(parseAmount('₹ 500')).toBe(50000)
  })
  it('rejects anything that is not a positive amount', () => {
    for (const bad of ['', '.', '0', '-5', 'abc', '1.234', '1e5']) expect(parseAmount(bad)).toBeNull()
  })
})

it('formats with Indian grouping', () => {
  expect(money(12345600)).toBe('₹1,23,456')
  expect(money(1050)).toBe('₹10.50')
})

it('steps months across a year boundary', () => {
  expect(addMonths('2026-12', 1)).toBe('2027-01')
  expect(addMonths('2026-01', -1)).toBe('2025-12')
})

it('uses the local calendar date', () => {
  expect(today(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05')
})

describe('udhaar ledger', () => {
  const e = (id: number, type: 'gave' | 'got', amount: number, date: string) => ({ id, personId: 1, type, amount, date, note: '' })
  it('tracks given, returned and balance', () => {
    expect(ledger([e(1, 'gave', 5000, ''), e(2, 'got', 2000, '')])).toEqual({ gave: 5000, got: 2000, balance: 3000 })
  })
  it('goes negative when you owe them', () => {
    expect(ledger([e(1, 'got', 700, '')]).balance).toBe(-700)
  })
  it('computes running balance by date even when entries are added late', () => {
    const rows = withRunningBalance([e(1, 'gave', 100, '2026-02-01'), e(2, 'got', 40, '2026-03-01'), e(3, 'gave', 50, '2026-01-01')])
    expect(rows.map((r) => [r.id, r.after])).toEqual([[2, 110], [1, 150], [3, 50]])
  })
})

it('adds the India code to 10-digit numbers only', () => {
  expect(whatsappLink('A', '098765 43210', 100)).toContain('wa.me/919876543210?')
  expect(whatsappLink('A', '+44 7700 900123', 100)).toContain('wa.me/447700900123?')
})

it('accepts only real calendar days', () => {
  expect(isDate('2028-02-29')).toBe(true)
  for (const bad of ['2026-02-29', '2026-99-99', '2026-1-1', '', null]) expect(isDate(bad)).toBe(false)
})

describe('recurring dates', () => {
  it('keeps the original day after a short month', () => {
    expect([0, 1, 2].map((n) => occurrence('2026-01-31', 'month', n))).toEqual(['2026-01-31', '2026-02-28', '2026-03-31'])
  })
  it('handles weeks, years and leap days', () => {
    expect(occurrence('2026-12-29', 'week', 1)).toBe('2027-01-05')
    expect(occurrence('2028-02-29', 'year', 1)).toBe('2029-02-28')
    expect(occurrence('2028-02-29', 'year', 4)).toBe('2032-02-29')
  })
})

describe('due dates', () => {
  const e = (id: number, type: 'gave' | 'got', amount: number, date: string, due = '') => ({ id, type, amount, date, due })
  const now = '2026-06-10'
  it('reports the earliest unpaid date and the late amount', () => {
    expect(openDue([e(1, 'gave', 500, '2026-05-01', '2026-06-05'), e(2, 'gave', 300, '2026-05-02', '2026-07-01')], now)).toEqual({ due: '2026-06-05', late: 500 })
  })
  it('lets repayments clear what was due first', () => {
    const list = [e(1, 'gave', 900, '2026-01-01'), e(2, 'gave', 500, '2026-05-01', '2026-06-05'), e(3, 'got', 200, '2026-05-20')]
    expect(openDue(list, now)).toEqual({ due: '2026-06-05', late: 300 })
    expect(openDue([...list, e(4, 'got', 300, '2026-06-01')], now)).toBeNull()
  })
  it('works for money you borrowed, and is empty once settled', () => {
    expect(openDue([e(1, 'got', 400, '2026-05-01', '2026-06-20')], now)).toEqual({ due: '2026-06-20', late: 0 })
    expect(openDue([e(1, 'gave', 400, '2026-05-01', '2026-06-01'), e(2, 'got', 400, '2026-06-02')], now)).toBeNull()
  })
  it('labels them in plain words', () => {
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1)
    expect(['2026-06-05', '2026-06-09', '2026-06-10', '2026-06-11', '2026-06-15'].map((d) => dueLabel(d, now)))
      .toEqual(['5 days late', '1 day late', 'due today', 'due tomorrow', 'due in 5 days'])
  })
})

it('shortens money for calendar cells', () => {
  expect([95000, 99999, 125000, 1250000, 9999900, 35000000, 2000000000].map(shortMoney)).toEqual(['950', '1k', '1.3k', '13k', '1L', '3.5L', '2Cr'])
})

describe('quick entry', () => {
  const cat = (id: number, name: string, parentId = 0, type: 'expense' | 'income' = 'expense'): Category => ({ id, name, parentId, type, emoji: '' })
  const cats = [cat(1, 'Food'), cat(2, 'Chai & snacks', 1), cat(3, 'Travel'), cat(4, 'Petrol', 3), cat(5, 'Salary', 0, 'income'), cat(6, 'Other')]
  it('finds the amount wherever it is', () => {
    expect(parseQuick('chai 20')).toMatchObject({ amount: 2000, note: 'chai', date: today() })
    expect(parseQuick('1,500 petrol')).toMatchObject({ amount: 150000, note: 'petrol' })
    expect(parseQuick('2 chai rs 40')).toMatchObject({ amount: 4000, note: '2 chai' })
    expect(parseQuick('auto 80/-')).toMatchObject({ amount: 8000, note: 'auto' })
    expect(parseQuick('dinner')).toMatchObject({ amount: null, note: 'dinner' })
  })
  it('understands kal', () => {
    const y = new Date(); y.setDate(y.getDate() - 1)
    expect(parseQuick('kal chai 20')).toMatchObject({ note: 'chai', date: today(y) })
  })
  it('guesses from common words, names, then falls back to the main category', () => {
    expect(guessCategory('chai', cats, [])?.id).toBe(2)
    expect(guessCategory('Petrol bike', cats, [])?.id).toBe(4)
    expect(guessCategory('zomato', cats, [])?.id).toBe(1)
    expect(guessCategory('salary', cats, [])?.id).toBe(5)
    expect(guessCategory('teacher', cats, [])).toBeUndefined()
    expect(guessCategory('other', cats, [])).toBeUndefined()
  })
  it('prefers what this person chose before', () => {
    expect(guessCategory('Chai', cats, [{ note: 'chai', categoryId: 6 }])?.id).toBe(6)
  })
})
