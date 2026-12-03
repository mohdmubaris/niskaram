/**
 * Family relations (Father, Mother, Son, Daughter, Sister…). The family's creator assigns them;
 * each relation maps to a permission role:
 *   parent → can see children's salah, lock their apps, approve requests
 *   child  → always shares salah, needs a parent's OK to leave
 *   adult  → everyone else (brother, sister, uncle…): shares by choice, no control over others
 */
import type { Role } from './types'

export type Relation =
  | 'father' | 'mother' | 'grandfather' | 'grandmother' | 'guardian'
  | 'son' | 'daughter' | 'grandson' | 'granddaughter'
  | 'husband' | 'wife' | 'brother' | 'sister' | 'uncle' | 'aunt' | 'cousin' | 'other'

export const RELATIONS: { id: Relation; label: string; icon: string; role: Role }[] = [
  { id: 'father', label: 'Father', icon: '👨', role: 'parent' },
  { id: 'mother', label: 'Mother', icon: '👩', role: 'parent' },
  { id: 'son', label: 'Son', icon: '👦', role: 'child' },
  { id: 'daughter', label: 'Daughter', icon: '👧', role: 'child' },
  { id: 'husband', label: 'Husband', icon: '🧔', role: 'parent' },
  { id: 'wife', label: 'Wife', icon: '🧕', role: 'parent' },
  { id: 'grandfather', label: 'Grandfather', icon: '👴', role: 'parent' },
  { id: 'grandmother', label: 'Grandmother', icon: '👵', role: 'parent' },
  { id: 'guardian', label: 'Guardian', icon: '🛡️', role: 'parent' },
  { id: 'grandson', label: 'Grandson', icon: '👦', role: 'child' },
  { id: 'granddaughter', label: 'Granddaughter', icon: '👧', role: 'child' },
  { id: 'brother', label: 'Brother', icon: '🧑', role: 'adult' },
  { id: 'sister', label: 'Sister', icon: '👩‍🦱', role: 'adult' },
  { id: 'uncle', label: 'Uncle', icon: '👨‍🦳', role: 'adult' },
  { id: 'aunt', label: 'Aunt', icon: '👩‍🦳', role: 'adult' },
  { id: 'cousin', label: 'Cousin', icon: '🧑‍🤝‍🧑', role: 'adult' },
  { id: 'other', label: 'Other', icon: '🙂', role: 'adult' },
]

export const relationById = (id?: string | null) => RELATIONS.find((r) => r.id === id)
export const roleForRelation = (id?: string | null): Role | undefined => relationById(id)?.role

/** A short label for a member: "Mother · Parent", "Son", falling back to the permission role. */
export function relationLabel(relation?: string | null, role?: Role) {
  const r = relationById(relation)
  if (r) return `${r.icon} ${r.label}`
  return role === 'parent' ? '👨‍👩‍👧 Parent' : role === 'child' ? '🧒 Child' : '🙂 Family member'
}

/** Sort order on the Family page: parents, then children, then everyone else. */
export const roleOrder = (role?: Role) => (role === 'parent' ? 0 : role === 'child' ? 1 : 2)
