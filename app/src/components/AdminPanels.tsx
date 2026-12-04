import { useMemo, useState } from 'react'
import { DUA_CATEGORIES } from '../data/duas'
import { cloudEnabled } from '../lib/firebase'
import { relationById } from '../lib/relations'
import { currentWeekPoints, levelFor } from '../lib/rewards'
import { store } from '../lib/store'
import type { AppContent, Ayah, Dua, Family, Presence, Profile, Role } from '../lib/types'
import { Av } from './Avatar'
import { Sheet, Skeleton, toast } from './ui'

declare const __APP_VERSION__: string
const fmt = (n: number) => n.toLocaleString('en')
const day = 86400000
export const flagOf = (cc?: string) => (cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '🌍')
export function agoShort(ms?: number) {
  if (!ms) return '—'
  const m = Math.round((Date.now() - ms) / 60000)
  if (m < 1) return 'now'
  if (m < 60) return `${m}m ago`
  if (m < 1440) return `${Math.round(m / 60)}h ago`
  return `${Math.round(m / 1440)}d ago`
}
const dateStr = (ms?: number) => (ms ? new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—')

/* ------------------------------------------------------------------ */
/* Announcement banner (Home)                                          */
/* ------------------------------------------------------------------ */
const TONES = { info: { icon: '📣', label: 'Info' }, celebration: { icon: '🌙', label: 'Celebration' }, important: { icon: '⚠️', label: 'Important' } } as const
export function Announcement({ text, tone = 'info', link }: { text: string; tone?: AppContent['announcementTone']; link?: string }) {
  const t = TONES[tone || 'info']
  return (
    <div className={`card tight row ann ann-${tone || 'info'}`}>
      <span style={{ fontSize: 22 }}>{t.icon}</span>
      <p className="grow" style={{ fontSize: 14 }}>{text}</p>
      {link && <a className="btn small ghost" href={link} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>Open</a>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */
export function AdminOverview({ users, families, pres, go }: { users: Profile[] | null; families: Family[] | null; pres: Record<string, Presence>; go: (tab: string) => void }) {
  if (!users) return <Skeleton h={320} />
  const now = Date.now()
  const online = Object.values(pres).filter((p) => now - p.lastSeen < 5 * 60000).length
  const new7 = users.filter((u) => (u.createdAt || 0) > now - 7 * day).length
  const active7 = Object.values(pres).filter((p) => now - p.lastSeen < 7 * day).length
  const suspended = users.filter((u) => u.disabled).length
  const noFamily = users.filter((u) => !u.familyId).length
  const children = users.filter((u) => u.role === 'child').length
  const weekPts = users.reduce((a, u) => a + currentWeekPoints(u), 0)
  const kpis: [string, string | number, string, string?][] = [
    ['🟢', online, 'Online now', 'analytics'],
    ['👥', fmt(users.length), 'Users', 'users'],
    ['✨', new7, 'New this week', 'users'],
    ['📈', active7, 'Active this week', 'analytics'],
    ['👨‍👩‍👧', families ? families.length : '…', 'Families', 'families'],
    ['🧒', children, 'Children', 'users'],
    ['⭐', fmt(weekPts), 'Points this week', 'rewards'],
    ['⛔', suspended, 'Suspended', 'users'],
  ]
  const latest = [...users].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 8)
  const top = [...users].sort((a, b) => currentWeekPoints(b) - currentWeekPoints(a)).filter((u) => currentWeekPoints(u) > 0).slice(0, 5)
  return (
    <div className="adm-overview">
      <div className="adm-kpis">
        {kpis.map(([icon, v, label, tab]) => (
          <button key={label} className="adm-kpi" onClick={() => tab && go(tab)}>
            <span className="adm-kpi-ic">{icon}</span>
            <b>{v}</b><span>{label}</span>
          </button>
        ))}
      </div>
      <div className="adm-cols">
        <div className="card">
          <div className="row between"><h3>🆕 Newest people</h3><button className="link-btn" style={{ marginTop: 0 }} onClick={() => go('users')}>All users ›</button></div>
          {latest.map((u) => (
            <div key={u.uid} className="list-item"><div className="avatar" style={{ width: 38, height: 38, fontSize: 18 }}><Av p={u} /></div>
              <div className="grow"><b>{u.name}</b><p className="faint" style={{ fontSize: 12 }}>{flagOf(pres[u.uid]?.countryCode)} {pres[u.uid]?.city || pres[u.uid]?.country || '—'} · {pres[u.uid]?.os || 'device ?'}</p></div>
              <span className="faint" style={{ fontSize: 12 }}>{agoShort(u.createdAt)}</span></div>
          ))}
        </div>
        <div className="stack">
          <div className="card">
            <h3>🔔 Needs attention</h3>
            <div className="adm-attn">
              <button onClick={() => go('users')}><b>{suspended}</b><span>suspended accounts</span></button>
              <button onClick={() => go('users')}><b>{noFamily}</b><span>people not in a family</span></button>
              <button onClick={() => go('users')}><b>{users.filter((u) => !pres[u.uid]).length}</b><span>never opened since update</span></button>
            </div>
          </div>
          <div className="card">
            <h3>🏆 Top this week</h3>
            {top.length ? top.map((u, i) => (
              <div key={u.uid} className="list-item"><span style={{ width: 22, textAlign: 'center' }}>{['🥇', '🥈', '🥉'][i] || i + 1}</span>
                <div className="avatar" style={{ width: 34, height: 34, fontSize: 16 }}><Av p={u} /></div><b className="grow">{u.name}</b><b>{currentWeekPoints(u)}</b></div>
            )) : <p className="faint" style={{ marginTop: 6 }}>No points yet this week.</p>}
          </div>
          <div className="card">
            <h3>⚡ Quick actions</h3>
            <div className="adm-quick">
              <button className="btn small" onClick={() => go('content')}>📣 Post announcement</button>
              <button className="btn small ghost" onClick={() => go('donations')}>💝 Donation link</button>
              <button className="btn small ghost" onClick={() => exportUsersCsv(users, pres)}>⬇️ Export users (CSV)</button>
              <button className="btn small ghost" onClick={() => go('rewards')}>🏅 Manage badges</button>
              <button className="btn small ghost" onClick={() => go('system')}>🛠️ System</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */
type SortKey = 'joined' | 'seen' | 'name' | 'points' | 'streak'
function csvCell(v: unknown) { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
export function exportUsersCsv(users: Profile[], pres: Record<string, Presence>) {
  const head = ['uid', 'name', 'email', 'role', 'relation', 'familyId', 'country', 'city', 'device', 'points', 'weekPoints', 'streak', 'badges', 'joined', 'lastSeen', 'suspended']
  const rows = users.map((u) => {
    const p = pres[u.uid]
    return [u.uid, u.name, u.email, u.role, u.relation || '', u.familyId || '', p?.country || '', p?.city || '', p ? `${p.os} ${p.kind}` : '', u.points || 0, currentWeekPoints(u), u.streak || 0, (u.badges || []).length,
      u.createdAt ? new Date(u.createdAt).toISOString() : '', p?.lastSeen ? new Date(p.lastSeen).toISOString() : '', u.disabled ? 'yes' : '']
  })
  const csv = [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  a.download = `salahmate-users-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  toast(`Exported ${users.length} users`)
}

export function AdminUsers({ users, pres, families, onPatch }: { users: Profile[] | null; pres: Record<string, Presence>; families: Family[] | null; onPatch: (u: Profile, p: Partial<Profile>) => Promise<void> }) {
  const [q, setQ] = useState('')
  const [role, setRole] = useState<'all' | Role>('all')
  const [status, setStatus] = useState<'all' | 'active' | 'suspended' | 'online' | 'nofamily'>('all')
  const [country, setCountry] = useState('all')
  const [sort, setSort] = useState<SortKey>('joined')
  const [open, setOpen] = useState<Profile | null>(null)
  const [limit, setLimit] = useState(100)
  const countries = useMemo(() => Array.from(new Set(Object.values(pres).map((p) => p.country).filter(Boolean))).sort() as string[], [pres])
  const famName = (id?: string | null) => families?.find((f) => f.id === id)?.name
  if (!users) return <Skeleton h={320} />
  const now = Date.now()
  const list = users.filter((u) => {
    const p = pres[u.uid]
    if (q && !`${u.name} ${u.email} ${u.uid}`.toLowerCase().includes(q.toLowerCase())) return false
    if (role !== 'all' && u.role !== role) return false
    if (status === 'active' && u.disabled) return false
    if (status === 'suspended' && !u.disabled) return false
    if (status === 'online' && !(p && now - p.lastSeen < 5 * 60000)) return false
    if (status === 'nofamily' && u.familyId) return false
    if (country !== 'all' && p?.country !== country) return false
    return true
  }).sort((a, b) =>
    sort === 'name' ? a.name.localeCompare(b.name)
      : sort === 'points' ? (b.points || 0) - (a.points || 0)
      : sort === 'streak' ? (b.streak || 0) - (a.streak || 0)
      : sort === 'seen' ? (pres[b.uid]?.lastSeen || 0) - (pres[a.uid]?.lastSeen || 0)
      : (b.createdAt || 0) - (a.createdAt || 0))

  return (
    <div className="card adm-users">
      <div className="adm-toolbar">
        <input className="input grow" placeholder="🔍 Search name, email or ID" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" value={role} onChange={(e) => setRole(e.target.value as typeof role)}><option value="all">All roles</option><option value="parent">Parents</option><option value="child">Children</option><option value="adult">Adults</option></select>
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}><option value="all">Any status</option><option value="online">Online now</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="nofamily">Not in a family</option></select>
        <select className="input" value={country} onChange={(e) => setCountry(e.target.value)}><option value="all">All countries</option>{countries.map((c) => <option key={c}>{c}</option>)}</select>
        <select className="input" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}><option value="joined">Newest first</option><option value="seen">Last seen</option><option value="name">Name A–Z</option><option value="points">Most points</option><option value="streak">Longest streak</option></select>
        <button className="btn small ghost" onClick={() => exportUsersCsv(list, pres)}>⬇️ CSV</button>
      </div>
      <p className="faint" style={{ fontSize: 12, margin: '8px 2px' }}>{list.length} of {users.length} people</p>

      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Person</th><th>Role</th><th>Family</th><th>Where · device</th><th className="num">Points</th><th className="num">Streak</th><th>Joined</th><th>Last seen</th><th /></tr></thead>
          <tbody>
            {list.slice(0, limit).map((u) => {
              const p = pres[u.uid]
              const isOn = p && now - p.lastSeen < 5 * 60000
              return (
                <tr key={u.uid} className={u.disabled ? 'off' : ''} onClick={() => setOpen(u)}>
                  <td><div className="row" style={{ gap: 10 }}><div className="avatar" style={{ width: 34, height: 34, fontSize: 16 }}><Av p={u} /></div><div style={{ minWidth: 0 }}><b>{u.name}{isOn && <span className="live-dot" style={{ marginInlineStart: 6 }} />}</b><small>{u.email || u.uid}</small></div></div></td>
                  <td><span className={`role-chip r-${u.role}`}>{relationById(u.relation)?.label || u.role}</span></td>
                  <td>{famName(u.familyId) || <span className="faint">—</span>}</td>
                  <td>{p ? `${flagOf(p.countryCode)} ${p.city || p.country || ''} · ${p.os}` : <span className="faint">—</span>}</td>
                  <td className="num">{fmt(u.points || 0)}</td>
                  <td className="num">🔥 {u.streak || 0}</td>
                  <td>{dateStr(u.createdAt)}</td>
                  <td>{agoShort(p?.lastSeen)}</td>
                  <td>{u.disabled ? <span className="tier-chip" style={{ background: '#c2453d' }}>Suspended</span> : <span className="faint">›</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {list.length > limit && <button className="btn ghost" style={{ width: '100%', marginTop: 10 }} onClick={() => setLimit((l) => l + 200)}>Show more ({list.length - limit} left)</button>}

      <Sheet open={!!open} onClose={() => setOpen(null)}>
        {open && <UserDetails u={users.find((x) => x.uid === open.uid) || open} p={pres[open.uid]} famName={famName(open.familyId)} onPatch={onPatch} />}
      </Sheet>
    </div>
  )
}

function UserDetails({ u, p, famName, onPatch }: { u: Profile; p?: Presence; famName?: string; onPatch: (u: Profile, p: Partial<Profile>) => Promise<void> }) {
  const lv = levelFor(u.points || 0)
  const s = u.stats || {}
  const copy = (v: string, what: string) => navigator.clipboard?.writeText(v).then(() => toast(`${what} copied`)).catch(() => toast(v))
  return (
    <div className="stack">
      <div className="row" style={{ gap: 14 }}>
        <div className="avatar" style={{ width: 64, height: 64, fontSize: 30 }}><Av p={u} /></div>
        <div className="grow"><h2>{u.name}</h2><p className="faint">{u.email}</p>
          <p className="faint" style={{ fontSize: 12 }}>{relationById(u.relation)?.label || u.role} · {famName || 'no family'}</p></div>
      </div>
      <div className="adm-detail-grid">
        <div><span>Level</span><b>{lv.icon} {lv.name}</b></div>
        <div><span>Points</span><b>{fmt(u.points || 0)}</b></div>
        <div><span>This week</span><b>{currentWeekPoints(u)}</b></div>
        <div><span>Streak / best</span><b>{u.streak || 0} / {u.bestStreak || 0}</b></div>
        <div><span>Prayers logged</span><b>{fmt(s.prayers || 0)}</b></div>
        <div><span>In jamaah</span><b>{fmt(s.jamaah || 0)}</b></div>
        <div><span>Badges</span><b>{(u.badges || []).length}</b></div>
        <div><span>Reminders sent</span><b>{u.nudgesSent || 0}</b></div>
        <div><span>Joined</span><b>{dateStr(u.createdAt)}</b></div>
        <div><span>Last seen</span><b>{agoShort(p?.lastSeen)}</b></div>
        <div><span>Where</span><b>{p ? `${flagOf(p.countryCode)} ${p.city || p.country || '—'}` : '—'}</b></div>
        <div><span>Device</span><b>{p ? `${p.os} · ${p.kind}` : '—'}</b></div>
      </div>
      <label className="field"><span>Role</span>
        <select className="input" value={u.role} onChange={(e) => onPatch(u, { role: e.target.value as Role })}>
          <option value="adult">Adult / family member</option><option value="parent">Parent</option><option value="child">Child</option>
        </select>
      </label>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <button className={`btn ${u.disabled ? '' : 'danger'}`} onClick={() => onPatch(u, { disabled: !u.disabled })}>{u.disabled ? '✅ Enable account' : '⛔ Suspend account'}</button>
        <button className="btn ghost" onClick={() => copy(u.uid, 'User ID')}>Copy user ID</button>
        {u.email && <a className="btn ghost" href={`mailto:${u.email}`} style={{ textDecoration: 'none' }}>✉️ Email</a>}
      </div>
      <p className="faint" style={{ fontSize: 12 }}>Suspended people see “Account paused” and can’t use the app until you enable them again.</p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Families                                                            */
/* ------------------------------------------------------------------ */
export function AdminFamilies({ families, users }: { families: Family[] | null; users: Profile[] | null }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  if (!families || !users) return <Skeleton h={300} />
  const byId = Object.fromEntries(users.map((u) => [u.uid, u]))
  const list = families.filter((f) => !q || `${f.name} ${f.code}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.members.length - a.members.length)
  const sizes = families.map((f) => f.members.length)
  const avg = sizes.length ? (sizes.reduce((a, b) => a + b, 0) / sizes.length).toFixed(1) : '0'
  return (
    <div className="stack">
      <div className="adm-kpis small">
        <div className="adm-kpi"><span className="adm-kpi-ic">👨‍👩‍👧</span><b>{families.length}</b><span>Families</span></div>
        <div className="adm-kpi"><span className="adm-kpi-ic">👥</span><b>{avg}</b><span>Avg. members</span></div>
        <div className="adm-kpi"><span className="adm-kpi-ic">🧒</span><b>{users.filter((u) => u.familyId && u.role === 'child').length}</b><span>Children in families</span></div>
        <div className="adm-kpi"><span className="adm-kpi-ic">🏠</span><b>{Math.max(0, ...sizes)}</b><span>Largest family</span></div>
      </div>
      <div className="card">
        <input className="input" placeholder="🔍 Search family name or invite code" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="adm-fam-grid">
          {list.map((f) => {
            const members = f.members.map((id) => byId[id]).filter(Boolean) as Profile[]
            const owner = byId[f.ownerUid]
            const isOpen = open === f.id
            return (
              <div key={f.id} className={`adm-fam ${isOpen ? 'open' : ''}`}>
                <button className="adm-fam-head" onClick={() => setOpen(isOpen ? null : f.id)}>
                  <div className="adm-fam-avs">{members.slice(0, 4).map((m) => <span key={m.uid} className="avatar"><Av p={m} /></span>)}</div>
                  <div className="grow" style={{ minWidth: 0 }}><b>{f.name}</b><small>{f.members.length} members · code {f.code} · by {owner?.name || '—'}</small></div>
                  <span className="faint">{isOpen ? '▴' : '▾'}</span>
                </button>
                {isOpen && (
                  <div className="adm-fam-body">
                    {members.map((m) => (
                      <div key={m.uid} className="list-item"><div className="avatar" style={{ width: 32, height: 32, fontSize: 15 }}><Av p={m} /></div>
                        <div className="grow"><b>{m.name}</b>{m.uid === f.ownerUid && ' ★'}<p className="faint" style={{ fontSize: 12 }}>{relationById(f.roles?.[m.uid] || m.relation)?.label || m.role} · 🔥 {m.streak || 0} · {fmt(m.points || 0)} pts</p></div></div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
          {!list.length && <p className="faint">No families yet.</p>}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Content & announcements                                             */
/* ------------------------------------------------------------------ */
export function AdminContent({ content }: { content: AppContent }) {
  const [ann, setAnn] = useState(content.announcement || '')
  const [tone, setTone] = useState<NonNullable<AppContent['announcementTone']>>(content.announcementTone || 'info')
  const [until, setUntil] = useState(content.announcementUntil ? new Date(content.announcementUntil).toISOString().slice(0, 16) : '')
  const [annLink, setAnnLink] = useState(content.announcementLink || '')
  const [shr, setShr] = useState(content.shareUrl || '')
  const [dua, setDua] = useState<Dua>({ id: '', title: '', category: 'Daily life', arabic: '', translit: '', meaning: '', ref: '' })
  const [ayah, setAyah] = useState<Ayah>({ arabic: '', meaning: '', ref: '' })
  const live = !!content.announcement && (!content.announcementUntil || content.announcementUntil > Date.now())

  return (
    <div className="adm-cols">
      <div className="stack">
        <DonationEditor content={content} />

        <div className="card stack">
          <div className="row between"><h3>📣 Announcement</h3><span className={`chip ${live ? 'green' : ''}`}>{live ? '● Live' : 'Not showing'}</span></div>
          <p className="faint" style={{ fontSize: 13 }}>Shown at the top of everyone’s Today screen.</p>
          <textarea className="input" rows={3} value={ann} onChange={(e) => setAnn(e.target.value)} placeholder="e.g. Ramadan Mubarak! 🌙 Taraweeh times are now in the app." />
          <div className="seg">{(Object.keys(TONES) as (keyof typeof TONES)[]).map((k) => <button key={k} className={tone === k ? 'on' : ''} onClick={() => setTone(k)}>{TONES[k].icon} {TONES[k].label}</button>)}</div>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <label className="field grow"><span>Hide automatically after (optional)</span><input className="input" type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
            <label className="field grow"><span>Button link (optional)</span><input className="input" type="url" value={annLink} onChange={(e) => setAnnLink(e.target.value)} placeholder="https://…" /></label>
          </div>
          {ann.trim() && <div><p className="faint" style={{ fontSize: 12, marginBottom: 6 }}>Preview</p><Announcement text={ann} tone={tone} link={annLink || undefined} /></div>}
          <div className="row">
            <button className="btn grow" onClick={async () => { await store.saveContent({ announcement: ann.trim(), announcementTone: tone, announcementUntil: until ? new Date(until).getTime() : 0, announcementLink: annLink.trim() }); toast(ann.trim() ? 'Announcement is live' : 'Announcement hidden') }}>Publish</button>
            {content.announcement && <button className="btn ghost" onClick={async () => { setAnn(''); await store.saveContent({ announcement: '' }); toast('Announcement removed') }}>Remove</button>}
          </div>
        </div>

        <div className="card stack">
          <h3>🔗 Share link</h3>
          <label className="field"><span>App download / website link (used by the Share button)</span><input className="input" type="url" value={shr} onChange={(e) => setShr(e.target.value)} placeholder="https://niskaram-78425.web.app" /></label>
          <button className="btn" onClick={async () => { await store.saveContent({ shareUrl: shr.trim() }); toast('Saved for everyone') }}>Save share link</button>
        </div>
      </div>

      <div className="stack">
        <div className="card stack">
          <h3>🤲 Add a dua</h3>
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
          <h3>📖 Add an ayah of the day</h3>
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
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Donations                                                           */
/* ------------------------------------------------------------------ */
const isUrl = (s: string) => { try { const u = new URL(s); return u.protocol === 'https:' || u.protocol === 'http:' } catch { return false } }
export function DonationEditor({ content }: { content: AppContent }) {
  const [url, setUrl] = useState(content.donationUrl || '')
  const [label, setLabel] = useState(content.donationLabel || 'Donate')
  const [note, setNote] = useState(content.donationNote || '')
  const live = !!content.donationUrl
  const valid = !url.trim() || isUrl(url.trim())
  const save = async () => {
    if (!valid) { toast('That link doesn’t look right. It should start with https://'); return }
    await store.saveContent({ donationUrl: url.trim(), donationLabel: label.trim() || 'Donate', donationNote: note.trim() })
    toast(url.trim() ? 'Donation button is live for everyone 🤲' : 'Donation button hidden (shows “coming soon”)')
  }
  return (
    <div className="card stack donation-editor" id="donation">
      <div className="row between"><h3>💝 Donations (sadaqah)</h3><span className={`chip ${live ? 'green' : ''}`}>{live ? '● Live' : 'Not set'}</span></div>
      <p className="faint" style={{ fontSize: 13 }}>The Donate button on everyone’s More → Support card. Use any page: PayPal, Stripe, LaunchGood, Buy Me a Coffee, bank details page…</p>
      <label className="field"><span>Donation link</span>
        <input className={`input ${valid ? '' : 'bad'}`} type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.paypal.com/donate/…" />
      </label>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <label className="field grow"><span>Button text</span><input className="input" value={label} maxLength={24} onChange={(e) => setLabel(e.target.value)} placeholder="Donate" /></label>
        <label className="field grow"><span>Short message (optional)</span><input className="input" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="Every gift keeps it free for someone else" /></label>
      </div>
      <div>
        <p className="faint" style={{ fontSize: 12, marginBottom: 6 }}>Preview</p>
        <div className="card hero" style={{ padding: 16 }}>
          <b style={{ color: '#fff' }}>🤍 Support SalahMate</b>
          {note.trim() && <p style={{ marginTop: 6, opacity: 0.92, fontSize: 13 }}>{note}</p>}
          {url.trim() && valid ? <span className="btn accent small" style={{ marginTop: 10 }}>🤲 {label || 'Donate'}</span> : <p className="chip glass" style={{ marginTop: 10 }}>Donation link coming soon</p>}
        </div>
      </div>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <button className="btn grow" onClick={save}>Save</button>
        {url.trim() && valid && <a className="btn ghost" href={url.trim()} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>Open link ↗</a>}
        {live && <button className="btn ghost" onClick={async () => { setUrl(''); await store.saveContent({ donationUrl: '' }); toast('Donation button hidden') }}>Remove</button>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* System                                                              */
/* ------------------------------------------------------------------ */
export function AdminSystem({ users, families, pres, reload }: { users: Profile[] | null; families: Family[] | null; pres: Record<string, Presence>; reload: () => void }) {
  const project = import.meta.env.VITE_FB_PROJECT_ID as string | undefined
  const versions = Object.values(pres).reduce<Record<string, number>>((a, p) => { const v = p.version || '?'; a[v] = (a[v] || 0) + 1; return a }, {})
  const fb = (path: string) => `https://console.firebase.google.com/project/${project}/${path}`
  const links: [string, string, string][] = project ? [
    ['🔐', 'Sign-in users', fb('authentication/users')],
    ['🗄️', 'Database (Firestore)', fb('firestore/databases/-default-/data')],
    ['📜', 'Security rules', fb('firestore/databases/-default-/rules')],
    ['🌐', 'Website hosting', fb('hosting/sites')],
    ['⚙️', 'Cloud Functions', fb('functions')],
    ['💳', 'Usage & billing', fb('usage')],
  ] : []
  return (
    <div className="adm-cols">
      <div className="card">
        <div className="row between"><h3>🩺 Health</h3><button className="btn small ghost" onClick={reload}>↻ Refresh data</button></div>
        <div className="adm-detail-grid" style={{ marginTop: 10 }}>
          <div><span>Mode</span><b>{cloudEnabled ? '☁️ Cloud' : '📱 Demo (on device)'}</b></div>
          <div><span>Project</span><b>{project || '—'}</b></div>
          <div><span>This app version</span><b>v{__APP_VERSION__}</b></div>
          <div><span>Users loaded</span><b>{users ? fmt(users.length) : '…'}</b></div>
          <div><span>Families loaded</span><b>{families ? fmt(families.length) : '…'}</b></div>
          <div><span>Devices reporting</span><b>{fmt(Object.keys(pres).length)}</b></div>
        </div>
        <h3 style={{ marginTop: 16 }}>📦 App versions in use</h3>
        {Object.keys(versions).length ? Object.entries(versions).sort((a, b) => b[1] - a[1]).map(([v, n]) => (
          <div key={v} className="list-item"><b className="grow">v{v}</b><span className="faint">{n} {n === 1 ? 'device' : 'devices'}</span></div>
        )) : <p className="faint">No devices have reported yet.</p>}
      </div>
      <div className="card">
        <h3>🔗 Quick links</h3>
        <div className="adm-links">
          {links.map(([i, l, h]) => <a key={l} href={h} target="_blank" rel="noreferrer"><span>{i}</span>{l}<em>↗</em></a>)}
          <a href="https://github.com/mohdmubaris/niskaram/actions" target="_blank" rel="noreferrer"><span>🏗️</span>App builds (GitHub)<em>↗</em></a>
          <a href="https://github.com/mohdmubaris/niskaram/releases" target="_blank" rel="noreferrer"><span>📲</span>Downloads (iOS / Android)<em>↗</em></a>
        </div>
        <p className="faint" style={{ fontSize: 12, marginTop: 12 }}>Admins are added only in the database (collection “admins”), never from inside the app, so nobody can make themselves an admin.</p>
      </div>
    </div>
  )
}
