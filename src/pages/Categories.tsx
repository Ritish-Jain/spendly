import { useState } from 'react'
import { db, deleteCategory, type Category, type TxType } from '../db'
import { amountText, money, parseAmount } from '../lib'
import { useCategories } from '../TxSheet'
import { CategoryBadge, categoryIcons, Glyph, Icon } from '../icons'
import { Segmented, Sheet, useSubmit } from '../ui'
import { categoryName, t } from '../prefs'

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
        <a className="icon-btn" href="#/settings" aria-label={t('Back to Settings')}><Icon name="left" /></a>
        <h1>{t('Categories')}</h1>
        <button className="btn small" onClick={() => setOpen({ type, parentId: 0 })}>{t('Add')}</button>
      </header>
      <Segmented label={t('Category type')} value={type} onChange={setType} options={[['expense', t('Expense')], ['income', t('Income')]]} />
      <ul className="rows">
        {list.filter((c) => !c.parentId).map((c) => (
          <li key={c.id}>
            <button className="row" onClick={() => setOpen(c)}>
              <CategoryBadge category={c} />
              <span className="row-main"><b>{categoryName(c.name)}</b><small>{list.filter((s) => s.parentId === c.id).map((s) => categoryName(s.name)).join(', ')}</small></span>
              {c.budget && <span className="row-end"><span className="num">{money(c.budget)}</span><small>{t('a month')}</small></span>}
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
  const shownName = categoryName(category.name ?? '')
  const [name, setName] = useState(shownName)
  const [emoji, setEmoji] = useState(category.emoji ?? '🏷️')
  const [budget, setBudget] = useState(category.budget ? amountText(category.budget) : '')
  const [message, setMessage] = useState('')
  // A subcategory returns to its parent, where it was opened from.
  const done = () => (parent ? onOpen(parent) : onClose())

  const onSubmit = useSubmit(async () => {
    const amount = budget.trim() ? parseAmount(budget) : undefined
    if (amount === null) { setMessage(t('Enter a budget like 2000, or leave it empty')); return false }
    // A starter name shown in Hindi is kept as it is unless it was really changed.
    const row = { name: name === shownName ? (category.name ?? '') : name.trim(), emoji, budget: amount }
    if (!row.name) return false
    if (id) await db.categories.update(id, row)
    else await db.categories.add({ ...row, type, parentId })
    done()
    return true
  })
  const remove = async () => {
    if (!confirm(t(subs.length ? 'Delete {name} and its subcategories?' : 'Delete {name}?', { name: shownName }))) return
    const used = await deleteCategory(id!)
    if (used) return setMessage(t(used > 1 ? "{name} is used by {n} entries, so it can't be deleted." : "{name} is used by 1 entry, so it can't be deleted.", { name: shownName, n: used }))
    done()
  }
  return (
    <Sheet title={parent ? t(id ? 'Edit subcategory in {name}' : 'Add subcategory in {name}', { name: categoryName(parent.name) }) : t(id ? 'Edit category' : 'Add category')} onClose={done}>
      <form onSubmit={onSubmit}>
        <label className="field"><span>{t('Name')}</span>
          <input data-autofocus={!id || undefined} required pattern=".*\S.*" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} /></label>
        {type === 'expense' && !parentId && (
          <label className="field"><span>{t('Monthly budget (optional)')}</span>
            <input inputMode="decimal" placeholder={money(200000)} value={budget} onChange={(e) => { setBudget(e.target.value); setMessage('') }} /></label>
        )}
        {id && !parentId && (
          <fieldset className="chips">
            <legend>{t('Subcategories')}</legend>
            {subs.map((s) => <button key={s.id} type="button" onClick={() => onOpen(s)}><Glyph emoji={s.emoji} /><span>{categoryName(s.name)}</span></button>)}
            <button type="button" className="add" onClick={() => onOpen({ type, parentId: id })}>+ {t('Add subcategory')}</button>
          </fieldset>
        )}
        <fieldset className="icon-grid">
          <legend>{t('Icon')}</legend>
          {/* An emoji saved before icons existed stays available as a choice. */}
          {[...new Set([category.emoji ?? '🏷️', ...Object.keys(categoryIcons)])].map((e) => (
            <button key={e} type="button" aria-pressed={e === emoji} aria-label={categoryIcons[e]?.[1] ?? e} onClick={() => setEmoji(e)}><Glyph emoji={e} /></button>
          ))}
        </fieldset>
        {message && <em role="alert">{message}</em>}
        <div className="actions">
          {id && <button type="button" className="btn danger" onClick={remove}>{t('Delete')}</button>}
          <button className="btn primary">{t('Save')}</button>
        </div>
      </form>
    </Sheet>
  )
}
