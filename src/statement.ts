import type { Entry, Person } from './db'
import { fullDate, ledger, money, openDue, today, withRunningBalance } from './lib'
import { t } from './prefs'

// A4 at 150 dpi. Pages are drawn on a canvas so ₹, Hindi names and emoji come out as they look on screen.
const W = 1240, H = 1754, M = 90, ROW = 58
const FIRST = 560, NEXT = 220, BOTTOM = H - 110
const font = (size: number, weight = 400) => `${weight} ${size}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`

function fit(c: CanvasRenderingContext2D, text: string, width: number) {
  if (c.measureText(text).width <= width) return text
  const chars = [...text]
  while (chars.length && c.measureText(chars.join('') + '…').width > width) chars.pop()
  return chars.join('') + '…'
}

export function drawStatement(person: Person, entries: Entry[], trim: boolean): HTMLCanvasElement[] {
  const rows = withRunningBalance(entries).reverse()
  const { gave, got, balance } = ledger(entries)
  const due = openDue(entries)
  const pages: (typeof rows)[] = []
  for (let i = 0; i < rows.length || !pages.length;) {
    const room = Math.floor((BOTTOM - (pages.length ? NEXT : FIRST) - ROW) / ROW)
    pages.push(rows.slice(i, i + room))
    i += room
  }
  return pages.map((list, p) => {
    const top = p ? NEXT : FIRST
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = trim ? top + ROW * (list.length + 1) + 110 : H
    const c = canvas.getContext('2d')!
    const text = (s: string, x: number, y: number, f: string, color = '#182019', align: CanvasTextAlign = 'left', width = W) => {
      c.font = f; c.fillStyle = color; c.textAlign = align
      c.fillText(fit(c, s, width), x, y)
    }
    c.fillStyle = '#fff'
    c.fillRect(0, 0, W, canvas.height)
    text(t('Account statement'), M, 110, font(26, 600), '#5a655b')
    text(person.name, M, 165, font(46, 700), undefined, 'left', W - 2 * M - 260)
    text(fullDate(today()), W - M, 110, font(26), '#5a655b', 'right')
    if (!p) {
      c.fillStyle = '#14532d'
      c.beginPath(); c.roundRect(M, 215, W - 2 * M, 270, 28); c.fill()
      const head = t(balance > 0 ? '{name} has to pay' : balance < 0 ? 'To be paid to {name}' : 'All settled', { name: person.name })
      text(head, M + 40, 270, font(28), '#d3e6d8', 'left', W - 2 * M - 80)
      text(money(Math.abs(balance)), M + 40, 345, font(64, 700), '#fff', 'left', W - 2 * M - 80)
      if (due) text(t('Due {date}', { date: fullDate(due.due) }), W - M - 40, 270, font(28, 600), '#fff', 'right')
      text(t('Given {amount}', { amount: money(gave) }), M + 40, 435, font(30, 600), '#fff', 'left', 460)
      text(t('Received {amount}', { amount: money(got) }), W / 2 + 10, 435, font(30, 600), '#fff', 'left', 460)
    }
    const cols = { gave: 760, got: 955, balance: W - M }
    const label = font(24, 600)
    text(t('Date'), M, top, label, '#5a655b')
    text(t('Note'), M + 200, top, label, '#5a655b')
    text(t('Given'), cols.gave, top, label, '#5a655b', 'right')
    text(t('Received'), cols.got, top, label, '#5a655b', 'right')
    text(t('Balance'), cols.balance, top, label, '#5a655b', 'right')
    list.forEach((e, i) => {
      const y = top + ROW * (i + 1)
      c.fillStyle = '#e3e8e0'
      c.fillRect(M, y - 38, W - 2 * M, 2)
      text(fullDate(e.date), M, y, font(25))
      text(e.note || '-', M + 200, y, font(25), '#5a655b', 'left', 290)
      text(money(e.amount), e.type === 'gave' ? cols.gave : cols.got, y, font(25, 600), undefined, 'right', 180)
      text(money(e.after), cols.balance, y, font(25, 600), undefined, 'right', 185)
    })
    text(t('Made with Spendly'), M, canvas.height - 45, font(22), '#5a655b')
    text(t('Page {n} of {total}', { n: p + 1, total: pages.length }), W - M, canvas.height - 45, font(22), '#5a655b', 'right')
    return canvas
  })
}

const toBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('Could not draw the statement'))), type, 0.92))

/** A minimal PDF: one full-page JPEG per page. */
async function makePdf(pages: HTMLCanvasElement[]) {
  const parts: (string | Blob)[] = []
  const offsets: number[] = []
  let size = 0
  const put = (part: string | Blob) => { parts.push(part); size += typeof part === 'string' ? part.length : part.size }
  const object = (n: number, body: string, stream?: string | Blob) => {
    offsets[n] = size
    put(`${n} 0 obj\n${body}\n`)
    if (stream !== undefined) { put('stream\n'); put(stream); put('\nendstream\n') }
    put('endobj\n')
  }
  put('%PDF-1.4\n')
  object(1, '<< /Type /Catalog /Pages 2 0 R >>')
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`)
  for (const [i, page] of pages.entries()) {
    const n = 3 + i * 3
    const jpeg = await toBlob(page, 'image/jpeg')
    const draw = 'q 595 0 0 842 0 0 cm /I Do Q'
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /I ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`)
    object(n + 1, `<< /Length ${draw.length} >>`, draw)
    object(n + 2, `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.size} >>`, jpeg)
  }
  const start = size
  const line = (n: number) => `${String(offsets[n]).padStart(10, '0')} 00000 n \n`
  put(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map((_, i) => line(i + 1)).join('')}`)
  put(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`)
  return new Blob(parts, { type: 'application/pdf' })
}

export async function statementFiles(person: Person, entries: Entry[], kind: 'pdf' | 'image'): Promise<File[]> {
  const name = `${person.name.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'person'}-statement-${today()}`
  const pages = drawStatement(person, entries, kind === 'image')
  if (kind === 'pdf') return [new File([await makePdf(pages)], `${name}.pdf`, { type: 'application/pdf' })]
  const blobs = await Promise.all(pages.map((p) => toBlob(p, 'image/png')))
  return blobs.map((b, i) => new File([b], blobs.length > 1 ? `${name}-${i + 1}.png` : `${name}.png`, { type: 'image/png' }))
}
