import { useEffect, useMemo, useRef, useState } from 'react'
import '@fontsource/amiri-quran/arabic-400.css'
import { haptic } from '../lib/haptics'
import { RECITERS, useRecitation } from './QuranAudio'

/**
 * The Qur'an with colour-coded tajweed (Uthmani script). Text and tajweed marks come from
 * the public quran.com API and are cached on the device, so a surah opens offline once read.
 * The API returns tiny HTML (<tajweed class=x> / <span class=end>); it is parsed into React
 * text here and never inserted as HTML.
 */

type Chapter = { id: number; name_simple: string; name_arabic: string; verses_count: number; revelation_place: string; bismillah_pre: boolean; pages: [number, number]; translated_name: { name: string } }
type Verse = { verse_key: string; text_uthmani_tajweed: string }
type Piece = { text: string; rule?: string; end?: boolean }

const API = 'https://api.quran.com/api/v4'
const LAST = 'nk.quran.last'
const LAST_PAGE = 'nk.quran.page'
const PAGES = 604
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
  const save = () => localStorage.setItem(key, JSON.stringify(v))
  try { save() } catch {
    // storage full: drop older Qur'an pages / surahs we cached, then try once more
    Object.keys(localStorage).filter((k) => /^nk\.quran\.[sp]\d+$/.test(k) && k !== key).slice(0, 60).forEach((k) => localStorage.removeItem(k))
    try { save() } catch { /* still show it */ }
  }
  return v
}

const loadChapters = () => cached<Chapter[]>('nk.quran.chapters', `${API}/chapters`, (j) => (j as { chapters: Chapter[] }).chapters)
/** One page of the standard 604-page Madani mushaf. */
const loadPage = (n: number) => cached<Verse[]>(`nk.quran.p${n}`, `${API}/quran/verses/uthmani_tajweed?page_number=${n}`, (j) => (j as { verses: Verse[] }).verses)

export function QuranReader() {
  const [chapters, setChapters] = useState<Chapter[] | null>(null)
  const [err, setErr] = useState(false)
  const [q, setQ] = useState('')
  const [page, setPage] = useState<number | null>(null)
  const [focus, setFocus] = useState(0)

  useEffect(() => { loadChapters().then(setChapters, () => setErr(true)) }, [])
  // Older versions remembered a surah instead of a page.
  const lastPage = Number(localStorage.getItem(LAST_PAGE) || 0)
    || (chapters?.find((c) => c.id === Number(localStorage.getItem(LAST) || 0))?.pages?.[0] ?? 0)

  if (page && chapters) return <Mushaf start={page} focus={focus} chapters={chapters} onBack={() => { setPage(null); setFocus(0) }} />

  const list = (chapters || []).filter((c) => !q || `${c.id} ${c.name_simple} ${c.translated_name.name} ${c.name_arabic}`.toLowerCase().includes(q.toLowerCase()))
  const lastSurah = chapters && lastPage ? [...chapters].reverse().find((c) => c.pages[0] <= lastPage) : null
  return (
    <div className="stack">
      <div className="card qr-intro">
        <div className="row">
          <span style={{ fontSize: 28 }}>📖</span>
          <div className="grow"><b>The Noble Qur’an</b><p className="faint">Page by page like a printed mushaf, with colour-coded tajweed. Swipe to turn the page.</p></div>
        </div>
        {lastPage > 0 && lastSurah && (
          <button className="btn accent" style={{ marginTop: 12, width: '100%' }} onClick={() => { haptic.tick(); setPage(lastPage) }}>
            Continue · {lastSurah.name_simple} · page {lastPage}
          </button>
        )}
      </div>
      <input className="input" placeholder="Search surah (name or number)" value={q} onChange={(e) => setQ(e.target.value)} />
      {err && <div className="card soft">Couldn’t load the surah list. Check your internet and try again.</div>}
      {!chapters && !err && <div className="card soft faint">Loading surahs…</div>}
      <div className="qr-list">
        {list.map((c) => (
          <button key={c.id} className="qr-item" onClick={() => { haptic.tick(); setFocus(c.id); setPage(c.pages[0]) }}>
            <span className="qr-num">{c.id}</span>
            <span className="grow"><b>{c.name_simple}</b><small>{c.translated_name.name} · {c.verses_count} ayahs · {c.revelation_place === 'makkah' ? 'Makki' : 'Madani'} · p. {c.pages[0]}</small></span>
            <span className="qr-ar" lang="ar">{c.name_arabic}</span>
          </button>
        ))}
      </div>
      <p className="faint" style={{ fontSize: 11, textAlign: 'center' }}>Qur’an text and tajweed data: quran.com</p>
    </div>
  )
}

/**
 * The mushaf, one page at a time. Swipe right for the next page and left for the previous one
 * (like turning the pages of a printed Qur'an), or use the buttons. A soft tick on every page turn.
 */
function Mushaf({ start, focus, chapters, onBack }: { start: number; focus: number; chapters: Chapter[]; onBack: () => void }) {
  const [page, setPage] = useState(start)
  const [verses, setVerses] = useState<Verse[] | null>(null)
  const [err, setErr] = useState(false)
  const [size, setSize] = useState(() => Number(localStorage.getItem(SIZE) || 30))
  const [legend, setLegend] = useState(false)
  const [plain, setPlain] = useState(false)
  const [dx, setDx] = useState(0)
  const [enter, setEnter] = useState<'' | 'from-left' | 'from-right'>('')
  const top = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; horiz: boolean | null } | null>(null)
  const moved = useRef(false)
  const counts = useMemo(() => { const a: number[] = [0]; chapters.forEach((c) => { a[c.id] = c.verses_count }); return a }, [chapters])
  const rec = useRecitation(counts)

  useEffect(() => {
    let live = true
    setVerses(null); setErr(false)
    localStorage.setItem(LAST_PAGE, String(page))
    loadPage(page).then((v) => { if (live) setVerses(v) }, () => { if (live) setErr(true) })
    // get the pages either side ready, so turning feels instant
    if (page < PAGES) loadPage(page + 1).catch(() => {})
    if (page > 1) loadPage(page - 1).catch(() => {})
    return () => { live = false }
  }, [page])
  useEffect(() => { localStorage.setItem(SIZE, String(size)) }, [size])
  // Opened from the surah list: jump to where that surah begins on its first page.
  const focused = useRef(false)
  useEffect(() => {
    if (!verses || focused.current || !focus || page !== start) return
    focused.current = true
    const el = document.querySelector(`[data-surah-start="${focus}"]`)
    if (el) setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60)
  }, [verses]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (to: number, from: 'from-left' | 'from-right') => {
    if (to < 1 || to > PAGES) { haptic.soft(); return }
    haptic.page()
    setEnter(from)
    setPage(to)
    top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }
  // Mushaf order (right-to-left): the next page comes in from the left.
  const next = () => go(page + 1, 'from-left')
  const prev = () => go(page - 1, 'from-right')

  const parsed = useMemo(() => (verses || []).map((v) => {
    const [s, a] = v.verse_key.split(':').map(Number)
    return { key: v.verse_key, surah: s, ayah: a, pieces: parseTajweed(v.text_uthmani_tajweed) }
  }), [verses])
  // Name the page after the surah it ends in (so a page where Ya-Sin begins says Ya-Sin)
  const lastV = parsed[parsed.length - 1]
  const chapter = chapters.find((c) => c.id === (lastV?.surah ?? chapters.find((x) => x.pages[0] <= page && page <= x.pages[1])?.id))

  // Recitation: follow the ayah being read, and turn the page when it moves on to the next one.
  useEffect(() => {
    const k = rec.current
    if (!k || !parsed.length) return
    if (parsed.some((v) => v.key === k)) {
      document.querySelector(`[data-key="${k}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
    const [s, a] = k.split(':').map(Number)
    const after = (x: { surah: number; ayah: number }) => s > x.surah || (s === x.surah && a > x.ayah)
    if (after(parsed[parsed.length - 1]) && page < PAGES) { setEnter('from-left'); setPage(page + 1) }
  }, [rec.current, parsed]) // eslint-disable-line react-hooks/exhaustive-deps
  const playingName = rec.current ? chapters.find((c) => c.id === Number(rec.current!.split(':')[0]))?.name_simple : ''
  const togglePlay = () => {
    haptic.tick()
    if (rec.playing) rec.pause()
    else if (rec.current) rec.resume()
    else if (parsed[0]) rec.play(parsed[0].key)
  }

  return (
    <div className="stack" ref={top}>
      <div className="qr-bar">
        <button className="icon-btn" onClick={() => { haptic.tick(); onBack() }} aria-label="All surahs">‹</button>
        <div className="grow" style={{ minWidth: 0 }}>
          <b>{chapter ? `${chapter.id}. ${chapter.name_simple}` : 'Qur’an'}</b>
          <small className="faint" style={{ display: 'block' }}>Page {page} of {PAGES}</small>
        </div>
        <button className="icon-btn" onClick={() => { haptic.tick(); setSize((s) => Math.max(20, s - 3)) }} aria-label="Smaller text">A−</button>
        <button className="icon-btn" onClick={() => { haptic.tick(); setSize((s) => Math.min(52, s + 3)) }} aria-label="Bigger text">A+</button>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button className={`chip-btn ${legend ? 'on' : ''}`} onClick={() => { haptic.tick(); setLegend((v) => !v) }}>🎨 Colours</button>
        <button className={`chip-btn ${plain ? 'on' : ''}`} onClick={() => { haptic.tick(); setPlain((v) => !v) }}>{plain ? 'Tajweed off' : 'Tajweed on'}</button>
      </div>
      {legend && (
        <div className="card qr-legend">
          {RULES.map((r) => (
            <div key={r.key} className="qr-rule"><i className={`tj-${r.key}`} /><div><b>{r.name}</b><small>{r.hint}</small></div></div>
          ))}
        </div>
      )}

      <div
        key={page}
        className={`card qr-page ${plain ? 'plain' : ''} ${enter} ${dx ? 'dragging' : ''}`}
        dir="rtl" lang="ar"
        style={{ fontSize: size, transform: dx ? `translateX(${dx}px) rotate(${dx / 60}deg)` : undefined, opacity: dx ? 1 - Math.min(0.35, Math.abs(dx) / 600) : undefined }}
        onPointerDown={(e) => { moved.current = false; if (e.pointerType !== 'mouse' || e.button === 0) drag.current = { x: e.clientX, y: e.clientY, horiz: null } }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          const mx = e.clientX - d.x, my = e.clientY - d.y
          if (d.horiz === null && (Math.abs(mx) > 10 || Math.abs(my) > 10)) { d.horiz = Math.abs(mx) > Math.abs(my) * 1.3; moved.current = true }
          if (d.horiz) setDx(mx)
        }}
        onPointerUp={() => {
          const d = drag.current
          drag.current = null
          if (d?.horiz && dx > 70) next()
          else if (d?.horiz && dx < -70) prev()
          setDx(0)
        }}
        onPointerCancel={() => { drag.current = null; setDx(0) }}
      >
        {err && <p dir="ltr" style={{ fontSize: 15 }}>Couldn’t load this page. Check your internet and try again.</p>}
        {!verses && !err && <div className="qr-skel" />}
        <div className="qr-text">
          {parsed.map((v) => {
            const c = v.ayah === 1 ? chapters.find((x) => x.id === v.surah) : null
            return (
              <span key={v.key} data-key={v.key} className={`qr-ayah ${rec.current === v.key ? 'playing' : ''}`}
                onClick={() => { if (moved.current) return; haptic.tick(); rec.play(v.key) }}>
                {c && (
                  <span className="qr-surah-start" data-surah-start={c.id}>
                    <span className="qr-head"><span>{c.name_arabic}</span></span>
                    {c.bismillah_pre && <span className="qr-bism">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</span>}
                  </span>
                )}
                {v.pieces.map((p, i) => p.end
                  ? <span key={i} className="qr-end" aria-label={`Ayah ${v.ayah}`}><span>{p.text}</span></span>
                  : p.rule ? <span key={i} className={`tj-${p.rule}`}>{p.text}</span> : <span key={i}>{p.text}</span>)}
                {' '}
              </span>
            )
          })}
        </div>
        <div className="qr-folio" dir="ltr"><span>{page}</span></div>
      </div>

      <div className="row qr-turn">
        {/* like a printed mushaf: the next page is on the left */}
        <button className="btn ghost" disabled={page >= PAGES} onClick={next}>‹ Next page</button>
        <button className="btn ghost" disabled={page <= 1} onClick={prev}>Previous ›</button>
      </div>
      <p className="faint center" style={{ fontSize: 12 }}>Swipe right for the next page, left to go back · tap any ayah to hear it</p>

      {/* Recitation player: streams each ayah when it plays; save a surah only if you want it offline */}
      <div className={`qr-player ${rec.current ? 'active' : ''}`}>
        <button className={`qr-play ${rec.loading ? 'busy' : ''}`} onClick={togglePlay} aria-label={rec.playing ? 'Pause' : 'Play'}>
          {rec.playing ? <svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1.2" /><rect x="14" y="5" width="4" height="14" rx="1.2" /></svg>
            : <svg viewBox="0 0 24 24"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>}
        </button>
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="qr-now">{rec.current ? `${playingName} · Ayah ${rec.current.split(':')[1]}` : 'Listen to this page'}</b>
          <select className="qr-reciter" value={rec.reciter} onChange={(e) => { haptic.tick(); rec.setReciter(e.target.value) }} aria-label="Reciter">
            {RECITERS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select><span className="qr-caret" aria-hidden>▾</span>
        </div>
        {rec.current && <button className="icon-btn sm" onClick={() => { haptic.tick(); rec.stop() }} aria-label="Stop">■</button>}
        {rec.canSave && chapter && (
          rec.saving
            ? <button className="qr-save busy" onClick={rec.cancelSaving} aria-label="Cancel download">
                <i style={{ ['--p' as string]: `${Math.round((rec.saving.done / Math.max(1, rec.saving.total)) * 100)}%` }} />
                <span>{Math.round((rec.saving.done / Math.max(1, rec.saving.total)) * 100)}%</span>
              </button>
            : rec.isSaved(chapter.id)
              ? <button className="qr-save done" onClick={() => { haptic.tick(); rec.removeSurah(chapter.id) }} title={`${chapter.name_simple} is saved offline. Tap to remove.`} aria-label="Saved offline, tap to remove">✓</button>
              : <button className="qr-save" onClick={() => { haptic.tick(); rec.saveSurah(chapter.id) }} title={`Save ${chapter.name_simple} for offline listening`} aria-label={`Save ${chapter.name_simple} offline`}>
                  <svg viewBox="0 0 24 24"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" /></svg>
                </button>
        )}
      </div>
    </div>
  )
}
