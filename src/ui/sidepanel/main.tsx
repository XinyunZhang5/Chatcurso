import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { migrateLegacyIfNeeded } from '@/lib/migrate'
import { bootTheme } from '../hooks'
import '../theme.css'
import { SidePanel } from './SidePanel'

bootTheme()

// The panel can be the first surface a user opens after updating, so it cannot
// assume the worker already ran the import. The call is idempotent.
void migrateLegacyIfNeeded()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SidePanel />
  </StrictMode>,
)
