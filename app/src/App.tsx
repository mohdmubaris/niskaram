import { Component, useEffect, useState, type ReactNode } from 'react'
import { HashRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Landing } from './pages/Landing'
import { GenderStep, WelcomeSlides } from './components/Welcome'
import { RewardsHost } from './components/Rewards'
import { InboxHost } from './components/Inbox'
import { Icon, Star, ToastHost } from './components/ui'
import { AppProvider, useApp } from './lib/app'
import { useT } from './lib/i18n'
import { haptic } from './lib/haptics'
import { useAdhanAtPrayerTimes } from './lib/adhan'
import { isNative, store, wasSignedIn } from './lib/store'
import { Admin } from './pages/Admin'
import { AuthPage, Splash } from './pages/Auth'
import { Duas } from './pages/Duas'
import { ChildGuard, FamilyPage } from './pages/Family'
import { SalahLockGuard, SalahLockPage } from './pages/SalahLock'
import { Home } from './pages/Home'
import { More } from './pages/More'
import { Onboarding } from './pages/Onboarding'
import { NudgeInbox, PushBridge } from './pages/NudgeInbox'
import { PrayerCheck } from './pages/PrayerCheck'
import { Progress } from './pages/Progress'
import { QiblaPage } from './pages/QiblaPage'
import { QuranPage } from './pages/QuranPage'

function TabBar() {
  const t = useT()
  const tabs = [
    { to: '/', label: t('today'), icon: <Icon.home /> },
    { to: '/progress', label: t('track'), icon: <Icon.chart /> },
    { to: '/quran', label: 'Qur’an', icon: <Icon.book /> },
    { to: '/family', label: t('family'), icon: <Icon.users /> },
    { to: '/more', label: t('more'), icon: <Icon.menu /> },
  ]
  const { pathname } = useLocation()
  const active = Math.max(0, tabs.findIndex((x) => (x.to === '/' ? pathname === '/' : pathname.startsWith(x.to))))
  return (
    <>
      {/* soft fade so page content doesn't show sharply behind the floating bar (phones) */}
      <div className="tab-fade" aria-hidden />
      <nav className="tabbar" style={{ ['--active' as string]: active }}>
        {/* Shown only in the computer sidebar layout */}
        <div className="tb-brand" aria-hidden><Star size={30} /><b>SalahMate</b></div>
        {/* one highlight pill that slides to the chosen tab */}
        <span className="tab-pill" aria-hidden />
        {tabs.map((x) => (
          <NavLink key={x.to} to={x.to} end onClick={() => haptic.tick()} className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
            <span className="tab-ic">{x.icon}</span><span className="tab-label">{x.label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  )
}

function Shell() {
  const { user, authReady, prefs, place } = useApp()
  const { pathname } = useLocation()
  useAdhanAtPrayerTimes(user ? place : null, prefs, prefs.adhanOn !== false)
  const [minSplash, setMinSplash] = useState(true)
  const [splashGone, setSplashGone] = useState(false)
  const [forceGo, setForceGo] = useState(false)
  useEffect(() => {
    // Returning users go straight in (a short bismillah); first-timers see the full splash.
    const a = setTimeout(() => setMinSplash(false), wasSignedIn() ? 900 : 2200)
    const b = setTimeout(() => setForceGo(true), wasSignedIn() ? 22000 : 7000) // never stay on the splash forever
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [])
  const leaving = (!minSplash && authReady) || forceGo
  useEffect(() => { if (leaving) { const id = setTimeout(() => setSplashGone(true), 700); return () => clearTimeout(id) } }, [leaving])

  const [introSeen, setIntroSeen] = useState(() => !!localStorage.getItem('nk.introSeen'))

  let body
  if (!authReady && !forceGo) body = null
  // First launch of the installed app: welcome slides before sign-in.
  else if (!user && isNative && !introSeen) body = <WelcomeSlides onDone={() => { localStorage.setItem('nk.introSeen', '1'); setIntroSeen(true) }} />
  // Website visitors who aren't signed in see the homepage first; the installed apps go straight to sign-in.
  else if (!user) body = !isNative &&pathname !== '/signin' && pathname !== '/signup' && pathname !== '/manage'
    ? <Landing />
    : <AuthPage key={pathname} initial={pathname === '/signin' || pathname === '/manage' ? 'signin' : 'signup'} />
  else if (user.disabled) body = (
    <div className="main page stack center" style={{ paddingTop: 80 }}>
      <h1>Account paused</h1><p className="muted">Please contact support if you think this is a mistake.</p>
      <button className="btn ghost" onClick={() => store.signOut()}>Sign out</button>
    </div>
  )
  else if (!prefs.onboarded) body = <Onboarding />
  // People who joined before this question existed are asked once.
  else if (!user.gender) body = <GenderStep onPick={(g) => store.updateProfile(user.uid, { gender: g })} />
  else body = (
    <div className="app">
      <main className={`main ${pathname.startsWith('/manage') ? 'main-wide' : ''}`}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/qibla" element={<QiblaPage />} />
          <Route path="/quran" element={<QuranPage />} />
          <Route path="/duas" element={<Duas />} />
          <Route path="/family" element={<FamilyPage />} />
          <Route path="/more" element={<More />} />
          <Route path="/salah-lock" element={<SalahLockPage />} />
          {/* The owner's dashboard: website only (type /#/manage), never linked or opened in the phone apps */}
          <Route path="/manage" element={isNative ? <Navigate to="/" replace /> : <Admin />} />
          {/* old admin address no longer opens the dashboard */}
          <Route path="/admin" element={<Navigate to="/" replace />} />
          <Route path="/signin" element={<Navigate to="/" replace />} />
          <Route path="/signup" element={<Navigate to="/" replace />} />
          <Route path="/welcome" element={<Navigate to="/" replace />} />
        </Routes>
        <DuasShortcut />
      </main>
      <TabBar />
      <SalahLockGuard />
      <ChildGuard />
      <PrayerCheck />
      <NudgeInbox />
      <PushBridge />
      <RewardsHost />
      <InboxHost user={user} />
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

/** Shows a friendly message instead of a blank or frozen screen if something crashes. */
class ErrorBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null }
  static getDerivedStateFromError(err: Error) { return { err } }
  componentDidCatch(err: Error) { console.error(err) }
  render() {
    if (!this.state.err) return this.props.children
    return (
      <div className="page stack center" style={{ paddingTop: 80 }}>
        <h1>Something went wrong</h1>
        <p className="muted" style={{ fontSize: 13, wordBreak: 'break-word' }}>{String(this.state.err.message || this.state.err)}</p>
        <button className="btn" onClick={() => location.reload()}>Reload</button>
      </div>
    )
  }
}

export default function App() {
  return (
    <ErrorBoundary>
    <AppProvider>
      <HashRouter>
        <Shell />
      </HashRouter>
    </AppProvider>
    </ErrorBoundary>
  )
}
