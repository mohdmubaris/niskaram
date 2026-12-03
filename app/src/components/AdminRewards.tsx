import { useMemo, useState } from 'react'
import {
  badgeCatalog, currentWeekPoints, DEFAULT_BADGES, DEFAULT_RULES, getRewardsConfig, levelFor, metricById, METRICS, pointRules,
  TIERS, type BadgeDef, type PointRules, type RewardsConfig,
} from '../lib/rewards'
import { store } from '../lib/store'
import type { Profile } from '../lib/types'
import { useRewardsConfig } from './Rewards'
import { Av } from './Avatar'
import { Sheet, Skeleton, toast } from './ui'

const fmt = (n: number) => n.toLocaleString('en')
type Board = 'points' | 'week' | 'badges' | 'streak'
const BOARD_LABEL: Record<Board, string> = { points: 'All-time points', week: 'This week', badges: 'Badges', streak: 'Best streak' }
const boardValue = (u: Profile, b: Board) =>
  b === 'points' ? u.points || 0 : b === 'week' ? currentWeekPoints(u) : b === 'badges' ? (u.badges || []).length : Math.max(u.bestStreak || 0, u.streak || 0)

async function saveConfig(patch: (c: RewardsConfig) => RewardsConfig, msg = 'Saved for everyone') {
  const next = patch(structuredClone(getRewardsConfig() || {}))
  await store.saveRewardsConfig(next)
  toast(msg)
}

/* ------------------------------------------------------------------ */
/* Leaderboard                                                         */
/* ------------------------------------------------------------------ */
function Leaderboard({ users }: { users: Profile[] }) {
  const [board, setBoard] = useState<Board>('points')
  const [q, setQ] = useState('')
  const ranked = useMemo(() => [...users].filter((u) => !u.disabled).sort((a, b) => boardValue(b, board) - boardValue(a, board)), [users, board])
  const shown = ranked.filter((u) => !q || `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase())).slice(0, 100)
  const totalPts = users.reduce((a, u) => a + (u.points || 0), 0)
  const totalBadges = users.reduce((a, u) => a + (u.badges || []).length, 0)
  const activeWeek = users.filter((u) => currentWeekPoints(u) > 0).length
  return (
    <div className="card">
      <h3>🏆 Top people</h3>
      <div className="an-kpis" style={{ marginTop: 10 }}>
        <div className="stat"><b>{fmt(totalPts)}</b><span>Points earned</span></div>
        <div className="stat"><b>{fmt(totalBadges)}</b><span>Badges won</span></div>
        <div className="stat"><b>{activeWeek}</b><span>Playing this week</span></div>
        <div className="stat"><b>{users.length ? Math.round(totalPts / users.length) : 0}</b><span>Avg points</span></div>
      </div>
      <div className="seg" style={{ marginTop: 12 }}>
        {(Object.keys(BOARD_LABEL) as Board[]).map((b) => <button key={b} className={board === b ? 'on' : ''} onClick={() => setBoard(b)}>{BOARD_LABEL[b]}</button>)}
      </div>
      <input className="input" style={{ marginTop: 10 }} placeholder="🔍 Find a person" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="lb" style={{ marginTop: 10 }}>
        {shown.map((u) => {
          const rank = ranked.indexOf(u) + 1
          const lv = levelFor(u.points || 0)
          return (
            <div key={u.uid} className="lb-row admin-lb" style={{ ['--i' as string]: Math.min(rank, 12) }}>
              <span className="lb-rank">{rank <= 3 ? ['🥇', '🥈', '🥉'][rank - 1] : rank}</span>
              <span className="avatar" style={{ width: 36, height: 36, fontSize: 18 }}><Av p={u} /></span>
              <span className="grow lb-name"><b>{u.name}</b><small>{lv.icon} {lv.name} · {(u.badges || []).length} badges · 🔥 {u.streak || 0} · {u.role}</small></span>
              <b className="lb-pts">{fmt(boardValue(u, board))}</b>
            </div>
          )
        })}
        {!shown.length && <p className="faint">Nobody yet.</p>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Points rules                                                        */
/* ------------------------------------------------------------------ */
const RULE_LABELS: Record<keyof PointRules, string> = {
  jamaah: '🕌 Prayed in jamaah', prayed: '✅ Prayed on time', late: '⏰ Prayed late', missed: '💭 Missed',
  perfect: '🌟 All five in a day (bonus)', fast: '🌙 Fasting', shukr: '💚 Gratitude note',
}
function PointsEditor() {
  const [r, setR] = useState<PointRules>(pointRules())
  return (
    <div className="card stack">
      <h3>⭐ Points for each action</h3>
      <p className="faint" style={{ fontSize: 13 }}>Changes apply to new logs from now on. Points already earned stay.</p>
      {(Object.keys(RULE_LABELS) as (keyof PointRules)[]).map((k) => (
        <label key={k} className="row between">
          <span>{RULE_LABELS[k]}</span>
          <input className="input" type="number" min={0} max={1000} style={{ width: 90, height: 40 }} value={r[k]} onChange={(e) => setR({ ...r, [k]: Math.max(0, Number(e.target.value) || 0) })} />
        </label>
      ))}
      <div className="row">
        <button className="btn grow" onClick={() => saveConfig((c) => ({ ...c, rules: r }))}>Save points</button>
        <button className="btn ghost" onClick={() => { setR(DEFAULT_RULES); saveConfig((c) => { delete c.rules; return c }, 'Back to default points') }}>Default</button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Badge manager                                                       */
/* ------------------------------------------------------------------ */
function BadgeEditor({ b, done }: { b: BadgeDef | null; done: () => void }) {
  const isNew = !b
  const [metric, setMetric] = useState(b?.metric || METRICS[0].id)
  const [threshold, setThreshold] = useState(b?.threshold || 10)
  const [icon, setIcon] = useState(b?.icon || metricById(metric)?.icon || '🏅')
  const [name, setName] = useState(b?.name || '')
  const [desc, setDesc] = useState(b?.desc || '')
  const [active, setActive] = useState(b?.active !== false)
  const builtIn = b && !b.custom ? DEFAULT_BADGES.find((x) => x.id === b.id) : null
  const m = metricById(metric)

  const save = async () => {
    if (isNew) {
      const id = `custom-${metric}-${threshold}-${Date.now().toString(36)}`
      const nb: BadgeDef = { id, metric, threshold, icon, name: name || `${m?.label} ${fmt(threshold)}`, desc: desc || m?.desc(fmt(threshold)) || '', tier: 'bronze', days: 0, active, custom: true }
      await saveConfig((c) => ({ ...c, custom: [...(c.custom || []), nb] }), 'Badge added')
    } else if (b!.custom) {
      await saveConfig((c) => ({ ...c, custom: (c.custom || []).map((x) => (x.id === b!.id ? { ...x, icon, name, desc, threshold, active } : x)) }))
    } else {
      await saveConfig((c) => ({ ...c, overrides: { ...(c.overrides || {}), [b!.id]: { icon, name, desc, threshold, active } } }))
    }
    done()
  }
  const reset = async () => { await saveConfig((c) => { if (c.overrides) delete c.overrides[b!.id]; return c }, 'Back to default'); done() }
  const remove = async () => { await saveConfig((c) => ({ ...c, custom: (c.custom || []).filter((x) => x.id !== b!.id) }), 'Badge deleted'); done() }

  return (
    <div className="stack">
      <h2>{isNew ? 'Add a badge' : 'Edit badge'}</h2>
      {isNew && (
        <label className="field"><span>What it counts</span>
          <select className="input" value={metric} onChange={(e) => { setMetric(e.target.value); setIcon(metricById(e.target.value)?.icon || '🏅') }}>
            {METRICS.map((x) => <option key={x.id} value={x.id}>{x.icon} {x.label} ({x.group})</option>)}
          </select>
        </label>
      )}
      <div className="row">
        <label className="field" style={{ width: 90 }}><span>Icon</span><input className="input" value={icon} maxLength={4} onChange={(e) => setIcon(e.target.value)} style={{ fontSize: 22, textAlign: 'center' }} /></label>
        <label className="field grow"><span>Target ({m?.label})</span><input className="input" type="number" min={1} value={threshold} onChange={(e) => setThreshold(Math.max(1, Number(e.target.value) || 1))} /></label>
      </div>
      <label className="field"><span>Name</span><input className="input" value={name} placeholder={`${m?.label} ${fmt(threshold)}`} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>Description</span><input className="input" value={desc} placeholder={m?.desc(fmt(threshold))} onChange={(e) => setDesc(e.target.value)} /></label>
      <label className="row between" style={{ cursor: 'pointer' }}><b>Active (people can earn it)</b><input type="checkbox" className="switch" checked={active} onChange={(e) => setActive(e.target.checked)} /></label>
      <button className="btn" onClick={save}>{isNew ? 'Add badge' : 'Save'}</button>
      {builtIn && <button className="btn ghost" onClick={reset}>Reset to default ({builtIn.name})</button>}
      {b?.custom && <button className="btn danger" onClick={remove}>Delete badge</button>}
    </div>
  )
}

function BadgeManager({ users }: { users: Profile[] }) {
  const [q, setQ] = useState('')
  const [group, setGroup] = useState('All')
  const [tier, setTier] = useState('All')
  const [edit, setEdit] = useState<BadgeDef | null | 'new'>(null)
  const [limit, setLimit] = useState(60)
  const { all } = badgeCatalog()
  const earned = useMemo(() => {
    const m = new Map<string, number>()
    users.forEach((u) => (u.badges || []).forEach((id) => m.set(id, (m.get(id) || 0) + 1)))
    return m
  }, [users])
  const groups = ['All', ...Array.from(new Set(METRICS.map((m) => m.group)))]
  const list = all.filter((b) =>
    (group === 'All' || metricById(b.metric)?.group === group) && (tier === 'All' || b.tier === tier) &&
    (!q || `${b.name} ${b.desc}`.toLowerCase().includes(q.toLowerCase())))
  const toggle = (b: BadgeDef) => b.custom
    ? saveConfig((c) => ({ ...c, custom: (c.custom || []).map((x) => (x.id === b.id ? { ...x, active: !(b.active !== false) } : x)) }), b.active !== false ? 'Badge turned off' : 'Badge turned on')
    : saveConfig((c) => ({ ...c, overrides: { ...(c.overrides || {}), [b.id]: { ...(c.overrides?.[b.id] || {}), active: !(b.active !== false) } } }), b.active !== false ? 'Badge turned off' : 'Badge turned on')

  return (
    <div className="card">
      <div className="row between">
        <h3>🏅 Badges <span className="faint" style={{ fontSize: 13 }}>{all.filter((b) => b.active).length} active of {all.length}</span></h3>
        <button className="btn small" onClick={() => setEdit('new')}>+ Add badge</button>
      </div>
      <p className="faint" style={{ fontSize: 13, marginTop: 4 }}>Sorted from easiest to hardest. Tap a badge to rename it, change its target or icon, or turn it off.</p>
      <input className="input" style={{ marginTop: 10 }} placeholder="🔍 Search badges" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="group-chips" style={{ marginTop: 8 }}>{groups.map((g) => <button key={g} className={`pchip-btn ${group === g ? 'on' : ''}`} onClick={() => setGroup(g)}>{g}</button>)}</div>
      <div className="group-chips" style={{ marginTop: 6 }}>{['All', ...TIERS.map((x) => x.id)].map((x) => <button key={x} className={`pchip-btn ${tier === x ? 'on' : ''}`} onClick={() => setTier(x)}>{x === 'All' ? 'All tiers' : TIERS.find((y) => y.id === x)!.label}</button>)}</div>
      <div className="adm-badges">
        {list.slice(0, limit).map((b) => (
          <div key={b.id} className={`adm-badge tier-${b.tier} ${b.active === false ? 'off' : ''}`}>
            <button className="adm-b-main" onClick={() => setEdit(b)}>
              <span className="adm-b-icon">{b.icon}</span>
              <span className="grow"><b>{b.name}</b>{b.custom ? <span className="chip" style={{ marginInlineStart: 6, padding: '1px 6px', fontSize: 10 }}>custom</span> : null}<small>{b.desc}</small></span>
              <span className="adm-b-meta"><span className={`tier-chip tier-${b.tier}`}>{TIERS.find((x) => x.id === b.tier)?.label}</span><small>{earned.get(b.id) || 0} earned</small></span>
            </button>
            <input type="checkbox" className="switch" checked={b.active !== false} onChange={() => toggle(b)} aria-label={`${b.name} active`} />
          </div>
        ))}
      </div>
      {list.length > limit && <button className="btn ghost" style={{ width: '100%', marginTop: 10 }} onClick={() => setLimit((l) => l + 100)}>Show more ({list.length - limit} left)</button>}
      <Sheet open={!!edit} onClose={() => setEdit(null)}>
        {edit && <BadgeEditor key={edit === 'new' ? 'new' : edit.id} b={edit === 'new' ? null : edit} done={() => setEdit(null)} />}
      </Sheet>
    </div>
  )
}

/** Admin → Rewards tab. */
export function AdminRewards({ users }: { users: Profile[] | null }) {
  useRewardsConfig()
  const [sec, setSec] = useState<'top' | 'badges' | 'points'>('top')
  if (!users) return <Skeleton h={300} />
  return (
    <div className="stack">
      <div className="seg">
        <button className={sec === 'top' ? 'on' : ''} onClick={() => setSec('top')}>Leaderboard</button>
        <button className={sec === 'badges' ? 'on' : ''} onClick={() => setSec('badges')}>Badges</button>
        <button className={sec === 'points' ? 'on' : ''} onClick={() => setSec('points')}>Points</button>
      </div>
      {sec === 'top' && <Leaderboard users={users} />}
      {sec === 'badges' && <BadgeManager users={users} />}
      {sec === 'points' && <PointsEditor />}
    </div>
  )
}
