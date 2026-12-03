/**
 * Small, soft sound effects made on the fly with the Web Audio API (no audio files to download).
 * People can switch them off in More → Sounds; the setting lives in the saved prefs.
 */
type Sfx = 'tap' | 'round' | 'points' | 'badge' | 'bell' | 'align' | 'allDone' | 'log'

let ctx: AudioContext | null = null
function ac(): AudioContext | null {
  try {
    if (!ctx) {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!C) return null
      ctx = new C()
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  } catch { return null }
}

export function soundsOn() {
  // Off by default; only on when the person switched it on (More → Sound effects).
  try { return JSON.parse(localStorage.getItem('nk.prefs') || '{}').soundFx === true } catch { return false }
}

/** One soft bell-like tone: sine + a quiet octave, quick attack, gentle decay. */
function tone(c: AudioContext, freq: number, at: number, dur = 0.35, vol = 0.18, type: OscillatorType = 'sine') {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  g.connect(c.destination)
  for (const [mult, v] of [[1, 1], [2, 0.25]] as const) {
    const o = c.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(freq * mult, at)
    const og = c.createGain()
    og.gain.value = v
    o.connect(og).connect(g)
    o.start(at)
    o.stop(at + dur + 0.05)
  }
}

// Notes (Hz) of a warm pentatonic scale so everything sounds gentle together.
const N = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568 }

export function play(name: Sfx) {
  if (!soundsOn()) return
  const c = ac()
  if (!c) return
  const t = c.currentTime + 0.01
  switch (name) {
    case 'tap': tone(c, N.G5, t, 0.08, 0.07, 'triangle'); break
    case 'log': tone(c, N.E5, t, 0.25, 0.12); tone(c, N.A5, t + 0.08, 0.35, 0.12); break
    case 'points': tone(c, N.C6, t, 0.12, 0.1, 'triangle'); tone(c, N.E6, t + 0.07, 0.3, 0.1, 'triangle'); break
    case 'round': [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(c, f, t + i * 0.09, 0.45, 0.13)); break
    case 'badge': [N.G5, N.C6, N.E6, N.G6].forEach((f, i) => tone(c, f, t + i * 0.11, 0.6, 0.14)); tone(c, N.C6, t + 0.5, 0.9, 0.1); break
    case 'allDone': [N.C5, N.E5, N.G5, N.A5, N.C6, N.E6].forEach((f, i) => tone(c, f, t + i * 0.1, 0.6, 0.12)); break
    case 'bell': tone(c, N.A5, t, 0.9, 0.16); tone(c, N.E6, t + 0.18, 1.1, 0.1); break
    case 'align': tone(c, N.D5, t, 0.5, 0.12); tone(c, N.A5, t + 0.12, 0.8, 0.12); break
  }
}
