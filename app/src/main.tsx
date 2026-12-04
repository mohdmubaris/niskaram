import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { SplashScreen } from '@capacitor/splash-screen'
import App from './App.tsx'
import { MiniWidget } from './pages/MiniWidget'
import './index.css'

// The desktop app's small always-on-top widget window loads index.html#/mini.
const mini = location.hash === '#/mini'
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {mini ? <MiniWidget /> : <App />}
  </StrictMode>,
)
// Hand over from the native launch screen to our animated Bismillah splash.
SplashScreen.hide().catch(() => {})
