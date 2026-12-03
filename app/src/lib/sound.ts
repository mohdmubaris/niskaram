/**
 * Small, soft sound effects made with the Web Audio API (no audio files to download).
 * Turned off from More > Settings > Sound effects (prefs.sounds).
 */
type Sfx = 'tap' | 'bead' | 'success' | 'complete' | 'badge' | 'nudge' | 'send'

let ctx: AudioContext | null = null
function ac() {
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!C) return null
    ctx = new C()
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

export function soundsOn() {
  try { return JSON.parse(localStorage.getItem('nk.prefs') || '{}').sounds !== false } catch { return true }
}

/** One soft bell-like note. */
function note(a: AudioContext, freq: number, at: number, dur: number, vol: number, type: OscillatorType = 'sine') {
  const o = a.createOscillator(), g = a.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, a.currentTime + at)
  g.gain.setValueAtTime(0.0001, a.currentTime + at)
  g.gain.exponentialRampToValueAtTime(vol, a.currentTime + at + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + at + dur)
  o.connect(g).connect(a.destination)
  o.start(a.currentTime + at)
  o.stop(a.currentTime + at + dur + 0.05)
}

export function play(s: Sfx) {
  if (!soundsOn()) return
  const a = ac()
  if (!a) return
  try {
    switch (s) {
      case 'tap': note(a, 660, 0, 0.08, 0.05, 'triangle'); break
      case 'bead': note(a, 880 + Math.random() * 40, 0, 0.12, 0.06, 'sine'); note(a, 1760, 0, 0.05, 0.015, 'sine'); break
      case 'success': note(a, 659, 0, 0.25, 0.08); note(a, 988, 0.09, 0.4, 0.07); break
      case 'send': note(a, 523, 0, 0.12, 0.06, 'triangle'); note(a, 784, 0.07, 0.2, 0.06, 'triangle'); break
      case 'nudge': note(a, 988, 0, 0.5, 0.07); note(a, 740, 0.18, 0.6, 0.06); break
      case 'complete': [523, 659, 784, 1047].forEach((f, i) => note(a, f, i * 0.08, 0.5, 0.07)); break
      case 'badge': [784, 988, 1175, 1568].forEach((f, i) => note(a, f, i * 0.07, 0.45, 0.06)); note(a, 2093, 0.32, 0.8, 0.03); break
    }
  } catch { /* ignore */ }
}
