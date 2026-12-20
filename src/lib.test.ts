import { afterEach, describe, expect, it } from 'vitest'
import { calculate, pressKey, readSum } from './calc'
import type { Category } from './db'
import { parseCsv, readAmount, readDate, readTime, splitCsv } from './csv'
import { hi } from './hi'
import { currencies, prefs, regionDefaults, regions, setPrefs, t } from './prefs'
import { addMonths, daysBetween, dueLabel, dayLabel, formatDate, formatTime, gridLines, isDate, ledger, money, occurrence, openDue, parseAmount, perDay, runningBalance, runningSpend, shortMoney, symbol, today, upcoming, whatsappLink, withRunningBalance } from './lib'
import { guessCategory, parseQuick, starterName, starterSub } from './quick'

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

it('adds spending up day by day, without income or other months', () => {
  const x = (date: string, amount: number, type: 'expense' | 'income' = 'expense') => ({ date, amount, type })
  const days = runningSpend([x('2026-02-01', 100), x('2026-02-03', 50), x('2026-02-28', 5), x('2026-02-02', 900, 'income'), x('2026-03-01', 7)], '2026-02')
  expect(days).toHaveLength(28)
  expect([days[0], days[1], days[2], days[27]]).toEqual([100, 100, 150, 155])
  expect(runningSpend([], today().slice(0, 7))).toHaveLength(new Date().getDate())
})

it('carries the bank balance through a month from what was there before', () => {
  const x = (date: string, amount: number, type: 'expense' | 'income' = 'expense') => ({ date, amount, type })
  const days = runningBalance([x('2026-02-01', 100), x('2026-02-03', 900, 'income'), x('2026-01-31', 5), x('2026-03-01', 7)], '2026-02', 50)
  expect([days.length, days[0], days[1], days[2], days[27]]).toEqual([28, -50, -50, 850, 850])
})

it('puts gridlines at round amounts around zero', () => {
  expect(gridLines([0, 2277100])).toEqual([0, 1000000, 2000000, 3000000])
  expect(gridLines([-310000, 550000])).toEqual([-500000, 0, 500000, 1000000])
  expect(gridLines([0, 0])).toEqual([0])
  expect(gridLines([1])).toEqual([0, 100])
})

describe('calculator', () => {
  it('does × and ÷ first, and is exact to the paisa', () => {
    expect(['120+45', '120+45.50×2', '10−4−3', '100÷3', '.1+.2', '1.005×1', '−50+20', '5.', '0×5', '2×3÷4+1'].map(calculate))
      .toEqual([16500, 21100, 300, 3333, 30, 101, -3000, 500, 0, 250])
  })
  it('waits for the rest of a sum, and has no answer when there is none', () => {
    expect(calculate('120+')).toBe(12000)
    for (const none of ['', '−', '5÷0', '0÷0', '.', '1..2', '9'.repeat(30)]) expect(calculate(none)).toBeNull()
  })
  it('ignores keys that do not fit, and lets a sign be changed', () => {
    const type = (keys: string) => [...keys].reduce(pressKey, '')
    expect(['1.2.3', '12+×3', '+5', '−5', '.5+.5', '7÷−2'].map(type)).toEqual(['1.23', '12×3', '5', '−5', '.5+.5', '7−2'])
  })
  it('reads a real keyboard', () => {
    expect(readSum('1,200 * 2/3 - 1')).toBe('1200×2÷3−1')
    expect(readSum('12+a')).toBeNull()
  })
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

it('lists repeat entries still to come, soonest first', () => {
  const rules = [{ id: 1, start: '2026-01-31', every: 'month' as const, done: 1 }, { id: 2, start: '2026-02-20', every: 'week' as const, done: 0 }]
  expect(upcoming(rules, '2026-02-28').map((r) => [r.id, r.date])).toEqual([[2, '2026-02-20'], [2, '2026-02-27'], [1, '2026-02-28']])
  expect(upcoming(rules, '2026-02-19')).toEqual([])
})

it('shares what is left over the days left, today included', () => {
  expect(perDay(100000, '2026-02-19')).toBe(10000)
  expect(perDay(100000, '2026-12-31')).toBe(100000)
  expect(perDay(100099, '2026-02-26')).toBe(33300)
  expect(perDay(-500, '2026-02-26')).toBeLessThan(0)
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
      .toEqual(['5 days late', '1 day late', 'last date is today', 'last date is tomorrow', '5 days left'])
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
  it('reads up to two decimals, with or without a number before the dot', () => {
    expect(['chai 20.75', 'chai 20.5', 'chai .50', 'chai ₹.5'].map((s) => parseQuick(s).amount)).toEqual([2075, 2050, 50, 50])
    expect(parseQuick('chai 20.755').amount).toBeNull()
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

it('knows what other apps call the starter categories', () => {
  expect(['Dining', 'Bills & Fees', 'Transit', 'Pets'].map(starterName)).toEqual(['Food', 'Bills', 'Travel', 'Pets'])
  expect(starterSub('Food', 'Ration')).toEqual({ main: 'Groceries', sub: 'Kirana' })
  expect(starterSub('Travel', 'Metro')).toEqual({ main: 'Travel', sub: 'Bus & train' })
  // Kept as they are: more exact than Restaurant, about a car, or not known.
  for (const [main, sub] of [['Food', 'Lunch'], ['Car', 'Gas'], ['Travel', 'Flight']]) expect(starterSub(main, sub)).toBeUndefined()
})

describe('CSV import', () => {
  const rows = (text: string) => parseCsv(text).rows as any[]

  it('splits quotes, line breaks, and other separators', () => {
    expect(splitCsv('a,"b, ""c""\nd"\r\n1,2')).toEqual([['a', 'b, "c"\nd'], ['1', '2']])
    expect(splitCsv('a;b\n1,5;2')).toEqual([['a', 'b'], ['1,5', '2']])
  })
  it('reads amounts exactly, and refuses unclear ones', () => {
    const good: [string, number][] = [['₹1,23,456.50', 12345650], ['1,234', 123400], ['-20.0', -2000], ['(99.99)', -9999], ['500.00 Dr', -50000], ['Rs. 80', 8000], ['19.99', 1999], ['', 0], ['0.00', 0]]
    for (const [text, paise] of good) expect(readAmount(text), text).toBe(paise)
    for (const bad of ['12,50', 'abc', '1.2.3', '1.234,50', '99999999999999']) expect(readAmount(bad), bad).toBeNull()
  })
  it('reads common dates, and refuses days that do not exist', () => {
    for (const d of ['2026-12-05', '05/12/2026', '5-12-26', '05 Dec 2026', '5-Dec-26', 'Dec 5, 2026', '2026-12-05 00:30:00.000', '5th December 2026', 'Sat, 5 Dec 2026'])
      expect(readDate(d), d).toBe('2026-12-05')
    expect(readDate('12/05/2026', true)).toBe('2026-12-05')
    for (const bad of ['31/02/2026', '', 'Total', '5 Dec', '05/13/2026']) expect(readDate(bad), bad).toBeNull()
  })
  it('works out month-first files from the whole file', () => {
    expect(rows('Date,Amount\n01/02/2026,5\n01/25/2026,6').map((r) => r.date)).toEqual(['2026-01-02', '2026-01-25'])
    expect(rows('Date,Amount\n01/02/2026,5').map((r) => r.date)).toEqual(['2026-02-01'])
  })
  it('reads a Cashew export and leaves its lending out', () => {
    const p = parseCsv(`account,amount,currency,title,note,date,income,type,category name,subcategory name,color,icon,emoji,budget,objective
Bank,-250.5,INR,Lunch,with team,2026-01-05 13:20:00.000,false,null,Dining,Office,0xff,x.png,,,
Bank,50000.0,INR,Pay,,2026-01-01 09:00:00.000,true,null,Income,,,,,,
Bank,-900.0,INR,Rahul,,2026-01-02 09:00:00.000,false,TransactionSpecialType.credit,Dining,,,,,,`)
    expect(p.rows).toEqual([
      { date: '2026-01-05', type: 'expense', amount: 25050, note: 'Lunch · with team', time: '13:20', category: 'Dining', subcategory: 'Office' },
      { date: '2026-01-01', type: 'income', amount: 5000000, note: 'Pay', time: '09:00', category: 'Income', subcategory: '' },
    ])
    expect([...p.skipped]).toEqual([['udhaar entry', [4]]])
  })
  it('reads a bank statement that starts with account details', () => {
    const p = parseCsv(`Account Name,Someone
,
Txn Date,Value Date,Narration,Withdrawal Amt.,Deposit Amt.,Closing Balance
01/04/26,01/04/26,UPI-SWIGGY-1,"1,250.00",,"8,750.00"
02/04/26,02/04/26,SALARY,0.00,"60,000.00","68,750.00"
,,Total,"1,250.00","60,000.00",`)
    expect(p.rows).toMatchObject([
      { date: '2026-04-01', type: 'expense', amount: 125000, note: 'UPI-SWIGGY-1' },
      { date: '2026-04-02', type: 'income', amount: 6000000, note: 'SALARY' },
    ])
    expect([...p.skipped]).toEqual([['date is not clear', [6]]])
  })
  it('takes the direction from the sign only when the file uses signs', () => {
    expect(rows('Date,Amount\n2026-01-01,5\n2026-01-02,6').map((r) => r.type)).toEqual(['expense', 'expense'])
    expect(rows('Date,Amount\n2026-01-01,5\n2026-01-02,-6').map((r) => r.type)).toEqual(['income', 'expense'])
    expect(rows('Date,Amount,Dr/Cr\n2026-01-01,5,CR\n2026-01-02,6,DR').map((r) => r.type)).toEqual(['income', 'expense'])
  })
  it('reads udhaar with a type column or with two amount columns', () => {
    expect(rows('Person,Date,Type,Amount,Due\nRahul,2026-01-01,gave,500,2026-02-01\nRahul,2026-01-09,Returned,200,')).toMatchObject([
      { person: 'Rahul', type: 'gave', amount: 50000, due: '2026-02-01' }, { person: 'Rahul', type: 'got', amount: 20000, due: '' }])
    expect(rows('Name,Date,You gave,You got\nPriya,2026-01-01,500,\nPriya,2026-01-02,,100')).toMatchObject([
      { person: 'Priya', type: 'gave', amount: 50000 }, { person: 'Priya', type: 'got', amount: 10000 }])
  })
  it('treats a plain Name column as what was bought', () => {
    expect(parseCsv('Name,Date,Amount\nMilk,2026-01-01,60')).toMatchObject({ kind: 'spends', rows: [{ note: 'Milk', type: 'expense' }] })
  })
  it('refuses a file without the needed columns', () => {
    expect(() => parseCsv('a,b\n1,2')).toThrow('Date and Amount')
    expect(() => parseCsv('')).toThrow('Date and Amount')
  })
})

describe('region and language', () => {
  afterEach(() => setPrefs({ ...regionDefaults('IN'), language: 'en' }))

  it('formats money, dates and times the way each country does', () => {
    setPrefs(regionDefaults('US'))
    expect([money(12345650), money(100), formatDate('2026-12-05'), formatTime('14:05'), shortMoney(123456700)]).toEqual(['$123,456.50', '$1', 'Dec 5, 2026', '2:05 pm', '1.2M'])
    setPrefs(regionDefaults('GB'))
    expect([money(100000), formatDate('2026-12-05'), formatTime('14:05')]).toEqual(['£1,000', '5 Dec 2026', '14:05'])
    setPrefs({ ...regionDefaults('IN'), date: 'dmy' })
    expect([money(12345600), formatDate('2026-12-05'), dayLabel('2020-01-02'), symbol()]).toEqual(['₹1,23,456', '05/12/2026', '02/01/2020', '₹'])
    expect([formatTime('00:30'), formatTime('12:00')]).toEqual(['12:30 am', '12:00 pm'])
  })
  it('has every listed country and currency working', () => {
    for (const r of regions) { setPrefs(regionDefaults(r)); expect(money(123456)).toMatch(/1,234\.56/) }
    for (const c of currencies) expect(symbol(c)).toBeTruthy()
  })
  it('keeps at least one part of the app on', () => {
    setPrefs({ spends: false, udhaar: false })
    expect([prefs.spends, prefs.udhaar]).toEqual([false, true])
    setPrefs({ spends: true, udhaar: false })
    expect([prefs.spends, prefs.udhaar]).toEqual([true, false])
    setPrefs({ udhaar: true })
  })
  it('ignores settings it does not know', () => {
    setPrefs({ currency: 'XXX', region: 'ZZ', date: 'nope' as any })
    expect(money(100)).toBe('₹1')
  })
  it('uses the chosen country code for WhatsApp', () => {
    setPrefs(regionDefaults('AE'))
    const to = (phone: string) => whatsappLink('A', phone, 100).match(/me\/(\d+)/)![1]
    expect(to('050 123 4567')).toBe('971501234567')
    expect(to('+91 98765 43210')).toBe('919876543210')
    expect(to('919876543210')).toBe('919876543210')
  })
  it('keeps the same gaps in every Hindi text', () => {
    const gaps = (s: string) => [...new Set(s.match(/\{\w+\}/g))].sort()
    for (const [en, text] of Object.entries(hi)) expect(gaps(text), en).toEqual(gaps(en))
  })
  it('speaks Hindi', () => {
    setPrefs({ language: 'hi' })
    expect(t('Spent in {month}', { month: 'x' })).toBe('x में खर्च')
    expect(dueLabel(today())).toBe('आज आखिरी तारीख')
  })
  it('reads month-first files when that is the chosen style', () => {
    setPrefs(regionDefaults('US'))
    expect(parseCsv('Date,Amount\n01/02/2026,5').rows[0].date).toBe('2026-01-02')
  })
})

it('reads the time from a CSV cell', () => {
  expect(['2026-12-05 14:30:00.000', '2:30 PM', '12:15 am', '9:05', '2026-12-05 00:00:00', '05/12/2026', '25:00'].map(readTime)).toEqual(['14:30', '14:30', '00:15', '09:05', '', '', ''])
})

it('quick entry understands Hindi', () => {
  expect(parseQuick('कल चाय 20')).toMatchObject({ amount: 2000, note: 'चाय', time: undefined })
  expect(parseQuick('पेट्रोल ₹500').amount).toBe(50000)
  const cats = [{ id: 1, name: 'Food', parentId: 0 }, { id: 2, name: 'Groceries', parentId: 0 }, { id: 3, name: 'Milk', parentId: 2 }] as Category[]
  expect(guessCategory('चाय', cats, [])?.id).toBe(1)
  // The same word typed with one combined letter or two.
  for (const form of ['NFC', 'NFD']) expect(guessCategory('सब्ज़ी'.normalize(form), cats, [])?.id).toBe(2)
})
