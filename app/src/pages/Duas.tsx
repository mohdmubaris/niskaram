import { useMemo, useState } from 'react'
import { DUA_CATEGORIES, DUAS } from '../data/duas'
import { RAKAH, SALAH_STEPS, WUDU_STEPS } from '../data/guide'
import { useApp } from '../lib/app'
import { useT } from '../lib/i18n'
import type { Prayer } from '../lib/prayer'

export function Duas() {
  const t = useT()
  const { content } = useApp()
  const [tab, setTab] = useState<'duas' | 'guide' | 'wudu'>('duas')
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
        <button className={tab === 'duas' ? 'on' : ''} onClick={() => setTab('duas')}>{t('duas')}</button>
        <button className={tab === 'guide' ? 'on' : ''} onClick={() => setTab('guide')}>{t('guide')}</button>
        <button className={tab === 'wudu' ? 'on' : ''} onClick={() => setTab('wudu')}>{t('wudu')}</button>
      </div>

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
