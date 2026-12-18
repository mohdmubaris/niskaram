import { Av } from '../components/Avatar'
import { useEffect, useMemo, useState } from 'react'
import { Icon, Loader, PRAYER_EMOJI, Sheet, Star, toast } from '../components/ui'
import { useApp } from '../lib/app'
import { useLang, useT } from '../lib/i18n'
import { Native, platform, ScreenTime, type LockRules, type ScreenTimeStatus } from '../lib/native'
import { dayKey, fmtCountdown, fmtTime, getTimes, nextPrayer, PRAYERS, type Prayer } from '../lib/prayer'
import { countDone, store } from '../lib/store'
import { replyText } from './NudgeInbox'
import { FamilyChallenge } from '../components/Rewards'
import { FamilyGarden } from '../components/FamilyGarden'
import { PrayerCalendar } from '../components/PrayerCalendar'
import { FAMILY_SETTINGS } from '../lib/rewards'
import { RELATIONS, relationById, relationLabel, roleForRelation, roleOrder, type Relation } from '../lib/relations'
import { NudgeComposer, VoiceNote } from '../components/NudgeComposer'
import type { Activity, Controls, DayLog, Family as Fam, Nudge, Profile, Role, UnlockRequest } from '../lib/types'
import { useNow } from './Home'


function ago(ms: number) {
  const m = Math.round((Date.now() - ms) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  return h < 24 ? `${h} h ago` : new Date(ms).toLocaleDateString()
}

/**
 * "What's happening right now?" choices on the child's lock screen. Each one tells the parents,
 * and the app reacts: some just inform, some ask for minutes, emergency unlocks briefly at once.
 */
const SITUATIONS: { key: string; label: string; parent: string; minutes: number; prayerOnly?: boolean; reply: string }[] = [
  { key: 'going', label: '🕌 On my way to pray', parent: 'is on the way to pray 🕌', minutes: 0, prayerOnly: true, reply: 'Go pray 🤍 Mark it here when you’re done and your apps unlock.' },
  { key: 'soon', label: '⏳ I’ll pray in a few minutes', parent: 'will pray in a few minutes, asks for 10 min', minutes: 10, prayerOnly: true, reply: 'Asked your parent for 10 minutes. Don’t let the time pass 🤲' },
  { key: 'cant', label: '🏫 Can’t pray right now (school, travel…)', parent: 'can’t pray right now (school / travel), asks for 30 min', minutes: 30, prayerOnly: true, reply: 'Told your parent. Pray as soon as you can, in sha Allah.' },
  { key: 'homework', label: '📚 I need it for homework', parent: 'needs the phone for homework, asks for 30 min', minutes: 30, reply: 'Asked your parent for 30 minutes for homework.' },
]
const EMERGENCY_KEY = 'nk.emergency'
const EMERGENCY_MIN = 5
const EMERGENCY_GAP_H = 6

/* ------------------------------------------------------------------ */
/* Live member card                                                    */
/* ------------------------------------------------------------------ */
function MemberCard({ m, me, fam, ctl, onNudge, onControls, onRole }: { m: Profile; me: Profile; fam: Fam; ctl?: Controls; onNudge: () => void; onControls: () => void; onRole: () => void }) {
  const t = useT()
  const { lang } = useLang()
  const { place, prefs } = useApp()
  const [log, setLog] = useState<DayLog>({})
  const [history, setHistory] = useState(false)
  const now = useNow(30000)
  const isMe = m.uid === me.uid
  // Children always share with parents; everyone else can choose.
  const hidden = !isMe && m.share === false && m.role !== 'child'
  useEffect(() => (hidden ? undefined : store.watchDay(m.uid, dayKey(), setLog)), [m.uid, hidden])
  // Parents (and the family's creator) manage children's phones.
  const canControl = !isMe && m.role === 'child' && (me.role === 'parent' || me.uid === fam.ownerUid)
  const isOwner = me.uid === fam.ownerUid
  // The creator can set anyone (themself too); any parent can set the other members.
  const canSetRole = isOwner || (me.role === 'parent' && !isMe)
  const relation = fam.roles?.[m.uid] || m.relation
  const current = place ? nextPrayer(place, prefs, now).current : null
  const curTime = place && current ? getTimes(place, prefs, now).times[current] : null
  const curDue = !!curTime && curTime <= now
  const curState = current ? log[current] : undefined
  const locked = !!ctl && (ctl.manualUntil || 0) > now.getTime()

  return (
    <div className={`card tight member ${isMe ? 'mine' : ''} ${!hidden && curDue && !curState ? 'due' : ''}`}>
      <div className="row">
        <div className="avatar"><Av p={m} /></div>
        <div className="grow">
          <div className="row" style={{ gap: 8 }}>
            <b>{m.name}</b>
            {isMe && <span className="me-badge">You</span>}
            {m.uid === fam.ownerUid && <span className="chip" style={{ padding: '2px 8px' }}>★</span>}
            {locked && <span className="chip" style={{ padding: '2px 8px' }}>🔒</span>}
          </div>
          <div className="faint">
            {canSetRole
              ? <button className="rel-chip editable" onClick={onRole} aria-label={`Change ${m.name}'s role`}>{relationLabel(relation, m.role)} ✎</button>
              : <span className="rel-chip">{relationLabel(relation, m.role)}</span>}
            {' '}· 🔥 {m.streak || 0}{hidden ? '' : ` · ${countDone(log)}/5`}
          </div>
        </div>
        {!isMe && <button className="icon-btn" onClick={onNudge} aria-label={t('nudge')}><Icon.bell /></button>}
      </div>
      {hidden ? <p className="faint" style={{ marginTop: 10 }}>🔒 Keeps their salah private</p> : (
        <>
          <div className="prayer-chips" role={isMe ? undefined : 'button'} onClick={isMe ? undefined : () => setHistory(true)} style={isMe ? undefined : { cursor: 'pointer' }}>
            {PRAYERS.map((p) => (
              <div key={p} className={`pchip ${log[p] || ''} ${p === current && curDue && !log[p] ? 'now' : ''}`}>
                <span>{PRAYER_EMOJI[p]}</span>
                <b>{t(p)}</b>
                <small>{log[p] ? (log.at?.[p] ? fmtTime(new Date(log.at[p]!), lang) : t(log[p]!)) : '—'}</small>
              </div>
            ))}
          </div>
          {current && curDue && (
            <p className={`now-line ${curState ? 'ok' : ''}`}>
              {curState ? `✅ ${t(current)}: ${t(curState)}` : `⏳ ${t(current)} is due and not logged yet`}
            </p>
          )}
          {!isMe && (
            <button className="btn ghost small" style={{ marginTop: 10, width: '100%' }} onClick={() => setHistory(true)}>
              📅 {m.name.split(' ')[0]}’s salah days
            </button>
          )}
        </>
      )}
      <Sheet open={history} onClose={() => setHistory(false)}>
        {history && (
          <div className="stack">
            <div className="row" style={{ gap: 12 }}>
              <div className="avatar" style={{ width: 44, height: 44 }}><Av p={m} /></div>
              <div className="grow"><h2>{m.name.split(' ')[0]}’s salah</h2>
                <p className="faint" style={{ fontSize: 13 }}>🔥 {m.streak || 0} day streak · {countDone(log)}/5 today</p></div>
            </div>
            <PrayerCalendar user={m} readOnly bare />
          </div>
        )}
      </Sheet>
      {canControl && (
        <button className="btn ghost small" style={{ marginTop: 10, width: '100%' }} onClick={onControls}>
          <Icon.lock /> {t('controls')}{ctl?.setupDone ? '' : ' · setup needed'}
        </button>
      )}
      {canSetRole && fam.roles?.[m.uid] && roleForRelation(fam.roles[m.uid]) !== m.role && (
        <p className="faint" style={{ marginTop: 8, fontSize: 12 }}>⏳ Updates to {relationById(fam.roles[m.uid])?.label} when {m.name.split(' ')[0]} opens the app</p>
      )}
    </div>
  )
}

/**
 * Everyone always earns their own points, levels and badges. Parents only choose whether
 * they are shared with the family (the weekly family challenge). Change it any time.
 */
function PointsChoice({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="pts-choice">
      <button type="button" className={`pts-opt ${!value ? 'on' : ''}`} onClick={() => onChange(false)}>
        <span className="pts-ic">🤍</span>
        <span className="grow"><b>Keep them private</b><small>Each person sees only their own points and badges. No family ranking or competition.</small></span>
        <span className="pts-radio" />
      </button>
      <button type="button" className={`pts-opt ${value ? 'on' : ''}`} onClick={() => onChange(true)}>
        <span className="pts-ic">⭐</span>
        <span className="grow"><b>Share with the family</b><small>A weekly family challenge where everyone sees each other’s points. Helpful for motivating children.</small></span>
        <span className="pts-radio" />
      </button>
    </div>
  )
}

const ROLE_GROUPS: { role: Role; title: string; hint: string }[] = [
  { role: 'parent', title: '👨‍👩 Parents & elders', hint: 'See the children’s salah, lock their apps, approve requests and set roles' },
  { role: 'child', title: '🧒 Children', hint: 'Always share their salah; apps can be locked until they pray' },
  { role: 'adult', title: '🤝 Family', hint: 'Share by choice; no controls over others' },
]

/** The role sheet: relations grouped by what they can do. */
function GroupedRelationPicker({ value, onChange }: { value?: Relation; onChange: (r: Relation) => void }) {
  return (
    <div className="stack" style={{ gap: 14 }}>
      {ROLE_GROUPS.map((g) => (
        <div key={g.role} className={`rel-group role-${g.role}`}>
          <b>{g.title}</b>
          <p className="faint" style={{ fontSize: 12, margin: '2px 0 8px' }}>{g.hint}</p>
          <div className="rel-grid">
            {RELATIONS.filter((r) => r.role === g.role).map((r) => (
              <button key={r.id} type="button" className={`rel-opt ${value === r.id ? 'on' : ''} role-${r.role}`} onClick={() => onChange(r.id)}>
                <span>{r.icon}</span><b>{r.label}</b>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Chips for Father, Mother, Son, Daughter… */
function RelationPicker({ value, onChange, exclude = [] }: { value?: Relation; onChange: (r: Relation) => void; exclude?: Relation[] }) {
  return (
    <div className="rel-grid">
      {RELATIONS.filter((r) => !exclude.includes(r.id)).map((r) => (
        <button key={r.id} type="button" className={`rel-opt ${value === r.id ? 'on' : ''} role-${r.role}`} onClick={() => onChange(r.id)}>
          <span>{r.icon}</span><b>{r.label}</b>
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Family page                                                         */
/* ------------------------------------------------------------------ */
export function FamilyPage() {
  const t = useT()
  const { user } = useApp()
  const [fam, setFam] = useState<Fam | null | undefined>(undefined)
  const [members, setMembers] = useState<Profile[]>([])
  const [nudges, setNudges] = useState<Nudge[]>([])
  const [activity, setActivity] = useState<Activity[]>([])
  const [controls, setControls] = useState<Record<string, Controls>>({})
  const [requests, setRequests] = useState<UnlockRequest[]>([])
  const [mode, setMode] = useState<'create' | 'join'>('create')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [relation, setRelation] = useState<Relation>('father')
  const [withPoints, setWithPoints] = useState(false)
  const [roleFor, setRoleFor] = useState<Profile | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [nudgeTo, setNudgeTo] = useState<Profile | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [ctlFor, setCtlFor] = useState<Profile | null>(null)
  const [askOpen, setAskOpen] = useState(false)

  useEffect(() => {
    if (!user?.familyId) { setFam(null); return }
    const fid = user.familyId
    const subs = [
      store.watchFamily(fid, (f, m) => { setFam(f); setMembers(m) }),
      store.watchNudges(fid, setNudges),
      store.watchActivity(fid, setActivity),
      store.watchControls(fid, setControls),
      store.watchRequests(fid, setRequests),
    ]
    return () => subs.forEach((u) => u())
  }, [user?.familyId])

  // A parent's phone applies the roles chosen in the family to each member's profile, so the
  // permissions (who manages whom) follow straight away, even before that member opens the app.
  useEffect(() => {
    if (!user || !fam || !(user.role === 'parent' || user.uid === fam.ownerUid)) return
    for (const m of members) {
      const rel = fam.roles?.[m.uid] as Relation | undefined
      const role = roleForRelation(rel)
      if (m.uid !== user.uid && rel && role && (m.role !== role || m.relation !== rel)) store.applyMemberRole(m.uid, rel).catch(() => {})
    }
  }, [fam, members, user?.uid, user?.role]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!user) return null
  if (fam === undefined) return <Loader />

  if (!fam) {
    const go = async () => {
      setErr(''); setBusy(true)
      try {
        if (mode === 'create') {
          const f = await store.createFamily(user, name.trim() || `${user.name.split(' ')[0]}'s family`, relation)
          await store.setControls(f.id, FAMILY_SETTINGS, { pointsOn: withPoints, updatedBy: user.uid })
        } else await store.joinFamily(user, code, relation)
      } catch { setErr('We couldn’t find a family with that code. Check it and try again.') } finally { setBusy(false) }
    }
    return (
      <div className="page stack">
        <div className="page-head"><h1>{t('family')}</h1></div>
        <div className="hero center">
          <div style={{ fontSize: 56 }} className="float">👨‍👩‍👧‍👦</div>
          <p style={{ marginTop: 8, opacity: 0.95 }}>{t('familyIntro')}</p>
          <p className="arabic" style={{ color: 'var(--accent-200)', fontSize: 20, marginTop: 8 }}>وَأْمُرْ أَهْلَكَ بِالصَّلَاةِ</p>
        </div>
        <div className="seg">
          <button className={mode === 'create' ? 'on' : ''} onClick={() => setMode('create')}>{t('createFamily')}</button>
          <button className={mode === 'join' ? 'on' : ''} onClick={() => setMode('join')}>{t('joinFamily')}</button>
        </div>
        {mode === 'create' ? (
          <label className="field"><span>{t('familyName')}</span><input className="input" value={name} placeholder={`${user.name.split(' ')[0]}'s family`} onChange={(e) => setName(e.target.value)} /></label>
        ) : (
          <label className="field"><span>{t('inviteCode')}</span><input className="input code" style={{ fontSize: 22, textTransform: 'uppercase' }} maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} /></label>
        )}
        <div className="field"><span>{mode === 'create' ? 'You are the' : 'In this family, I am the'}</span>
          <RelationPicker value={relation} onChange={setRelation} exclude={mode === 'create' ? ['son', 'daughter', 'grandson', 'granddaughter'] : []} />
          <p className="faint" style={{ fontSize: 12, marginTop: 6 }}>
            {mode === 'create' ? 'As the creator you decide everyone’s role later. Parents manage the children’s phones.' : 'The family’s creator can correct this later.'}
          </p>
        </div>
        {mode === 'create' && (
          <div className="field"><span>Share points & badges with the family?</span>
            <PointsChoice value={withPoints} onChange={setWithPoints} />
          </div>
        )}
        {err && <p className="error">{err}</p>}
        <button className="btn" disabled={busy || (mode === 'join' && code.trim().length < 6)} onClick={go}>{mode === 'create' ? t('createFamily') : t('joinFamily')}</button>
        {!store.cloud && <p className="faint center">{t('demoNote')} Two sample members are added so you can see how it looks.</p>}
      </div>
    )
  }

  const share = async () => {
    const text = `Join our family on SalahMate 🌙 Invite code: ${fam.code}`
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(fam.code); toast('Code copied') } } catch { /* cancelled */ }
  }
  const isChild = user.role === 'child'
  const myCtl = controls[user.uid]
  const pending = requests.filter((r) => r.status === 'pending')
  const myReqs = requests.filter((r) => r.childUid === user.uid && r.type !== 'leave').slice(0, 3)
  const leaveReq = requests.find((r) => r.id === 'leave_' + user.uid)
  const mine = nudges.filter((n) => n.to === user.uid || n.from === user.uid).slice(0, 6)
  const nameOf = (uid: string) => members.find((m) => m.uid === uid)?.name || ''
  const canManage = user.role === 'parent' || user.uid === fam.ownerUid
  // The role a parent chose in the family wins (the member's own phone catches up when it opens).
  const roleOf = (m: Profile): Role => roleForRelation(fam.roles?.[m.uid]) || m.role || 'adult'
  const meMember = members.find((m) => m.uid === user.uid) || user

  return (
    <div className="page stack">
      <div className="page-head"><div><h1>{fam.name}</h1><div className="sub">{members.length} {members.length === 1 ? 'member' : 'members'}</div></div>
        <button className="btn accent small" onClick={share}>Invite · {fam.code}</button>
      </div>

      {isChild && platform === 'android' && !myCtl?.setupDone && <ChildSetup fid={fam.id} me={user} />}
      {isChild && platform === 'ios' && <IosChildSetup fid={fam.id} me={user} ctl={myCtl} />}
      {isChild && (
        <div className="card soft row">
          <span style={{ fontSize: 24 }}>🙋</span>
          <div className="grow"><b>{t('askUnlock')}</b><p className="faint">{myReqs[0] ? `Last request: ${myReqs[0].status}` : 'Ask your parent for more screen time.'}</p></div>
          <button className="btn small" onClick={() => setAskOpen(true)}>{t('askUnlock')}</button>
        </div>
      )}

      {(user.role === 'parent' || user.uid === fam.ownerUid) && pending.length > 0 && (
        <div className="card attention">
          <h3>🙋 {t('requests')}</h3>
          {pending.map((r) => (
            <div key={r.id} className="list-item" style={{ flexWrap: 'wrap' }}>
              <div className="grow"><b>{r.childName}</b> {r.type === 'leave' ? 'asks to leave the family' : r.type === 'status' ? (r.situation === 'apps' ? `changed the apps locked at salah${r.note ? ` (${r.note})` : ''}` : SITUATIONS.find((s) => s.key === r.situation)?.parent || 'sent an update') : r.type === 'emergency' ? 'used the emergency unlock (5 min)' : `wants ${r.minutes} min`}
                <p className="faint">{r.type === 'status' || r.type === 'emergency' ? '' : `${r.note || 'No message'} · `}{ago(r.at)}</p></div>
              {r.type === 'status' || r.type === 'emergency'
                ? <button className="btn small" onClick={() => store.decideRequest(fam.id, r, true, user.uid).then(() => toast('Seen 👍'))}>👍 OK</button>
                : <>
                  <button className="btn small" onClick={() => store.decideRequest(fam.id, r, true, user.uid).then(() => toast('Approved'))}>{t('approve')}</button>
                  <button className="btn ghost small" onClick={() => store.decideRequest(fam.id, r, false, user.uid)}>{t('deny')}</button>
                </>}
            </div>
          ))}
        </div>
      )}

      <div className="row between"><h2>{t('familyNow')}</h2><span className="chip green"><span className="live-dot" /> {t('live')}</span></div>
      {meMember && (
        <div className="stack" style={{ gap: 10 }}>
          <p className="member-group">⭐ My card</p>
          <MemberCard m={meMember} me={user} fam={fam} ctl={controls[user.uid]} onNudge={() => {}} onControls={() => {}} onRole={() => setRoleFor(meMember)} />
        </div>
      )}
      {(['parent', 'child', 'adult'] as Role[]).map((r) => {
        const group = members.filter((m) => m.uid !== user.uid && roleOf(m) === r).sort((a, b) => roleOrder(a.role) - roleOrder(b.role) || a.name.localeCompare(b.name))
        if (!group.length) return null
        return (
          <div key={r} className="stack" style={{ gap: 10 }}>
            <p className="member-group">{r === 'parent' ? '👨‍👩 Parents' : r === 'child' ? '🧒 Children' : '🤝 Family'}</p>
            <div className="member-list stack">
              {group.map((m) => (
                <MemberCard key={m.uid} m={m} me={user} fam={fam} ctl={controls[m.uid]} onNudge={() => setNudgeTo(m)} onControls={() => setCtlFor(m)} onRole={() => setRoleFor(m)} />
              ))}
            </div>
          </div>
        )
      })}
      {canManage && <p className="faint center" style={{ fontSize: 12 }}>Tap a role (✎) to set who is a parent, an elder or a child: father, mother, grandparent, son, daughter…</p>}

      <FamilyGarden members={members} />

      <div className="fam-extras stack">
      <FamilyChallenge members={members} me={user} />

      {(user.role === 'parent' || user.uid === fam.ownerUid) && (
        <div className="card">
          <h3>⭐ Sharing points & badges</h3>
          <p className="faint" style={{ fontSize: 13, marginTop: 4 }}>Everyone always earns their own points, levels and badges in Progress. You decide whether the family sees each other’s points in a weekly challenge. Change it any time.</p>
          <div style={{ marginTop: 10 }}>
            <PointsChoice value={controls[FAMILY_SETTINGS]?.pointsOn !== false} onChange={(v) =>
              store.setControls(fam.id, FAMILY_SETTINGS, { pointsOn: v, updatedBy: user.uid }).then(() => toast(v ? 'Points are shared with the family ⭐' : 'Points are private now. Each person sees only their own 🤍'))} />
          </div>
        </div>
      )}

      {activity.length > 0 && (
        <div className="card">
          <h3>Activity</h3>
          {activity.slice(0, 8).map((a) => (
            <div key={a.id} className="list-item feed">
              <div className="avatar" style={{ width: 36, height: 36, fontSize: 18 }}>{a.avatar}</div>
              <p className="grow" style={{ fontSize: 14 }}><b>{a.uid === user.uid ? 'You' : a.name}</b> {a.status === 'missed' ? 'missed' : a.status === 'jamaah' ? 'prayed in jamaah:' : a.status === 'late' ? 'prayed late:' : 'prayed'} <b>{t(a.prayer)}</b></p>
              <span className="faint">{ago(a.at)}</span>
            </div>
          ))}
        </div>
      )}

      {mine.length > 0 && (
        <div className="card">
          <h3>{t('nudges')}</h3>
          {mine.map((n) => (
            <div key={n.id} className="list-item">
              <span style={{ fontSize: 20 }}>{n.from === user.uid ? '📤' : '💌'}</span>
              <div className="grow">
                <b>{n.from === user.uid ? `To ${nameOf(n.to)}` : n.fromName}</b>
                {n.text && <p className="muted" style={{ fontSize: 14 }}>{n.text}</p>}
                {n.audio && <VoiceNote src={n.audio} sec={n.audioSec} />}
                {n.reply ? <p className="now-line ok" style={{ marginTop: 4 }}>{replyText(n.reply)?.icon} {replyText(n.reply)?.label}</p>
                  : n.from === user.uid ? <p className="faint">Waiting for an answer…</p> : null}
              </div>
              <span className="faint">{ago(n.at)}</span>
            </div>
          ))}
        </div>
      )}

      {user.role !== 'child' && <label className="card tight row" style={{ cursor: 'pointer' }}>
        <div className="grow"><b>{t('share')}</b><p className="faint">{t('shareHint')}</p></div>
        <input type="checkbox" className="switch" checked={user.share !== false} onChange={(e) => store.updateProfile(user.uid, { share: e.target.checked })} />
      </label>}
      </div>

      {isChild && leaveReq?.status !== 'approved' ? (
        <div className="card tight row" style={{ marginTop: 28 }}>
          <span style={{ fontSize: 22 }}>🔐</span>
          <div className="grow"><b>{t('leave')}</b><p className="faint">{leaveReq?.status === 'pending' ? 'Waiting for your parent to answer…' : leaveReq?.status === 'denied' ? 'Your parent said not now.' : 'Children need a parent’s permission to leave.'}</p></div>
          <button className="btn ghost small" disabled={leaveReq?.status === 'pending'} onClick={() => store.requestLeave(fam.id, user, '').then(() => toast('Asked your parents 🤲'))}>Ask</button>
        </div>
      ) : (
        <button className="btn danger" style={{ marginTop: 28 }} onClick={() => setLeaving(true)}>{t('leave')}{isChild ? ' (allowed)' : ''}</button>
      )}
      <Sheet open={leaving} onClose={() => setLeaving(false)}>
        <div className="stack center">
          <h2>{t('leave')}?</h2>
          <p className="muted">You’ll stop seeing your family’s salah and they’ll stop seeing yours. You can join again with the invite code.</p>
          <button className="btn danger" style={{ background: 'var(--danger)', color: '#fff' }} onClick={() => { setLeaving(false); store.leaveFamily(user) }}>{t('leave')}</button>
          <button className="btn ghost" onClick={() => setLeaving(false)}>Stay</button>
        </div>
      </Sheet>

      <Sheet open={!!nudgeTo} onClose={() => setNudgeTo(null)}>
        {nudgeTo && (
          <NudgeComposer to={nudgeTo} onSend={async (text, audio, audioSec) => {
            await store.sendNudge(fam.id, { from: user.uid, fromName: user.name, to: nudgeTo.uid, text, audio, audioSec })
            setNudgeTo(null); toast(t('nudgeSent'))
          }} />
        )}
      </Sheet>

      <Sheet open={!!roleFor} onClose={() => setRoleFor(null)}>
        {roleFor && (
          <div className="stack">
            <div className="row" style={{ gap: 12 }}><div className="avatar"><Av p={roleFor} /></div><div><h2>{roleFor.name}</h2><p className="faint">Who is {roleFor.uid === user.uid ? 'you' : roleFor.name.split(' ')[0]} in this family?</p></div></div>
            <GroupedRelationPicker value={(fam.roles?.[roleFor.uid] || roleFor.relation) as Relation | undefined} onChange={async (r) => {
              try {
                await store.setMemberRelation(fam.id, roleFor.uid, r)
                toast(`${roleFor.name.split(' ')[0]} is now ${relationById(r)?.label} 🤍`); setRoleFor(null)
              } catch { toast('Couldn’t change it. Only parents can set roles.') }
            }} />
          </div>
        )}
      </Sheet>

      <Sheet open={!!ctlFor} onClose={() => setCtlFor(null)}>
        {ctlFor && <ControlsPanel child={ctlFor} fam={fam} me={user} ctl={controls[ctlFor.uid]} />}
      </Sheet>

      <Sheet open={askOpen} onClose={() => setAskOpen(false)}>
        <AskUnlock fid={fam.id} me={user} done={() => setAskOpen(false)} />
      </Sheet>
    </div>
  )
}

/** "3 apps · 1 category" */
function summary(c: { apps?: number; categories?: number; sites?: number }) {
  const part = (n: number | undefined, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : '')
  return [part(c.apps, 'app', 'apps'), part(c.categories, 'category', 'categories'), part(c.sites, 'website', 'websites')].filter(Boolean).join(' · ') || 'Nothing'
}

/* ------------------------------------------------------------------ */
/* Child: one-time iPhone setup (Apple Screen Time)                    */
/* ------------------------------------------------------------------ */
function IosChildSetup({ fid, me, ctl }: { fid: string; me: Profile; ctl?: Controls | null }) {
  const [st, setSt] = useState<ScreenTimeStatus | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { ScreenTime.status().then(setSt).catch(() => setSt({ available: false, status: 'unavailable', apps: 0, categories: 0, sites: 0 })) }, [])
  const picked = (st?.apps || 0) + (st?.categories || 0) + (st?.sites || 0)
  const approved = st?.status === 'approved'
  const allow = async () => {
    setBusy(true)
    try {
      const s = await ScreenTime.authorize({ child: me.role === 'child' })
      setSt(s)
      if (s.status !== 'approved') toast(s.error ? 'Screen Time permission isn’t available in this version of the app yet.' : 'Screen Time wasn’t allowed. You can try again.')
    } catch { toast('Screen Time permission isn’t available in this version of the app yet.') } finally { setBusy(false) }
  }
  const pick = async () => {
    setBusy(true)
    try {
      const s = await ScreenTime.pickApps()
      setSt(s)
      if (s.saved) {
        const before = ctl?.iosPicked || 0
        const after = s.apps + s.categories + s.sites
        await store.setControls(fid, me.uid, { setupDone: true, device: 'ios', apps: [], iosPicked: after, iosApps: s.apps, iosCategories: s.categories, iosSites: s.sites })
        // parents always know when the locked apps change
        if (ctl?.setupDone && before !== after) store.requestUnlock(fid, { childUid: me.uid, childName: me.name, minutes: 0, note: `${before} → ${after}`, type: 'status', situation: 'apps' }).catch(() => {})
        toast('Saved. These apps lock during salah until it’s marked 🕌')
      }
    } catch { toast('Couldn’t open the app picker. Allow Screen Time first.') } finally { setBusy(false) }
  }
  const see = async () => {
    try { const r = await ScreenTime.showApps(); if (r.change) pick() } catch { pick() }
  }
  if (ctl?.setupDone && approved && picked > 0) {
    return (
      <div className="card tight row">
        <span style={{ fontSize: 22 }}>🛡️</span>
        <div className="grow"><b>Screen Time is on</b><p className="faint" style={{ fontSize: 13 }}>{summary(st!)} lock during salah</p></div>
        <button className="btn ghost small" disabled={busy} onClick={see}>See apps</button>
      </div>
    )
  }
  return (
    <div className="card attention stack">
      <h3>🛡️ Set up this iPhone (one time)</h3>
      <p className="faint">Do this together with your parent. SalahMate uses Apple’s Screen Time to lock the chosen apps during salah until it’s marked.</p>
      <button className={`option ${approved ? 'sel' : ''}`} disabled={busy || approved} onClick={allow}>{approved ? '✅' : '1️⃣'} Allow Screen Time access</button>
      <button className={`option ${picked > 0 ? 'sel' : ''}`} disabled={busy || !approved} onClick={pick}>{picked > 0 ? '✅' : '2️⃣'} Choose apps to lock at salah{picked > 0 ? ` (${picked})` : ''}</button>
      {st && !st.available && <p className="faint" style={{ fontSize: 12.5 }}>Needs iOS 16 or newer and the App Store / TestFlight version of SalahMate.</p>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Child: one-time phone setup (Android)                               */
/* ------------------------------------------------------------------ */
function ChildSetup({ fid, me }: { fid: string; me: Profile }) {
  const [perm, setPerm] = useState({ usage: false, overlay: false })
  useEffect(() => {
    const refresh = () => Native.permissions().then(setPerm).catch(() => {})
    refresh()
    const id = setInterval(refresh, 2000)
    return () => clearInterval(id)
  }, [])
  const finish = async () => {
    const { apps } = await Native.installedApps()
    await store.setControls(fid, me.uid, { setupDone: true, device: 'android', apps })
    toast('All set. Your parent can now manage screen time.')
  }
  return (
    <div className="card attention stack">
      <h3>🛡️ Set up this phone (one time)</h3>
      <p className="faint">Your parent manages screen time from their phone. Android needs two permissions on this phone first.</p>
      <button className={`option ${perm.usage ? 'sel' : ''}`} onClick={() => Native.openUsageAccessSettings()}>{perm.usage ? '✅' : '1️⃣'} Allow usage access</button>
      <button className={`option ${perm.overlay ? 'sel' : ''}`} onClick={() => Native.openOverlaySettings()}>{perm.overlay ? '✅' : '2️⃣'} Allow display over other apps</button>
      <button className="btn" disabled={!perm.usage || !perm.overlay} onClick={finish}>Finish setup</button>
    </div>
  )
}

function AskUnlock({ fid, me, done }: { fid: string; me: Profile; done: () => void }) {
  const t = useT()
  const [minutes, setMinutes] = useState(15)
  const [note, setNote] = useState('')
  return (
    <div className="stack">
      <h2>{t('askUnlock')}</h2>
      <div className="seg">{[10, 15, 30, 60].map((m) => <button key={m} className={minutes === m ? 'on' : ''} onClick={() => setMinutes(m)}>{m} {t('minutes')}</button>)}</div>
      <input className="input" placeholder="Why? (e.g. homework, calling grandma)" value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn" onClick={async () => { await store.requestUnlock(fid, { childUid: me.uid, childName: me.name, minutes, note: note.trim() }); toast('Request sent'); done() }}>Send request</button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Parent: controls for one child                                      */
/* ------------------------------------------------------------------ */
function ControlsPanel({ child, fam, me, ctl }: { child: Profile; fam: Fam; me: Profile; ctl?: Controls }) {
  const t = useT()
  const now = useNow(1000)
  const [q, setQ] = useState('')
  const set = (patch: Partial<Controls>) => store.setControls(fam.id, child.uid, { ...patch, updatedBy: me.uid })
  const blocked = ctl?.blocked || []
  const apps = (ctl?.apps || [])
    .filter((a) => !q || a.label.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(blocked.includes(b.pkg)) - Number(blocked.includes(a.pkg)) || a.label.localeCompare(b.label))
  const lockedFor = (ctl?.manualUntil || 0) - now.getTime()
  const toggle = (pkg: string) => set({ blocked: blocked.includes(pkg) ? blocked.filter((p) => p !== pkg) : [...blocked, pkg] })

  return (
    <div className="stack">
      <div className="row"><div className="avatar"><Av p={child} /></div><div><h2>{child.name}</h2><p className="faint">{ctl?.setupDone ? `Phone set up · ${ctl.device}` : 'Phone not set up yet'}</p></div></div>
      {!ctl?.setupDone && <p className="card soft tight" style={{ fontSize: 14 }}>Open SalahMate on {child.name.split(' ')[0]}’s phone, go to Family and tap “Set up this phone”. On iPhone you’ll allow Screen Time and choose the apps together. It only needs doing once.</p>}

      <div className="card tight">
        <h3>🔒 Lock now</h3>
        {lockedFor > 0 ? (
          <div className="row between" style={{ marginTop: 8 }}>
            <b>{t('lockedUntil')} · {fmtCountdown(lockedFor)}</b>
            <button className="btn small" onClick={() => set({ manualUntil: 0 })}>{t('unlock')}</button>
          </div>
        ) : (
          <div className="row" style={{ flexWrap: 'wrap', marginTop: 8 }}>
            {[15, 30, 60, 120].map((m) => <button key={m} className="btn ghost small" style={{ flex: 1 }} onClick={() => set({ manualUntil: Date.now() + m * 60000, reason: t('lockReasonBreak') })}>{m} {t('minutes')}</button>)}
          </div>
        )}
        <p className="faint" style={{ marginTop: 6 }}>{ctl?.device === 'ios' ? `Locks the apps chosen on ${child.name.split(' ')[0]}’s iPhone.` : blocked.length ? `Locks the ${blocked.length} chosen apps.` : 'No apps chosen: locks every app except SalahMate and calls.'}</p>
      </div>

      <label className="card tight row" style={{ cursor: 'pointer' }}>
        <div className="grow"><b>🕌 Lock if salah is missed</b><p className="faint">If a prayer isn’t logged within the grace time after adhan, chosen apps lock until it is.</p></div>
        <input type="checkbox" className="switch" checked={!!ctl?.prayerLock} onChange={(e) => set({ prayerLock: e.target.checked, graceMin: ctl?.graceMin || 20 })} />
      </label>
      {ctl?.prayerLock && (
        <div className="row"><span className="grow faint">Grace time after adhan</span>
          <select className="input" style={{ width: 120, height: 40 }} value={ctl.graceMin || 20} onChange={(e) => set({ graceMin: Number(e.target.value) })}>{[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} min</option>)}</select>
        </div>
      )}

      <div className="card tight">
        <h3>📱 Apps to lock</h3>
        {ctl?.device === 'ios' ? (
          <div style={{ marginTop: 6 }}>
            <p><b>{ctl.iosPicked ? (ctl.iosApps !== undefined ? summary({ apps: ctl.iosApps, categories: ctl.iosCategories, sites: ctl.iosSites }) : `${ctl.iosPicked} apps / categories`) : 'No apps chosen yet'}</b></p>
            <p className="faint" style={{ marginTop: 4, fontSize: 13 }}>Apple shows app names and icons only on the phone they belong to, so you choose them on {child.name.split(' ')[0]}’s iPhone: Family → Screen Time → <b>See apps</b> → <b>Change</b>. You’re told here whenever the list changes.</p>
          </div>
        ) : (ctl?.apps || []).length === 0 ? <p className="faint" style={{ marginTop: 6 }}>The app list appears here after the phone is set up.</p> : (
          <>
            <input className="input" style={{ marginTop: 8 }} placeholder="🔍 Search apps" value={q} onChange={(e) => setQ(e.target.value)} />
            <div style={{ maxHeight: 300, overflow: 'auto', marginTop: 6 }}>
              {apps.map((a) => (
                <label key={a.pkg} className="list-item" style={{ cursor: 'pointer' }}>
                  <span className="grow">{a.label}</span>
                  <input type="checkbox" className="switch" checked={blocked.includes(a.pkg)} onChange={() => toggle(a.pkg)} />
                </label>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Child device guard: applies the parent's rules                      */
/* ------------------------------------------------------------------ */
function prayerWindows(place: Parameters<typeof getTimes>[0], prefs: Parameters<typeof getTimes>[1], graceMin: number) {
  const out: { start: number; end: number; key: string; prayer: Prayer }[] = []
  for (let d = 0; d < 2; d++) {
    const date = new Date(); date.setDate(date.getDate() + d)
    const tomorrow = new Date(date); tomorrow.setDate(date.getDate() + 1)
    const t = getTimes(place, prefs, date)
    const nextFajr = getTimes(place, prefs, tomorrow).times.fajr
    PRAYERS.forEach((p, i) => {
      // Fajr's time is over at sunrise
      const end = p === 'fajr' ? t.sunrise : i < 4 ? t.times[PRAYERS[i + 1]] : nextFajr
      out.push({ start: t.times[p].getTime() + graceMin * 60000, end: end.getTime(), key: `${dayKey(date)}:${p}`, prayer: p })
    })
  }
  return out
}

export function ChildGuard() {
  const { user, place, prefs } = useApp()
  const t = useT()
  const now = useNow(1000)
  const [ctl, setCtl] = useState<Controls | null>(null)
  const [log, setLog] = useState<DayLog>({})
  const [ask, setAsk] = useState(false)
  const [sentFor, setSentFor] = useState<{ lock: string; key: string } | null>(null)
  // One-time emergency unlock (5 min, at most every 6 hours), kept on this phone.
  const emergencySaved = useMemo(() => { try { return JSON.parse(localStorage.getItem(EMERGENCY_KEY) || '{}') as { at?: number; until?: number } } catch { return {} } }, [])
  const [emergencyUntil, setEmergencyUntil] = useState(emergencySaved.until || 0)
  const [emergencyAt, setEmergencyAt] = useState(emergencySaved.at || 0)
  const isChild = user?.role === 'child' && !!user.familyId
  const today = dayKey(now)
  useEffect(() => {
    if (!isChild || !user?.familyId) return
    return store.watchControls(user.familyId, (c) => setCtl(c[user.uid] || null))
  }, [isChild, user?.familyId, user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (isChild && user ? store.watchDay(user.uid, today, setLog) : undefined), [isChild, user?.uid, today]) // eslint-disable-line react-hooks/exhaustive-deps

  // The family's creator set who this person is (Mother, Son…): apply it to this phone's own profile.
  useEffect(() => {
    if (!user?.familyId) return
    let busy = false
    return store.watchFamily(user.familyId, (f) => {
      const rel = f?.roles?.[user.uid] as Relation | undefined
      const role = roleForRelation(rel)
      if (busy || !rel || !role || (rel === user.relation && role === user.role)) return
      busy = true
      store.updateProfile(user.uid, { relation: rel, role, ...(role === 'child' ? { share: true } : {}) })
        .then(() => toast(`You’re set as ${relationById(rel)?.label} in the family 🤍`))
        .catch(() => { /* a child can't change their own role away from Child; the owner can ask the admin */ })
        .finally(() => { busy = false })
    })
  }, [user?.familyId, user?.uid, user?.role, user?.relation]) // eslint-disable-line react-hooks/exhaustive-deps

  const windows = useMemo(() => (place && ctl?.prayerLock ? prayerWindows(place, prefs, ctl.graceMin || 20) : []), [place, prefs.method, prefs.madhab, ctl?.prayerLock, ctl?.graceMin, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const done = PRAYERS.filter((p) => log[p] && log[p] !== 'missed').map((p) => `${today}:${p}`)
  const nowMs = now.getTime()
  // Excused days (illness, travel, or a sister's private period) never trigger the prayer lock.
  const openWindow = log.excused ? undefined : windows.find((w) => nowMs >= w.start && nowMs < w.end && !done.includes(w.key))
  const manual = (ctl?.manualUntil || 0) > nowMs
  const unlocked = Math.max(ctl?.unlockUntil || 0, emergencyUntil) > nowMs
  const active = !!ctl && !unlocked && (manual || !!openWindow)

  // Push rules to the Android service so locking keeps working when the app is closed.
  const rulesKey = JSON.stringify([ctl?.blocked, ctl?.manualUntil, ctl?.unlockUntil, emergencyUntil, ctl?.prayerLock, ctl?.reason, windows.length, done.join(), !!log.excused])
  useEffect(() => {
    if (!isChild || (platform !== 'android' && platform !== 'ios') || !ctl) return
    const rules: LockRules = {
      enabled: !!(ctl.prayerLock || (ctl.manualUntil || 0) > Date.now()),
      blocked: ctl.blocked || [],
      manualUntil: ctl.manualUntil || 0,
      unlockUntil: Math.max(ctl.unlockUntil || 0, emergencyUntil),
      windows: log.excused ? [] : windows.map(({ start, end, key }) => ({ start, end, key })),
      done,
      reason: (ctl.manualUntil || 0) > Date.now() ? (ctl.reason || t('lockReasonBreak')) : t('lockReasonSalah'),
    }
    // Android: our lock service. iPhone: Apple Screen Time shields (apps chosen on this phone).
    ;(platform === 'ios' ? ScreenTime.setRules(rules) : Native.setRules(rules)).catch(() => {})
  }, [rulesKey]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!isChild || !active || !user) return null
  const due = openWindow?.prayer
  const lockId = manual ? `manual:${ctl?.manualUntil}` : openWindow?.key || ''
  const sent = sentFor?.lock === lockId ? sentFor.key : ''
  const sentMsg = sent ? SITUATIONS.find((s) => s.key === sent)?.reply : ''
  const canEmergency = nowMs - emergencyAt > EMERGENCY_GAP_H * 3600000
  const tell = async (key: string) => {
    const s = SITUATIONS.find((x) => x.key === key)!
    setSentFor({ lock: lockId, key })
    try {
      await store.requestUnlock(user.familyId!, { childUid: user.uid, childName: user.name, minutes: s.minutes, note: s.label.replace(/^\S+\s/, ''), type: s.minutes ? 'unlock' : 'status', situation: key })
      toast('Sent to your parent 🤍')
    } catch { setSentFor(null); toast('Couldn’t send. Check your connection.') }
  }
  const emergency = async () => {
    if (!canEmergency || !confirm(`Unlock for ${EMERGENCY_MIN} minutes for an emergency? Your parent will be told.`)) return
    const until = Date.now() + EMERGENCY_MIN * 60000
    localStorage.setItem(EMERGENCY_KEY, JSON.stringify({ at: Date.now(), until }))
    setEmergencyUntil(until); setEmergencyAt(Date.now())
    store.requestUnlock(user.familyId!, { childUid: user.uid, childName: user.name, minutes: 0, note: 'Emergency unlock', type: 'emergency', situation: 'emergency' }).catch(() => {})
  }
  const until = manual ? ctl!.manualUntil! : openWindow?.end || 0
  return (
    <div className="lock-screen">
      <div style={{ maxWidth: 420 }}>
        <Star size={110} className="star-spin" />
        <h1 style={{ color: '#fff', marginTop: 16 }}>{manual ? (ctl?.reason || t('lockReasonBreak')) : `${t('lockReasonSalah')}: ${t(due!)}`}</h1>
        {manual && <div style={{ fontSize: 52, fontWeight: 800, fontVariantNumeric: 'tabular-nums', marginTop: 8 }}>{fmtCountdown(until - nowMs)}</div>}
        <p style={{ opacity: 0.85, marginTop: 8 }}>{sentMsg || (manual ? 'Your parent set a screen break.' : 'Pray, then log it here to unlock your apps.')}</p>
        <div className="stack" style={{ marginTop: 20 }}>
          {due && !manual && <button className="btn accent" onClick={() => store.setStatus(user.uid, today, due, 'prayed', user)}>✅ I’ve prayed {t(due)}</button>}
          <p style={{ fontSize: 13, opacity: 0.8, marginTop: 6 }}>What’s happening right now?</p>
          <div className="lock-situations">
            {SITUATIONS.filter((s) => !s.prayerOnly || (due && !manual)).map((s) => (
              <button key={s.key} className={`lock-sit ${sent === s.key ? 'on' : ''}`} disabled={sent === s.key} onClick={() => tell(s.key)}>{s.label}</button>
            ))}
            <button className="lock-sit sos" disabled={!canEmergency} onClick={emergency}>🆘 Emergency ({EMERGENCY_MIN} min){canEmergency ? '' : ' · used'}</button>
          </div>
          <button className="btn ghost" style={{ background: 'rgba(255,255,255,.15)', color: '#fff' }} onClick={() => setAsk(true)}>🙋 {t('askUnlock')}</button>
        </div>
        <p className="arabic" style={{ color: 'var(--accent-200)', fontSize: 22, marginTop: 20 }}>إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا</p>
      </div>
      <Sheet open={ask} onClose={() => setAsk(false)}>
        <AskUnlock fid={user.familyId!} me={user} done={() => setAsk(false)} />
      </Sheet>
    </div>
  )
}
