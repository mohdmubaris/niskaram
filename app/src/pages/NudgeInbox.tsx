import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePresence } from '../lib/presence'
import { registerPush, watchPushActions } from '../lib/push'
import { createPortal } from 'react-dom'
import { VoiceNote } from '../components/NudgeComposer'
import { play } from '../lib/sfx'
import { toast } from '../components/ui'
import { useApp } from '../lib/app'
import { useT } from '../lib/i18n'
import { cancelPrayerCheck } from '../lib/native'
import { dayKey, getTimes, PRAYERS, type Prayer } from '../lib/prayer'
import { store } from '../lib/store'
import type { Nudge, NudgeReply } from '../lib/types'

export const REPLIES: { r: NudgeReply; icon: string; label: string }[] = [
  { r: 'prayed', icon: '✅', label: 'Already prayed' },
  { r: 'going', icon: '🕌', label: 'Going now' },
  { r: 'dua', icon: '🤲', label: 'JazakAllah, make dua for me' },
]
export const replyText = (r?: NudgeReply) => REPLIES.find((x) => x.r === r)

/** The prayer whose time is running now (for "Already prayed"). */
export function currentPrayer(place: Parameters<typeof getTimes>[0], prefs: Parameters<typeof getTimes>[1]): Prayer | null {
  const t = getTimes(place, prefs)
  const now = Date.now()
  let cur: Prayer | null = null
  for (const p of PRAYERS) if (t.times[p].getTime() <= now) cur = p
  if (cur === 'fajr' && now > t.sunrise.getTime()) return null
  return cur
}

/** Registers for family push and carries out answers pressed on notification buttons. */
export function PushBridge() {
  const { user, place, prefs } = useApp()
  const nav = useNavigate()
  usePresence()
  useEffect(() => {
    if (!user) return
    registerPush(user)
    return watchPushActions(user, async (a, msg) => {
      if (a.kind === 'nudge' && a.action === 'prayed' && place) {
        const p = currentPrayer(place, prefs)
        if (p) { cancelPrayerCheck(p); await store.setStatus(user.uid, dayKey(new Date()), p, 'prayed', user) }
      }
      toast(msg)
    }, () => nav('/family'))
  }, [user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

/** A family reminder pops up and asks for an answer; the sender sees it in the family tab. */
export function NudgeInbox() {
  const t = useT()
  const { user, place, prefs } = useApp()
  const [nudges, setNudges] = useState<Nudge[]>([])
  const [hidden, setHidden] = useState<string[]>([])
  const fid = user?.familyId

  useEffect(() => (fid ? store.watchNudges(fid, setNudges) : undefined), [fid])
  const openId = user && fid ? nudges.find((x) => x.to === user.uid && !x.reply && Date.now() - x.at < 12 * 3600000 && !hidden.includes(x.id))?.id : undefined
  useEffect(() => { if (openId) play('bell') }, [openId])

  if (!user || !fid) return null
  const n = nudges.find((x) => x.to === user.uid && !x.reply && Date.now() - x.at < 12 * 3600000 && !hidden.includes(x.id))
  if (!n) return null

  const answer = async (r: NudgeReply) => {
    setHidden((h) => [...h, n.id])
    await store.replyNudge(fid, n.id, r)
    if (r === 'prayed' && place) {
      const p = currentPrayer(place, prefs)
      if (p) { cancelPrayerCheck(p); await store.setStatus(user.uid, dayKey(new Date()), p, 'prayed', user) }
    }
    toast(r === 'going' ? 'May Allah accept it 🤍' : 'Sent to ' + n.fromName.split(' ')[0])
  }

  return createPortal(
    <>
      <div className="backdrop" onClick={() => setHidden((h) => [...h, n.id])} />
      <div className="check-pop" role="dialog" aria-modal>
        <div className="cp-icon">💌</div>
        <p className="faint">{n.fromName} {t('sentYou')}</p>
        {n.text && <h2 style={{ marginTop: 4 }}>{n.text}</h2>}
        {n.audio && <div style={{ marginTop: 12 }}><VoiceNote src={n.audio} sec={n.audioSec} /></div>}
        <div className="cp-actions" style={{ marginTop: 18 }}>
          {REPLIES.map((x, i) => (
            <button key={x.r} className={`btn ${i === 0 ? '' : i === 1 ? 'accent' : 'ghost'}`} onClick={() => answer(x.r)}>{x.icon} {x.label}</button>
          ))}
        </div>
      </div>
    </>,
    document.body,
  )
}
