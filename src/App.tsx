import { useEffect, useState, useSyncExternalStore } from 'react'
import { Home } from './pages/Home'
import { Transactions } from './pages/Transactions'
import { Stats } from './pages/Stats'
import { People, PersonPage } from './pages/Udhaar'
import { Categories } from './pages/Categories'
import { RecurringPage } from './pages/Recurring'
import { runRecurring } from './db'
import { Settings } from './pages/Settings'
import { Region } from './pages/Region'
import { t, usePrefs, type Text } from './prefs'
import { TxSheet } from './TxSheet'
import { Icon } from './icons'
import { UndoBar } from './ui'

const onHash = (changed: () => void) => {
  addEventListener('hashchange', changed)
  return () => removeEventListener('hashchange', changed)
}
/** An external store re-reads the address after subscribing, so a change during start-up is not missed. */
const useRoute = () => useSyncExternalStore(onHash, () => location.hash.replace(/^#\/?/, ''))

export function App() {
  const route = useRoute()
  // Redraws every screen when the language or a format changes.
  usePrefs()
  const [adding, setAdding] = useState(false)
  useEffect(() => {
    setAdding(false)
    scrollTo(0, 0)
  }, [route])
  // Recurring entries are added when the app opens, and when it comes back to the front on a later day.
  useEffect(() => {
    const run = () => { if (!document.hidden) runRecurring().catch(console.error) }
    run()
    document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [])
  const [page, id] = route.split('/')

  const link = (to: string, icon: 'home' | 'list' | 'people' | 'stats', text: Text) => (
    <a href={`#/${to}`} aria-current={page === to ? 'page' : undefined}><Icon name={icon} />{t(text)}</a>
  )
  return (
    <>
      <main key={route}>
        {page === 'transactions' ? <Transactions />
          : page === 'stats' ? <Stats />
          : page === 'settings' ? <Settings />
          : page === 'categories' ? <Categories />
          : page === 'region' ? <Region />
          : page === 'recurring' ? <RecurringPage />
          : page === 'udhaar' ? (id ? <PersonPage id={Number(id) || 0} /> : <People />)
          : <Home />}
      </main>
      {/* A new page clears it, so an entry never comes back after its person or category was deleted. */}
      <UndoBar key={`undo-${route}`} />
      <nav className="tabs" aria-label={t('Main')}>
        {link('', 'home', 'Home')}
        {link('transactions', 'list', 'Spends')}
        <button className="fab" aria-label={t('Add expense or income')} onClick={() => setAdding(true)}><Icon name="plus" /></button>
        {link('udhaar', 'people', 'Udhaar')}
        {link('stats', 'stats', 'Stats')}
      </nav>
      {adding && <TxSheet onClose={() => setAdding(false)} />}
    </>
  )
}
