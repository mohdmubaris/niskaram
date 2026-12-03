import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, Loader, Sheet, Star, toast } from '../components/ui'
import { useApp } from '../lib/app'
import { useT, type TKey } from '../lib/i18n'
import { Native, platform } from '../lib/native'
import { dayKey, fmtCountdown, PRAYERS } from '../lib/prayer'
import { countDone, store } from '../lib/store'
import type { DayLog, Family as Fam, LockCommand, Nudge, NudgeReply, Profile, Role } from '../lib/types'
import { useNow } from './Home'

const NUDGES = ['Time for salah 🤲', 'Let’s pray together 🕌', 'Don’t miss Asr 🌤️', 'Proud of you, MashaAllah ⭐']

function MemberRow({ m, me, fam, lock, onNudge, onLock }: { m: Profile; me: Profile; fam: Fam; lock?: LockCommand; onNudge: () => void; onLock: () => void }) {
  const t = useT()
  const [log, setLog] = useState<DayLog>({})
  const now = useNow(1000)
  useEffect(() => store.watchDay(m.uid, dayKey(), setLog), [m.uid])
  const canLock = m.uid !== me.uid && m.role === 'child' && me.role !== 'child'
  const locked = lock && lock.until > now.getTime()
  return (
    <div className="card tight" style={{ animation: 'rise .45s both' }}>
      <div className="row">
        <div className="avatar">{m.avatar}</div>
        <div className="grow">
          <div className="row" style={{ gap: 8 }}>
            <b>{m.uid === me.uid ? `${m.name} (you)` : m.name}</b>
            {m.uid === fam.ownerUid && <span className="chip" style={{ padding: '2px 8px' }}>★</span>}
          </div>
          <div className="faint">{t(m.role === 'child' ? 'roleChild' : m.role === 'parent' ? 'roleParent' : 'roleAdult')} · {countDone(log)}/5 · 🔥 {m.streak || 0}</div>
          <div className="mini-dots">{PRAYERS.map((p) => <i key={p} className={log[p] || ''} title={`${t(p)}: ${log[p] ? t(log[p]!) : '—'}`} />)}</div>
        </div>
        {m.uid !== me.uid && <button className="icon-btn" onClick={onNudge} aria-label={t('nudge')}><Icon.bell /></button>}
      </div>
      {canLock && (
        <button className="btn ghost small" style={{ marginTop: 12, width: '100%' }} onClick={onLock}>
          <Icon.lock /> {locked ? `${t('lockedUntil')} · ${fmtCountdown(lock!.until - now.getTime())}` : t('screenTime')}
        </button>
      )}
    </div>
  )
}

export function FamilyPage() {
  const t = useT()
  const { user } = useApp()
  const [fam, setFam] = useState<Fam | null | undefined>(undefined)
  const [members, setMembers] = useState<Profile[]>([])
  const [nudges, setNudges] = useState<Nudge[]>([])
  const [locks, setLocks] = useState<Record<string, LockCommand>>({})
  const [mode, setMode] = useState<'create' | 'join'>('create')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [role, setRole] = useState<Role>('adult')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [nudgeTo, setNudgeTo] = useState<Profile | null>(null)
  const [lockFor, setLockFor] = useState<Profile | null>(null)

  useEffect(() => {
    if (!user?.familyId) { setFam(null); return }
    const a = store.watchFamily(user.familyId, (f, m) => { setFam(f); setMembers(m) })
    const b = store.watchNudges(user.familyId, setNudges)
    const c = store.watchLocks(user.familyId, setLocks)
    return () => { a(); b(); c() }
  }, [user?.familyId])

  if (!user) return null
  if (fam === undefined) return <Loader />

  if (!fam) {
    const go = async () => {
      setErr(''); setBusy(true)
      try {
        if (mode === 'create') await store.createFamily(user, name.trim() || `${user.name.split(' ')[0]}'s family`)
        else await store.joinFamily(user, code, role)
      } catch { setErr('We couldn’t find a family with that code. Check it and try again.') } finally { setBusy(false) }
    }
    return (
      <div className="page stack">
        <div className="page-head"><h1>{t('family')}</h1></div>
        <div className="hero center">
          <div style={{ fontSize: 56 }} className="float">👨‍👩‍👧‍👦</div>
          <p style={{ marginTop: 8, opacity: 0.95 }}>{t('familyIntro')}</p>
          <p className="arabic" style={{ color: 'var(--yellow-200)', fontSize: 20, marginTop: 8 }}>وَأْمُرْ أَهْلَكَ بِالصَّلَاةِ</p>
        </div>
        <div className="seg">
          <button className={mode === 'create' ? 'on' : ''} onClick={() => setMode('create')}>{t('createFamily')}</button>
          <button className={mode === 'join' ? 'on' : ''} onClick={() => setMode('join')}>{t('joinFamily')}</button>
        </div>
        {mode === 'create' ? (
          <label className="field"><span>{t('familyName')}</span><input className="input" value={name} placeholder={`${user.name.split(' ')[0]}'s family`} onChange={(e) => setName(e.target.value)} /></label>
        ) : (
          <>
            <label className="field"><span>{t('inviteCode')}</span><input className="input code" style={{ fontSize: 22, textTransform: 'uppercase' }} maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} /></label>
            <div className="field"><span>{t('iAm')}</span>
              <div className="seg">{(['adult', 'parent', 'child'] as Role[]).map((r) => <button key={r} className={role === r ? 'on' : ''} onClick={() => setRole(r)}>{t(r === 'adult' ? 'roleAdult' : r === 'parent' ? 'roleParent' : 'roleChild')}</button>)}</div>
            </div>
          </>
        )}
        {err && <p className="error">{err}</p>}
        <button className="btn" disabled={busy || (mode === 'join' && code.trim().length < 6)} onClick={go}>{mode === 'create' ? t('createFamily') : t('joinFamily')}</button>
        {!store.cloud && <p className="faint center">{t('demoNote')} Two sample members are added so you can see how it looks.</p>}
      </div>
    )
  }

  const share = async () => {
    const text = `Join our family on Niskaram 🌙 Invite code: ${fam.code}`
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(fam.code); toast('Code copied') } } catch { /* cancelled */ }
  }
  const mine = nudges.filter((n) => n.to === user.uid || n.from === user.uid).slice(0, 6)

  return (
    <div className="page stack">
      <div className="page-head"><div><h1>{fam.name}</h1><div className="sub">{members.length} {members.length === 1 ? "member" : "members"}</div></div></div>
      <div className="hero">
        <div className="row between">
          <div><div style={{ opacity: 0.85, fontSize: 13, fontWeight: 600 }}>{t('inviteCode')}</div><div className="code">{fam.code}</div></div>
          <button className="btn yellow small" onClick={share}>Share</button>
        </div>
        <p style={{ fontSize: 13, opacity: 0.85, marginTop: 6 }}>{t('shareCode')}</p>
      </div>

      {members.map((m) => (
        <MemberRow key={m.uid} m={m} me={user} fam={fam} lock={locks[m.uid]} onNudge={() => setNudgeTo(m)} onLock={() => setLockFor(m)} />
      ))}

      {mine.length > 0 && (
        <div className="card">
          <h3>{t('nudges')}</h3>
          {mine.map((n) => (
            <div key={n.id} className="list-item">
              <span style={{ fontSize: 20 }}>{n.to === user.uid ? '💌' : '📤'}</span>
              <div className="grow">
                <b>{n.to === user.uid ? n.fromName : `To ${members.find((m) => m.uid === n.to)?.name || n.toName || ''}`}</b>
                <p className="muted" style={{ fontSize: 14 }}>{n.text}</p>
                {n.reply
                  ? <span className="chip green" style={{ marginTop: 6, padding: '3px 10px', fontSize: 13 }}>{t(REPLY_KEY[n.reply])}</span>
                  : n.from === user.uid && <span className="faint" style={{ fontSize: 13 }}>{t('waitingReply')}</span>}
              </div>
              <span className="faint">{new Date(n.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
            </div>
          ))}
        </div>
      )}

      <button className="btn danger" onClick={() => store.leaveFamily(user)}>{t('leave')}</button>

      <Sheet open={!!nudgeTo} onClose={() => setNudgeTo(null)}>
        {nudgeTo && (
          <div className="stack">
            <h2>{t('nudge')} · {nudgeTo.name}</h2>
            {NUDGES.map((n) => (
              <button key={n} className="option" onClick={async () => {
                await store.sendNudge(fam.id, { from: user.uid, fromName: user.name, to: nudgeTo.uid, toName: nudgeTo.name, text: n })
                setNudgeTo(null); toast(t('nudgeSent'))
              }}>{n}</button>
            ))}
          </div>
        )}
      </Sheet>

      <Sheet open={!!lockFor} onClose={() => setLockFor(null)}>
        {lockFor && <LockControls child={lockFor} fam={fam} me={user} lock={locks[lockFor.uid]} done={() => setLockFor(null)} />}
      </Sheet>
    </div>
  )
}

function LockControls({ child, fam, me, lock, done }: { child: Profile; fam: Fam; me: Profile; lock?: LockCommand; done: () => void }) {
  const t = useT()
  const [reason, setReason] = useState<'lockReasonSalah' | 'lockReasonBreak' | 'lockReasonSleep'>('lockReasonSalah')
  const send = async (minutes: number) => {
    await store.setLock(fam.id, { childUid: child.uid, minutes, until: Date.now() + minutes * 60000, reason: t(reason), by: me.uid, byName: me.name })
    toast(`${child.name}: ${t('lockFor')} ${minutes} ${t('minutes')}`); done()
  }
  return (
    <div className="stack">
      <h2>{t('screenTime')} · {child.name}</h2>
      <div className="seg">
        {(['lockReasonSalah', 'lockReasonBreak', 'lockReasonSleep'] as const).map((r) => <button key={r} className={reason === r ? 'on' : ''} onClick={() => setReason(r)}>{t(r)}</button>)}
      </div>
      <p className="faint">{t('lockFor')}</p>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {[10, 15, 30, 60, 120].map((m) => <button key={m} className="btn ghost small" style={{ flex: 1 }} onClick={() => send(m)}>{m} {t('minutes')}</button>)}
      </div>
      {lock && lock.until > Date.now() && <button className="btn" onClick={async () => { await store.setLock(fam.id, { childUid: child.uid, clear: true }); done() }}>{t('unlock')}</button>}
      <p className="faint">Android: locks the child’s phone with a full-screen timer (calls still work). iPhone, computers and web: shows a full-screen reminder inside Niskaram.</p>
    </div>
  )
}

const REPLY_KEY: Record<NudgeReply, TKey> = { going: 'replyGoing', done: 'replyDone', later: 'replyLater' }
const readSet = (k: string) => { try { return new Set<string>(JSON.parse(localStorage.getItem(k) || '[]')) } catch { return new Set<string>() } }
const saveSet = (k: string, s: Set<string>) => { try { localStorage.setItem(k, JSON.stringify([...s].slice(-200))) } catch { /* ignore */ } }

/**
 * Runs on every device. Pops up reminders sent to *this* user so they can answer them
 * (going now / already prayed / in a little while), and tells the sender when an answer comes back.
 */
export function NudgeInbox() {
  const { user } = useApp()
  const t = useT()
  const [nudges, setNudges] = useState<Nudge[]>([])
  const [hidden, setHidden] = useState(() => readSet('nk.nudgeHidden'))
  useEffect(() => {
    if (!user?.familyId) return
    return store.watchNudges(user.familyId, setNudges)
  }, [user?.familyId])

  // Sender side: a toast when someone answers your reminder.
  useEffect(() => {
    if (!user) return
    const seen = readSet('nk.seenReplies')
    const fresh = nudges.filter((n) => n.from === user.uid && n.reply && !seen.has(n.id))
    if (!fresh.length) return
    const first = !localStorage.getItem('nk.seenReplies')
    fresh.forEach((n) => seen.add(n.id))
    saveSet('nk.seenReplies', seen)
    if (first) return // don't replay old answers the first time this device loads them
    const n = fresh[0]
    toast(`${n.toName || ''}: ${t(REPLY_KEY[n.reply!])}`)
    navigator.vibrate?.([20, 40, 20])
  }, [nudges, user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!user?.familyId) return null
  const sixHours = 6 * 3600000
  const open = nudges.find((n) => n.to === user.uid && !n.reply && !hidden.has(n.id) && Date.now() - n.at < sixHours)
  if (!open) return null

  const answer = async (r: NudgeReply) => {
    try { await store.replyNudge(user.familyId!, open.id, r) } catch { /* rules not deployed yet: still hide it here */ }
    const next = new Set(hidden).add(open.id); saveSet('nk.nudgeHidden', next); setHidden(next)
    toast(r === 'going' ? t('goPray') : t('jazak'))
  }
  const close = () => { const next = new Set(hidden).add(open.id); saveSet('nk.nudgeHidden', next); setHidden(next) }

  return createPortal(
    <div className="pc-wrap" onClick={close}>
      <div className="pc" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
        <button className="pc-x" onClick={close} aria-label="Close">×</button>
        <div className="pc-icon">💌</div>
        <p className="faint" style={{ fontWeight: 700 }}>{open.fromName} {t('remindsYou')}</p>
        <h2 style={{ marginTop: 4 }}>{open.text}</h2>
        <p className="faint">{new Date(open.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
        <div className="stack" style={{ gap: 10, marginTop: 16 }}>
          {(['going', 'done', 'later'] as NudgeReply[]).map((r, i) => (
            <button key={r} className={`pc-opt row-opt ${r === 'going' ? 'g1' : r === 'done' ? 'g2' : 'y'}`} style={{ ['--i' as string]: i }} onClick={() => answer(r)}>{t(REPLY_KEY[r])}</button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** Runs on every device: if a parent has locked *this* user, show the lock screen. */
export function LockGuard() {
  const { user } = useApp()
  const t = useT()
  const [lock, setLock] = useState<LockCommand | null>(null)
  const now = useNow(1000)
  useEffect(() => {
    if (!user?.familyId) return
    return store.watchLocks(user.familyId, (l) => setLock(l[user.uid] || null))
  }, [user?.familyId, user?.uid])
  const active = !!lock && lock.until > now.getTime()
  useEffect(() => {
    if (platform !== 'android') return
    if (active && lock) Native.startLock({ until: lock.until, reason: lock.reason }).catch(() => {})
    else Native.stopLock().catch(() => {})
  }, [active, lock?.until]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!active || !lock) return null
  return (
    <div className="lock-screen">
      <div>
        <Star size={120} className="star-spin" />
        <h1 style={{ color: '#fff', marginTop: 20 }}>{lock.reason}</h1>
        <div style={{ fontSize: 54, fontWeight: 800, fontVariantNumeric: 'tabular-nums', marginTop: 10 }}>{fmtCountdown(lock.until - now.getTime())}</div>
        <p style={{ opacity: 0.85, marginTop: 10 }}>Set by {lock.byName} · {t('lockedUntil')} {new Date(lock.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
        <p className="arabic" style={{ color: 'var(--yellow-200)', fontSize: 24, marginTop: 20 }}>إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا</p>
        <p style={{ opacity: 0.8, fontSize: 13 }}>“Indeed, prayer has been decreed upon the believers at fixed times.” (4:103)</p>
      </div>
    </div>
  )
}
