import { createRoot } from 'react-dom/client'
import { App } from './App'
import '@fontsource-variable/anek-latin'
import './styles.css'

// Ask the browser not to evict our data when the device runs low on space.
navigator.storage?.persist?.()

createRoot(document.getElementById('root')!).render(<App />)
