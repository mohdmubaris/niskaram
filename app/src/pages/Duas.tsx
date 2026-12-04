import { useMemo, useState } from 'react'
import { DUA_CATEGORIES, DUAS } from '../data/duas'
import { RAKAH, SALAH_STEPS, WUDU_STEPS } from '../data/guide'
import { useApp } from '../lib/app'
import { useT } from '../lib/i18n'
import type { Prayer } from '../lib/prayer'
import { AdhkarFlow } from '../components/AdhkarFlow'
import { MOODS, type Mood } from '../data/adhkar'
import { haptic } from '../lib/haptics'
import { lazy, Suspense } from 'react'
const QuranReader = lazy(() => import('../components/QuranReader').then((m) => ({ default: m.QuranReader })))

export function Duas() {
  const t = useT()
  const { content } = useApp()
  const [tab, setTab] = useState<'feel' | 'quran' | 'duas' | 'guide' | 'wudu'>(() => (location.hash.includes('quran') ? 'quran' : 'feel'))
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>('All')
  const [favs, setFavs] = useState<string[]>(() => JSON.parse(localStorage.getItem('nk.favs') || '[]'))
  const all = useMemo(() => [...DUAS, ...(content.extraDuas || [])], [content.extraDuas])
  const cats = ['All', '★', ...DUA_CATEGORIES, ...new Set((content.extraDuas || []).map((d) => d.category).filter((c) => !(DUA_CATEGORIES as readonly string[]).includes(c)))]
  const list = all.filter((d) =>
    (cat === 'All' || (cat === '★' ? favs.includes(d.id) : d.category === cat)) &&
    (!q || `${d.title} ${d.meaning} ${d.translit}`.toLowerCase().includes(q.toLowerCase())))
  const toggleFav = (id: string) => {
    const next = favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id]
    setFavs(next); localStorage.setItem('nk.favs', JSON.stringify(next))
  }

  return (
    <div className="page stack">
      <div className="page-head"><h1>{t('duas')}</h1></div>
      <div className="seg">
        <button className={tab === 'feel' ? 'on' : ''} onClick={() => setTab('feel')}>How I feel</button>
        <button className={tab === 'quran' ? 'on' : ''} onClick={() => setTab('quran')}>Qur’an</button>
        <button className={tab === 'duas' ? 'on' : ''} onClick={() => setTab('duas')}>{t('duas')}</button>
        <button className={tab === 'guide' ? 'on' : ''} onClick={() => setTab('guide')}>{t('guide')}</button>
        <button className={tab === 'wudu' ? 'on' : ''} onClick={() => setTab('wudu')}>{t('wudu')}</button>
      </div>

      {tab === 'feel' && <MoodReset />}
      {tab === 'quran' && <Suspense fallback={<div className="card soft faint">Opening the Qur’an…</div>}><QuranReader /></Suspense>}

      {tab === 'duas' && (
        <>
          <input className="input" placeholder={`🔍 ${t('search')}`} value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="row" style={{ overflowX: 'auto', paddingBottom: 4, gap: 8 }}>
            {cats.map((c) => <button key={c} className={`chip ${cat === c ? '' : 'green'}`} style={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => setCat(c)}>{c}</button>)}
          </div>
          {list.map((d, i) => (
            <div key={d.id} className="card" style={{ animation: 'rise .45s both', animationDelay: `${Math.min(i, 8) * 50}ms` }}>
              <div className="row between">
                <div><h3>{d.title}</h3><span className="faint">{d.category}</span></div>
                <button onClick={() => toggleFav(d.id)} aria-label="favourite" style={{ fontSize: 22, color: favs.includes(d.id) ? 'var(--accent-strong)' : 'var(--text-3)' }}>{favs.includes(d.id) ? '★' : '☆'}</button>
              </div>
              <p className="arabic" style={{ fontSize: 24, marginTop: 10 }}>{d.arabic}</p>
              <p style={{ fontStyle: 'italic', color: 'var(--green-700)', marginTop: 6, fontSize: 14 }}>{d.translit}</p>
              <p className="muted" style={{ marginTop: 6, fontSize: 15 }}>{d.meaning}</p>
              {d.ref && <span className="chip green" style={{ marginTop: 10 }}>{d.ref}</span>}
            </div>
          ))}
          {!list.length && <p className="faint center">No duas match.</p>}
        </>
      )}

      {tab === 'guide' && (
        <>
          <div className="card">
            <h3>Rak‘ahs of each prayer</h3>
            <table className="table" style={{ marginTop: 8 }}>
              <thead><tr><th></th><th>Sunnah before</th><th>Fard</th><th>Sunnah after</th></tr></thead>
              <tbody>{RAKAH.map((r) => <tr key={r.prayer}><td><b>{t(r.prayer as Prayer)}</b></td><td>{r.before || '–'}</td><td><b style={{ color: 'var(--green-600)' }}>{r.fard}</b></td><td>{r.after || '–'} {'note' in r ? r.note : ''}</td></tr>)}</tbody>
            </table>
          </div>
          {SALAH_STEPS.map((s, i) => <Step key={i} n={i + 1} title={s.t} body={s.d} ar={s.ar} />)}
        </>
      )}

      {tab === 'wudu' && WUDU_STEPS.map((s, i) => <Step key={i} n={i + 1} title={s.t} body={s.d} />)}
    </div>
  )
}

/** "How do I feel right now?" → one verse, one dua, one short dhikr: a 1-minute spiritual reset. */
function MoodReset() {
  const [mood, setMood] = useState<Mood | null>(null)
  const [flow, setFlow] = useState(false)
  return (
    <div className="stack">
      <p className="muted">Tap how you feel right now. You’ll get one verse, one dua and one short dhikr.</p>
      <div className="mood-grid">
        {MOODS.map((m, i) => (
          <button key={m.id} className={`mood ${mood?.id === m.id ? 'on' : ''}`} style={{ ['--i' as string]: i }} onClick={() => { setMood(m); haptic.tick() }}>
            <span>{m.icon}</span>{m.label}
          </button>
        ))}
      </div>
      {mood && (
        <div className="stack mood-steps" key={mood.id}>
          <div className="card mood-step"><span className="mood-n">1</span><div className="grow"><small>A verse for you</small><p className="arabic" style={{ fontSize: 24 }}>{mood.verse.ar}</p><p className="muted">{mood.verse.en}</p><span className="chip green" style={{ marginTop: 6 }}>{mood.verse.ref}</span></div></div>
          <div className="card mood-step"><span className="mood-n">2</span><div className="grow"><small>Make this dua</small><p className="arabic" style={{ fontSize: 24 }}>{mood.dua.ar}</p><p className="muted">{mood.dua.en}</p><span className="chip green" style={{ marginTop: 6 }}>{mood.dua.ref}</span></div></div>
          <div className="card mood-step"><span className="mood-n">3</span><div className="grow"><small>Dhikr × {mood.dhikr.count}</small><p className="arabic" style={{ fontSize: 24 }}>{mood.dhikr.ar}</p><p className="muted">{mood.dhikr.en}</p></div></div>
          <button className="btn accent" onClick={() => setFlow(true)}>Start the 1-minute reset</button>
        </div>
      )}
      {mood && flow && (
        <AdhkarFlow
          title={`${mood.icon} ${mood.label}`} subtitle="Verse · dua · dhikr"
          items={[
            { id: 'v', ar: mood.verse.ar, en: mood.verse.en, count: 1, ref: mood.verse.ref },
            { id: 'd', ar: mood.dua.ar, en: mood.dua.en, count: 1, ref: mood.dua.ref },
            mood.dhikr,
          ]}
          onClose={() => setFlow(false)}
        />
      )}
    </div>
  )
}

function Step({ n, title, body, ar }: { n: number; title: string; body: string; ar?: string }) {
  return (
    <div className="card row" style={{ alignItems: 'flex-start', animation: 'rise .45s both', animationDelay: `${n * 40}ms` }}>
      <div className="avatar" style={{ fontWeight: 800, fontSize: 18, color: 'var(--green-700)' }}>{n}</div>
      <div className="grow">
        <h3>{title}</h3>
        <p className="muted" style={{ marginTop: 4, fontSize: 15 }}>{body}</p>
        {ar && <p className="arabic" style={{ fontSize: 22, marginTop: 6 }}>{ar}</p>}
      </div>
    </div>
  )
}
