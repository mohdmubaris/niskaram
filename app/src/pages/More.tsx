import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, Sheet, toast } from '../components/ui'
import { ACCENTS, useApp } from '../lib/app'
import { APP_NAME } from '../lib/brand'
import { LANGS, useLang, useT } from '../lib/i18n'
import { autoMadhab, autoMethod, METHOD_LABELS, PRAYERS, type MethodKey } from '../lib/prayer'
import { isNative, store } from '../lib/store'
import { platform, requestNotifications } from '../lib/native'
import { enablePush } from '../lib/push'
import { ADHAN_VOICES, previewAdhan } from '../lib/adhan'
import { play } from '../lib/sfx'
import { Av, photoFromFile } from '../components/Avatar'
import { PeriodSettings } from '../components/PeriodTracker'
import { LocationPicker } from './Onboarding'

// The installed apps open the hosted pages; the website uses its own copies.
const LEGAL_BASE = isNative ? 'https://niskaram-78425.web.app/' : './'

const AVATARS = ['🌙', '🌿', '⭐', '🌸', '🕌', '🌼', '🍃', '☀️', '🦋', '🐪', '📿', '🌻']

async function shareApp(text: string, url?: string) {
  const data = { title: APP_NAME, text, url: url || undefined }
  try {
    if (navigator.share) { await navigator.share(data); return }
  } catch (e) { if ((e as Error).name === 'AbortError') return }
  try { await navigator.clipboard.writeText(url ? `${text}\n${url}` : text); toast('Copied. Paste it in WhatsApp or anywhere 💚') }
  catch { window.open(`https://wa.me/?text=${encodeURIComponent(url ? `${text}\n${url}` : text)}`, '_blank') }
}


const SKINS: { id: 'classic' | 'black' | 'golden' | 'glass' | 'dusk'; label: string; bg: string; hero: string; card: string }[] = [
  { id: 'classic', label: '🌿 Classic', bg: '#f3f8f5', hero: 'linear-gradient(140deg, #063d27, #22a56c)', card: '#ffffff' },
  { id: 'black', label: '🖤 Black', bg: '#000000', hero: 'linear-gradient(140deg, #000, #2a2a2a)', card: '#141414' },
  { id: 'golden', label: '✨ Golden', bg: '#fbf6ea', hero: 'linear-gradient(140deg, #5a3d08, #d4a537)', card: '#fffdf7' },
  { id: 'dusk', label: '🌙 Dusk', bg: 'linear-gradient(180deg, #0b2a6e, #1557d1 55%, #ff8a3c)', hero: 'linear-gradient(140deg, #ff8a2e, #e8401c 55%, #1a3f9e)', card: 'rgba(8,20,58,.75)' },
  { id: 'glass', label: '🫧 Glass', bg: 'linear-gradient(165deg, #c7d6ff, #ecd5ff 55%, #c9f3ea)', hero: 'linear-gradient(140deg, rgba(79,70,229,.8), rgba(219,39,119,.55))', card: 'rgba(255,255,255,.55)' },
]

export function More() {
  const t = useT()
  const { lang, setLang } = useLang()
  const { user, prefs, setPrefs, place, content } = useApp()
  const [locOpen, setLocOpen] = useState(false)
  const [delOpen, setDelOpen] = useState(false)
  const [delPw, setDelPw] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [name, setName] = useState(user?.name || '')
  if (!user) return null

  return (
    <div className="page stack">
      <div className="page-head"><h1>{t('more')}</h1></div>

      <div className="more-cols stack">

      <div className="more-quick">
        <Link to="/quran" className="card quran-entry" style={{ textDecoration: 'none', color: 'inherit' }}>
          <span className="quran-entry-ic" aria-hidden>📖</span>
          <b>Qur’an</b><p className="faint">114 surahs · tajweed colours</p>
        </Link>
        <Link to="/qibla" className="card quran-entry qibla-entry" style={{ textDecoration: 'none', color: 'inherit' }}>
          <span className="quran-entry-ic" aria-hidden>🧭</span>
          <b>{t('qibla')}</b><p className="faint">Find the direction of the Kaaba</p>
        </Link>
      </div>

      <Link to="/salah-lock" className="card sl-entry" style={{ textDecoration: 'none', color: 'inherit' }}>
        <span className="sl-entry-ic" aria-hidden>🔒</span>
        <div className="grow"><b>Salah Lock</b><p className="faint">Lock Instagram, YouTube, TikTok… until you pray</p></div>
        <span className="flip" aria-hidden>›</span>
      </Link>

      <div className="card">
        <div className="row">
          <label className="avatar photo-pick" style={{ width: 72, height: 72, fontSize: 34 }} title="Change profile photo">
            <Av p={user} />
            <span className="photo-cam" aria-hidden>📷</span>
            <input type="file" accept="image/*" hidden onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try { await store.updateProfile(user.uid, { photo: await photoFromFile(f) }); toast('Profile photo updated') } catch { toast('Couldn’t use that image. Try another one.') }
            }} />
          </label>
          <div className="grow">
            <h2>{user.name}</h2><p className="faint">{user.email}</p>
            {user.photo
              ? <button className="link-btn" style={{ marginTop: 4 }} onClick={() => store.updateProfile(user.uid, { photo: '' }).then(() => toast('Photo removed'))}>Remove photo</button>
              : <p className="faint" style={{ fontSize: 12, marginTop: 2 }}>Tap the picture to add a photo</p>}
          </div>
        </div>
        <p className="faint" style={{ fontSize: 12, marginTop: 12 }}>{user.photo ? 'Or use an icon instead:' : 'Or pick an icon:'}</p>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
          {AVATARS.map((a) => <button key={a} className="avatar" style={{ width: 40, height: 40, fontSize: 20, outline: !user.photo && user.avatar === a ? '2px solid var(--green-500)' : 'none' }} onClick={() => store.updateProfile(user.uid, { avatar: a, photo: '' })}>{a}</button>)}
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label={t('name')} />
          <button className="btn small" disabled={!name.trim() || name === user.name} onClick={async () => { await store.updateProfile(user.uid, { name: name.trim() }); toast('Saved') }}>{t('save')}</button>
        </div>
      </div>

      {/* Account: sign out and delete account, easy to find right under the profile (App Store guideline 5.1.1(v)) */}
      <div className="card" id="account">
        <h3>Account</h3>
        <div className="list" style={{ marginTop: 8 }}>
          <button className="list-item" onClick={() => store.signOut()}>
            <span aria-hidden>🚪</span><b className="grow">{t('signOut')}</b><span className="flip">›</span>
          </button>
          <button className="list-item" onClick={() => { setDelPw(''); setDelOpen(true) }}>
            <span aria-hidden>🗑️</span>
            <div className="grow" style={{ textAlign: 'start' }}>
              <b style={{ color: 'var(--danger, #d14343)' }}>Delete account</b>
              <p className="faint" style={{ fontSize: 12 }}>Permanently delete your account and all your data</p>
            </div>
            <span className="flip">›</span>
          </button>
        </div>
      </div>

      {/* No donation links in the iPhone app: Apple only allows them for registered non-profits (guideline 3.2.1). */}
      {platform !== 'ios' && <div className="card hero" style={{ padding: 20 }}>
        <div className="row"><Icon.heart /><h2 style={{ color: '#fff' }}>{t('donate')}</h2></div>
        <p style={{ marginTop: 8, opacity: 0.92, fontSize: 14 }}>{t('donateBody')}</p>
        {content.donationNote && <p style={{ marginTop: 6, opacity: 0.92, fontSize: 13, fontWeight: 600 }}>{content.donationNote}</p>}
        {content.donationUrl && /^https:\/\//i.test(content.donationUrl)
          ? <a className="btn accent" style={{ marginTop: 14, textDecoration: 'none' }} href={content.donationUrl} target="_blank" rel="noreferrer">🤲 {content.donationLabel || 'Donate'}</a>
          : <p className="chip glass" style={{ marginTop: 12 }}>{t('donateSoon')}</p>}
      </div>}

      <div className="card share-card">
        <div className="row"><span className="share-emoji">💚</span><h3 className="grow">{t('shareTitle')}</h3></div>
        <p className="muted" style={{ marginTop: 8, fontSize: 14 }}>{t('shareBody')}</p>
        <button className="btn" style={{ marginTop: 14 }} onClick={() => shareApp(t('shareMsg'), content.shareUrl)}>📤 {t('shareApp')}</button>
      </div>

      <div className="card">
        <h3>Appearance</h3>
        <p className="faint" style={{ fontSize: 13, marginTop: 2 }}>Choose how SalahMate looks. Classic stays the default.</p>
        <div className="skin-grid four">
          {SKINS.map((k) => (
            <button key={k.id} className={`skin-tile ${(prefs.skin || 'classic') === k.id ? 'on' : ''}`} onClick={() => setPrefs({ skin: k.id })} aria-pressed={(prefs.skin || 'classic') === k.id}>
              <span className="skin-prev" style={{ background: k.bg }}><i style={{ background: k.hero }} /><b style={{ background: k.card }} /><b style={{ background: k.card }} /></span>
              <span className="skin-name">{k.label}{k.id === 'classic' && <small> · default</small>}</span>
            </button>
          ))}
        </div>
        <div className="list-item" style={{ opacity: prefs.skin === 'black' || prefs.skin === 'dusk' ? 0.5 : 1 }}><span>🌗</span><div className="grow"><b>Mode</b>{(prefs.skin === 'black' || prefs.skin === 'dusk') && <p className="faint">{prefs.skin === 'black' ? 'Black' : 'Dusk'} is always dark</p>}</div>
          <div className="seg" style={{ width: 200 }}>{(['system', 'light', 'dark'] as const).map((m) => <button key={m} className={prefs.theme === m ? 'on' : ''} onClick={() => setPrefs({ theme: m })}>{t(m)}</button>)}</div>
        </div>
        <div className="list-item"><span>🎨</span><div className="grow"><b>{t('accent')}</b>
          <div className="swatches" style={{ marginTop: 10 }}>{ACCENTS.map((a) => (
            <button key={a.id} className={`swatch ${prefs.accent === a.id ? 'on' : ''}`} style={{ background: a.color, color: a.color }} aria-label={a.label} title={a.label} onClick={() => setPrefs({ accent: a.id, accentPicked: true })} />
          ))}</div></div>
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
        <label className="list-item" style={{ cursor: 'pointer' }}><span>🔔</span>
          <div className="grow"><b>Sound effects</b><p className="faint">Soft sounds for tasbih taps, points, badges and reminders</p></div>
          <input type="checkbox" className="switch" checked={prefs.soundFx === true} onChange={(e) => { setPrefs({ soundFx: e.target.checked }); if (e.target.checked) setTimeout(() => play('points'), 50) }} />
        </label>
        <label className="list-item" style={{ cursor: 'pointer' }}><span>📿</span>
          <div className="grow"><b>Adhkar after each prayer</b><p className="faint">After you mark a prayer, offer the 2-minute sunnah adhkar</p></div>
          <input type="checkbox" className="switch" checked={user.afterSalahFlow !== false} onChange={(e) => store.updateProfile(user.uid, { afterSalahFlow: e.target.checked })} />
        </label>
        <div className="list-item"><span>🤝</span><b className="grow">I am a</b>
          <div className="seg" style={{ width: 200 }}>
            <button className={user.gender === 'male' ? 'on' : ''} onClick={() => store.updateProfile(user.uid, { gender: 'male' })}>Brother</button>
            <button className={user.gender === 'female' ? 'on' : ''} onClick={() => store.updateProfile(user.uid, { gender: 'female' })}>Sister</button>
          </div>
        </div>
        <PeriodSettings user={user} />
      </div>

      <div className="card">
        <h3>{t('notifications')}</h3>
        <label className="list-item" style={{ cursor: 'pointer' }}><span>🕌</span>
          <div className="grow"><b>Adhan at prayer times</b><p className="faint">Plays the adhan (30 seconds), even when the app is closed or the phone is locked. Press a volume button or swipe the notification away to stop it</p></div>
                    <input type="checkbox" className="switch" checked={prefs.adhanOn !== false} onChange={(e) => setPrefs({ adhanOn: e.target.checked })} />
        </label>
        {prefs.adhanOn !== false && (
          <div className="adhan-voices" role="radiogroup" aria-label="Adhan voice">
            {ADHAN_VOICES.map((v) => {
              const on = (prefs.adhanVoice || 'classic') === v.id
              return (
                <div key={v.id} className={`adhan-voice ${on ? 'on' : ''}`}>
                  <button type="button" role="radio" aria-checked={on} className="grow" onClick={() => setPrefs({ adhanVoice: v.id })}>
                    <b>{on ? '● ' : '○ '}{v.label}</b><small className="faint">{v.hint}</small>
                  </button>
                  <button type="button" className="icon-btn" aria-label={`Listen to ${v.label}`} onClick={() => previewAdhan(v.id)}>▶</button>
                </div>
              )
            })}
            <small className="faint">Recordings from Wikimedia Commons: {ADHAN_VOICES.map((v) => v.credit).join(' · ')}</small>
          </div>
        )}
        {platform === 'ios' && <LiveSettings />}
        <label className="list-item"><Icon.bell /><b className="grow">{t('reminder')}</b>
          <select className="input" style={{ width: 'auto', height: 40 }} value={prefs.reminderMin} onChange={(e) => setPrefs({ reminderMin: Number(e.target.value) })}>{[0, 5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>{m ? `${m} ${t('minutes')}` : 'Off'}</option>)}</select>
        </label>
        <label className="list-item"><span>🤲</span><div className="grow"><b>{t('checkAfter')}</b><p className="faint">{t('checkAfterHint')}</p></div>
          <select className="input" style={{ width: 'auto', height: 40 }} value={prefs.checkAfterMin} onChange={(e) => setPrefs({ checkAfterMin: Number(e.target.value) })}>{[0, 10, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m ? t('afterMin').replace('{m}', String(m)) : 'Off'}</option>)}</select>
        </label>
        <label className="list-item"><span>💚</span><b className="grow">{t('shukrReminder')}</b>
          {prefs.shukrOn && <input className="input" type="time" style={{ width: 112, height: 40, padding: '0 10px' }} value={prefs.shukrTime} onChange={(e) => setPrefs({ shukrTime: e.target.value || '21:00' })} />}
          <input type="checkbox" className="switch" checked={prefs.shukrOn} onChange={(e) => setPrefs({ shukrOn: e.target.checked })} />
        </label>
        <label className="list-item"><span>☀️</span><b className="grow">{t('morningReminder')}</b>
          <input type="checkbox" className="switch" checked={prefs.morningOn} onChange={(e) => setPrefs({ morningOn: e.target.checked })} />
        </label>
        <button className="list-item" onClick={async () => { const ok = await requestNotifications(); const fam = await enablePush(user); toast(ok || fam ? '✅ Notifications on, including family reminders' : 'Please allow notifications in your phone or browser settings') }}>
          <span>🔔</span><b className="grow">Allow notifications</b><span className="flip">›</span>
        </button>
      </div>
      </div>

      <p className="faint center" style={{ fontSize: 13 }}>
        <a href={`${LEGAL_BASE}privacy.html`} target="_blank" rel="noreferrer">Privacy</a> · <a href={`${LEGAL_BASE}terms.html`} target="_blank" rel="noreferrer">Terms</a> · <a href={`${LEGAL_BASE}support.html`} target="_blank" rel="noreferrer">Help &amp; support</a>
      </p>
      <p className="faint center">{t('about')}<br />v{__APP_VERSION__}{store.cloud ? '' : ' · demo mode'}</p>

      <Sheet open={delOpen} onClose={() => !deleting && setDelOpen(false)}>
        <h2>Delete your account?</h2>
        <p className="faint" style={{ marginTop: 8 }}>
          This permanently deletes your SalahMate account and everything in it: your profile and photo, salah history, points and badges,
          notifications and devices. {user.familyId ? 'You will also leave your family. ' : ''}This can’t be undone.
        </p>
        {(() => {
          const how = store.signInMethod()
          if (how === 'password') return (
            <>
              <p className="faint" style={{ marginTop: 14, fontSize: 13 }}>To confirm, enter your password.</p>
              <input className="input" type="password" autoComplete="current-password" placeholder={t('password')} value={delPw}
                onChange={(e) => setDelPw(e.target.value)} style={{ marginTop: 6 }} />
            </>
          )
          if (how === 'demo') return null
          return <p className="faint" style={{ marginTop: 14, fontSize: 13 }}>To confirm, you’ll sign in with {how === 'apple' ? 'Apple' : 'Google'} once more.</p>
        })()}
        <button className="btn danger" style={{ marginTop: 16, width: '100%' }}
          disabled={deleting || (store.signInMethod() === 'password' && !delPw)}
          onClick={async () => {
            setDeleting(true)
            try {
              await store.deleteAccount(user, delPw)
              setDelOpen(false)
              toast('Your account and all your data were deleted. May Allah accept from you 🤍')
            } catch (e) {
              const code = (e as { code?: string }).code || ''
              toast(code.includes('wrong-password') || code.includes('invalid-credential') ? 'That password isn’t right. Please try again.'
                : code.includes('popup-closed') || code.includes('cancel') ? 'Deletion cancelled.'
                : code.includes('network') ? 'You’re offline. Connect to the internet to delete your account.'
                : 'Couldn’t delete right now. Please try again.')
            } finally { setDeleting(false) }
          }}>{deleting ? 'Deleting…' : 'Delete my account permanently'}</button>
        <button className="btn ghost" style={{ marginTop: 8, width: '100%' }} disabled={deleting} onClick={() => setDelOpen(false)}>Cancel</button>
      </Sheet>

      <Sheet open={locOpen} onClose={() => setLocOpen(false)}>
        <h2 style={{ marginBottom: 14 }}>{t('location')}</h2>
        <LocationPicker onDone={() => setLocOpen(false)} />
      </Sheet>
    </div>
  )
}

const LEADS = [5, 10, 15, 30, 60, -1]

/** iPhone: Dynamic Island / lock-screen countdown: on or off, how early it starts, and for which prayers. */
function LiveSettings() {
  const { prefs, setPrefs } = useApp()
  const t = useT()
  const on = prefs.liveActivity !== false
  const lead = prefs.liveLead ?? 10
  const chosen = prefs.livePrayers || [...PRAYERS]
  const toggle = (p: string) => {
    const next = chosen.includes(p) ? chosen.filter((x) => x !== p) : PRAYERS.filter((x) => x === p || chosen.includes(x))
    if (next.length) setPrefs({ livePrayers: next })
  }
  return (
    <div className="live-set">
      <label className="list-item" style={{ cursor: 'pointer' }}><span>🏝️</span>
        <div className="grow"><b>Dynamic Island countdown</b>
          <p className="faint">{on
            ? lead < 0 ? 'Always shows the next prayer at the top of your iPhone and on the lock screen'
              : `Appears ${lead} minutes before each prayer, counts down to the adhan, then shows a “Prayed” button`
            : 'Off: nothing shows in the Dynamic Island or on the lock screen'}</p>
        </div>
        <input type="checkbox" className="switch" checked={on} onChange={(e) => setPrefs({ liveActivity: e.target.checked })} />
      </label>
      {on && (
        <div className="live-opts">
          <small className="faint">Start</small>
          <div className="row wrap" style={{ gap: 6 }}>
            {LEADS.map((m) => (
              <button key={m} type="button" className={`chip-btn ${lead === m ? 'on' : ''}`} onClick={() => setPrefs({ liveLead: m })}>
                {m < 0 ? 'Always' : m === 60 ? '1 hour before' : `${m} min before`}
              </button>
            ))}
          </div>
          <small className="faint">For</small>
          <div className="row wrap" style={{ gap: 6 }}>
            {PRAYERS.map((p) => (
              <button key={p} type="button" className={`chip-btn ${chosen.includes(p) ? 'on' : ''}`} onClick={() => toggle(p)}
                aria-pressed={chosen.includes(p)}>{t(p)}</button>
            ))}
          </div>
          <small className="faint">Ends by itself 45 minutes after the adhan, or as soon as you tap “Prayed”. Needs notifications on.</small>
        </div>
      )}
    </div>
  )
}
