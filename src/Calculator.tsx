import { useEffect, useRef, useState } from 'react'
import { calculate, pressKey, readSum } from './calc'
import { Icon } from './icons'
import { amountText } from './lib'
import { t, type Text } from './prefs'

const signs: Record<string, Text> = { '÷': 'Divide', '×': 'Multiply', '−': 'Minus', '+': 'Plus' }

/** Keys and the sum being typed. The answer, in paise, goes to the parent after every key. */
export function Calculator({ start = '', onAnswer }: { start?: string; onAnswer: (paise: number | null) => void }) {
  const [sum, setSum] = useState(() => readSum(start) ?? '')
  // After =, a number starts a new sum and a sign carries on with the answer.
  const [done, setDone] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  // This field opens no phone keyboard, so taking the focus also closes the one that was open.
  useEffect(() => input.current?.focus(), [])

  const change = (next: string) => {
    setSum(next)
    setDone(false)
    onAnswer(calculate(next))
  }
  const press = (key: string) => change(pressKey(done && /[\d.]/.test(key) ? '' : sum, key))
  const equals = () => {
    const answer = calculate(sum)
    if (answer === null) return
    change(amountText(answer).replace('-', '−'))
    setDone(true)
  }
  const key = (k: string) => <button key={k} type="button" className={k in signs ? 'sign' : undefined} aria-label={k in signs ? t(signs[k]) : undefined} onClick={() => press(k)}>{k}</button>
  return (
    <div className="calc" role="group" aria-label={t('Calculator')}>
      <input ref={input} data-autofocus inputMode="none" autoComplete="off" aria-label={t('Calculation')} placeholder="0" value={sum}
        onChange={(e) => { const next = readSum(e.target.value); if (next !== null && next.length <= 60) change(next) }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); equals() } }} />
      <button type="button" className="sign" aria-label={t('Clear')} onClick={() => change('')}>C</button>
      <button type="button" className="sign" aria-label={t('Remove last')} onClick={() => change(sum.slice(0, -1))}><Icon name="back" /></button>
      {['÷', '×', '7', '8', '9', '−', '4', '5', '6', '+', '1', '2', '3'].map(key)}
      <button type="button" className="equals" aria-label={t('Equals')} onClick={equals}>=</button>
      {['0', '.'].map(key)}
    </div>
  )
}
