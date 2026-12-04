import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Icon, Sheet } from './ui'
import { store } from '../lib/store'
import { haptic } from '../lib/haptics'
import type { InboxItem, Profile } from '../lib/types'

/** Notification centre: a bell in the header with an unread count, and a sheet listing
 *  everything the app has told you (family reminders, requests, answers, badges, prayer times).
 *  Tap to open, swipe or × to remove one, or clear them all. */

const ICON: Record<string, string> = { nudge: '💌', request: '🙋', decision: '🔓', info: '👨‍👩‍👧', badge: '🏅', prayer: '🕌', system: '🌙' }

function ago(t: number) {
  const s = Math.max(0, (Date.now() - t) / 1000)
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export function useInbox(user: Profile | null) {
  const [items, setItems] = useState<InboxItem[]>([])
  useEffect(() => (user ? store.watchInbox(user.uid, setItems) : undefined), [user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps
  return items
}

export function InboxBell({ user }: { user: Profile }) {
  const items = useInbox(user)
  const [open, setOpen] = useState(false)
  const unread = items.filter((n) => !n.read).length
  const prev = useRef(unread)
  const [ring, setRing] = useState(false)
  useEffect(() => {
    if (unread > prev.current) { setRing(true); setTimeout(() => setRing(false), 900) }
    prev.current = unread
  }, [unread])

  return (
    <>
      <button className={`inbox-bell ${ring ? 'ring' : ''}`} onClick={() => { haptic.tick(); setOpen(true) }}
        aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}>
        <Icon.bell />
        {unread > 0 && <span className="inbox-count">{unread > 9 ? '9+' : unread}</span>}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <InboxList user={user} items={items} onClose={() => setOpen(false)} />
      </Sheet>
    </>
  )
}

function InboxList({ user, items, onClose }: { user: Profile; items: InboxItem[]; onClose: () => void }) {
  const nav = useNavigate()
  const [confirm, setConfirm] = useState(false)
  const unread = items.filter((n) => !n.read)

  const openItem = (n: InboxItem) => {
    if (!n.read) store.markInboxRead(user.uid, [n.id])
    if (n.link && n.link.startsWith('/')) { onClose(); nav(n.link) }
  }
  const remove = (n: InboxItem) => { haptic.tick(); store.removeInbox(user.uid, [n.id]) }
  const clearAll = () => { haptic.mark(); store.removeInbox(user.uid, items.map((n) => n.id)); setConfirm(false) }

  return (
    <div className="inbox">
      <div className="row between" style={{ marginBottom: 10 }}>
        <h2 style={{ margin: 0 }}>Notifications</h2>
        <button className="icon-btn sm" onClick={onClose} aria-label="Close">×</button>
      </div>
      {items.length > 0 && (
        <div className="row" style={{ gap: 8, marginBottom: 12 }}>
          <button className="chip-btn" disabled={!unread.length} onClick={() => store.markInboxRead(user.uid, unread.map((n) => n.id))}>✓ Mark all read</button>
          {confirm
            ? <><button className="chip-btn danger" onClick={clearAll}>Yes, clear all</button><button className="chip-btn" onClick={() => setConfirm(false)}>Cancel</button></>
            : <button className="chip-btn" onClick={() => setConfirm(true)}>🗑 Clear all</button>}
        </div>
      )}
      {items.length === 0 && (
        <div className="inbox-empty">
          <span>🔔</span>
          <b>You’re all caught up</b>
          <p className="faint">Family reminders, requests, answers and new badges will show up here.</p>
        </div>
      )}
      <div className="inbox-list">
        {items.map((n) => <Row key={n.id} n={n} onOpen={() => openItem(n)} onRemove={() => remove(n)} />)}
      </div>
    </div>
  )
}

/** One notification; drag it sideways to dismiss. */
function Row({ n, onOpen, onRemove }: { n: InboxItem; onOpen: () => void; onRemove: () => void }) {
  const [dx, setDx] = useState(0)
  const start = useRef<number | null>(null)
  const moved = useRef(false)
  return (
    <div className={`inbox-row ${n.read ? '' : 'unread'}`} style={{ transform: `translateX(${dx}px)`, opacity: 1 - Math.min(0.7, Math.abs(dx) / 220) }}
      onPointerDown={(e) => { start.current = e.clientX; moved.current = false }}
      onPointerMove={(e) => { if (start.current === null) return; const d = e.clientX - start.current; if (Math.abs(d) > 6) moved.current = true; setDx(d) }}
      onPointerUp={() => { if (Math.abs(dx) > 90) onRemove(); else { setDx(0); if (!moved.current) onOpen() } start.current = null }}
      onPointerCancel={() => { setDx(0); start.current = null }}
      role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); if (e.key === 'Delete') onRemove() }}>
      <span className="inbox-ic">{ICON[n.kind] || '🔔'}</span>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row between" style={{ gap: 8 }}>
          <b className="inbox-title">{n.title.replace(/^(?:\p{Extended_Pictographic}|‍|️)+\s*/u, '')}</b>
          <small className="faint">{ago(n.at)}</small>
        </div>
        {n.body && <p className="inbox-body">{n.body}</p>}
      </div>
      <button className="inbox-x" aria-label="Remove" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); onRemove() }}>×</button>
    </div>
  )
}

/**
 * Always mounted (App shell): puts app events into the notification centre.
 *  - 'nk-inbox' events (e.g. the adhan playing on the website / desktop app)
 *  - on phones: prayer reminders that appeared in the system tray while the app was closed
 */
export function InboxHost({ user }: { user: Profile | null }) {
  useEffect(() => {
    if (!user) return
    const uid = user.uid
    const onEvent = (e: Event) => {
      const d = (e as CustomEvent<{ kind: string; title: string; body?: string; link?: string }>).detail
      if (d?.title) store.addInbox(uid, d).catch(() => {})
    }
    window.addEventListener('nk-inbox', onEvent)

    const SEEN = 'nk.inbox.seen'
    const importDelivered = async () => {
      if (!Capacitor.isNativePlatform()) return
      try {
        const { notifications } = await LocalNotifications.getDeliveredNotifications()
        const seen = new Set<string>(JSON.parse(localStorage.getItem(SEEN) || '[]'))
        const today = new Date().toDateString()
        for (const n of notifications) {
          const key = `${today}:${n.id}`
          if (seen.has(key) || !n.title) continue
          seen.add(key)
          await store.addInbox(uid, { kind: 'prayer', title: n.title, body: n.body || '', link: '/' }).catch(() => {})
        }
        localStorage.setItem(SEEN, JSON.stringify([...seen].slice(-80)))
      } catch { /* older build or no permission */ }
    }
    importDelivered()
    const sub = Capacitor.isNativePlatform() ? CapApp.addListener('resume', importDelivered) : null
    return () => { window.removeEventListener('nk-inbox', onEvent); sub?.then((h) => h.remove()) }
  }, [user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
