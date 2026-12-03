import { LocalNotifications } from '@capacitor/local-notifications'
import { useEffect, useRef, useState } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Icon, toast, ToastHost } from './components/ui'
import { AppProvider, useApp } from './lib/app'
import { translate, useT } from './lib/i18n'
import { cancelCheckin, platform, setupNotifications, snoozeCheckin } from './lib/native'
import type { Prayer } from './lib/prayer'
import { initPush } from './lib/push'
import { store } from './lib/store'
import { Admin } from './pages/Admin'
import { AuthPage, Splash } from './pages/Auth'
import { Duas } from './pages/Duas'
import { FamilyPage, LockGuard, NudgeInbox } from './pages/Family'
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
      <NudgeInbox />
    </div>
  )

  return (
    <>
      {body}
      {!splashGone && <Splash leaving={leaving} />}
      <ToastHost />
      <NotificationActions />
    </>
  )
}

/**
 * Handles the buttons on "Have you prayed?" notifications (lock screen, banner, notification
 * shade): marks the prayer, or asks again in 10 minutes. Taps that arrive before sign-in
 * finishes are queued until the user is known.
 */
function NotificationActions() {
  const { user, prefs } = useApp()
  const queue = useRef<{ action: string; prayer: Prayer; day: string }[]>([])
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (platform === 'web') return
    setupNotifications()
    const h = LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
      const extra = a.notification.extra as { prayer?: Prayer; day?: string } | undefined
      if (!extra?.prayer || !extra.day) return
      queue.current.push({ action: a.actionId, prayer: extra.prayer, day: extra.day })
      setTick((n) => n + 1)
    })
    return () => { h.then((x) => x.remove()) }
  }, [])

  useEffect(() => { if (user && store.cloud) initPush(user.uid) }, [user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user || !queue.current.length) return
    const items = queue.current.splice(0)
    for (const { action, prayer, day } of items) {
      if (action === 'jamaah' || action === 'prayed') {
        store.setStatus(user.uid, day, prayer, action).then(() => toast(`${translate(prefs.lang, prayer)} · ${translate(prefs.lang, action)} 🤍`))
        cancelCheckin(prayer)
      } else if (action === 'snooze') {
        snoozeCheckin(prayer, day, prefs.lang)
        toast(translate(prefs.lang, 'goPray'))
      }
      // A plain tap ('tap') just opens the app; Today then shows the check-in pop-up.
    }
  }, [user, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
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
