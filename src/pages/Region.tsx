import { Icon } from '../icons'
import { formatDate, formatTime, money, symbol, today } from '../lib'
import { currencies, dateStyles, prefs, regionDefaults, regions, setPrefs, t, type Prefs } from '../prefs'
import { Segmented } from '../ui'

const named = (type: 'region' | 'currency', codes: string[]) => {
  const names = new Intl.DisplayNames([prefs.language === 'hi' ? 'hi-IN' : 'en-IN'], { type })
  return codes.map((code) => [code, names.of(code) ?? code]).sort((a, b) => a[1].localeCompare(b[1], prefs.language))
}

export function Region() {
  const select = (id: string, label: string, value: string, options: string[][], onChange: (v: string) => void, help?: string) => (
    <div className="field">
      <label htmlFor={id}><span>{label}</span></label>
      <select id={id} value={value} aria-describedby={help && `${id}-help`} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
      {help && <small id={`${id}-help`}>{help}</small>}
    </div>
  )
  return (
    <>
      <header className="page-head">
        <a className="icon-btn" href="#/settings" aria-label={t('Back to Settings')}><Icon name="left" /></a>
        <h1>{t('Country and language')}</h1>
      </header>
      <section className="card">
        <h2>{t('Language')}</h2>
        <Segmented label={t('Language')} value={prefs.language} onChange={(language) => setPrefs({ language })} options={[['en', 'English'], ['hi', 'हिन्दी']]} />
      </section>
      <section className="card">
        {select('country', t('Country'), prefs.region, named('region', regions), (v) => setPrefs(regionDefaults(v)),
          t('This sets the currency, date and time below, and the phone code for WhatsApp.'))}
        {select('currency', t('Currency'), prefs.currency, named('currency', currencies).map(([code, name]) => [code, `${name} (${symbol(code)})`]), (currency) => setPrefs({ currency }),
          t('Only the sign changes. Your amounts stay the same.'))}
        {/* Each choice is shown as it will look. */}
        {select('date', t('Date'), prefs.date, dateStyles.map((s) => [s, formatDate(today(), true, s)]), (v) => setPrefs({ date: v as Prefs['date'] }))}
        {select('time', t('Time'), prefs.clock, [['12', formatTime('14:30', '12')], ['24', formatTime('14:30', '24')]], (v) => setPrefs({ clock: v as Prefs['clock'] }))}
        {select('numbers', t('Number style'), prefs.numbers, [['indian', money(1e7, 'indian')], ['western', money(1e7, 'western')]], (v) => setPrefs({ numbers: v as Prefs['numbers'] }))}
      </section>
    </>
  )
}
