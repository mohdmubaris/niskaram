import { useState } from 'react'
import { Icon, Star, toast } from '../components/ui'
import { useApp } from '../lib/app'
import { useT } from '../lib/i18n'
import { detectPlace, searchCity, type CityResult } from '../lib/location'
import { Native, platform, requestNotifications } from '../lib/native'
import { store } from '../lib/store'
import { enablePush } from '../lib/push'
import { GenderStep, WelcomeSlides } from '../components/Welcome'

export function LocationPicker({ onDone }: { onDone?: () => void }) {
  const t = useT()
  const { setPlace } = useApp()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<CityResult[]>([])
  const [busy, setBusy] = useState(false)

  const gps = async () => {
    setBusy(true)
    try { setPlace(await detectPlace()); onDone?.() } catch { toast('Location is off. Search for your city instead.') } finally { setBusy(false) }
  }
  const search = async (v: string) => {
    setQ(v)
    try { setResults(await searchCity(v)) } catch { setResults([]) }
  }
  return (
    <div className="stack">
      <button className="btn" onClick={gps} disabled={busy}>
        {busy ? <span className="dots"><span /><span /><span /></span> : <><Icon.pin /> {t('useGps')}</>}
      </button>
      <div className="divider">{t('searchCity')}</div>
      <input className="input" placeholder="Dubai, Kozhikode, London…" value={q} onChange={(e) => search(e.target.value)} />
      {results.length > 0 && (
        <div className="card tight">
          {results.map((r) => (
            <button key={`${r.lat},${r.lng}`} className="list-item" onClick={() => { setPlace(r); onDone?.() }}>
              <Icon.pin /> <span className="grow">{r.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Onboarding() {
  const t = useT()
  const { setPrefs, place, user } = useApp()
  // First time: welcome slides, then "brother or sister?", then location and notifications.
  const [intro, setIntro] = useState(() => !localStorage.getItem('nk.introSeen'))
  const [askGender, setAskGender] = useState(() => !user?.gender)
  const steps = ['location', 'notifications', ...(platform === 'android' ? ['usage'] : [])] as const
  const [i, setI] = useState(0)
  const step = steps[i]
  const next = () => (i + 1 < steps.length ? setI(i + 1) : setPrefs({ onboarded: true }))

  if (intro) return <WelcomeSlides onDone={() => { localStorage.setItem('nk.introSeen', '1'); setIntro(false) }} />
  if (askGender && user) return <GenderStep onPick={async (g) => { await store.updateProfile(user.uid, { gender: g }); setAskGender(false) }} />

  const art = step === 'location' ? '🕋' : step === 'notifications' ? '🔔' : '👨‍👩‍👧'
  return (
    <div className="main page" key={step} style={{ paddingBottom: 40, display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      <div className="row" style={{ gap: 6, marginBottom: 30 }}>
        {steps.map((s, k) => <div key={s} style={{ flex: 1, height: 5, borderRadius: 3, background: k <= i ? 'var(--green-500)' : 'var(--border)', transition: 'background .4s' }} />)}
      </div>
      <div className="center" style={{ position: 'relative', margin: '10px 0 26px' }}>
        <Star size={170} className="star-spin" />
        <div className="float" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 64 }}>{art}</div>
      </div>
      <h1 className="center">{step === 'location' ? t('permLocTitle') : step === 'notifications' ? t('permNotifTitle') : t('permUsageTitle')}</h1>
      <p className="muted center" style={{ margin: '12px 8px 26px' }}>{step === 'location' ? t('permLocBody') : step === 'notifications' ? t('permNotifBody') : t('permUsageBody')}</p>
      <div style={{ marginTop: 'auto' }} className="stack">
        {step === 'location' && <LocationPicker onDone={next} />}
        {step === 'notifications' && <button className="btn" onClick={async () => { await requestNotifications(); enablePush(user).catch(() => {}); next() }}><Icon.bell /> {t('allow')}</button>}
        {step === 'usage' && <button className="btn" onClick={async () => { try { await Native.openUsageAccessSettings() } catch { /* ignore */ } next() }}>{t('allow')}</button>}
        <button className="btn ghost" onClick={next}>{step === 'location' && place ? t('continue') : t('skip')}</button>
      </div>
    </div>
  )
}
