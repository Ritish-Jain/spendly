const number = '(?:\\d+\\.?\\d*|\\.\\d+)'
const whole = new RegExp(`^−?${number}(?:[+−×÷]${number})*$`)
const partial = new RegExp(`^−?(?:${number}[+−×÷])*(?:\\d+\\.?\\d*|\\.\\d*)?$`)

/** The sum after one more key, or unchanged when the key does not fit there. A second sign replaces the first. */
export function pressKey(sum: string, key: string) {
  const next = (/[+−×÷]/.test(key) ? sum.replace(/[+−×÷]$/, '') : sum) + key
  return next.length <= 60 && partial.test(next) ? next : sum
}
/** Text from a real keyboard, or null when it is not a sum. */
export function readSum(text: string) {
  const sum = text.replace(/[\s,]/g, '').replace(/[*x]/gi, '×').replace(/\//g, '÷').replace(/-/g, '−')
  return partial.test(sum) ? sum : null
}
/** "120+45.50×2" in paise, × and ÷ first, or null when there is no answer. A sign at the end is still being typed. */
export function calculate(sum: string): number | null {
  const text = sum.replace(/[+−×÷]$/, '')
  if (!whole.test(text)) return null
  let total = 0, term = 0
  for (const [, sign, n] of (text[0] === '−' ? text : `+${text}`).matchAll(/([+−×÷])([\d.]+)/g)) {
    if (sign === '×') term *= +n
    else if (sign === '÷') term /= +n
    else { total += term; term = sign === '+' ? +n : -n }
  }
  // Cut tiny binary errors off first, so 1.005 × 1 is not rounded down. Adding 0 turns -0 into 0.
  const paise = Math.round(+((total + term) * 100).toFixed(4)) + 0
  return Number.isSafeInteger(paise) ? paise : null
}
