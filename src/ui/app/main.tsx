import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { migrateLegacyIfNeeded } from '@/lib/migrate'
import { bootTheme } from '../hooks'
import '../theme.css'
import { Notebook } from './Notebook'

bootTheme()
void migrateLegacyIfNeeded()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Notebook />
  </StrictMode>,
)
