/**
 * Haptic feedback. In the installed apps this uses the phone's real Taptic/vibration engine
 * (works on iPhone too); in a browser it falls back to the Vibration API where available.
 */
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { Capacitor } from '@capacitor/core'

const native = Capacitor.isNativePlatform()
const vib = (p: number | number[]) => { try { navigator.vibrate?.(p) } catch { /* ignore */ } }

export const haptic = {
  /** a light tick: tasbih counts, small taps */
  tick() { if (native) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); else vib(8) },
  /** a clear, satisfying tap for every tasbih / dhikr count (firmer than tick so it's felt on iPhone) */
  count() { if (native) Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {}); else vib(14) },
  /** a strong thump: every 33 on the tasbih */
  milestone() { if (native) Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {}); else vib(35) },
  /** turning a page of the Qur'an */
  page() { if (native) Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {}); else vib(10) },
  /** a firmer tap: marking a prayer */
  mark() { if (native) Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {}); else vib(18) },
  /** success: round complete, badge, all five done, facing the Qibla */
  success() { if (native) Haptics.notification({ type: NotificationType.Success }).catch(() => {}); else vib([30, 50, 60]) },
  /** gentle warning-style buzz: missed */
  soft() { if (native) Haptics.notification({ type: NotificationType.Warning }).catch(() => {}); else vib([15, 40, 15]) },
}
