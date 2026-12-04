import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  activeBadges, badgeById, ctxFromProfile, currentWeekPoints, FAMILY_SETTINGS, levelFor, metricById, metricValue, METRICS, pointRules,
  pointsOn, setPointsEnabled, setRewardsConfig, TIERS, weekKeyOf, type BadgeDef,
} from '../lib/rewards'
import { play } from '../lib/sfx'
import { haptic } from '../lib/haptics'
import { useApp } from '../lib/app'
import { Av } from './Avatar'
import { store } from '../lib/store'
import type { Profile } from '../lib/types'
import { Confetti } from './ui'

const fmt = (n: number) => n.toLocaleString('en')

/** Re-render when the owner changes badge settings. */
export function useRewardsConfig() {
  const [, setV] = useState(0)
  useEffect(() => {
    const on = () => setV((v) => v + 1)
    window.addEventListener('nk-rewards-config', on)
    return () => window.removeEventListener('nk-rewards-config', on)
  }, [])
}
const tierLabel = (t: BadgeDef['tier']) => TIERS.find((x) => x.id === t)?.label || ''

/* ------------------------------------------------------------------ */
/* Celebrations + loading the owner's badge settings                    */
/* ------------------------------------------------------------------ */
export function RewardsHost() {
  const [plus, setPlus] = useState<{ n: number; id: number } | null>(null)
  const [queue, setQueue] = useState<string[]>([])
  const [party, setParty] = useState(0)

  // The owner's edits (names, targets, on/off, point values) apply for everyone, live.
  useEffect(() => store.watchRewardsConfig(setRewardsConfig), [])
  // The family can switch points off altogether.
  const { user, prefs } = useApp()
  const showRewards = prefs.rewardsOn !== false
  const showRef = useRef(showRewards)
  showRef.current = showRewards
  const userRef = useRef<string | null>(null)
  userRef.current = user?.uid || null
  useEffect(() => {
    if (!user?.familyId) { setPointsEnabled(true); return }
    return store.watchControls(user.familyId, (c) => setPointsEnabled(c[FAMILY_SETTINGS]?.pointsOn !== false))
  }, [user?.familyId])

  useEffect(() => {
    const on = (e: Event) => {
      const { delta, badges } = (e as CustomEvent<{ delta: number; badges: string[] }>).detail
      // New badges also go to the notification centre (kept even when pop-ups are off).
      if (badges.length && userRef.current) {
        const names = badges.map((b) => badgeById(b)?.name).filter(Boolean).slice(0, 3).join(', ')
        store.addInbox(userRef.current, { kind: 'badge', title: badges.length > 1 ? `🏅 ${badges.length} new badges` : '🏅 New badge earned', body: `${names}. MashaAllah, keep going!`, link: '/progress' }).catch(() => {})
      }
      if (!showRef.current) return // points & badges switched off: keep counting quietly
      play(badges.length ? 'badge' : 'points')
      if (delta > 0) {
        const id = Date.now()
        setPlus({ n: delta, id })
        setTimeout(() => setPlus((p) => (p?.id === id ? null : p)), 1800)
      }
      if (badges.length) {
        // Several at once (e.g. first time): show the hardest three, not a long queue.
        const top = [...badges].sort((a, b) => (badgeById(b)?.days || 0) - (badgeById(a)?.days || 0)).slice(0, 3)
        setQueue((q) => [...q, ...top]); setParty(Date.now()); haptic.success()
      }
    }
    window.addEventListener('nk-rewards', on)
    return () => window.removeEventListener('nk-rewards', on)
  }, [])

  const badge = queue[0] ? badgeById(queue[0]) : null
  return createPortal(
    <>
      {plus && <div className="plus-pts" key={plus.id}>+{plus.n} <small>points</small> ⭐</div>}
      {badge && (
        <>
          <div className="backdrop" onClick={() => setQueue((q) => q.slice(1))} />
          <div className={`badge-pop tier-${badge.tier}`} role="dialog" aria-modal>
            <div className="bp-rays" aria-hidden />
            <div className="bp-icon">{badge.icon}</div>
            <p className="faint" style={{ fontWeight: 800, letterSpacing: '0.08em', fontSize: 12 }}>NEW {tierLabel(badge.tier).toUpperCase()} BADGE</p>
            <h2>{badge.name}</h2>
            <p className="muted">{badge.desc}</p>
            <button className="btn accent" style={{ marginTop: 16, width: '100%' }} onClick={() => setQueue((q) => q.slice(1))}>Alhamdulillah 🤍</button>
          </div>
        </>
      )}
      <Confetti run={party} />
    </>,
    document.body,
  )
}

/* ------------------------------------------------------------------ */
/* Badge carousel                                                       */
/* ------------------------------------------------------------------ */
const GROUPS = ['All', ...Array.from(new Set(METRICS.map((m) => m.group)))]

function BadgeCard({ b, value, has }: { b: BadgeDef; value: number; has: boolean }) {
  const pct = Math.min(1, value / b.threshold)
  return (
    <div className={`bc tier-${b.tier} ${has ? 'on' : ''}`} title={b.desc}>
      <div className="bc-medal"><span>{b.icon}</span>{!has && <i className="bc-lock">🔒</i>}</div>
      <b className="bc-name">{b.name}</b>
      <small className="bc-tier">{tierLabel(b.tier)}</small>
      {has ? <small className="bc-done">Earned ✓</small> : (
        <>
          <span className="bc-bar"><i style={{ width: `${Math.round(pct * 100)}%` }} /></span>
          <small className="bc-prog">{fmt(Math.min(value, b.threshold))}/{fmt(b.threshold)}</small>
        </>
      )}
    </div>
  )
}

export function BadgeCarousel({ user }: { user: Profile }) {
  const [group, setGroup] = useState('All')
  const owned = useMemo(() => new Set(user.badges || []), [user.badges])
  const ctx = ctxFromProfile(user)
  const list = activeBadges().filter((b) => group === 'All' || metricById(b.metric)?.group === group)
  const firstLocked = list.findIndex((b) => !owned.has(b.id))
  const ref = useRef<HTMLDivElement>(null)

  // Start the carousel at the next badge to earn (a couple of earned ones still visible to the left).
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const card = el.children[Math.max(0, firstLocked - 1)] as HTMLElement | undefined
    el.scrollTo({ left: card ? card.offsetLeft - 8 : 0, behavior: 'smooth' })
  }, [group, firstLocked])

  const next = firstLocked >= 0 ? list[firstLocked] : null
  const earnedHere = list.filter((b) => owned.has(b.id)).length
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * 260, behavior: 'smooth' })

  return (
    <div className="badges-wrap">
      <div className="row between">
        <h3>🏅 Badges <span className="faint" style={{ fontSize: 13, fontWeight: 600 }}>{earnedHere}/{list.length}</span></h3>
        <div className="row" style={{ gap: 6 }}>
          <button className="icon-btn sm" onClick={() => scroll(-1)} aria-label="Previous badges">‹</button>
          <button className="icon-btn sm" onClick={() => scroll(1)} aria-label="Next badges">›</button>
        </div>
      </div>
      <div className="group-chips">
        {GROUPS.map((g) => <button key={g} className={`pchip-btn ${group === g ? 'on' : ''}`} onClick={() => setGroup(g)}>{g}</button>)}
      </div>
      {next && <p className="faint" style={{ fontSize: 13, marginTop: 8 }}>Next up: <b>{next.icon} {next.name}</b> · {next.desc}</p>}
      <div className="badge-carousel" ref={ref}>
        {list.map((b) => <BadgeCard key={b.id} b={b} has={owned.has(b.id)} value={metricValue(b.metric, ctx)} />)}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Level card (Progress tab)                                            */
/* ------------------------------------------------------------------ */
export function LevelCard({ user }: { user: Profile }) {
  useRewardsConfig()
  const { prefs, setPrefs } = useApp()
  const [open, setOpen] = useState(false)
  const on = prefs.rewardsOn !== false
  const toggle = (
    <label className="lv-toggle" title={on ? 'Hide points & badges' : 'Show points & badges'}>
      <input type="checkbox" className="switch" checked={on} aria-label="Points & badges"
        onChange={(e) => { haptic.tick(); setPrefs({ rewardsOn: e.target.checked }) }} />
    </label>
  )
  if (!on) {
    return (
      <div className="card level-card lv-off">
        <div className="row" style={{ gap: 12 }}>
          <div className="lv-icon sm">🌱</div>
          <div className="grow"><b>Points &amp; badges are off</b><p className="faint" style={{ fontSize: 12 }}>Your salah is still counted. Turn on any time to see your level.</p></div>
          {toggle}
        </div>
      </div>
    )
  }
  // Always shown: your own points and badges. The family setting only decides sharing.
  const shared = !!user.familyId && pointsOn()
  const lv = levelFor(user.points || 0)
  const week = currentWeekPoints(user)
  const total = activeBadges().length
  const ownedCount = (user.badges || []).filter((id) => badgeById(id)?.active).length
  const r = pointRules()
  return (
    <div className="card level-card">
      <div className="row" style={{ gap: 14 }}>
        <div className="lv-icon">{lv.icon}</div>
        <div className="grow">
          <div className="row between" style={{ gap: 6 }}>
            <p className="faint" style={{ fontWeight: 700, fontSize: 12 }}>LEVEL {lv.index + 1}</p>
            <div className="row" style={{ gap: 8 }}>
              {user.familyId && <span className="chip" style={{ fontSize: 11 }}>{shared ? '👨‍👩‍👧 Shared with family' : '🔒 Only you'}</span>}
              {toggle}
            </div>
          </div>
          <h2 style={{ marginTop: 0 }}>{lv.name}</h2>
          <div className="lv-bar"><i style={{ width: `${Math.round(lv.progress * 100)}%` }} /></div>
          <p className="faint" style={{ fontSize: 12, marginTop: 6 }}>
            {fmt(user.points || 0)} points{lv.next ? ` · ${fmt(lv.toNext)} to ${lv.next.icon} ${lv.next.name}` : ' · top level, MashaAllah!'}
          </p>
        </div>
      </div>
      <div className="lv-stats">
        <div><b>{week}</b><span>this week</span></div>
        <div><b>{ownedCount}<small>/{total}</small></b><span>badges</span></div>
        <div><b>🔥 {user.streak || 0}</b><span>day streak</span></div>
      </div>
      <BadgeCarousel user={user} />
      <button className="link-btn" onClick={() => setOpen((o) => !o)}>{open ? 'Hide' : 'How do I earn points?'}</button>
      {open && (
        <div className="how-pts">
          <p>🕌 In jamaah <b>+{r.jamaah}</b> · ✅ On time <b>+{r.prayed}</b> · ⏰ Late <b>+{r.late}</b></p>
          <p>🌟 All five in a day <b>+{r.perfect}</b> · 🌙 Fasting <b>+{r.fast}</b> · 💚 Gratitude note <b>+{r.shukr}</b></p>
          <p className="faint">Badges go from Bronze (a few days) to Legend (years of steady prayer). Weekly points reset every Monday for the family challenge.</p>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Weekly family challenge (Family tab)                                 */
/* ------------------------------------------------------------------ */
export function FamilyChallenge({ members, me }: { members: Profile[]; me: Profile }) {
  useRewardsConfig()
  if (members.length < 2 || !pointsOn()) return null
  const ranked = [...members].sort((a, b) => currentWeekPoints(b) - currentWeekPoints(a))
  const top = currentWeekPoints(ranked[0])
  const monday = new Date(weekKeyOf() + 'T00:00:00')
  const end = new Date(monday); end.setDate(monday.getDate() + 7)
  const daysLeft = Math.max(0, Math.ceil((end.getTime() - Date.now()) / 86400000))
  return (
    <div className="card challenge">
      <div className="row between">
        <h3>🏆 This week’s family challenge</h3>
        <span className="chip">{daysLeft === 1 ? 'ends tonight' : `${daysLeft} days left`}</span>
      </div>
      <p className="faint" style={{ fontSize: 13, marginTop: 4 }}>Pray on time and in jamaah to climb. New round every Monday.</p>
      <div className="lb">
        {ranked.map((m, i) => {
          const pts = currentWeekPoints(m)
          const lv = levelFor(m.points || 0)
          const nb = (m.badges || []).length
          return (
            <div key={m.uid} className={`lb-row ${m.uid === me.uid ? 'me' : ''}`} style={{ ['--i' as string]: i }}>
              <span className="lb-rank">{pts > 0 && i === 0 ? '👑' : i + 1}</span>
              <span className="avatar" style={{ width: 36, height: 36, fontSize: 18 }}><Av p={m} /></span>
              <span className="grow lb-name"><b>{m.uid === me.uid ? 'You' : m.name.split(' ')[0]}</b><small>{lv.icon} {lv.name} · {nb} {nb === 1 ? 'badge' : 'badges'}</small></span>
              <span className="lb-bar"><i style={{ width: `${top ? Math.max(6, (pts / top) * 100) : 0}%` }} /></span>
              <b className="lb-pts">{pts}</b>
            </div>
          )
        })}
      </div>
    </div>
  )
}
