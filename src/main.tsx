import { createRoot } from 'react-dom/client'
import { App } from './App'
import { showLanguage } from './prefs'
import { keepUpdated } from './update'
import '@fontsource-variable/anek-latin'
import './styles.css'

// iOS before 17.4 and Chrome before 117 do not have this.
Map.groupBy ??= (items, keyOf) => {
  const groups = new Map()
  let i = 0
  for (const item of items) {
    const key = keyOf(item, i++)
    groups.has(key) ? groups.get(key).push(item) : groups.set(key, [item])
  }
  return groups
}

// Ask the browser not to evict our data when the device runs low on space.
navigator.storage?.persist?.()

keepUpdated()
showLanguage()
createRoot(document.getElementById('root')!).render(<App />)
