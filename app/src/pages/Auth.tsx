import { useState, type FormEvent } from 'react'
import { Icon, Star } from '../components/ui'
import { LANGS, useLang, useT } from '../lib/i18n'
import { isNative, store } from '../lib/store'
import { APP_NAME } from '../lib/brand'
import { platform } from '../lib/native'

export function Splash({ leaving }: { leaving: boolean }) {
  return (
    <div className={`splash ${leaving ? 'out' : ''}`}>
      <svg className="pattern" viewBox="0 0 400 400" aria-hidden>
        <defs>
          <pattern id="p" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M25 3l6 16 16 6-16 6-6 16-6-16-16-6 16-6z" fill="none" stroke="#fff" strokeOpacity="0.12" />
          </pattern>
        </defs>
        <rect width="400" height="400" fill="url(#p)" />
      </svg>
      <div style={{ position: 'relative' }}>
        <Star className="big-star" />
        <div className="bismillah">بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>
        <div className="meaning">In the name of Allah, the Most Gracious, the Most Merciful</div>
        <div className="brand">
          <div style={{ fontWeight: 800, fontSize: 22, letterSpacing: '0.02em' }}>{APP_NAME}</div>
          <div className="chip glass" style={{ marginTop: 10 }}>Free forever · No ads</div>
        </div>
      </div>
    </div>
  )
}

const ERR: Record<string, string> = {
  'auth/invalid-credential': 'That email and password don’t match. Try again or reset your password.',
  'auth/wrong-password': 'That email and password don’t match.',
  'auth/user-not-found': 'No account with that email yet. Create one below.',
  'auth/email-already-in-use': 'An account already uses this email. Try signing in.',
  'auth/weak-password': 'Please use at least 6 characters.',
  'auth/invalid-email': 'That email address doesn’t look right.',
  'auth/popup-closed-by-user': 'Sign in was cancelled.',
  'auth/too-many-requests': 'Too many tries. Please wait a moment.',
  'auth/missing-password': 'Please enter your password.',
  'auth/timeout': 'This is taking too long. Check your connection and try again.',
  'auth/missing-email': 'Please enter your email.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/unauthorized-domain': 'Google / Apple sign in isn’t available on this address. Please use email and password, or the app.',
  'auth/operation-not-allowed': 'This sign-in method isn’t switched on yet. Please use email and password.',
  'auth/popup-blocked': 'Your browser blocked the sign-in window. Allow pop-ups and try again.',
  'auth/user-disabled': 'This account has been paused. Contact support if this is a mistake.',
  'needs-cloud': 'This needs cloud accounts, which will be switched on soon. Use email for now.',
  'apple-ios-only': 'Apple sign in is for iPhone. On Android, please use Google or email.',
  'desktop-social': 'On the computer app, please use email, or sign in with Google on the website.',
  'auth/account-exists-with-different-credential': 'This email already has an account. Sign in with your email and password.',
}
const errText = (e: unknown) => {
  const code = (e as { code?: string; message?: string }).code || (e as Error).message
  // Show the short code for anything unexpected so problems can be traced.
  return ERR[code] || `Something went wrong. Please try again.${code?.startsWith('auth/') ? ` (${code.slice(5)})` : ''}`
}

/** Google / Apple: friendlier messages, and silence when the person simply cancelled. */
function socialErr(p: 'google' | 'apple', e: unknown) {
  const code = (e as { code?: string }).code || ''
  const msg = String((e as Error)?.message || '')
  const name = p === 'apple' ? 'Apple' : 'Google'
  if (/error 1001|canceled|cancelled|popup-closed-by-user|cancelled-popup-request|12501/i.test(code + ' ' + msg)) return ''
  if (/error 1000/.test(msg)) return 'Apple sign in couldn’t start on this phone. Check you’re signed in to iCloud (Settings → your name), then try again.'
  if (code === 'auth/invalid-credential') return `${name} sign in didn’t work. Please try again.`
  if (ERR[code]) return ERR[code]
  const short = code.startsWith('auth/') ? code.slice(5) : msg.slice(0, 80)
  return `${name} sign in didn’t work. Please try again${short ? ` (${short})` : ''}.`
}

export function AuthPage({ initial = 'signup' }: { initial?: 'signin' | 'signup' } = {}) {
  const t = useT()
  const { lang, setLang } = useLang()
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>(initial)
  const [name, setName] = useState('')
  const [email, setEmail] = useState(localStorage.getItem('nk.lastEmail') || '')
  const [pw, setPw] = useState('')
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr(''); setOk(''); setBusy(true)
    try {
      if (remember) localStorage.setItem('nk.lastEmail', email); else localStorage.removeItem('nk.lastEmail')
      // Never spin forever: give up after 25 s with a clear message.
      const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(Object.assign(new Error('timeout'), { code: 'auth/timeout' })), 25000))
      if (mode === 'signup') await Promise.race([store.signUp(name.trim() || 'Friend', email.trim(), pw, remember), timeout])
      else if (mode === 'signin') await Promise.race([store.signIn(email.trim(), pw, remember), timeout])
      else { await store.resetPassword(email.trim()); setOk(t('resetSent')) }
    } catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }

  const social = async (p: 'google' | 'apple') => {
    setErr(''); setBusy(true)
    try { await store.social(p) } catch (x) { const m = socialErr(p, x); if (m) setErr(m) } finally { setBusy(false) }
  }

  return (
    <div className="main page" style={{ paddingBottom: 40 }}>
      {!isNative && <a href="#/" className="link-btn" style={{ display: 'inline-block', margin: '0 0 12px' }}>← Back to home</a>}
      <div className="row between" style={{ marginBottom: 18 }}>
        <div className="row" style={{ gap: 10 }}>
          <Star size={34} className="star-spin" />
          <b style={{ fontSize: 20 }}>{t('appName')}</b>
        </div>
        <select className="input" style={{ width: 'auto', height: 40, fontSize: 14 }} value={lang} onChange={(e) => setLang(e.target.value as typeof lang)} aria-label={t('language')}>
          {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
      </div>

      <div className="hero" style={{ marginBottom: 22 }}>
        <div className="arabic" style={{ fontSize: 26, color: 'var(--accent-200)' }}>حَيَّ عَلَى الصَّلَاةِ</div>
        <h1 style={{ color: '#fff', marginTop: 4 }}>{t('tagline')}</h1>
        <div className="chip glass" style={{ marginTop: 12 }}>✨ {t('freeForever')}</div>
      </div>

      <form className="stack" onSubmit={submit}>
        {mode !== 'forgot' && (
          <div className="seg">
            <button type="button" className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>{t('signUp')}</button>
            <button type="button" className={mode === 'signin' ? 'on' : ''} onClick={() => setMode('signin')}>{t('signIn')}</button>
          </div>
        )}
        {mode === 'forgot' && <h2>{t('forgot')}</h2>}
        {mode === 'signup' && (
          <label className="field"><span>{t('name')}</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>
        )}
        <label className="field"><span>{t('email')}</span><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
        {mode !== 'forgot' && (
          <label className="field"><span>{t('password')}</span><input className="input" type="password" minLength={mode === 'signup' ? 8 : 6} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required /></label>
        )}
        {mode !== 'forgot' && (
          <div className="row between">
            <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />{t('rememberMe')}</label>
            {mode === 'signin' && <button type="button" className="faint" style={{ fontWeight: 700, color: 'var(--green-600)' }} onClick={() => setMode('forgot')}>{t('forgot')}</button>}
          </div>
        )}
        {err && <p className="error">{err}</p>}
        {ok && <p className="success">{ok}</p>}
        <button className="btn" disabled={busy}>
          {busy ? <span className="dots"><span /><span /><span /></span> : mode === 'signup' ? t('signUp') : mode === 'signin' ? t('signIn') : t('sendReset')}
        </button>
        {mode === 'forgot' && <button type="button" className="btn ghost" onClick={() => setMode('signin')}>{t('backToSignIn')}</button>}
        {mode === 'signup' && (
          <p className="faint center" style={{ fontSize: 12.5 }}>
            By creating an account you agree to the <a href={`${isNative ? 'https://niskaram-78425.web.app/' : './'}terms.html`} target="_blank" rel="noreferrer">Terms</a> and <a href={`${isNative ? 'https://niskaram-78425.web.app/' : './'}privacy.html`} target="_blank" rel="noreferrer">Privacy Policy</a>.
          </p>
        )}
      </form>

      {mode !== 'forgot' && (
        <div className="stack" style={{ marginTop: 22 }}>
          <div className="divider">{t('orWith')}</div>
          <div className="row">
            <button className="btn ghost" disabled={busy} onClick={() => social('google')}><Icon.google /> Google</button>
            {/* Apple sign in works on iPhone and the website; Android uses Google or email. */}
            {platform !== 'android' && <button className="btn ghost" disabled={busy} onClick={() => social('apple')}><Icon.apple /> Apple</button>}
          </div>
          {!store.cloud && <p className="faint center">{t('demoNote')}</p>}
        </div>
      )}
    </div>
  )
}
