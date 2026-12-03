import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminContent, AdminFamilies, AdminOverview, AdminSystem, AdminUsers, DonationEditor } from '../components/AdminPanels'
import { AdminRewards } from '../components/AdminRewards'
import { AdminFilterBar, applyAdminFilter, EMPTY_FILTER, type AdminFilter } from '../components/AdminFilters'
import { Loader, toast } from '../components/ui'
import { useApp } from '../lib/app'
import { store } from '../lib/store'
import type { Family, Presence, Profile } from '../lib/types'
import { AdminAnalytics } from './AdminAnalytics'

const TABS = [
  { id: 'overview', icon: '🏠', label: 'Overview' },
  { id: 'analytics', icon: '📊', label: 'Analytics' },
  { id: 'users', icon: '👥', label: 'Users' },
  { id: 'families', icon: '👨‍👩‍👧', label: 'Families' },
  { id: 'rewards', icon: '🏅', label: 'Rewards' },
  { id: 'content', icon: '📣', label: 'Content' },
  { id: 'donations', icon: '💝', label: 'Donations' },
  { id: 'system', icon: '🛠️', label: 'System' },
] as const
type Tab = (typeof TABS)[number]['id']

/** Owner-only dashboard. Access is enforced by Firestore rules (admins/{uid}), not just this screen. */
export function Admin() {
  const { user, isAdmin, content } = useApp()
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('nk.adminTab') as Tab) || 'overview')
  const [users, setUsers] = useState<Profile[] | null>(null)
  const [families, setFamilies] = useState<Family[] | null>(null)
  const [pres, setPres] = useState<Record<string, Presence>>({})
  const [loadedAt, setLoadedAt] = useState(0)
  const [filter, setFilter] = useState<AdminFilter>(() => { try { return { ...EMPTY_FILTER, ...JSON.parse(sessionStorage.getItem('nk.adminFilter') || '{}') } } catch { return EMPTY_FILTER } })
  useEffect(() => { sessionStorage.setItem('nk.adminFilter', JSON.stringify(filter)) }, [filter])

  const load = useCallback(() => {
    store.listUsers().then(setUsers).catch(() => setUsers([]))
    store.listFamilies().then(setFamilies).catch(() => setFamilies([]))
    setLoadedAt(Date.now())
  }, [])

  useEffect(() => {
    if (!isAdmin) return
    load()
    return store.watchPresence((list) => setPres(Object.fromEntries(list.map((p) => [p.uid, p]))))
  }, [isAdmin, load])
  useEffect(() => { sessionStorage.setItem('nk.adminTab', tab) }, [tab])

  if (!user) return <Loader />
  if (!isAdmin) return <div className="page stack center"><h1>🔒</h1><p className="muted">This area is only for the SalahMate owner.</p><Link to="/" className="btn">Home</Link></div>

  const patchUser = async (u: Profile, patch: Partial<Profile>) => {
    await store.updateProfile(u.uid, patch)
    setUsers((list) => list?.map((x) => (x.uid === u.uid ? { ...x, ...patch } : x)) || null)
    toast('Updated')
  }
  const online = Object.values(pres).filter((p) => Date.now() - p.lastSeen < 5 * 60000).length
  const go = (t: string) => setTab(t as Tab)
  // Dashboard-wide filters: every section below sees only the matching people.
  const view = applyAdminFilter(filter, users, pres, families)
  const counts: Partial<Record<Tab, number | undefined>> = { users: view.users?.length, families: view.families?.length }
  const filterable = tab !== 'content' && tab !== 'system' && tab !== 'donations'

  return (
    <div className="page admin-shell">
      <header className="adm-head">
        <div>
          <h1>Admin</h1>
          <div className="sub">SalahMate control centre{loadedAt ? ` · updated ${new Date(loadedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <span className="chip green"><span className="live-dot" /> {online} online</span>
          <button className="btn ghost small" onClick={() => { load(); toast('Refreshed') }} aria-label="Refresh">↻</button>
          <Link to="/more" className="btn ghost small" style={{ textDecoration: 'none' }}>Close</Link>
        </div>
      </header>

      <div className="adm-layout">
        <nav className="adm-nav" aria-label="Admin sections">
          {TABS.map((x) => (
            <button key={x.id} className={tab === x.id ? 'on' : ''} onClick={() => setTab(x.id)}>
              <span className="adm-nav-ic">{x.icon}</span><span className="adm-nav-l">{x.label}</span>
              {counts[x.id] !== undefined && <em>{counts[x.id]}</em>}
            </button>
          ))}
        </nav>

        <section className="adm-body" key={tab}>
          {filterable && users && <AdminFilterBar f={filter} set={setFilter} pres={pres} total={users.length} shown={view.users?.length || 0} />}
          {tab === 'overview' && <AdminOverview users={view.users} families={view.families} pres={view.pres} go={go} />}
          {tab === 'analytics' && <AdminAnalytics users={view.users} />}
          {tab === 'users' && <AdminUsers users={view.users} pres={view.pres} families={families} onPatch={patchUser} />}
          {tab === 'families' && <AdminFamilies families={view.families} users={users} />}
          {tab === 'rewards' && <AdminRewards users={view.users} />}
          {tab === 'content' && <AdminContent content={content} />}
          {tab === 'donations' && <div className="adm-narrow"><DonationEditor content={content} /></div>}
          {tab === 'system' && <AdminSystem users={users} families={families} pres={pres} reload={load} />}
        </section>
      </div>
    </div>
  )
}
