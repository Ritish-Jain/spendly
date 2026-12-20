import { useSyncExternalStore } from 'react'
import { hi, hiCategories } from './hi'

export const dateStyles = ['dmy-text', 'mdy-text', 'dmy', 'mdy', 'ymd'] as const
type DateStyle = (typeof dateStyles)[number]
type Clock = '12' | '24'
type Numbers = 'indian' | 'western'
/** spends, udhaar: which parts of the app are shown. Hiding one never touches its entries. */
export interface Prefs { region: string; currency: string; language: 'en' | 'hi'; date: DateStyle; clock: Clock; numbers: Numbers; spends: boolean; udhaar: boolean }

/** Currency, phone code, longest local mobile number, date, clock and digit grouping usual in each country. */
const usual: Record<string, [string, string, number, DateStyle, Clock, Numbers]> = {
  IN: ['INR', '91', 10, 'dmy-text', '12', 'indian'],
  AU: ['AUD', '61', 9, 'dmy-text', '12', 'western'],
  BD: ['BDT', '880', 10, 'dmy-text', '12', 'indian'],
  CA: ['CAD', '1', 10, 'mdy-text', '12', 'western'],
  DE: ['EUR', '49', 11, 'dmy-text', '24', 'western'],
  FR: ['EUR', '33', 9, 'dmy-text', '24', 'western'],
  GB: ['GBP', '44', 10, 'dmy-text', '24', 'western'],
  IE: ['EUR', '353', 9, 'dmy-text', '24', 'western'],
  JP: ['JPY', '81', 10, 'ymd', '24', 'western'],
  KE: ['KES', '254', 9, 'dmy-text', '12', 'western'],
  LK: ['LKR', '94', 9, 'dmy-text', '12', 'western'],
  MY: ['MYR', '60', 10, 'dmy-text', '12', 'western'],
  NP: ['NPR', '977', 10, 'dmy-text', '12', 'indian'],
  NZ: ['NZD', '64', 10, 'dmy-text', '12', 'western'],
  PK: ['PKR', '92', 10, 'dmy-text', '12', 'indian'],
  QA: ['QAR', '974', 8, 'dmy-text', '12', 'western'],
  SA: ['SAR', '966', 9, 'dmy-text', '12', 'western'],
  SG: ['SGD', '65', 8, 'dmy-text', '12', 'western'],
  AE: ['AED', '971', 9, 'dmy-text', '12', 'western'],
  US: ['USD', '1', 10, 'mdy-text', '12', 'western'],
  ZA: ['ZAR', '27', 9, 'dmy-text', '24', 'western'],
}
export const regions = Object.keys(usual)
// Amounts keep two decimals, so currencies that need three (such as KWD) are not offered.
export const currencies = [...new Set([...Object.values(usual).map((u) => u[0]), 'CHF', 'CNY', 'HKD', 'IDR', 'THB'])]
/** Country code and longest local number, for turning a saved phone number into a WhatsApp link. */
export const dialling = () => ({ code: usual[prefs.region][1], digits: usual[prefs.region][2] })

export function regionDefaults(region: string): Omit<Prefs, 'language' | 'spends' | 'udhaar'> {
  const [currency, , , date, clock, numbers] = usual[region]
  return { region, currency, date, clock, numbers }
}

/** Keeps the valid parts of anything stored or restored, and fills the rest from the country. */
function clean(raw: any): Prefs {
  const one = <T,>(v: any, list: readonly T[], fallback: T) => (list.includes(v) ? (v as T) : fallback)
  const base = regionDefaults(one(raw?.region, regions, 'IN'))
  const spends = raw?.spends !== false
  return {
    region: base.region,
    currency: one(raw?.currency, currencies, base.currency),
    language: one(raw?.language, ['en', 'hi'] as const, 'en'),
    date: one(raw?.date, dateStyles, base.date),
    clock: one(raw?.clock, ['12', '24'] as const, base.clock),
    numbers: one(raw?.numbers, ['indian', 'western'] as const, base.numbers),
    spends,
    // One part always stays, or the app would be empty.
    udhaar: raw?.udhaar !== false || !spends,
  }
}
function load() {
  try { return clean(JSON.parse(localStorage.getItem('prefs')!)) } catch { return clean(null) }
}

export let prefs: Prefs = load()
const listeners = new Set<() => void>()
export function setPrefs(change: Partial<Prefs>) {
  prefs = clean({ ...prefs, ...change })
  try { localStorage.setItem('prefs', JSON.stringify(prefs)) } catch { /* still applies until the app closes */ }
  showLanguage()
  listeners.forEach((f) => f())
}
/** Tells the browser and screen readers which language the page is in. */
export const showLanguage = () => { if (typeof document !== 'undefined') document.documentElement.lang = prefs.language }
const subscribe = (f: () => void) => { listeners.add(f); return () => void listeners.delete(f) }
export const usePrefs = () => useSyncExternalStore(subscribe, () => prefs)

export type Text = keyof typeof hi
/** The text in the chosen language, with {name} style gaps filled in. */
export function t(text: Text, values: Record<string, string | number> = {}): string {
  return (prefs.language === 'hi' ? hi[text] : text).replace(/\{(\w+)\}/g, (_, k) => String(values[k]))
}
export const categoryName = (name: string) => (prefs.language === 'hi' && hiCategories[name]) || name
