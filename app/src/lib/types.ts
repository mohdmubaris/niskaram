import type { Prayer } from './prayer'

export type Status = 'jamaah' | 'prayed' | 'late' | 'missed'
export type DayLog = Partial<Record<Prayer, Status>> & { fast?: boolean }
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
  toName?: string
  text: string
  at: number
  /** The receiver's answer: going to pray now, already prayed, or in a little while. */
  reply?: NudgeReply
  repliedAt?: number
}
export type NudgeReply = 'going' | 'done' | 'later'

export interface LockCommand {
  childUid: string
  until: number
  minutes: number
  reason: string
  by: string
  byName: string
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
  /** Link people share to invite family and friends (store page or website). */
  shareUrl?: string
  extraDuas?: Dua[]
  extraAyahs?: Ayah[]
}
