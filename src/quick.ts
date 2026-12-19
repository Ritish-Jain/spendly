import type { Category, Tx } from './db'
import { parseAmount, timeNow, today } from './lib'
import { categoryName } from './prefs'

// NFC, because the same Hindi letter can be typed as one character or two.
export const words = (s: string) => s.normalize('NFC').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean)

// Words people type, and the starter category each belongs to: [subcategory or '', main category, words].
const hints = ([
  ['Chai & snacks', 'Food', 'chai tea coffee samosa snacks snack nashta biscuit juice vadapav maggi चाय कॉफी समोसा नाश्ता'],
  ['Restaurant', 'Food', 'restaurant dinner lunch breakfast dhaba cafe pizza biryani thali khana hotel खाना'],
  ['Online order', 'Food', 'zomato swiggy'],
  ['Vegetables & fruit', 'Groceries', 'sabzi sabji vegetables vegetable fruit fruits phal सब्ज़ी सब्जी फल'],
  ['Milk', 'Groceries', 'milk doodh dahi paneer curd दूध दही पनीर'],
  ['Kirana', 'Groceries', 'kirana ration atta blinkit zepto bigbasket dmart grocery groceries किराना राशन आटा'],
  ['Petrol', 'Travel', 'petrol diesel fuel cng पेट्रोल डीज़ल डीजल'],
  ['Auto & cab', 'Travel', 'auto cab uber ola rapido taxi rickshaw ऑटो टैक्सी रिक्शा'],
  ['Bus & train', 'Travel', 'bus train metro irctc बस ट्रेन मेट्रो'],
  ['Clothes', 'Shopping', 'clothes kapde shirt jeans shoes myntra कपड़े जूते'],
  ['Electronics', 'Shopping', 'charger earphones headphones laptop'],
  ['', 'Shopping', 'amazon flipkart meesho'],
  ['Electricity', 'Bills', 'electricity bijli light बिजली'],
  ['Mobile & internet', 'Bills', 'recharge wifi internet broadband jio airtel रिचार्ज'],
  ['Gas', 'Bills', 'gas cylinder गैस सिलेंडर'],
  ['EMI', 'Bills', 'emi'],
  ['', 'Rent', 'rent kiraya किराया'],
  ['Medicine', 'Health', 'medicine medicines dawai dawa pharmacy दवा दवाई'],
  ['Doctor', 'Health', 'doctor hospital clinic डॉक्टर अस्पताल'],
  ['Movies', 'Fun', 'movie movies cinema pvr फ़िल्म फिल्म'],
  ['Subscriptions', 'Fun', 'netflix hotstar spotify'],
  ['Trips', 'Fun', 'trip'],
  ['Fees', 'Education', 'fees tuition फ़ीस फीस'],
  ['Books', 'Education', 'book books kitab किताब किताबें'],
  ['', 'Salary', 'salary सैलरी वेतन'],
] as [string, string, string][]).map(([sub, main, list]) => [sub, main, words(list)] as const)

/** Best category for some text: what this person chose last time, then category names, then common words. */
export function guessCategory(text: string, categories: Category[], history: Pick<Tx, 'note' | 'categoryId'>[]): Category | undefined {
  const typed = words(text)
  if (!typed.length) return
  const key = typed.join(' ')
  const byId = new Map(categories.map((c) => [c.id, c]))
  for (const t of history) if (byId.has(t.categoryId) && words(t.note).join(' ') === key) return byId.get(t.categoryId)

  // "Other" exists for both types and says nothing, so it is never a match by name.
  const named = categories.filter((c) => c.name !== 'Other' && [c.name, categoryName(c.name)].some((n) => words(n).every((w) => typed.includes(w))))
  if (named.length) return named.find((c) => c.parentId) ?? named[0]

  for (const [sub, main, list] of hints) {
    if (!list.some((w) => typed.includes(w))) continue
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
    const m = /^(?:\p{Sc}|rs\.?|रु\.?)?(\d[\d,]*(?:\.\d{1,2})?)(?:rs\.?|रु\.?|\p{Sc}|\/-)?$/iu.exec(parts[i])
    amount = m && parseAmount(m[1])
    if (amount !== null) parts.splice(i, 1)
  }
  let date = today()
  const day = parts.findIndex((p) => /^(kal|yesterday|कल)$/i.test(p))
  if (day >= 0) {
    parts.splice(day, 1)
    const y = new Date()
    y.setDate(y.getDate() - 1)
    date = today(y)
  }
  const note = parts.filter((p) => !/^(\p{Sc}|rs\.?|रु\.?|रुपये)$/iu.test(p)).join(' ').slice(0, 120)
  return { amount, note, date, time: day < 0 ? timeNow() : undefined }
}
