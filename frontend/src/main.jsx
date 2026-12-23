import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import ConfirmDialog from './ConfirmDialog'
import { destination } from './legacyRoutes'
import './styles.css'
import '../../static/css/choices.css'

const redirect = destination(location.pathname)
if (redirect) location.replace(redirect)
else createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ConfirmDialog><App /></ConfirmDialog>
  </StrictMode>,
)
