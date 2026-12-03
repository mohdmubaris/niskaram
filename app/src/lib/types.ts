import type { Prayer } from './prayer'

export type Status = 'jamaah' | 'prayed' | 'late' | 'missed'
export type DayLog = Partial<Record<Prayer, Status>> & {
  fast?: boolean
  /** when each prayer was logged (ms) */
  at?: Partial<Record<Prayer, number>>
  /** gratitude notes for the day */
  shukr?: string[]
}
export type Role = 'adult' | 'parent' | 'child'

export interface Profile {
  uid: string
  name: string
  email: string
  role: Role
  avatar: string
  familyId?: string | null
  streak?: number
  qada?: number
  disabled?: boolean
  createdAt?: number
  sample?: boolean
  /** share today's salah with the family (default true) */
  share?: boolean
  device?: 'android' | 'ios' | 'web'
  /** rewards: all-time points, this week's points (week starting weekOf), earned badge ids */
  points?: number
  week?: number
  weekOf?: string
  badges?: string[]
}

export interface Family {
  id: string
  name: string
  code: string
  ownerUid: string
  members: string[]
}

export interface Nudge {
  id: string
  from: string
  fromName: string
  to: string
  text: string
  /** optional voice note as a small data: URL (up to ~20 s) */
  voice?: string
  custom?: boolean
  at: number
  reply?: NudgeReply
  repliedAt?: number
}
export type NudgeReply = 'prayed' | 'going' | 'dua'

export interface Activity {
  id: string
  uid: string
  name: string
  avatar: string
  prayer: Prayer
  status: Status
  at: number
}

export interface AppInfo { pkg: string; label: string }

/** Parental controls for one child, written by parents (rules) and by the child's phone (setup). */
export interface Controls {
  childUid: string
  /** set by the child's phone during one-time setup */
  setupDone?: boolean
  device?: 'android' | 'ios' | 'web'
  apps?: AppInfo[]
  /** set by parents */
  blocked?: string[]
  prayerLock?: boolean
  graceMin?: number
  manualUntil?: number
  unlockUntil?: number
  reason?: string
  updatedBy?: string
  updatedAt?: number
}

export interface UnlockRequest {
  id: string
  childUid: string
  childName: string
  minutes: number
  note: string
  status: 'pending' | 'approved' | 'denied'
  /** 'leave' = a child asking to leave the family (doc id leave_<uid>) */
  type?: 'unlock' | 'leave'
  at: number
  decidedBy?: string
  decidedAt?: number
}

export interface Dua {
  id: string
  title: string
  category: string
  arabic: string
  translit: string
  meaning: string
  ref?: string
}

export interface Ayah {
  arabic: string
  meaning: string
  ref: string
}

export interface AppContent {
  announcement?: string
  donationUrl?: string
  shareUrl?: string
  extraDuas?: Dua[]
  extraAyahs?: Ayah[]
}

/** Anonymous-ish usage record per user, readable only by the admin. */
export interface Presence {
  uid: string
  lastSeen: number
  firstSeen?: number
  platform: string // android | ios | web | desktop
  os: string // Android, iOS, Windows, macOS, Linux, Other
  kind: string // App, Website, Desktop app
  country?: string
  countryCode?: string
  city?: string
  lang?: string
  version?: string
  months?: string[] // 'YYYY-MM' the user was active
}
