import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, Sheet, toast } from '../components/ui'
import { useApp } from '../lib/app'
import { LANGS, useLang, useT } from '../lib/i18n'
import { autoMadhab, autoMethod, METHOD_LABELS, type MethodKey } from '../lib/prayer'
import { store } from '../lib/store'
import { Native, platform } from '../lib/native'
import { LocationPicker } from './Onboarding'

const DEFAULT_SHARE_URL = 'https://niskaram-78425.web.app'

/** Native share sheet where available (WhatsApp, Messages…), else copy the link, else open WhatsApp. */
async function shareApp(message: string, copiedMsg: string, url = DEFAULT_SHARE_URL) {
  url = url || DEFAULT_SHARE_URL
  try {
    if (navigator.share) { await navigator.share({ title: 'Niskaram', text: message, url }); return }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return // person closed the share sheet
  }
  try {
    await navigator.clipboard.writeText(`${message} ${url}`)
    toast(copiedMsg)
    return
  } catch { /* clipboard blocked: fall through */ }
  window.open(`https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`, '_blank', 'noopener')
}

const AVATARS =['🌙', '🌿', '⭐', '🌸', '🕌', '🌼', '🍃', '☀️', '🦋', '🐪', '📿', '🌻']

export function More() {
  const t = useT()
  const { lang, setLang } = useLang()
  const { user, prefs, setPrefs, place, content, isAdmin } = useApp()
  const [locOpen, setLocOpen] = useState(false)
  const [name, setName] = useState(user?.name || '')
  if (!user) return null

  return (
    <div className="page stack">
      <div className="page-head"><h1>{t('more')}</h1></div>

      <div className="card">
        <div className="row">
          <div className="avatar" style={{ width: 60, height: 60, fontSize: 30 }}>{user.avatar}</div>
          <div className="grow"><h2>{user.name}</h2><p className="faint">{user.email}</p></div>
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
          {AVATARS.map((a) => <button key={a} className="avatar" style={{ width: 40, height: 40, fontSize: 20, outline: user.avatar === a ? '2px solid var(--green-500)' : 'none' }} onClick={() => store.updateProfile(user.uid, { avatar: a })}>{a}</button>)}
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label={t('name')} />
          <button className="btn small" disabled={!name.trim() || name === user.name} onClick={async () => { await store.updateProfile(user.uid, { name: name.trim() }); toast('Saved') }}>{t('save')}</button>
        </div>
      </div>

      <div className="card hero" style={{ padding: 20 }}>
        <div className="row"><Icon.heart /><h2 style={{ color: '#fff' }}>{t('donate')}</h2></div>
        <p style={{ marginTop: 8, opacity: 0.92, fontSize: 14 }}>{t('donateBody')}</p>
        {content.donationUrl
          ? <a className="btn yellow" style={{ marginTop: 14, textDecoration: 'none' }} href={content.donationUrl} target="_blank" rel="noreferrer">🤲 Donate</a>
          : <p className="chip glass" style={{ marginTop: 12 }}>{t('donateSoon')}</p>}
        <div className="share-box">
          <h3 style={{ color: '#fff' }}>💚 {t('shareTitle')}</h3>
          <p style={{ marginTop: 6, opacity: 0.92, fontSize: 14 }}>{t('shareBody')}</p>
          <button className="btn yellow share-btn" onClick={() => shareApp(t('shareMsg'), t('linkCopied'), content.shareUrl)}>
            <span className="share-ic">📤</span> {t('shareBtn')}
          </button>
        </div>
      </div>

      <div className="card">
        <h3>{t('settings')}</h3>
        <button className="list-item" onClick={() => setLocOpen(true)}>
          <Icon.pin /><div className="grow"><b>{t('location')}</b><p className="faint">{place ? [place.city, place.country].filter(Boolean).join(', ') || `${place.lat.toFixed(2)}, ${place.lng.toFixed(2)}` : '—'}</p></div><span className="flip">›</span>
        </button>
        <label className="list-item"><span>🌐</span><b className="grow">{t('language')}</b>
          <select className="input" style={{ width: 'auto', height: 40 }} value={lang} onChange={(e) => setLang(e.target.value as typeof lang)}>{LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select>
        </label>
        <label className="list-item"><span>🧮</span><div className="grow"><b>{t('method')}</b>{prefs.method === 'auto' && place && <p className="faint">{METHOD_LABELS[autoMethod(place)]}</p>}</div>
          <select className="input" style={{ width: 150, height: 40 }} value={prefs.method} onChange={(e) => setPrefs({ method: e.target.value as MethodKey })}>{Object.entries(METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label className="list-item"><span>🌤️</span><div className="grow"><b>{t('madhab')}</b>{prefs.madhab === 'auto' && place && <p className="faint">{autoMadhab(place) === 'hanafi' ? 'Hanafi' : 'Shafi‘i, Maliki, Hanbali'}</p>}</div>
          <select className="input" style={{ width: 150, height: 40 }} value={prefs.madhab} onChange={(e) => setPrefs({ madhab: e.target.value as typeof prefs.madhab })}>
            <option value="auto">{t('auto')}</option><option value="shafi">Shafi‘i / Maliki / Hanbali</option><option value="hanafi">Hanafi</option>
          </select>
        </label>
        <label className="list-item"><Icon.bell /><b className="grow">{t('reminder')}</b>
          <select className="input" style={{ width: 'auto', height: 40 }} value={prefs.reminderMin} onChange={(e) => setPrefs({ reminderMin: Number(e.target.value) })}>{[0, 5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>{m ? `${m} ${t('minutes')}` : 'Off'}</option>)}</select>
        </label>
        <label className="list-item"><span style={{ fontSize: 20 }}>🤲</span><div className="grow"><b>{t('checkin')}</b><p className="faint">{t('checkinHint')}</p></div>
          <select className="input" style={{ width: 'auto', height: 40 }} value={prefs.checkinMin} onChange={(e) => setPrefs({ checkinMin: Number(e.target.value) })}>{[0, 10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m ? `${m} ${t('minutes')} ${t('after')}` : t('off')}</option>)}</select>
        </label>
        {platform === 'android' && (
          <button className="list-item" onClick={() => Native.openUsageAccessSettings().catch(() => {})}>
            <Icon.lock /><div className="grow"><b>Screen-time lock permissions</b><p className="faint">Needed on a child’s phone: usage access, then “display over other apps”. Tap again for the second one.</p></div><span className="flip">›</span>
          </button>
        )}
        <div className="list-item"><span>🎨</span><b className="grow">{t('theme')}</b>
          <div className="seg" style={{ width: 200 }}>{(['system', 'light', 'dark'] as const).map((m) => <button key={m} className={prefs.theme === m ? 'on' : ''} onClick={() => setPrefs({ theme: m })}>{t(m)}</button>)}</div>
        </div>
      </div>

      {isAdmin && <Link to="/admin" className="btn ghost" style={{ textDecoration: 'none' }}>🛠️ {t('admin')}</Link>}
      <button className="btn danger" onClick={() => store.signOut()}>{t('signOut')}</button>
      <p className="faint center">{t('about')}<br />v{__APP_VERSION__}{store.cloud ? '' : ' · demo mode'}</p>

      <Sheet open={locOpen} onClose={() => setLocOpen(false)}>
        <h2 style={{ marginBottom: 14 }}>{t('location')}</h2>
        <LocationPicker onDone={() => setLocOpen(false)} />
      </Sheet>
    </div>
  )
}
