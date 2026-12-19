import { useState } from 'react'
import { db, deleteCategory, type Category, type TxType } from '../db'
import { amountText, money, parseAmount } from '../lib'
import { useCategories } from '../TxSheet'
import { CategoryBadge, categoryIcons, Glyph, Icon } from '../icons'
import { Segmented, Sheet, useSubmit } from '../ui'

type Draft = Partial<Category> & Pick<Category, 'type' | 'parentId'>

export function Categories() {
  const [type, setType] = useState<TxType>('expense')
  const [open, setOpen] = useState<Draft>()
  const categories = useCategories()
  if (!categories) return null
  const list = [...categories.values()].filter((c) => c.type === type)
  return (
    <>
      <header className="page-head">
        <a className="icon-btn" href="#/settings" aria-label="Back to Settings"><Icon name="left" /></a>
        <h1>Categories</h1>
        <button className="btn small" onClick={() => setOpen({ type, parentId: 0 })}>Add</button>
      </header>
      <Segmented label="Category type" value={type} onChange={setType} options={[['expense', 'Expense'], ['income', 'Income']]} />
      <ul className="rows">
        {list.filter((c) => !c.parentId).map((c) => (
          <li key={c.id}>
            <button className="row" onClick={() => setOpen(c)}>
              <CategoryBadge category={c} />
              <span className="row-main"><b>{c.name}</b><small>{list.filter((s) => s.parentId === c.id).map((s) => s.name).join(', ')}</small></span>
              {c.budget && <span className="row-end"><span className="num">{money(c.budget)}</span><small>a month</small></span>}
            </button>
          </li>
        ))}
      </ul>
      {open && <CategorySheet key={open.id ?? `new-${open.parentId}`} category={open} onOpen={setOpen} onClose={() => setOpen(undefined)}
        parent={open.parentId ? categories.get(open.parentId) : undefined} subs={open.id ? list.filter((c) => c.parentId === open.id) : []} />}
    </>
  )
}

function CategorySheet({ category, parent, subs, onOpen, onClose }: {
  category: Draft; parent?: Category; subs: Category[]; onOpen: (c: Draft) => void; onClose: () => void
}) {
  const { id, type, parentId } = category
  const [name, setName] = useState(category.name ?? '')
  const [emoji, setEmoji] = useState(category.emoji ?? '🏷️')
  const [budget, setBudget] = useState(category.budget ? amountText(category.budget) : '')
  const [message, setMessage] = useState('')
  // A subcategory returns to its parent, where it was opened from.
  const done = () => (parent ? onOpen(parent) : onClose())

  const onSubmit = useSubmit(async () => {
    const amount = budget.trim() ? parseAmount(budget) : undefined
    if (amount === null) { setMessage('Enter a budget like 2000, or leave it empty'); return false }
    const row = { name: name.trim(), emoji, budget: amount }
    if (!row.name) return false
    if (id) await db.categories.update(id, row)
    else await db.categories.add({ ...row, type, parentId })
    done()
    return true
  })
  const remove = async () => {
    if (!confirm(`Delete ${category.name}${subs.length ? ' and its subcategories' : ''}?`)) return
    const used = await deleteCategory(id!)
    if (used) return setMessage(`${category.name} is used by ${used} ${used > 1 ? 'entries' : 'entry'}, so it can't be deleted.`)
    done()
  }
  return (
    <Sheet title={parent ? `${id ? 'Edit' : 'Add'} subcategory in ${parent.name}` : id ? 'Edit category' : 'Add category'} onClose={done}>
      <form onSubmit={onSubmit}>
        <label className="field"><span>Name</span>
          <input data-autofocus={!id || undefined} required pattern=".*\S.*" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} /></label>
        {type === 'expense' && !parentId && (
          <label className="field"><span>Monthly budget (optional)</span>
            <input inputMode="decimal" placeholder="₹ 2,000" value={budget} onChange={(e) => { setBudget(e.target.value); setMessage('') }} /></label>
        )}
        {id && !parentId && (
          <fieldset className="chips">
            <legend>Subcategories</legend>
            {subs.map((s) => <button key={s.id} type="button" onClick={() => onOpen(s)}><Glyph emoji={s.emoji} /><span>{s.name}</span></button>)}
            <button type="button" className="add" onClick={() => onOpen({ type, parentId: id })}>+ Add subcategory</button>
          </fieldset>
        )}
        <fieldset className="icon-grid">
          <legend>Icon</legend>
          {/* An emoji saved before icons existed stays available as a choice. */}
          {[...new Set([category.emoji ?? '🏷️', ...Object.keys(categoryIcons)])].map((e) => (
            <button key={e} type="button" aria-pressed={e === emoji} aria-label={categoryIcons[e]?.[1] ?? e} onClick={() => setEmoji(e)}><Glyph emoji={e} /></button>
          ))}
        </fieldset>
        {message && <em role="alert">{message}</em>}
        <div className="actions">
          {id && <button type="button" className="btn danger" onClick={remove}>Delete</button>}
          <button className="btn primary">Save</button>
        </div>
      </form>
    </Sheet>
  )
}
