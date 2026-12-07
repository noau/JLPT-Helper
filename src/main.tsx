import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { applyTheme } from './lib/theme'
import { useProgress } from './store/progress'
import './index.css'

applyTheme(useProgress.getState().settings)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
