import { test, type Page } from '@playwright/test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createRequire } from 'node:module'

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

/** Each check starts with an empty app, accepts confirm boxes, and fails on any page error. */
function check(name: string, run: (p: any) => Promise<void>, use: Parameters<typeof test.use>[0] = {}) {
  test.describe(() => {
    test.use(use)
    test(name, async ({ page }: { page: Page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('dialog', (d) => d.accept())
      await page.goto('/')
      await page.locator('h1').waitFor()
      await run(page)
      assert.deepEqual(errors, [], 'page errors')
    })
  })
}

const text = (p) => p.evaluate(() => document.body.innerText.replace(/\s+/g, ' '))
const has = async (p, t) => {
  try {
    await p.waitForFunction((t) => document.body.innerText.replace(/\s+/g, ' ').includes(t), t, {
      timeout: 5000,
    })
  } catch {
    throw Error(`missing "${t}" in: ${(await text(p)).slice(0, 200)}`)
  }
}
const go = (p, h) =>
  p.evaluate((h) => {
    location.hash = h
  }, h)
const D = (p) => p.locator('dialog')
const closed = (p) => D(p).waitFor({ state: 'detached', timeout: 5000 })
const openAdd = async (p) => {
  await p.click('.fab')
  await D(p).waitFor()
}
const save = (p) => D(p).getByRole('button', { name: 'Save' }).click()
const addTx = async (p, amt, cat, note = '', type = 'Expense') => {
  await openAdd(p)
  await D(p).getByRole('button', { name: type, exact: true }).click()
  await D(p).locator('.amount-field input').fill(amt)
  await D(p).locator('.chips button', { hasText: cat }).first().click()
  await D(p).locator('.grow input').fill(note)
  await save(p)
  await closed(p)
}
const addPerson = async (p, name, amt = '', dir = 'I gave', phone = '') => {
  await go(p, '#/udhaar')
  await p.getByRole('button', { name: 'Add person' }).first().click()
  await D(p).getByLabel('Name').fill(name)
  await D(p).locator('[type=tel]').fill(phone)
  await D(p).getByRole('button', { name: dir }).click()
  await D(p).locator('.amount-field input').fill(amt)
  await save(p)
  await closed(p)
  await p.locator('h1', { hasText: name.trim() }).waitFor()
}
const count = (p, s) =>
  p.evaluate(
    (s) =>
      new Promise((ok) => {
        const r = indexedDB.open('spendly')
        r.onsuccess = () => {
          const q = r.result.transaction(s).objectStore(s).count()
          q.onsuccess = () => {
            r.result.close()
            ok(q.result)
          }
        }
      }),
    s,
  )
const seed = (p, o) =>
  p.evaluate(
    (o) =>
      new Promise((ok, no) => {
        const r = indexedDB.open('spendly')
        r.onsuccess = () => {
          const t = r.result.transaction(Object.keys(o), 'readwrite')
          for (const k in o) for (const v of o[k]) t.objectStore(k).put(v)
          t.oncomplete = () => {
            r.result.close()
            ok()
          }
          t.onerror = () => no(t.error)
        }
      }),
    o,
  )
const fits = async (p, n) => {
  const w: any = await p.evaluate(() => {
    const bad = [...document.querySelectorAll('main *, .tabs *, dialog *')].filter((e) => {
      const r = e.getBoundingClientRect()
      return r.width && r.right > innerWidth + 1
    })
    return [
      document.documentElement.scrollWidth - innerWidth,
      bad.slice(0, 3).map((e) => e.tagName + '.' + e.className),
    ]
  })
  assert(w[0] <= 0 && !w[1].length, `${n} overflows: ${JSON.stringify(w)}`)
}
const iso = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

check('add, edit, delete transaction', async (p) => {
  await addTx(p, '100.25', 'Food', 'tea')
  await has(p, '₹100.25')
  await p.locator('.row').first().click()
  await D(p).locator('.amount-field input').fill('200')
  await save(p)
  await closed(p)
  await has(p, '₹200')
  await p.locator('.row').first().click()
  await D(p).getByRole('button', { name: 'Delete' }).click()
  await closed(p)
  await has(p, 'No spends yet')
})
check('a deleted spend or udhaar entry can be brought back', async (p) => {
  await addTx(p, '75', 'Food', 'tea')
  const before = await rows(p, 'txs')
  const undo = p.locator('.undo button')
  const remove = async () => {
    await p.locator('.row', { hasText: '₹75' }).first().click()
    await D(p).getByRole('button', { name: 'Delete' }).click()
    await closed(p)
    await has(p, 'Entry deleted')
  }
  await remove()
  assert.equal(await count(p, 'txs'), 0)
  await undo.click()
  await has(p, '₹75')
  await undo.waitFor({ state: 'detached' })
  assert.deepEqual(await rows(p, 'txs'), before)
  // The offer ends when the page changes.
  await remove()
  await go(p, '#/stats')
  await undo.waitFor({ state: 'detached' })

  await addPerson(p, 'Rahul', '75')
  const entry = await rows(p, 'entries')
  await remove()
  assert.equal(await count(p, 'entries'), 0)
  await undo.click()
  await has(p, 'You will get ₹75')
  assert.deepEqual(await rows(p, 'entries'), entry)
})
check('home: spend per day after coming bills, 80% warning, next 7 days', async (p) => {
  await p.clock.setFixedTime('2026-03-22T10:00:00+05:30')
  await seed(p, {
    categories: [{ id: 1, name: 'Food', emoji: '🍽️', type: 'expense', parentId: 0, budget: 500000 }],
    txs: [
      { id: 1, type: 'expense', amount: 400000, categoryId: 1, date: '2026-03-02', note: 'party' },
      { id: 2, type: 'income', amount: 1000000, categoryId: 11, date: '2026-03-01', note: '' },
    ],
    recurring: [
      { id: 1, type: 'expense', amount: 100000, categoryId: 6, note: 'room', every: 'month', start: '2026-03-25', done: 0 },
      { id: 2, type: 'expense', amount: 20000, categoryId: 8, note: 'later', every: 'month', start: '2026-04-20', done: 0 },
    ],
  })
  await p.reload()
  // 10,000 - 4,000 in the bank - 1,000 to come, over 22 to 31 March.
  await has(p, 'You can spend ₹500 a day, after ₹1,000 of repeat entries')
  await has(p, 'Next 7 days')
  await has(p, 'room')
  assert.ok(!(await text(p)).includes('later'))
  await has(p, '₹1,000 left of ₹5,000 · 80% used')
  await p.locator('.budgets .meter.near').waitFor()
})
check('home asks for a backup when there is none or it is old', async (p) => {
  await p.clock.setFixedTime('2026-03-01T10:00:00+05:30')
  const tx = (id) => ({ id, type: 'expense', amount: 100, categoryId: 1, date: '2026-03-01', note: '' })
  await seed(p, { txs: Array.from({ length: 9 }, (_, i) => tx(i + 1)) })
  await p.reload()
  await has(p, 'Recent')
  assert.equal(await p.locator('.backup').count(), 0)
  await seed(p, { txs: [tx(10)] })
  await p.reload()
  await has(p, 'You have not saved a backup yet')
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Save backup' }).click()])
  const file = JSON.parse(readFileSync(await dl.path(), 'utf8'))
  assert.equal(file.txs.length, 10)
  assert.ok(file.settings.some((s) => s.key === 'lastBackup'))
  await p.locator('.backup').waitFor({ state: 'detached' })
  await p.clock.setFixedTime('2026-03-14T10:00:00+05:30')
  await p.reload()
  await has(p, 'Recent')
  assert.equal(await p.locator('.backup').count(), 0)
  await p.clock.setFixedTime('2026-03-15T10:00:00+05:30')
  await p.reload()
  await has(p, 'Last backup: 14 days ago')
})
check('a new person sees what the app does, until the first entry', async (p) => {
  await has(p, 'See where your money goes')
  await p.locator('.quick input').fill('chai 20')
  await p.locator('.quick button').first().click()
  await has(p, 'Added ₹20')
  await p.locator('.welcome').waitFor({ state: 'detached' })
})
check('a shared link has a preview with a real image', async (p) => {
  const html = await (await p.request.get('/')).text()
  for (const tag of ['og:title', 'og:description', 'og:image']) assert.ok(html.includes(`property="${tag}"`), tag)
  const image = await p.request.get(new URL(/og:image" content="([^"]+)/.exec(html)![1]).pathname)
  assert.equal(image.headers()['content-type'], 'image/png')
})
const keys = async (p, text) => { for (const k of text) await D(p).locator('.calc button', { hasText: k }).click() }
check('calculator fills the amount, for spends and udhaar', async (p) => {
  await openAdd(p)
  const amount = D(p).locator('.amount-field input'), open = D(p).getByRole('button', { name: 'Calculator' })
  await amount.fill('100')
  await open.click()
  await keys(p, '+45.5×2')
  assert.equal(await amount.inputValue(), '191')
  // = keeps the answer: a sign carries on with it, a number starts again.
  await keys(p, '=−1')
  assert.equal(await amount.inputValue(), '190')
  await keys(p, '=7')
  assert.equal(await amount.inputValue(), '7')
  // Enter works out the sum and does not save the form.
  await D(p).getByLabel('Calculation').fill('12*3')
  await D(p).getByLabel('Calculation').press('Enter')
  assert.equal(await D(p).getByLabel('Calculation').inputValue(), '36')
  await fits(p, 'calculator in the form')
  // Nothing to save when the answer is not an amount.
  await keys(p, '−90')
  assert.equal(await amount.inputValue(), '')
  await D(p).locator('.tiles > button').first().click()
  await save(p)
  await has(p, 'Write an amount')
  await D(p).getByRole('button', { name: 'Clear' }).click()
  await keys(p, '20+5')
  await D(p).getByRole('button', { name: 'Remove last' }).click()
  await keys(p, '2.25')
  await save(p)
  await closed(p)
  assert.equal((await rows(p, 'txs'))[0].amount, 2225)

  await addPerson(p, 'Rahul')
  await p.getByRole('button', { name: 'I gave' }).click()
  await open.click()
  await keys(p, '900÷4')
  await save(p)
  await closed(p)
  await has(p, 'You will get ₹225')
})
check('calculator on Home works alone, and can add the answer as a spend', async (p) => {
  await p.getByRole('button', { name: 'Calculator' }).click()
  const add = D(p).getByRole('button', { name: 'Add as spend' }), answer = D(p).locator('output')
  assert.ok(await add.isDisabled())
  await keys(p, '5−8')
  assert.equal(await answer.innerText(), '-₹3')
  assert.ok(await add.isDisabled())
  await keys(p, 'C1250×3')
  assert.equal(await answer.innerText(), '₹3,750')
  await fits(p, 'calculator')
  await p.keyboard.press('Escape')
  await closed(p)
  assert.equal(await count(p, 'txs'), 0)
  await p.getByRole('button', { name: 'Calculator' }).click()
  await keys(p, '99.99+1')
  await add.click()
  await D(p).locator('.tiles > button').first().click()
  await save(p)
  await closed(p)
  await has(p, '₹100.99')
})
check('changing expense to income needs a new category', async (p) => {
  await addTx(p, '100', 'Food')
  await p.locator('.row').first().click()
  await D(p).getByRole('button', { name: 'Income', exact: true }).click()
  await save(p)
  await has(p, 'Choose a category')
  await D(p).locator('.chips button', { hasText: 'Salary' }).click()
  await save(p)
  await closed(p)
  await has(p, '+₹100')
})
check('double-tap Save adds one transaction', async (p) => {
  await openAdd(p)
  await D(p).locator('.amount-field input').fill('50')
  await D(p).locator('.chips button').first().click()
  await D(p)
    .getByRole('button', { name: 'Save' })
    .evaluate((b) => {
      b.click()
      b.click()
    })
  await closed(p)
  await p.waitForTimeout(200)
  assert.equal(await count(p, 'txs'), 1)
})
check('double-tap Save adds one person', async (p) => {
  await go(p, '#/udhaar')
  await p.getByRole('button', { name: 'Add person' }).first().click()
  await D(p).getByLabel('Name').fill('A')
  await D(p).locator('.amount-field input').fill('50')
  await D(p)
    .getByRole('button', { name: 'Save' })
    .evaluate((b) => {
      b.click()
      b.click()
    })
  await closed(p)
  await p.waitForTimeout(200)
  assert.equal(await count(p, 'people'), 1)
})
check('double-tap Save adds one udhaar entry', async (p) => {
  await addPerson(p, 'A', '500')
  await p.getByRole('button', { name: 'I received' }).click()
  await D(p).locator('.amount-field input').fill('50')
  await D(p)
    .getByRole('button', { name: 'Save' })
    .evaluate((b) => {
      b.click()
      b.click()
    })
  await closed(p)
  await p.waitForTimeout(200)
  assert.equal(await count(p, 'entries'), 2)
})
check('bad amounts are refused', async (p) => {
  await openAdd(p)
  await D(p).locator('.chips button').first().click()
  for (const a of ['', '0', '-5', 'abc', '1.234', '99999999999']) {
    await D(p).locator('.amount-field input').fill(a)
    await save(p)
    await has(p, 'Write an amount, like 250')
  }
  assert.equal(await count(p, 'txs'), 0)
})
check('future date is refused', async (p) => {
  await openAdd(p)
  await D(p).locator('.chips button').first().click()
  await D(p).locator('.amount-field input').fill('5')
  await D(p).locator('[type=date]').fill('2099-01-01')
  await save(p)
  await p.waitForTimeout(200)
  assert.equal(await count(p, 'txs'), 0)
})
check('blank person name is refused', async (p) => {
  await go(p, '#/udhaar')
  await p.getByRole('button', { name: 'Add person' }).first().click()
  await D(p).getByLabel('Name').fill('   ')
  await save(p)
  await p.waitForTimeout(200)
  assert.equal(await count(p, 'people'), 0)
})
check('lend, part return, over-return, settle', async (p) => {
  await addPerson(p, 'Rahul', '5000', 'I gave', '9876543210')
  const rec = async (a) => {
    await p.getByRole('button', { name: 'I received' }).click()
    await D(p).locator('.amount-field input').fill(a)
    await save(p)
    await closed(p)
  }
  await rec('1999.50')
  await has(p, 'You will get ₹3,000.50')
  await rec('3500')
  await has(p, 'You will give ₹499.50')
  await p.getByRole('button', { name: 'Clear full amount' }).click()
  await save(p)
  await closed(p)
  await has(p, 'All clear')
  assert.equal(await p.getByText('Clear full').count(), 0)
})
check('udhaar does not touch spending', async (p) => {
  await addTx(p, '100', 'Food')
  await addPerson(p, 'R', '5000')
  await go(p, '#/')
  await has(p, 'Spent in')
  await has(p, '₹100')
  await has(p, 'You will get ₹5,000')
  await has(p, 'Bank balance -₹100')
})
check('bank balance is all income minus all spends', async (p) => {
  const big = async (v) => { await go(p, '#/'); await p.locator('.big', { hasText: v }).waitFor(); assert.equal(await p.locator('.big').innerText(), v) }
  await big('₹0')
  await addTx(p, '500.25', 'Food', 'lunch')
  await big('-₹500.25')
  assert.ok(!(await text(p)).includes('You can spend'))
  await addTx(p, '8000', 'Salary', '', 'Income')
  await big('₹7,499.75')
  // Other months count too, and udhaar does not.
  await seed(p, { txs: [{ type: 'income', amount: 100000, categoryId: 11, date: '2020-01-05', note: 'old' }, { type: 'expense', amount: 25000, categoryId: 1, date: '2020-02-05', note: 'old' }] })
  await p.reload()
  await big('₹8,249.75')
  await addPerson(p, 'Rahul', '2000')
  await big('₹8,249.75')
  await p.locator('.row', { hasText: 'lunch' }).click()
  await D(p).getByRole('button', { name: 'Delete' }).click()
  await closed(p)
  await big('₹8,750')
  await p.locator('.undo button').click()
  await big('₹8,249.75')
})
check('spends and udhaar can be turned off, and their entries stay', async (p) => {
  const tabs = () => p.locator('.tabs a').allInnerTexts()
  const part = (name) => p.getByRole('switch', { name })
  await addTx(p, '1000', 'Salary', '', 'Income')
  await addTx(p, '40', 'Food', 'lunch')
  await addPerson(p, 'Rahul', '300')
  const before = [await rows(p, 'txs'), await rows(p, 'entries'), await rows(p, 'people')]

  await go(p, '#/settings')
  await part('Udhaar').uncheck()
  assert.ok(await part('Spends').isDisabled())
  assert.deepEqual(await tabs(), ['Home', 'Spends', 'Stats'])
  await p.reload()
  assert.equal(await part('Udhaar').isChecked(), false)
  // An old link opens Home.
  await go(p, '#/udhaar/1')
  await has(p, 'Bank balance ₹960')
  assert.ok(!/You will get|Rahul/.test(await text(p)))

  await go(p, '#/settings')
  await part('Udhaar').check()
  await part('Spends').uncheck()
  assert.ok(await part('Udhaar').isDisabled())
  assert.deepEqual(await tabs(), ['Home', 'Udhaar'])
  assert.ok(!/Categories and budgets|Repeat entries/.test(await text(p)))
  await go(p, '#/stats')
  await has(p, 'You will get ₹300')
  assert.ok(!/Recent|lunch|Quick add/.test(await text(p)))
  assert.equal(await p.locator('.quick').count(), 0)
  await fits(p, 'only udhaar')
  await p.click('.fab')
  await D(p).getByLabel('Name').fill('Priya')
  await save(p)
  await closed(p)
  await p.locator('h1', { hasText: 'Priya' }).waitFor()

  // A spends file turns spends back on, so what it added can be seen.
  await importFile(p, `Date,Amount,Note\n${iso()},5,toffee`)
  await D(p).locator('.btn.primary').click()
  await closed(p)
  assert.ok(await part('Spends').isChecked())
  assert.deepEqual(await tabs(), ['Home', 'Spends', 'Udhaar', 'Stats'])
  await go(p, '#/')
  await has(p, 'lunch')
  const after = [await rows(p, 'txs'), await rows(p, 'entries'), await rows(p, 'people')]
  before.forEach((list, i) => list.forEach((row) => assert.deepEqual(after[i].find((r) => r.id === row.id), row)))
})
check('categories: add, subcategory, use, blocked delete, free delete', async (p) => {
  await go(p, '#/categories')
  await p.locator('.page-head').getByRole('button', { name: 'Add', exact: true }).click()
  await D(p).getByLabel('Name').fill('Pets')
  await save(p)
  await closed(p)
  await p.locator('.row', { hasText: 'Pets' }).click()
  await p.getByRole('button', { name: 'Add subcategory' }).click()
  await D(p).getByLabel('Name').fill('Vet')
  await save(p)
  await D(p).getByRole('button', { name: 'Vet' }).waitFor()
  await D(p).getByLabel('Close').click()
  await openAdd(p)
  await D(p).locator('.amount-field input').fill('70')
  await D(p).locator('.chips button', { hasText: 'Pets' }).click()
  await D(p).locator('.subs button', { hasText: 'Vet' }).click()
  await save(p)
  await closed(p)
  await p.locator('.row', { hasText: 'Pets' }).click()
  await D(p).getByRole('button', { name: 'Delete' }).click()
  await has(p, 'you cannot delete it')
  await D(p).getByLabel('Close').click()
  await p.locator('.row', { hasText: 'Fun' }).click()
  await D(p).getByRole('button', { name: 'Delete' }).click()
  await closed(p)
  assert.equal(await p.locator('.row', { hasText: 'Fun' }).count(), 0)
  await go(p, '#/stats')
  await has(p, 'Vet ₹70')
  await go(p, '#/transactions')
  await has(p, 'Pets › Vet')
})

check('month picker and search', async (p) => {
  const d = new Date()
  const prev = iso(new Date(d.getFullYear(), d.getMonth() - 1, 5))
  await seed(p, { txs: [{ type: 'expense', amount: 7700, categoryId: 1, date: prev, note: 'OldThing' }] })
  // Written past Dexie, which would otherwise reuse the list Home has already read.
  await p.reload()
  await go(p, '#/transactions')
  await has(p, 'No entry in this month')
  assert(await p.getByLabel('Next month').isDisabled())
  await p.getByLabel('Previous month').click()
  await has(p, 'OldThing')
  await p.getByLabel('Next month').click()
  await p.getByLabel('Search all months').fill('OLDTH')
  await has(p, 'OldThing')
  await p.getByLabel('Search all months').fill('zz')
  await has(p, 'Nothing found')
})
check('search finds an entry just added, without a reload', async (p) => {
  await has(p, 'Bank balance ₹0')
  await addTx(p, '35', 'Food', 'FreshThing')
  await go(p, '#/transactions')
  await p.getByLabel('Search all months').fill('freshth')
  await has(p, 'FreshThing')
})
check('stats keeps up with months older than its window', async (p) => {
  await go(p, '#/stats')
  for (let i = 0; i < 14; i++) await p.getByLabel('Previous month').click()
  await has(p, 'No spends in this month')
  assert.equal(await p.locator('.columns [aria-pressed=true]').count(), 1)
  for (let i = 0; i < 14; i++) await p.getByLabel('Next month').click()
  assert(await p.getByLabel('Next month').isDisabled())
})
check('bad links do not break the app', async (p) => {
  for (const h of ['#/udhaar/999', '#/udhaar/abc', '#/nope']) {
    await go(p, h)
    await p.waitForTimeout(300)
    assert((await text(p)).length > 40 && (await p.locator('.tabs').count()), h + ' blank')
    if (h.includes('udhaar')) await has(p, 'This person was deleted')
  }
})
check('a page change while the app is starting is not missed', async (p) => {
  await p.addInitScript(() => {
    const add = window.addEventListener
    window.addEventListener = function (type, ...rest) {
      // Change the address after the first render but before the app listens for changes.
      if (type === 'hashchange') history.replaceState(null, '', '#/settings')
      return add.call(this, type, ...rest)
    }
  })
  await p.reload()
  await p.locator('h1', { hasText: 'Settings' }).waitFor()
})
check('markup in names stays text', async (p) => {
  await addPerson(p, '<img src=x onerror=window.X=1>', '5')
  await p.waitForTimeout(200)
  assert.equal(await p.evaluate(() => (window as any).X), undefined)
})
check('backup restores all; broken files change nothing', async (p) => {
  await addTx(p, '12.34', 'Food', 'keep')
  await addPerson(p, 'Rahul', '5000')
  await go(p, '#/settings')
  const [dl] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('button', { name: 'Save backup' }).click(),
  ])
  const json = readFileSync(await dl.path(), 'utf8'),
    b = JSON.parse(json)
  const up = (s) =>
    p
      .locator('[type=file][accept^=".json"]')
      .setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(s) })
  const mut = (f) => {
    const c = structuredClone(b)
    f(c)
    return JSON.stringify(c)
  }
  const bads = {
    junk: 'hello',
    amount: mut((c) => (c.txs[0].amount = -1)),
    orphan: mut((c) => (c.entries[0].personId = 77)),
    emptyName: mut((c) => (c.people[0].name = '')),
    badDate: mut((c) => (c.txs[0].date = '2026-99-99')),
    dupId: mut((c) => c.people.push(c.people[0])),
  }
  const wrong = []
  for (const [k, s] of Object.entries(bads)) {
    await p.reload()
    await up(s)
    await p.waitForTimeout(350)
    const t = await text(p)
    if (!t.includes('not a Spendly')) wrong.push(k)
    if (t.includes('Backup loaded')) {
      await up(json)
      await p.waitForTimeout(200)
    }
  }
  assert.deepEqual(wrong, [], 'accepted or unclear error: ' + wrong)
  await seed(p, { people: [{ name: 'Extra', phone: '' }] })
  await up(json)
  await has(p, 'Backup loaded')
  assert.equal(await count(p, 'people'), 1)
  await go(p, '#/udhaar')
  await has(p, '₹5,000')
})
check('CSV is right and formula-safe', async (p) => {
  await addTx(p, '12.34', 'Food', '=1+1 "q", x')
  await go(p, '#/settings')
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Download.*CSV/ }).click()])
  const s = readFileSync(await dl.path(), 'utf8')
  assert(s.includes(`${iso()},expense,"Food","",12.34,"'=1+1 ""q"", x"`), s)
})
check('theme choice survives reload', async (p) => {
  await go(p, '#/settings')
  const bg = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor)
  await p.getByRole('button', { name: 'Dark' }).click()
  const d = await bg()
  await p.reload()
  await p.locator('h1').waitFor()
  assert.equal(await bg(), d)
  await p.getByRole('button', { name: 'Light' }).click()
  assert.notEqual(await bg(), d)
})
check('data survives reload', async (p) => {
  await addPerson(p, 'Stay', '10')
  await p.reload()
  await has(p, 'Stay')
})
check('sheet closes by Escape, backdrop and X', async (p) => {
  await openAdd(p)
  await p.keyboard.press('Escape')
  await closed(p)
  await openAdd(p)
  await p.mouse.click(160, 8)
  await closed(p)
  await openAdd(p)
  await D(p).getByLabel('Close').click()
  await closed(p)
})
const big = async (p) => {
  await seed(p, {
    txs: [
      {
        type: 'expense',
        amount: 999999999999,
        categoryId: 1,
        date: iso(),
        note: 'Averyveryverylongnotewithoutanyspaces'.repeat(3),
      },
      { type: 'income', amount: 999999999999, categoryId: 11, date: iso(), note: '' },
    ],
    people: [{ id: 1, name: 'Mahendrasinhvenkatanarasimharajuvaripeta Krishnamurthy', phone: '9876543210' }],
    entries: [
      { personId: 1, type: 'gave', amount: 999999999999, date: iso(), note: 'x'.repeat(120) },
      { personId: 1, type: 'got', amount: 99999999999, date: iso(), note: '' },
    ],
  })
  await p.reload()
  await p.locator('h1').waitFor()
}
check(
  'huge values and long names fit a 320px screen',
  async (p) => {
    await big(p)
    const bad = []
    for (const h of [
      '#/',
      '#/transactions',
      '#/stats',
      '#/udhaar',
      '#/udhaar/1',
      '#/settings',
      '#/categories',
      '#/recurring',
    ]) {
      await go(p, h)
      await p.waitForTimeout(250)
      try {
        if (h === '#/stats') await p.locator('summary').click()
        await fits(p, h)
      } catch (e) {
        bad.push(e.message)
      }
    }
    await go(p, '#/transactions')
    await p.getByRole('button', { name: 'Calendar' }).click()
    try {
      await fits(p, 'calendar')
    } catch (e) {
      bad.push(e.message)
    }
    await openAdd(p)
    try {
      await fits(p, 'sheet')
    } catch (e) {
      bad.push(e.message)
    }
    assert.deepEqual(bad, [])
  },
  { viewport: { width: 320, height: 600 } },
)
check('5000 transactions stay quick', async (p) => {
  const now = new Date()
  await seed(p, {
    txs: Array.from({ length: 5000 }, (_, i) => ({
      type: 'expense',
      amount: 100 + i,
      categoryId: 1 + (i % 10),
      date: iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (i % 900))),
      note: 'n' + i,
    })),
  })
  await p.reload()
  await p.locator('h1').waitFor()
  const ms = {}
  for (const [h, s] of [
    ['#/', '.row'],
    ['#/stats', '.bars li'],
    ['#/transactions', '.row'],
  ]) {
    const t = Date.now()
    await go(p, h)
    await p.locator(s).first().waitFor()
    ms[h] = Date.now() - t
  }
  const t = Date.now()
  await p.getByLabel('Search all months').fill('n')
  await p.waitForFunction(() => document.querySelectorAll('.row').length > 4000)
  ms.searchAll = Date.now() - t
  console.log('timings ms', JSON.stringify(ms))
  assert(Object.values(ms).every((x) => x < 1500))
})
for (const scheme of ['light', 'dark'])
  check(
    `accessibility, ${scheme}`,
    async (p) => {
      await addTx(p, '100', 'Food', 'tea')
      await addPerson(p, 'Rahul', '500', 'I gave', '9876543210')
      await addPerson(p, 'Priya', '50', 'I received')
      const out = []
      const run = async (n) => {
        await p.waitForTimeout(350)
        await p.evaluate(axe)
        const r = await p.evaluate(() => (window as any).axe.run())
        for (const v of r.violations)
          out.push(`${n}: ${v.id} [${v.impact}] ${v.nodes[0].target} x${v.nodes.length}`)
      }
      for (const h of [
        '#/',
        '#/transactions',
        '#/stats',
        '#/udhaar',
        '#/udhaar/1',
        '#/settings',
        '#/categories',
        '#/recurring',
        '#/region',
      ]) {
        await go(p, h)
        await run(h)
      }
      await go(p, '#/stats')
      await p.locator('.bars button').first().click()
      await run('stats category')
      await openAdd(p)
      await save(p)
      await run('sheet')
      await D(p).locator('.tiles > button', { hasText: 'Food' }).click()
      await run('subcategories')
      await p.keyboard.press('Escape')
      await closed(p)
      await importFile(p, 'Date,Amount,Category\n2026-01-05,100,Pets\n,5,')
      await D(p).waitFor()
      await run('import')
      assert.deepEqual(out, [])
    },
    { colorScheme: scheme },
  )

const quick = async (p, text) => {
  await go(p, '#/')
  await p.getByLabel('Quick add').fill(text)
  await p.locator('.quick').getByRole('button', { name: 'Add', exact: true }).click()
}
check('quick add saves, learns, and asks when unsure', async (p) => {
  await quick(p, 'chai 20')
  await has(p, 'Added ₹20 in Food › Chai & snacks')
  await quick(p, 'tiffin 60')
  await D(p).waitFor()
  assert.equal(await D(p).locator('.amount-field input').inputValue(), '60')
  await D(p).locator('.chips button', { hasText: 'Food' }).click()
  await save(p)
  await closed(p)
  await quick(p, 'tiffin 70')
  await has(p, 'Added ₹70 in Food')
  await p.getByRole('button', { name: 'Change' }).click()
  await D(p).getByRole('button', { name: 'Delete' }).click()
  await closed(p)
  await quick(p, 'salary 50000')
  await has(p, 'Added ₹50,000 in Salary')
  await has(p, 'Income this month ₹50,000')
  assert.equal(await count(p, 'txs'), 3)
})
check('double-tap quick add saves once', async (p) => {
  await p.getByLabel('Quick add').fill('chai 20')
  await p
    .locator('.quick button')
    .first()
    .evaluate((b) => {
      b.click()
      b.click()
    })
  await has(p, 'Added ₹20')
  assert.equal(await count(p, 'txs'), 1)
})
check('a note picks the category until one is chosen by hand', async (p) => {
  await openAdd(p)
  const on = () => D(p).locator('.chips [aria-pressed=true]').allInnerTexts()
  await D(p).getByLabel('Note').fill('petrol')
  assert.match((await on()).join(), /Travel.*Petrol/s)
  await D(p).locator('.chips button', { hasText: 'Shopping' }).click()
  await D(p).getByLabel('Note').fill('chai')
  assert.match((await on()).join(), /Shopping/)
})
check('recurring catches up once and continues on later dates', async (p) => {
  await p.clock.setFixedTime('2026-03-31T10:00:00+05:30')
  await p.reload()
  await openAdd(p)
  await D(p).locator('.amount-field input').fill('9000')
  await D(p).getByLabel('Note').fill('rent')
  await D(p).getByLabel('Date').fill('2026-01-31')
  await D(p).getByLabel('Repeat').selectOption('month')
  await save(p)
  await closed(p)
  assert.equal(await count(p, 'txs'), 3)
  await go(p, '#/recurring')
  await has(p, 'next 30 Apr 2026')
  await p.reload()
  await has(p, 'next 30 Apr 2026')
  assert.equal(await count(p, 'txs'), 3)
  await p.clock.setFixedTime('2026-05-31T10:00:00+05:30')
  await p.reload()
  await has(p, 'next 30 Jun 2026')
  assert.equal(await count(p, 'txs'), 5)
  // Changing only the amount keeps the 31st; stopping keeps past entries.
  await p.locator('.row').click()
  await D(p).locator('.amount-field input').fill('9500')
  await save(p)
  await closed(p)
  await p.clock.setFixedTime('2026-07-31T10:00:00+05:30')
  await p.reload()
  await has(p, 'next 31 Aug 2026')
  await p.locator('.row').click()
  await D(p).getByRole('button', { name: 'Stop' }).click()
  await closed(p)
  assert.equal(await count(p, 'txs'), 7)
})
check('recurring can start on a future date', async (p) => {
  await p.clock.setFixedTime('2026-03-10T10:00:00+05:30')
  await p.reload()
  await go(p, '#/recurring')
  await p.locator('.page-head').getByRole('button', { name: 'Add', exact: true }).click()
  await D(p).locator('.amount-field input').fill('199')
  await D(p).locator('.chips button', { hasText: 'Fun' }).click()
  await D(p).getByLabel('Next date').fill('2026-03-15')
  await save(p)
  await closed(p)
  assert.equal(await count(p, 'txs'), 0)
  await p.clock.setFixedTime('2026-03-15T00:10:00+05:30')
  await p.reload()
  await has(p, 'next 15 Apr 2026')
  assert.equal(await count(p, 'txs'), 1)
})
check('due dates: late, reminder text, cleared by repayment', async (p) => {
  await p.clock.setFixedTime('2026-06-01T10:00:00+05:30')
  await p.reload()
  await go(p, '#/udhaar')
  await p.getByRole('button', { name: 'Add person' }).first().click()
  await D(p).getByLabel('Name').fill('Rahul')
  await D(p).locator('[type=tel]').fill('9876543210')
  await D(p).locator('.amount-field input').fill('5000')
  await D(p).getByLabel('They return by').fill('2026-06-05')
  await save(p)
  await closed(p)
  await has(p, 'Next payment: 4 days left')
  await p.clock.setFixedTime('2026-06-10T10:00:00+05:30')
  await p.reload()
  await has(p, '₹5,000 is 5 days late')
  assert.match(
    decodeURIComponent(await p.locator('a[target=_blank]').getAttribute('href')),
    /last date was 5 Jun 2026/,
  )
  await go(p, '#/')
  await has(p, 'Udhaar dates')
  await has(p, '5 days late')
  await go(p, '#/udhaar')
  await p.locator('.row', { hasText: 'Rahul' }).click()
  await p.getByRole('button', { name: 'I received' }).click()
  assert.equal(await D(p).getByLabel('return by').count(), 0)
  await D(p).locator('.amount-field input').fill('2000')
  await save(p)
  await closed(p)
  await has(p, '₹3,000 is 5 days late')
  await p.getByRole('button', { name: 'Clear full amount' }).click()
  await save(p)
  await closed(p)
  await has(p, 'All clear')
  await go(p, '#/')
  await has(p, 'Recent')
  assert(!(await text(p)).includes('Udhaar due'))
})
check('category budget shows left, then over, counting subcategories', async (p) => {
  await go(p, '#/categories')
  await p.locator('.row', { hasText: 'Food' }).click()
  await D(p).getByLabel('Monthly budget').fill('abc')
  await save(p)
  await has(p, 'Write a budget, like 2000')
  await D(p).getByLabel('Monthly budget').fill('100')
  await save(p)
  await closed(p)
  await quick(p, 'chai 30')
  await has(p, '₹70 left of ₹100')
  await quick(p, 'restaurant 90')
  await has(p, '₹20 more than ₹100')
})
check('calendar shows days and adds to the chosen one', async (p) => {
  await p.clock.setFixedTime('2026-03-20T10:00:00+05:30')
  await p.reload()
  await seed(p, {
    txs: [{ type: 'expense', amount: 125000, categoryId: 1, date: '2026-03-05', note: 'Party' }],
  })
  await p.reload()
  await p.locator('h1').waitFor()
  await go(p, '#/transactions')
  await p.getByRole('button', { name: 'Calendar' }).click()
  await has(p, '1.3k')
  // 1 March 2026 is a Sunday, the first column.
  assert.equal(
    await p
      .locator('.days button')
      .first()
      .evaluate((b) => b.style.gridColumnStart),
    '1',
  )
  assert(await p.getByRole('button', { name: /21 Mar 2026/ }).isDisabled())
  await p.getByRole('button', { name: /5 Mar 2026: spent ₹1,250/ }).click()
  await has(p, 'Party')
  await p.getByRole('button', { name: /^Add for/ }).click()
  await D(p).locator('.amount-field input').fill('40')
  await D(p).getByLabel('Note').fill('chai')
  await save(p)
  await closed(p)
  await p.getByRole('button', { name: /5 Mar 2026: spent ₹1,290/ }).waitFor()
})
for (const kind of ['PDF', 'Image'])
  check(`statement as ${kind}`, async (p) => {
    await p.addInitScript(() => {
      ;(navigator as any).canShare = () => false
    })
    await p.reload()
    await p.locator('h1').waitFor()
    await seed(p, {
      people: [{ id: 1, name: 'राहुल Sharma', phone: '' }],
      entries: Array.from({ length: 45 }, (_, i) => ({
        personId: 1,
        type: i % 3 ? 'gave' : 'got',
        amount: 10050 + i * 100,
        date: '2026-01-05',
        note: `note ${i}`,
      })),
    })
    await go(p, '#/udhaar/1')
    await p.getByRole('button', { name: 'Share statement' }).click()
    const files = []
    p.on('download', (d) => files.push(d))
    const [first] = await Promise.all([
      p.waitForEvent('download'),
      p.getByRole('button', { name: kind, exact: true }).click(),
    ])
    await closed(p)
    const data = readFileSync(await first.path())
    if (kind === 'PDF') {
      const raw = data.toString('latin1')
      assert(raw.startsWith('%PDF-1.4') && raw.includes('/Count 3'), raw.slice(0, 200))
      const start = Number(/startxref\n(\d+)/.exec(raw)[1])
      assert.equal(raw.slice(start, start + 4), 'xref')
      raw
        .slice(start)
        .match(/\d{10} 00000 n/g)
        .forEach((l, i) => assert(raw.slice(parseInt(l, 10)).startsWith(`${i + 1} 0 obj`)))
      assert.equal(first.suggestedFilename().includes('राहुल-Sharma-statement'), true)
    } else assert.equal(data.subarray(1, 4).toString(), 'PNG')
  })
check('statement uses the share sheet on phones', async (p) => {
  await p.addInitScript(() => {
    const n = navigator as any
    n.canShare = () => true
    n.share = async (d) => {
      ;(window as any).shared = d.files.map((f) => f.type)
    }
  })
  await p.reload()
  await addPerson(p, 'Rahul', '500')
  await p.getByRole('button', { name: 'Share statement' }).click()
  await p.getByRole('button', { name: 'PDF' }).click()
  await closed(p)
  assert.deepEqual(await p.evaluate(() => (window as any).shared), ['application/pdf'])
})
const v1 = {
  categories: [
    { id: 1, name: 'Food', emoji: 'F', type: 'expense' },
    { id: 2, name: 'Petrol', emoji: 'P', type: 'expense' },
    { id: 3, name: 'Travel', emoji: 'T', type: 'expense' },
  ],
  txs: [{ id: 1, type: 'expense', amount: 4500, categoryId: 2, date: iso(), note: 'bike' }],
  people: [{ id: 1, name: 'Rahul', phone: '' }],
  entries: [{ id: 1, personId: 1, type: 'gave', amount: 500000, date: '2026-01-05', note: '' }],
  settings: [{ key: 'budget', value: 2000000 }],
}
check('data from the first version survives the upgrade', async (p) => {
  await p.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<p>blank</p>' }))
  await p.goto('/blank')
  await p.evaluate(
    (v1) =>
      new Promise<void>((ok, no) => {
        indexedDB.deleteDatabase('spendly').onsuccess = () => {
          const r = indexedDB.open('spendly', 10) // Dexie stores version 1 as 10
          r.onupgradeneeded = () => {
            const make = (n, idx) => {
              const s = r.result.createObjectStore(
                n,
                n === 'settings' ? { keyPath: 'key' } : { keyPath: 'id', autoIncrement: true },
              )
              idx.forEach((i) => s.createIndex(i, i))
              v1[n].forEach((x) => s.add(x))
            }
            make('categories', ['type'])
            make('txs', ['date', 'categoryId'])
            make('people', [])
            make('entries', ['personId'])
            make('settings', [])
          }
          r.onsuccess = () => {
            r.result.close()
            ok()
          }
          r.onerror = () => no(r.error)
        }
      }),
    v1,
  )
  await p.goto('/')
  await has(p, 'You will get ₹5,000')
  await has(p, 'bike')
  await has(p, 'Bank balance -₹45')
  await go(p, '#/categories')
  await has(p, 'Chai & snacks, Restaurant')
  // Their own "Petrol" stays as it was and is not made a second time under Travel.
  assert.equal(((await text(p)).match(/Petrol/g) ?? []).length, 1)
})
check('a backup from the first version restores', async (p) => {
  await go(p, '#/settings')
  await p.locator('[type=file][accept^=".json"]').setInputFiles({
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: 'spendly', version: 1, ...v1 })),
  })
  await has(p, 'Backup loaded')
  await go(p, '#/udhaar')
  await has(p, 'Rahul')
})

const importFile = async (p, csv: string | Buffer, name = 'x.csv') => {
  await go(p, '#/settings')
  await p.locator('input[accept^=".csv"]').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(csv as string) })
}

check('import spends: preview, categories, repeats, undo', async (p) => {
  await addTx(p, '20', 'Food', 'chai')
  const day = await p.evaluate(() => new Date().toLocaleDateString('en-CA'))
  const cats = await count(p, 'categories')
  const csv = `Date,Type,Category,Subcategory,Amount,Note
${day},expense,Food,,20,chai
${day},expense,food,Restaurant,450.50,Dinner
${day},expense,Pets,Vet,900,Moti
${day},income,Salary,,50000,Pay
${day},expense,,,60,doodh
2099-01-01,expense,Food,,5,later
Total,,,,51430.50,`
  await importFile(p, csv)
  await D(p).waitFor()
  await has(p, '4 new entries')
  await has(p, 'Spent ₹1,410.50')
  await has(p, 'Income ₹50,000')
  await has(p, 'New categories: Pets, Vet')
  await has(p, '1 already in the app')
  await has(p, '1 not added: date has not come yet (row 7)')
  await has(p, '1 not added: date is not clear (row 8)')
  assert.equal(await count(p, 'txs'), 1, 'preview stores nothing')

  await D(p).getByRole('button', { name: 'Cancel' }).click()
  await closed(p)
  assert.equal(await count(p, 'txs'), 1, 'cancel stores nothing')

  await importFile(p, csv)
  await D(p).getByRole('button', { name: 'Add', exact: true }).evaluate((b) => { b.click(); b.click() })
  await closed(p)
  await has(p, '4 entries added.')
  assert.equal(await count(p, 'txs'), 5)
  assert.equal(await count(p, 'categories'), cats + 2)
  await go(p, '#/transactions')
  for (const t of ['Food › Restaurant', 'Pets › Vet', 'Groceries › Milk']) await has(p, t)

  // The same file again adds nothing.
  await importFile(p, csv)
  await has(p, 'Nothing new to add')
  await D(p).locator('.actions').getByRole('button', { name: 'Close' }).click()
  await closed(p)
  assert.equal(await count(p, 'txs'), 5)
})

check('import puts category names from Cashew where they belong', async (p) => {
  const line = (amount: string, main: string, sub = '', income = 'false') => `Bank,${amount},INR,,,2026-01-05 10:00:00.000,${income},default,${main},${sub}`
  await importFile(p, ['account,amount,currency,title,note,date,income,type,category name,subcategory name',
    line('-10', 'Dining', 'Lunch'), line('-20', 'Dining', 'Ration'), line('-30', 'Travel', 'Metro'), line('-40', 'Entertainment'),
    line('-50', 'Travel', 'Flight'), line('-60', 'Savings'), line('70', 'Income', '', 'true')].join('\n'))
  await has(p, 'Same as in Spendly: Dining → Food, Ration → Kirana, Metro → Bus & train, Entertainment → Fun, Income → Other')
  await has(p, 'New categories: Lunch, Flight, Savings')
  await D(p).getByRole('button', { name: 'Add', exact: true }).click()
  await closed(p)
  await go(p, '#/transactions')
  await p.getByLabel('Search all months').fill(' ')
  await p.getByLabel('Search all months').fill('›')
  for (const x of ['Food › Lunch', 'Groceries › Kirana', 'Travel › Bus & train', 'Travel › Flight']) await has(p, x)
})
check('a problem can be reported, without any data from the app', async (p) => {
  await addTx(p, '123', 'Food', 'private note')
  await go(p, '#/settings')
  const url = decodeURIComponent(await p.getByRole('link', { name: 'Report a problem' }).getAttribute('href'))
  assert.match(url, /^https:\/\/github\.com\/Ritish-Jain\/spendly\/issues\/new\?/)
  assert(url.includes('What went wrong?') && !/123|private/.test(url.split('---')[0]))
})

check('import undo takes back only what was imported', async (p) => {
  await addTx(p, '20', 'Food', 'chai')
  const cats = await count(p, 'categories')
  await importFile(p, 'Date,Amount,Category\n2026-01-05,100,Pets\n2026-01-06,200,Pets')
  await D(p).getByRole('button', { name: 'Add', exact: true }).click()
  await has(p, '2 entries added.')
  await p.getByRole('button', { name: 'Remove these entries' }).click()
  await has(p, 'Entries removed.')
  assert.equal(await count(p, 'txs'), 1)
  assert.equal(await count(p, 'categories'), cats)
})

check('import udhaar joins people already there', async (p) => {
  await addPerson(p, 'Rahul', '1000')
  await importFile(p, 'Person,Date,Type,Amount,Note\nrahul,05/01/2026,gave,500,cash\nRahul,09/01/2026,got,200,upi\nPriya,10/01/2026,got,300,')
  await has(p, 'Add udhaar from file')
  await has(p, 'I gave ₹500')
  await has(p, 'I received ₹500')
  await has(p, 'New people: Priya')
  await D(p).getByRole('button', { name: 'Add', exact: true }).click()
  await closed(p)
  assert.equal(await count(p, 'people'), 2)
  await go(p, '#/udhaar')
  await has(p, '₹1,300')
  await has(p, '₹300')
})

check('files that cannot be imported say why and change nothing', async (p) => {
  await importFile(p, 'a,b\n1,2')
  await has(p, 'Date and Amount columns not found')
  await importFile(p, 'PK\u0003\u0004zip', 'x.xlsx')
  await has(p, 'save it as CSV')
  assert.equal(await count(p, 'txs'), 0)
})

check('an export from Spendly imports back unchanged', async (p) => {
  await addTx(p, '75.50', 'Travel', '=1+1, "quoted"')
  await go(p, '#/settings')
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Download.*CSV/ }).click()])
  await importFile(p, readFileSync(await dl.path()))
  await has(p, 'Nothing new to add')
  await has(p, '1 already in the app')
})

check('subcategories open in view when a category is chosen', async (p) => {
  await openAdd(p)
  for (const cat of ['Food', 'Fun', 'Education']) {
    await D(p).locator('.tiles > button', { hasText: cat }).click()
    const box = await D(p).locator('.subs').boundingBox()
    const bar = await D(p).locator('.actions').boundingBox()
    const tile = await D(p).locator('.tiles > button', { hasText: cat }).boundingBox()
    assert.ok(box.y + box.height <= bar.y + 1, `${cat}: subcategories are above the Save bar`)
    assert.ok(box.y >= tile.y + tile.height - 1 && box.y - tile.y - tile.height < 20, `${cat}: right under its row`)
  }
})

/** Every stored row of a table. */
const rows = (p, s) =>
  p.evaluate(
    (s) =>
      new Promise<any[]>((ok) => {
        const r = indexedDB.open('spendly')
        r.onsuccess = () => {
          const q = r.result.transaction(s).objectStore(s).getAll()
          q.onsuccess = () => { r.result.close(); ok(q.result) }
        }
      }),
    s,
  )

check('region changes how money, dates and times look, never the amounts', async (p) => {
  await addTx(p, '123456.50', 'Food', 'party')
  await has(p, '₹1,23,456.50')
  await go(p, '#/region')
  await p.getByLabel('Country').selectOption('US')
  await go(p, '#/transactions')
  await has(p, '$123,456.50')
  assert.ok(!(await text(p)).includes('₹'), 'no rupee sign left')
  await openAdd(p)
  await has(p, '$')
  await p.keyboard.press('Escape')
  await closed(p)

  await go(p, '#/region')
  await p.getByLabel('Currency').selectOption('AED')
  await p.getByLabel('Date', { exact: true }).selectOption('dmy')
  await p.reload()
  assert.equal(await p.getByLabel('Currency').inputValue(), 'AED', 'choices survive a reload')
  await go(p, '#/')
  await has(p, 'AED')
  assert.equal((await rows(p, 'txs'))[0].amount, 12345650)
})

check('a transaction keeps its time, shown in the chosen style', async (p) => {
  const inDay = (time: string) => p.locator('.row small', { hasText: time })
  await p.clock.setFixedTime('2026-03-20T14:05:00+05:30')
  await addTx(p, '10', 'Food', 'one')
  await openAdd(p)
  await D(p).locator('.amount-field input').fill('20')
  await D(p).locator('.tiles > button', { hasText: 'Food' }).click()
  await D(p).getByLabel('Time').fill('09:30')
  await save(p)
  await closed(p)
  // For another day the time is not known, so none is made up.
  await openAdd(p)
  await D(p).locator('.amount-field input').fill('30')
  await D(p).locator('.tiles > button', { hasText: 'Food' }).click()
  await D(p).getByLabel('Date').fill('2026-03-19')
  assert.equal(await D(p).getByLabel('Time').inputValue(), '')
  await save(p)
  await closed(p)
  assert.deepEqual((await rows(p, 'txs')).map((t) => t.time), ['14:05', '09:30', undefined])
  await go(p, '#/transactions')
  await inDay('2:05 pm').waitFor()
  await go(p, '#/region')
  await p.getByLabel('Time').selectOption('24')
  await go(p, '#/transactions')
  await inDay('14:05').waitFor()
  // Editing something else leaves the time alone.
  await p.locator('.row', { hasText: 'one' }).click()
  await D(p).getByLabel('Note').fill('two')
  await save(p)
  await closed(p)
  assert.equal((await rows(p, 'txs'))[0].time, '14:05')
})

check('a backup brings back the currency and language', async (p) => {
  await go(p, '#/region')
  await p.getByLabel('Country').selectOption('GB')
  await p.getByRole('button', { name: 'हिन्दी' }).click()
  await go(p, '#/settings')
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'बैकअप सेव करें' }).click()])
  const buffer = readFileSync(await dl.path())
  await p.evaluate(() => localStorage.clear())
  await p.reload()
  await has(p, 'What do you want to use?')
  await p.locator('[type=file][accept^=".json"]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer })
  await has(p, 'आप क्या इस्तेमाल करना चाहते हैं?')
  await go(p, '#/')
  await has(p, '£0')
})

check(
  'every screen is in Hindi and fits a 320px screen',
  async (p) => {
    const day = (n) => p.evaluate((n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA') }, n)
    const bad: string[] = []
    // Names, file formats and the column names a CSV must have stay in English.
    const keep = /Spendly|iPhone|GitHub|EMI|Netflix|WhatsApp|CSV|Excel|Cashew|PDF|English|Person|Type|Date|Amount|gave|got|INR|\b(am|pm|k|L)\b/g
    const look = async (where: string) => {
      const found = await p.evaluate(() => {
        const out: string[] = []
        const root = document.querySelector('dialog') ?? document.body
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
        while (walk.nextNode()) if (!walk.currentNode.parentElement!.closest('script, style, option')) out.push(walk.currentNode.textContent!)
        for (const e of root.querySelectorAll('[aria-label], [placeholder], [title]')) out.push(...['aria-label', 'placeholder', 'title'].map((a) => e.getAttribute(a) ?? ''))
        return out
      })
      for (const f of found) if (/[a-z]{2}/i.test(f.replace(keep, ''))) bad.push(`${where}: ${f}`)
      const wide = await p.evaluate(() => [document.documentElement, document.querySelector('dialog')].some((e) => e && e.scrollWidth > e.clientWidth + 1))
      if (wide) bad.push(`${where}: wider than the screen`)
    }
    const language = async (name: string) => {
      await go(p, '#/region')
      await p.getByRole('button', { name }).click()
    }
    await language('हिन्दी')
    assert.equal(await p.evaluate(() => document.documentElement.lang), 'hi')
    await go(p, '#/')
    await p.locator('.welcome').waitFor()
    await look('welcome')
    await p.getByRole('button', { name: 'कैलकुलेटर' }).click()
    await look('calculator')
    await p.keyboard.press('Escape')
    await closed(p)
    await language('English')
    await addPerson(p, 'राहुल', '5000', 'I gave', '9876543210')
    await addTx(p, '100', 'Food', 'चाय')
    await seed(p, {
      settings: [{ key: 'lastBackup', value: Date.now() - 20 * 86_400_000 }],
      recurring: [{ id: 1, type: 'expense', amount: 5000, categoryId: 6, note: '', every: 'week', start: await day(3), done: 0 }],
    })
    await language('हिन्दी')
    for (const h of ['#/', '#/transactions', '#/stats', '#/udhaar', '#/udhaar/1', '#/recurring', '#/settings', '#/region']) {
      await go(p, h)
      await p.locator('h1').waitFor()
      await p.waitForTimeout(250)
      await look(h)
    }
    await go(p, '#/transactions')
    await p.getByRole('button', { name: 'कैलेंडर' }).click()
    await p.locator('.days').waitFor()
    await look('calendar')
    await openAdd(p)
    await D(p).locator('.tiles > button', { hasText: 'खाना' }).click()
    await look('add form')
    await D(p).getByLabel('रकम').fill('40')
    await D(p).locator('.subs button', { hasText: 'चाय-नाश्ता' }).click()
    await D(p).getByRole('button', { name: 'सेव करें' }).click()
    await closed(p)
    await go(p, '#/udhaar/1')
    await p.getByRole('button', { name: 'हिसाब भेजें' }).click()
    await look('statement')
    await p.keyboard.press('Escape')
    await closed(p)
    await importFile(p, `Date,Amount,Note\n${await day(-1)},50,दूध\n,5,`)
    await D(p).waitFor()
    await look('import')
    await p.keyboard.press('Escape')
    await closed(p)
    assert.deepEqual(bad, [])

    // Quick entry works with Hindi words, and a starter category opened in Hindi is not renamed by saving it.
    await go(p, '#/')
    await p.locator('.quick input').fill('पेट्रोल 500')
    await p.locator('.quick button').first().click()
    await has(p, 'सफ़र › पेट्रोल में ₹500 जोड़ा')
    await go(p, '#/categories')
    await p.locator('.row', { hasText: 'खाना' }).click()
    await D(p).getByRole('button', { name: 'सेव करें' }).click()
    await closed(p)
    assert.ok((await rows(p, 'categories')).some((c) => c.name === 'Food'))
  },
  { viewport: { width: 320, height: 640 } },
)

check('graphs: days against last month, pie, six months of a category, income', async (p) => {
  const d = new Date()
  const on = (back: number, day: number) => iso(new Date(d.getFullYear(), d.getMonth() - back, day))
  const tx = (categoryId: number, amount: number, date: string, type = 'expense') => ({ type, amount, categoryId, date, note: '' })
  // Last month: 300 on day 1 and 400 on day 20. The month before: seven categories, so the pie needs a rest slice.
  await seed(p, {
    txs: [tx(1, 30000, on(1, 1)), tx(3, 40000, on(1, 20)), tx(11, 900000, on(1, 2), 'income'), ...[1, 2, 3, 4, 5, 6, 7].map((c) => tx(c, c * 10000, on(2, 3)))],
  })
  await p.reload()
  await has(p, 'Balance and spending day by day')
  await go(p, '#/stats')
  await p.getByLabel('Previous month').click()
  await has(p, '₹2,100 less than')
  const day = p.getByRole('slider')
  await day.focus()
  await p.keyboard.press('Home')
  await has(p, '₹300 more than')
  // 2,800 was spent the month before, with no income yet.
  assert.match(await day.getAttribute('aria-valuetext'), /Bank balance -₹3,100, Spent ₹300$/)
  await p.keyboard.press('ArrowRight')
  assert.match(await day.getAttribute('aria-valuetext'), /Bank balance ₹5,900, Spent ₹300$/)
  await p.locator('.plot').scrollIntoViewIfNeeded()
  const box = await p.locator('.plot').boundingBox()
  await p.mouse.click(box.x + box.width - 2, box.y + 60)
  await has(p, '₹2,100 less than')
  await has(p, 'Bank balance ₹5,500 Spent ₹700')
  await p.locator('.bars button', { hasText: 'Food' }).click()
  await has(p, 'Food ₹300 43%')
  assert.deepEqual((await p.locator('.trend li').allInnerTexts()).map((x) => x.split(/\s/)[0]), ['0', '0', '0', '100', '300', '0'])
  await p.getByLabel('Previous month').click()
  assert.equal(await p.locator('.donut svg > g').count(), 6)
  await p.locator('.donut .rest circle').dispatchEvent('click')
  await has(p, 'All others ₹300 11%')
  await p.getByLabel('Next month').click()
  await p.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'Income' }).click()
  await has(p, 'Where your money came from')
  await has(p, 'Salary100% ₹9,000')
})
check('works on phones without Map.groupBy', async (p) => {
  await addTx(p, '100', 'Food')
  await addPerson(p, 'Old Phone', '50')
  await p.addInitScript(() => { delete (Map as any).groupBy })
  await p.reload()
  for (const [h, t] of [['#/', 'You will get ₹50'], ['#/udhaar', 'Old Phone'], ['#/transactions', 'Today'], ['#/stats', 'Food']]) {
    await go(p, h)
    await has(p, t)
  }
})
check('a person with a due date or note but no amount is not saved quietly', async (p) => {
  await go(p, '#/udhaar')
  await p.getByRole('button', { name: 'Add person' }).first().click()
  await D(p).getByLabel('Name').fill('Meena')
  await D(p).getByLabel('They return by').fill('2099-01-05')
  await save(p)
  await has(p, 'Write an amount')
  await D(p).getByLabel('They return by').fill('')
  await save(p)
  await closed(p)
  await has(p, 'Meena')
})
check('iPhone browsers are told to add the app to the Home Screen', async (p) => {
  const warning = 'if you do not open Spendly for 7 days'
  for (const [standalone, shown] of [[false, true], [true, false]]) {
    await p.addInitScript((v) => Object.defineProperty(navigator, 'standalone', { value: v, configurable: true }), standalone)
    await p.goto('/#/settings')
    await p.reload()
    await has(p, 'Save backup')
    assert.equal((await text(p)).includes(warning), shown)
  }
})

test('works offline after the first visit', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright can only switch service workers offline in Chromium')
  const c = await browser.newContext({ serviceWorkers: 'allow' })
  const p = await c.newPage()
  await p.goto('/')
  await addPerson(p, 'Offline Friend', '10')
  await p.evaluate(() => navigator.serviceWorker.ready)
  await p.reload()
  await p.waitForFunction(() => navigator.serviceWorker.controller)
  await c.setOffline(true)
  await p.reload()
  await has(p, 'Offline Friend')
  await c.close()
})

test('an app left open loads a new version, but not while something is typed', async ({ browser, baseURL }) => {
  // Passes the real site through, and can pretend that a new version was put online.
  let version = 1
  const server = createServer(async (req, res) => {
    const from = await fetch(new URL(req.url!, baseURL))
    let body: string | Buffer = Buffer.from(await from.arrayBuffer())
    if (version === 2 && req.url === '/sw.js') body = body.toString().replace(/(url:"index\.html",revision:")/, '$1new')
    if (version === 2 && /^\/(index\.html)?(\?|$)/.test(req.url!)) body = body.toString().replace('<head>', '<head><meta name="new-version">')
    res.writeHead(from.status, { 'content-type': from.headers.get('content-type') ?? '', 'cache-control': 'no-cache' }).end(body)
  })
  await new Promise<void>((ok) => server.listen(0, 'localhost', ok))
  const c = await browser.newContext({ serviceWorkers: 'allow' })
  try {
    const p: any = await c.newPage()
    await p.goto(`http://localhost:${(server.address() as AddressInfo).port}/`)
    await p.waitForFunction(() => navigator.serviceWorker.controller)
    await addPerson(p, 'Rahul', '10')
    await go(p, '#/')
    await p.reload()
    await p.waitForFunction(() => navigator.serviceWorker.controller)
    const isNew = () => p.locator('meta[name=new-version]').count()
    const reopen = () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

    await openAdd(p)
    await D(p).locator('.amount-field input').fill('45')
    await p.evaluate(() => navigator.serviceWorker.addEventListener('controllerchange', () => { (window as any).changed = true }))
    version = 2
    await reopen()
    await p.waitForFunction(() => (window as any).changed)
    await reopen()
    assert.equal(await D(p).locator('.amount-field input').inputValue(), '45')
    assert.equal(await isNew(), 0)

    await p.keyboard.press('Escape')
    await closed(p)
    await reopen()
    await p.locator('meta[name=new-version]').waitFor({ state: 'attached' })
    await has(p, 'You will get ₹10')
    // It loads once and then stays still.
    await p.evaluate(() => { (window as any).same = true })
    await reopen()
    await go(p, '#/udhaar')
    await has(p, 'Rahul')
    assert.equal(await p.evaluate(() => (window as any).same), true)
  } finally {
    await c.close()
    server.closeAllConnections()
    server.close()
  }
})
