import { ACCENTS, type Accent, type Skin } from './app'

/** Colours for the iPhone home-screen widgets, matching the app's look (More → Appearance). */
export interface WidgetPal { bg: [string, string, string]; ink: string; sub: string; hi: string; done: string }
export interface WidgetTheme { light: WidgetPal; dark: WidgetPal }

function mix(hex: string, other: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const a = p(hex), b = p(other)
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
/** Is a colour light (needs dark text on top)? */
const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return 0.299 * r + 0.587 * g + 0.114 * b > 170 }

export function widgetTheme(skin: Skin, mode: 'system' | 'light' | 'dark', accent: Accent): WidgetTheme {
  const acc = ACCENTS.find((a) => a.id === accent)?.color || '#ffe98f'
  // On a light background the chosen colour is darkened so it stays readable.
  const accOnLight = light(acc) ? mix(acc, '#000000', 0.5) : acc
  const pal: Record<string, WidgetPal> = {
    'classic-light': { bg: ['#ffffff', '#f3f8f5', '#e2f4e9'], ink: '#11261b', sub: '#168a5a', hi: accOnLight, done: '#ffffff' },
    'classic-dark': { bg: ['#063d27', '#0f6b45', '#22a56c'], ink: '#ffffff', sub: '#86dcb0', hi: acc, done: '#0f6b45' },
    'black-dark': { bg: ['#000000', '#0c0c0c', '#1c1c1c'], ink: '#f4f4f4', sub: '#b4b4b4', hi: acc, done: '#000000' },
    'golden-light': { bg: ['#fffdf7', '#fbf6ea', '#f3e4bd'], ink: '#2b2210', sub: '#8a6012', hi: '#a87a1c', done: '#fffdf7' },
    'glass-light': { bg: ['#dbe5ff', '#eedcff', '#d6f5ee'], ink: '#131c36', sub: '#4f46e5', hi: accOnLight, done: '#ffffff' },
    'glass-dark': { bg: ['#0b1024', '#24145a', '#4a1650'], ink: '#eef1ff', sub: '#a5b4fc', hi: acc, done: '#0b1024' },
    'dusk-dark': { bg: ['#06112e', '#1557d1', '#ff8a3c'], ink: '#fff4e8', sub: '#ffc68a', hi: '#ffb04a', done: '#06112e' },
    'golden-dark': { bg: ['#2a1c03', '#5c3f0a', '#9a6c14'], ink: '#f8edd3', sub: '#ecc977', hi: '#f0d48a', done: '#2a1c03' },
  }
  if (skin === 'black') return { light: pal['black-dark'], dark: pal['black-dark'] }
  if (skin === 'dusk') return { light: pal['dusk-dark'], dark: pal['dusk-dark'] }
  const l = pal[`${skin}-light`] || pal['classic-light']
  const d = pal[`${skin}-dark`] || pal['classic-dark']
  if (mode === 'light') return { light: l, dark: l }
  if (mode === 'dark') return { light: d, dark: d }
  return { light: l, dark: d }
}
