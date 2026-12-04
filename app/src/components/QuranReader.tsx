import { useEffect, useMemo, useRef, useState } from 'react'
import '@fontsource/amiri-quran/arabic-400.css'
import { haptic } from '../lib/haptics'

/**
 * The Qur'an with colour-coded tajweed (Uthmani script). Text and tajweed marks come from
 * the public quran.com API and are cached on the device, so a surah opens offline once read.
 * The API returns tiny HTML (<tajweed class=x> / <span class=end>); it is parsed into React
 * text here and never inserted as HTML.
 */

type Chapter = { id: number; name_simple: string; name_arabic: string; verses_count: number; revelation_place: string; bismillah_pre: boolean; translated_name: { name: string } }
type Verse = { verse_key: string; text_uthmani_tajweed: string }
type Piece = { text: string; rule?: string; end?: boolean }

const API = 'https://api.quran.com/api/v4'
const LAST = 'nk.quran.last'
const SIZE = 'nk.quran.size'

/** Colours follow the common printed tajweed mushaf. */
export const RULES: { key: string; name: string; hint: string; classes: string[] }[] = [
  { key: 'ghunnah', name: 'Ghunnah', hint: 'Nasal sound, hold 2 counts (نّ / مّ)', classes: ['ghunnah'] },
  { key: 'qalqalah', name: 'Qalqalah', hint: 'Echo / bounce on ق ط ب ج د', classes: ['qalaqah', 'qalqalah'] },
  { key: 'ikhfa', name: 'Ikhfa', hint: 'Hide the noon sound, with ghunnah', classes: ['ikhafa', 'ikhfa'] },
  { key: 'ikhfa-shafawi', name: 'Ikhfa shafawi', hint: 'Hide the meem before ب', classes: ['ikhafa_shafawi', 'ikhfa_shafawi'] },
  { key: 'iqlab', name: 'Iqlab', hint: 'Noon becomes a meem before ب', classes: ['iqlab'] },
  { key: 'idgham-g', name: 'Idgham with ghunnah', hint: 'Merge into ي ن م و with a nasal sound', classes: ['idgham_ghunnah'] },
  { key: 'idgham', name: 'Idgham without ghunnah', hint: 'Merge into ل ر, no nasal sound', classes: ['idgham_wo_ghunnah'] },
  { key: 'idgham-shafawi', name: 'Idgham shafawi', hint: 'Meem merges into meem', classes: ['idgham_shafawi'] },
  { key: 'madd2', name: 'Madd · 2 counts', hint: 'Natural stretch', classes: ['madda_normal'] },
  { key: 'madd246', name: 'Madd · 2, 4 or 6', hint: 'Permissible stretch', classes: ['madda_permissible'] },
  { key: 'madd45', name: 'Madd · 4–5 counts', hint: 'Obligatory stretch', classes: ['madda_obligatory'] },
  { key: 'madd6', name: 'Madd · 6 counts', hint: 'Necessary stretch', classes: ['madda_necessary'] },
  { key: 'silent', name: 'Silent letters', hint: 'Written but not pronounced', classes: ['ham_wasl', 'laam_shamsiyah', 'slnt', 'silent', 'idgham_mutajanisayn', 'idgham_mutaqaribayn'] },
]
const RULE_OF: Record<string, string> = Object.fromEntries(RULES.flatMap((r) => r.classes.map((c) => [c, r.key])))

/** Turns the API's tagged text into plain pieces (text + rule). Anything unexpected becomes plain text. */
export function parseTajweed(html: string): Piece[] {
  const out: Piece[] = []
  const re = /<tajweed class=["']?([a-z_]+)["']?>([\s\S]*?)<\/tajweed>|<span class=["']?end["']?>([\s\S]*?)<\/span>|<[^>]*>/g
  let last = 0
  for (let m = re.exec(html); m; m = re.exec(html)) {
    if (m.index > last) out.push({ text: html.slice(last, m.index) })
    if (m[1]) out.push({ text: m[2].replace(/<[^>]*>/g, ''), rule: RULE_OF[m[1]] })
    else if (m[3] !== undefined) out.push({ text: m[3].replace(/<[^>]*>/g, ''), end: true })
    last = re.lastIndex
  }
  if (last < html.length) out.push({ text: html.slice(last) })
  return out
}

async function cached<T>(key: string, url: string, pick: (j: unknown) => T): Promise<T> {
  const hit = localStorage.getItem(key)
  if (hit) { try { return JSON.parse(hit) as T } catch { /* refetch */ } }
  const r = await fetch(url)
  if (!r.ok) throw new Error(String(r.status))
  const v = pick(await r.json())
  try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* storage full: still show it */ }
  return v
}

const loadChapters = () => cached<Chapter[]>('nk.quran.chapters', `${API}/chapters`, (j) => (j as { chapters: Chapter[] }).chapters)
const loadSurah = (n: number) => cached<Verse[]>(`nk.quran.s${n}`, `${API}/quran/verses/uthmani_tajweed?chapter_number=${n}`, (j) => (j as { verses: Verse[] }).verses)

export function QuranReader() {
  const [chapters, setChapters] = useState<Chapter[] | null>(null)
  const [err, setErr] = useState(false)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const last = Number(localStorage.getItem(LAST) || 0)

  useEffect(() => { loadChapters().then(setChapters, () => setErr(true)) }, [])

  if (open) return <Surah n={open} chapter={chapters?.find((c) => c.id === open)} onBack={() => setOpen(null)} onGo={setOpen} />

  const list = (chapters || []).filter((c) => !q || `${c.id} ${c.name_simple} ${c.translated_name.name} ${c.name_arabic}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="stack">
      <div className="card qr-intro">
        <div className="row">
          <span style={{ fontSize: 28 }}>📖</span>
          <div className="grow"><b>The Noble Qur’an</b><p className="faint">With colour-coded tajweed. Tap “Colours” in a surah to learn what each colour means.</p></div>
        </div>
        {last > 0 && chapters && (
          <button className="btn accent" style={{ marginTop: 12, width: '100%' }} onClick={() => setOpen(last)}>
            Continue · {chapters.find((c) => c.id === last)?.name_simple}
          </button>
        )}
      </div>
      <input className="input" placeholder="Search surah (name or number)" value={q} onChange={(e) => setQ(e.target.value)} />
      {err && <div className="card soft">Couldn’t load the surah list. Check your internet and try again.</div>}
      {!chapters && !err && <div className="card soft faint">Loading surahs…</div>}
      <div className="qr-list">
        {list.map((c) => (
          <button key={c.id} className="qr-item" onClick={() => { haptic.tick(); setOpen(c.id) }}>
            <span className="qr-num">{c.id}</span>
            <span className="grow"><b>{c.name_simple}</b><small>{c.translated_name.name} · {c.verses_count} ayahs · {c.revelation_place === 'makkah' ? 'Makki' : 'Madani'}</small></span>
            <span className="qr-ar" lang="ar">{c.name_arabic}</span>
          </button>
        ))}
      </div>
      <p className="faint" style={{ fontSize: 11, textAlign: 'center' }}>Qur’an text and tajweed data: quran.com</p>
    </div>
  )
}

function Surah({ n, chapter, onBack, onGo }: { n: number; chapter?: Chapter; onBack: () => void; onGo: (n: number) => void }) {
  const [verses, setVerses] = useState<Verse[] | null>(null)
  const [err, setErr] = useState(false)
  const [size, setSize] = useState(() => Number(localStorage.getItem(SIZE) || 30))
  const [legend, setLegend] = useState(false)
  const [plain, setPlain] = useState(false)
  const top = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setVerses(null); setErr(false)
    localStorage.setItem(LAST, String(n))
    loadSurah(n).then(setVerses, () => setErr(true))
    top.current?.scrollIntoView({ block: 'start' })
  }, [n])
  useEffect(() => { localStorage.setItem(SIZE, String(size)) }, [size])

  const parsed = useMemo(() => (verses || []).map((v) => ({ key: v.verse_key, pieces: parseTajweed(v.text_uthmani_tajweed) })), [verses])

  return (
    <div className="stack" ref={top}>
      <div className="qr-bar">
        <button className="icon-btn" onClick={onBack} aria-label="All surahs">‹</button>
        <div className="grow" style={{ minWidth: 0 }}>
          <b>{chapter ? `${chapter.id}. ${chapter.name_simple}` : `Surah ${n}`}</b>
          {chapter && <small className="faint" style={{ display: 'block' }}>{chapter.translated_name.name} · {chapter.verses_count} ayahs</small>}
        </div>
        <button className="icon-btn" onClick={() => setSize((s) => Math.max(20, s - 3))} aria-label="Smaller text">A−</button>
        <button className="icon-btn" onClick={() => setSize((s) => Math.min(52, s + 3))} aria-label="Bigger text">A+</button>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button className={`chip-btn ${legend ? 'on' : ''}`} onClick={() => setLegend((v) => !v)}>🎨 Colours</button>
        <button className={`chip-btn ${plain ? 'on' : ''}`} onClick={() => setPlain((v) => !v)}>{plain ? 'Tajweed off' : 'Tajweed on'}</button>
      </div>
      {legend && (
        <div className="card qr-legend">
          {RULES.map((r) => (
            <div key={r.key} className="qr-rule"><i className={`tj-${r.key}`} /><div><b>{r.name}</b><small>{r.hint}</small></div></div>
          ))}
        </div>
      )}

      <div className={`card qr-page ${plain ? 'plain' : ''}`} dir="rtl" lang="ar" style={{ fontSize: size }}>
        {chapter && (
          <div className="qr-head"><span>{chapter.name_arabic}</span></div>
        )}
        {chapter?.bismillah_pre && <p className="qr-bism">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</p>}
        {err && <p dir="ltr" style={{ fontSize: 15 }}>Couldn’t load this surah. Check your internet and try again.</p>}
        {!verses && !err && <div className="qr-skel" />}
        <p className="qr-text">
          {parsed.map((v) => (
            <span key={v.key} className="qr-ayah">
              {v.pieces.map((p, i) => p.end
                ? <span key={i} className="qr-end" aria-label={`Ayah ${p.text}`}>{p.text}</span>
                : p.rule ? <span key={i} className={`tj-${p.rule}`}>{p.text}</span> : <span key={i}>{p.text}</span>)}
              {' '}
            </span>
          ))}
        </p>
      </div>

      {verses && (
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="btn ghost" disabled={n <= 1} onClick={() => onGo(n - 1)}>‹ Previous</button>
          <button className="btn ghost" disabled={n >= 114} onClick={() => onGo(n + 1)}>Next surah ›</button>
        </div>
      )}
    </div>
  )
}
