import type { Category, Tx } from './db'
import { parseAmount, today } from './lib'

// Words people type, and the starter category each belongs to: [subcategory or '', main category, words].
const hints: [string, string, string][] = [
  ['Chai & snacks', 'Food', 'chai tea coffee samosa snacks snack nashta biscuit juice vadapav maggi'],
  ['Restaurant', 'Food', 'restaurant dinner lunch breakfast dhaba cafe pizza biryani thali khana hotel'],
  ['Online order', 'Food', 'zomato swiggy'],
  ['Vegetables & fruit', 'Groceries', 'sabzi sabji vegetables vegetable fruit fruits phal'],
  ['Milk', 'Groceries', 'milk doodh dahi paneer curd'],
  ['Kirana', 'Groceries', 'kirana ration atta blinkit zepto bigbasket dmart grocery groceries'],
  ['Petrol', 'Travel', 'petrol diesel fuel cng'],
  ['Auto & cab', 'Travel', 'auto cab uber ola rapido taxi rickshaw'],
  ['Bus & train', 'Travel', 'bus train metro irctc'],
  ['Clothes', 'Shopping', 'clothes kapde shirt jeans shoes myntra'],
  ['Electronics', 'Shopping', 'charger earphones headphones laptop'],
  ['', 'Shopping', 'amazon flipkart meesho'],
  ['Electricity', 'Bills', 'electricity bijli light'],
  ['Mobile & internet', 'Bills', 'recharge wifi internet broadband jio airtel'],
  ['Gas', 'Bills', 'gas cylinder'],
  ['EMI', 'Bills', 'emi'],
  ['', 'Rent', 'rent kiraya'],
  ['Medicine', 'Health', 'medicine medicines dawai dawa pharmacy'],
  ['Doctor', 'Health', 'doctor hospital clinic'],
  ['Movies', 'Fun', 'movie movies cinema pvr'],
  ['Subscriptions', 'Fun', 'netflix hotstar spotify'],
  ['Trips', 'Fun', 'trip'],
  ['Fees', 'Education', 'fees tuition'],
  ['Books', 'Education', 'book books kitab'],
  ['', 'Salary', 'salary'],
]
export const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean)

/** Best category for some text: what this person chose last time, then category names, then common words. */
export function guessCategory(text: string, categories: Category[], history: Pick<Tx, 'note' | 'categoryId'>[]): Category | undefined {
  const typed = words(text)
  if (!typed.length) return
  const key = typed.join(' ')
  const byId = new Map(categories.map((c) => [c.id, c]))
  for (const t of history) if (byId.has(t.categoryId) && words(t.note).join(' ') === key) return byId.get(t.categoryId)

  // "Other" exists for both types and says nothing, so it is never a match by name.
  const named = categories.filter((c) => c.name !== 'Other' && words(c.name).every((w) => typed.includes(w)))
  if (named.length) return named.find((c) => c.parentId) ?? named[0]

  for (const [sub, main, list] of hints) {
    if (!list.split(' ').some((w) => typed.includes(w))) continue
    const parent = categories.find((c) => !c.parentId && c.name === main)
    const found = categories.find((c) => c.parentId && c.name === sub) ?? parent
    if (found) return found
  }
}

/** Reads "chai 20", "500 petrol" or "kal auto rs 80". With several numbers, the last is the amount. */
export function parseQuick(text: string) {
  const parts = text.trim().split(/\s+/)
  let amount: number | null = null
  for (let i = parts.length - 1; i >= 0 && amount === null; i--) {
    const m = /^(?:₹|rs\.?)?(\d[\d,]*(?:\.\d{1,2})?)(?:rs\.?|₹|\/-)?$/i.exec(parts[i])
    amount = m && parseAmount(m[1])
    if (amount !== null) parts.splice(i, 1)
  }
  let date = today()
  const day = parts.findIndex((p) => /^(kal|yesterday)$/i.test(p))
  if (day >= 0) {
    parts.splice(day, 1)
    const y = new Date()
    y.setDate(y.getDate() - 1)
    date = today(y)
  }
  const note = parts.filter((p) => !/^(₹|rs\.?)$/i.test(p)).join(' ').slice(0, 120)
  return { amount, note, date }
}
