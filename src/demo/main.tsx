// Must come first: the modules below touch `chrome` as soon as they mount.
import './chrome-stub'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { notifyChanged } from '@/lib/db'
import { bootTheme } from '@/ui/hooks'
import '@/ui/theme.css'
import { DemoPage } from './DemoPage'
import { seedSampleData } from './sample-data'

bootTheme()

// Render first, seed after. The UI subscribes to database changes, so it fills
// in on its own, and the page paints without waiting on IndexedDB.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DemoPage />
  </StrictMode>,
)

void seedSampleData().then(notifyChanged)
