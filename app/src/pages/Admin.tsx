import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminRewards } from '../components/AdminRewards'
import { Av } from '../components/Avatar'
import { Loader, Skeleton, toast } from '../components/ui'
import { DUA_CATEGORIES } from '../data/duas'
import { useApp } from '../lib/app'
import { AdminAnalytics, ago, flag } from './AdminAnalytics'
import { store } from '../lib/store'
import type { Ayah, Dua, Presence, Profile, Role } from '../lib/types'

/** Owner-only dashboard. Access is enforced by Firestore rules (admins/{uid}), not just this screen. */
export function Admin() {
  const { user, isAdmin, content } = useApp()
  const [tab, setTab] = useState<'overview' | 'analytics' | 'rewards' | 'users' | 'content'>('analytics')
  const [users, setUsers] = useState<Profile[] | null>(null)
  const [stats, setStats] = useState<{ users: number; families: number } | null>(null)
  const [q, setQ] = useState('')
  const [pres, setPres] = useState<Record<string, Presence>>({})
  const [ann, setAnn] = useState(content.announcement || '')
  const [don, setDon] = useState(content.donationUrl || '')
  const [shr, setShr] = useState(content.shareUrl || '')
  const [dua, setDua] = useState<Dua>({ id: '', title: '', category: 'Daily life', arabic: '', translit: '', meaning: '', ref: '' })
  const [ayah, setAyah] = useState<Ayah>({ arabic: '', meaning: '', ref: '' })

  useEffect(() => { setAnn(content.announcement || ''); setDon(content.donationUrl || ''); setShr(content.shareUrl || '') }, [content.announcement, content.donationUrl, content.shareUrl])
  useEffect(() => {
    if (!isAdmin) return
    store.stats().then(setStats).catch(() => setStats({ users: 0, families: 0 }))
    store.listUsers().then(setUsers).catch(() => setUsers([]))
    return store.watchPresence((list) => setPres(Object.fromEntries(list.map((p) => [p.uid, p]))))
  }, [isAdmin])

  if (!user) return <Loader />
  if (!isAdmin) return <div className="page stack center"><h1>🔒</h1><p className="muted">This area is only for the SalahMate owner.</p><Link to="/" className="btn">Home</Link></div>

  const patchUser = async (u: Profile, patch: Partial<Profile>) => {
    await store.updateProfile(u.uid, patch)
    setUsers((list) => list?.map((x) => (x.uid === u.uid ? { ...x, ...patch } : x)) || null)
    toast('Updated')
  }
  const filtered = (users || []).filter((u) => !q || `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="page stack">
      <div className="page-head"><div><h1>Admin</h1><div className="sub">Manage users and content</div></div><Link to="/more" className="btn ghost small" style={{ textDecoration: 'none' }}>Close</Link></div>
      <div className="seg">
        {(['analytics', 'rewards', 'overview', 'users', 'content'] as const).map((x) => <button key={x} className={tab === x ? 'on' : ''} onClick={() => setTab(x)}>{x[0].toUpperCase() + x.slice(1)}</button>)}
      </div>

      {tab === 'analytics' && <AdminAnalytics users={users} />}
      {tab === 'rewards' && <AdminRewards users={users} />}

      {tab === 'overview' && (
        <>
          <div className="row">
            <div className="stat"><b>{stats ? stats.users : '…'}</b><span>Users</span></div>
            <div className="stat"><b>{stats ? stats.families : '…'}</b><span>Families</span></div>
            <div className="stat"><b>{users ? users.filter((u) => u.role === 'child').length : '…'}</b><span>Children</span></div>
          </div>
          <div className="card">
            <h3>Newest users</h3>
            {users ? users.slice(0, 8).map((u) => (
              <div key={u.uid} className="list-item"><div className="avatar"><Av p={u} /></div><div className="grow"><b>{u.name}</b><p className="faint">{u.email}</p></div><span className="faint">{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : ''}</span></div>
            )) : <Skeleton h={200} />}
          </div>
        </>
      )}

      {tab === 'users' && (
        <div className="card">
          <input className="input" placeholder="🔍 Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
          {!users && <div className="stack" style={{ marginTop: 12 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={50} />)}</div>}
          {filtered.map((u) => (
            <div key={u.uid} className="list-item" style={{ flexWrap: 'wrap', opacity: u.disabled ? 0.5 : 1 }}>
              <div className="avatar"><Av p={u} /></div>
              <div className="grow"><b>{u.name}</b><p className="faint">{u.email || u.uid} · 🔥 {u.streak || 0}{u.familyId ? ' · in a family' : ''}</p>
                {pres[u.uid] && <p className="faint">{flag(pres[u.uid].countryCode)} {pres[u.uid].city || pres[u.uid].country || '—'} · {pres[u.uid].os} {pres[u.uid].kind.toLowerCase()} · seen {ago(pres[u.uid].lastSeen)}</p>}</div>
              <select className="input" style={{ width: 110, height: 38 }} value={u.role} onChange={(e) => patchUser(u, { role: e.target.value as Role })}>
                <option value="adult">Adult</option><option value="parent">Parent</option><option value="child">Child</option>
              </select>
              <button className="btn ghost small" onClick={() => patchUser(u, { disabled: !u.disabled })}>{u.disabled ? 'Enable' : 'Suspend'}</button>
            </div>
          ))}
        </div>
      )}

      {tab === 'content' && (
        <>
          <div className="card stack">
            <h3>Announcement on everyone’s home screen</h3>
            <textarea className="input" value={ann} onChange={(e) => setAnn(e.target.value)} placeholder="e.g. Ramadan Mubarak! 🌙 (leave empty to hide)" />
            <h3>Donation link</h3>
            <input className="input" type="url" value={don} onChange={(e) => setDon(e.target.value)} placeholder="https://…" />
            <h3>App download / website link (used by the Share button)</h3>
            <input className="input" type="url" value={shr} onChange={(e) => setShr(e.target.value)} placeholder="https://…" />
            <button className="btn" onClick={async () => { await store.saveContent({ announcement: ann.trim(), donationUrl: don.trim(), shareUrl: shr.trim() }); toast('Saved for everyone') }}>Save</button>
          </div>

          <div className="card stack">
            <h3>Add a dua</h3>
            <input className="input" placeholder="Title" value={dua.title} onChange={(e) => setDua({ ...dua, title: e.target.value })} />
            <select className="input" value={dua.category} onChange={(e) => setDua({ ...dua, category: e.target.value })}>{DUA_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
            <textarea className="input arabic" placeholder="Arabic" value={dua.arabic} onChange={(e) => setDua({ ...dua, arabic: e.target.value })} />
            <input className="input" placeholder="Transliteration" value={dua.translit} onChange={(e) => setDua({ ...dua, translit: e.target.value })} />
            <textarea className="input" placeholder="Meaning" value={dua.meaning} onChange={(e) => setDua({ ...dua, meaning: e.target.value })} />
            <input className="input" placeholder="Reference (e.g. Qur’an 2:201)" value={dua.ref} onChange={(e) => setDua({ ...dua, ref: e.target.value })} />
            <button className="btn" disabled={!dua.title || !dua.arabic} onClick={async () => {
              await store.saveContent({ extraDuas: [...(content.extraDuas || []), { ...dua, id: 'c-' + Date.now() }] })
              setDua({ id: '', title: '', category: dua.category, arabic: '', translit: '', meaning: '', ref: '' }); toast('Dua added')
            }}>Add dua</button>
            {(content.extraDuas || []).map((d) => (
              <div key={d.id} className="list-item"><div className="grow"><b>{d.title}</b><p className="faint">{d.category}</p></div>
                <button className="btn danger small" onClick={() => store.saveContent({ extraDuas: (content.extraDuas || []).filter((x) => x.id !== d.id) })}>Remove</button></div>
            ))}
          </div>

          <div className="card stack">
            <h3>Add an ayah of the day</h3>
            <textarea className="input arabic" placeholder="Arabic" value={ayah.arabic} onChange={(e) => setAyah({ ...ayah, arabic: e.target.value })} />
            <textarea className="input" placeholder="Meaning" value={ayah.meaning} onChange={(e) => setAyah({ ...ayah, meaning: e.target.value })} />
            <input className="input" placeholder="Reference" value={ayah.ref} onChange={(e) => setAyah({ ...ayah, ref: e.target.value })} />
            <button className="btn" disabled={!ayah.arabic || !ayah.ref} onClick={async () => {
              await store.saveContent({ extraAyahs: [...(content.extraAyahs || []), ayah] }); setAyah({ arabic: '', meaning: '', ref: '' }); toast('Ayah added')
            }}>Add ayah</button>
            {(content.extraAyahs || []).map((a, i) => (
              <div key={i} className="list-item"><div className="grow"><b>{a.ref}</b><p className="faint">{a.meaning}</p></div>
                <button className="btn danger small" onClick={() => store.saveContent({ extraAyahs: (content.extraAyahs || []).filter((_, k) => k !== i) })}>Remove</button></div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
