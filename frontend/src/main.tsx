import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
// CSS is bundled by Vite when imported from JS.
// Import all page styles here to guarantee they are applied,
// even if routes are code-split.
import './styles/global.css'
import './styles/setup.css'
import './styles/buy.css'
import './styles/result.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
)
