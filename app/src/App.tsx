import { useEffect, useState } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Icon, ToastHost } from './components/ui'
import { AppProvider, useApp } from './lib/app'
import { useT } from './lib/i18n'
import { store } from './lib/store'
import { Admin } from './pages/Admin'
import { AuthPage, Splash } from './pages/Auth'
import { Duas } from './pages/Duas'
import { FamilyPage, LockGuard } from './pages/Family'
import { Home } from './pages/Home'
import { More } from './pages/More'
import { Onboarding } from './pages/Onboarding'
import { Progress } from './pages/Progress'
import { QiblaPage } from './pages/QiblaPage'

function TabBar() {
  const t = useT()
  const tabs = [
    { to: '/', label: t('today'), icon: <Icon.home /> },
    { to: '/progress', label: t('track'), icon: <Icon.chart /> },
    { to: '/qibla', label: t('qibla'), icon: <Icon.compass /> },
    { to: '/family', label: t('family'), icon: <Icon.users /> },
    { to: '/more', label: t('more'), icon: <Icon.menu /> },
  ]
  return (
    <nav className="tabbar">
      {tabs.map((x) => <NavLink key={x.to} to={x.to} end className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>{x.icon}<span>{x.label}</span></NavLink>)}
    </nav>
  )
}

function Shell() {
  const { user, authReady, prefs } = useApp()
  const [minSplash, setMinSplash] = useState(true)
  const [splashGone, setSplashGone] = useState(false)
  useEffect(() => { const id = setTimeout(() => setMinSplash(false), 2600); return () => clearTimeout(id) }, [])
  const leaving = !minSplash && authReady
  useEffect(() => { if (leaving) { const id = setTimeout(() => setSplashGone(true), 700); return () => clearTimeout(id) } }, [leaving])

  let body
  if (!authReady) body = null
  else if (!user) body = <AuthPage />
  else if (user.disabled) body = (
    <div className="main page stack center" style={{ paddingTop: 80 }}>
      <h1>Account paused</h1><p className="muted">Please contact support if you think this is a mistake.</p>
      <button className="btn ghost" onClick={() => store.signOut()}>Sign out</button>
    </div>
  )
  else if (!prefs.onboarded) body = <Onboarding />
  else body = (
    <div className="app">
      <main className="main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/qibla" element={<QiblaPage />} />
          <Route path="/duas" element={<Duas />} />
          <Route path="/family" element={<FamilyPage />} />
          <Route path="/more" element={<More />} />
          <Route path="/admin" element={<Admin />} />
        </Routes>
        <DuasShortcut />
      </main>
      <TabBar />
      <LockGuard />
    </div>
  )

  return (
    <>
      {body}
      {!splashGone && <Splash leaving={leaving} />}
      <ToastHost />
    </>
  )
}

/** Duas live one tap away from Today via a floating button, keeping the tab bar to five simple items. */
function DuasShortcut() {
  const t = useT()
  const { pathname } = useLocation()
  if (pathname !== '/') return null
  return (
    <NavLink to="/duas" className={({ isActive }) => `duas-fab ${isActive ? 'hide' : ''}`} aria-label={t('duas')}>
      <Icon.book /><span>{t('duas')}</span>
    </NavLink>
  )
}

export default function App() {
  return (
    <AppProvider>
      <HashRouter>
        <Shell />
      </HashRouter>
    </AppProvider>
  )
}
