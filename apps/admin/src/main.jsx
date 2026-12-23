import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { IconProvider } from '@ant-design/icons'
import App from './App'
import { AuthProvider } from './lib/auth'
import './index.css'

// The icons' own styles go in a layer, so that our classes win (see index.css).
const ICONS = { layer: 'antd' }

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <IconProvider value={ICONS}>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </IconProvider>
  </StrictMode>,
)
