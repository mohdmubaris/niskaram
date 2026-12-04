import type { Prayer } from './prayer'

export type Status = 'jamaah' | 'prayed' | 'late' | 'missed'
export type DayLog = Partial<Record<Prayer, Status>> & {
  fast?: boolean
  /** when each prayer was logged (ms) */
  at?: Partial<Record<Prayer, number>>
  /** gratitude notes for the day */
  shukr?: string[]
  /** excused today (period, illness, travel hardship): the streak is kept, check-ins pause */
  excused?: boolean
  /** extra qada prayers made up today, per daily prayer */
  qadaDone?: Partial<Record<Prayer, boolean>>
  /** daily habits ticked off */
  habits?: { morning?: boolean; evening?: boolean; mulk?: boolean; kahf?: boolean; ghusl?: boolean; afterSalah?: number }
  /** Jumu'ah salawat counter */
  salawat?: number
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
  /** qada plan: make up this many extra prayers after each daily prayer (0 = off) */
  qadaPace?: number
  /** show the adhkar card after marking a prayer (default on) */
  afterSalahFlow?: boolean
  disabled?: boolean
  createdAt?: number
  sample?: boolean
  /** share today's salah with the family (default true) */
  share?: boolean
  device?: 'android' | 'ios' | 'web'
  /* ---- rewards ---- */
  /** all-time points */
  points?: number
  /** points this week (resets each Monday; see weekKey) */
  weekPoints?: number
  /** 'YYYY-MM-DD' of the Monday weekPoints belongs to */
  weekKey?: string
  /** earned badge ids (kept forever) */
  badges?: string[]
  /** reminders sent to family (for the Cheerleader badges) */
  nudgesSent?: number
  /** all-time counters (prayers, onTime, jamaah, perfectDays, fasts, per-prayer…) */
  stats?: Record<string, number>
  bestStreak?: number
  /** all-time tasbih count, synced from the Tasbih */
  tasbihTotal?: number
  /** relation in the family (father, mother, son…) */
  relation?: string
  /** optional profile picture: a small square JPEG data URL (empty = use the emoji avatar) */
  photo?: string
  /** asked once at the start; sisters can turn on the private period tracker */
  gender?: 'male' | 'female'
}

export interface Family {
  id: string
  name: string
  code: string
  ownerUid: string
  members: string[]
  /** relation of each member (father, mother, son…), set by the family's creator */
  roles?: Record<string, string>
}

export interface Nudge {
  id: string
  from: string
  fromName: string
  to: string
  text: string
  at: number
  /** optional voice note (small data: URL, max ~20 s) and its length in seconds */
  audio?: string
  audioSec?: number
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
  /** iPhone: how many apps / categories were chosen with Apple's picker (the list itself stays on the phone) */
  iosPicked?: number
  /** iPhone: how many apps / categories / websites are chosen (names stay on the child's phone) */
  iosApps?: number
  iosCategories?: number
  iosSites?: number
  device?: 'android' | 'ios' | 'web'
  apps?: AppInfo[]
  /** set by a parent: this member is a child (their phone then switches its own role to child) */
  markedChild?: boolean
  /** family-wide settings live in the doc with id FAMILY_SETTINGS: points & badges on/off */
  pointsOn?: boolean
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
  /** 'leave' = a child asking to leave the family (doc id leave_<uid>);
   *  'status' = the child telling their situation from the lock screen (no unlock needed);
   *  'emergency' = the child used the one-time emergency unlock (parents are told) */
  type?: 'unlock' | 'leave' | 'status' | 'emergency'
  /** lock-screen situation key: going, soon, cant, homework, emergency */
  situation?: string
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
  /** look of the announcement on the home screen */
  announcementTone?: 'info' | 'celebration' | 'important'
  /** hide automatically after this time (ms); 0/empty = keep showing */
  announcementUntil?: number
  /** optional button on the announcement */
  announcementLink?: string
  donationUrl?: string
  /** text on the donate button (default "Donate") */
  donationLabel?: string
  /** optional line shown above the button */
  donationNote?: string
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

/** One entry in the in-app notification centre (users/{uid}/inbox). */
export interface InboxItem {
  id: string
  /** nudge | request | info | badge | prayer | system */
  kind: string
  title: string
  body?: string
  /** in-app route to open, e.g. "/family" */
  link?: string
  at: number
  read: boolean
}
