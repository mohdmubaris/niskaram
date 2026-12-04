import { useCallback, useEffect, useRef, useState } from 'react'
import { haptic } from '../lib/haptics'

/**
 * Qur'an recitation, one ayah at a time. Nothing is downloaded up front: each ayah streams when
 * it is played (a few tens of KB). A surah can be saved for offline listening on request, with a
 * progress bar; saved files live in the browser's Cache Storage and are used first.
 * Audio: everyayah.com (the same per-ayah files quran.com uses).
 */

export const RECITERS = [
  { id: 'Alafasy_128kbps', name: 'Mishary Alafasy' },
  { id: 'Abdul_Basit_Murattal_192kbps', name: 'Abdul Basit (Murattal)' },
  { id: 'Husary_128kbps', name: 'Mahmoud Al-Husary' },
  { id: 'Abdurrahmaan_As-Sudais_192kbps', name: 'Abdur-Rahman As-Sudais' },
  { id: 'Minshawy_Murattal_128kbps', name: 'Al-Minshawi (Murattal)' },
] as const
export type ReciterId = (typeof RECITERS)[number]['id']

const BASE = 'https://everyayah.com/data'
const CACHE = 'nk-quran-audio-v1'
const RECITER_KEY = 'nk.quran.reciter'
const SAVED_KEY = 'nk.quran.saved'

const pad = (n: number) => String(n).padStart(3, '0')
export const ayahUrl = (r: string, s: number, a: number) => `${BASE}/${r}/${pad(s)}${pad(a)}.mp3`
const canSave = () => typeof caches !== 'undefined'

async function srcFor(url: string): Promise<string> {
  if (!canSave()) return url
  try {
    const hit = await (await caches.open(CACHE)).match(url)
    if (hit) return URL.createObjectURL(await hit.blob())
  } catch { /* stream it */ }
  return url
}

function savedList(): string[] { try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]') } catch { return [] } }

export type Recitation = ReturnType<typeof useRecitation>

/**
 * counts[s] = number of ayahs in surah s (1-based). `current` is "s:a" while playing.
 */
export function useRecitation(counts: number[]) {
  const [reciter, setReciterState] = useState<string>(() => localStorage.getItem(RECITER_KEY) || RECITERS[0].id)
  const [current, setCurrent] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState<string[]>(savedList)
  const [saving, setSaving] = useState<{ surah: number; done: number; total: number } | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const blob = useRef<string | null>(null)
  const cancelSave = useRef(false)
  const state = useRef({ current: null as string | null, reciter })
  state.current.reciter = reciter

  const nextOf = useCallback((key: string): string | null => {
    const [s, a] = key.split(':').map(Number)
    if (a < (counts[s] || 0)) return `${s}:${a + 1}`
    return s < 114 ? `${s + 1}:1` : null
  }, [counts])

  const play = useCallback(async (key: string) => {
    const [s, a] = key.split(':').map(Number)
    if (!audio.current) {
      audio.current = new Audio()
      audio.current.preload = 'auto'
    }
    const el = audio.current
    state.current.current = key
    setCurrent(key); setLoading(true); setPlaying(true)
    const url = ayahUrl(state.current.reciter, s, a)
    // Only look in the offline cache for surahs the person saved; otherwise start streaming straight
    // away (keeps the tap's "user gesture", which mobile Safari needs to allow sound).
    const src = savedList().includes(`${state.current.reciter}/${s}`) ? await srcFor(url) : url
    if (state.current.current !== key) return // tapped another ayah meanwhile
    if (blob.current) { URL.revokeObjectURL(blob.current); blob.current = null }
    if (src.startsWith('blob:')) blob.current = src
    el.src = src
    el.onplaying = () => setLoading(false)
    el.onwaiting = () => setLoading(true)
    el.onended = () => {
      const n = nextOf(key)
      if (n && state.current.current === key) play(n)
      else { setPlaying(false); setCurrent(null); state.current.current = null }
    }
    el.onerror = () => { setLoading(false); setPlaying(false) }
    try { await el.play() } catch { setPlaying(false); setLoading(false) }
    // warm up the next ayah so there is no gap
    const n = nextOf(key)
    if (n) { const [ns, na] = n.split(':').map(Number); const pre = new Audio(); pre.preload = 'auto'; pre.src = ayahUrl(state.current.reciter, ns, na) }
  }, [nextOf])

  const pause = useCallback(() => { audio.current?.pause(); setPlaying(false) }, [])
  const resume = useCallback(() => {
    if (audio.current && state.current.current) { audio.current.play().then(() => setPlaying(true), () => {}) }
  }, [])
  const stop = useCallback(() => {
    audio.current?.pause()
    state.current.current = null
    setCurrent(null); setPlaying(false); setLoading(false)
  }, [])

  const setReciter = (id: string) => {
    localStorage.setItem(RECITER_KEY, id)
    setReciterState(id)
    state.current.reciter = id
    const k = state.current.current
    if (k && playing) setTimeout(() => play(k), 0)
  }

  /** Save one surah for offline listening, with progress. Uses the person's data only when they ask. */
  const saveSurah = async (surah: number) => {
    if (!canSave() || saving) return
    const total = counts[surah] || 0
    const r = state.current.reciter
    cancelSave.current = false
    setSaving({ surah, done: 0, total })
    const cache = await caches.open(CACHE)
    let done = 0
    let failed = false
    const queue = Array.from({ length: total }, (_, i) => i + 1)
    const worker = async () => {
      while (queue.length && !cancelSave.current) {
        const a = queue.shift()!
        const url = ayahUrl(r, surah, a)
        try {
          if (!(await cache.match(url))) {
            const res = await fetch(url)
            if (!res.ok) throw new Error(String(res.status))
            await cache.put(url, res)
          }
        } catch { failed = true }
        done++
        setSaving({ surah, done, total })
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()])
    setSaving(null)
    if (cancelSave.current) return
    if (failed) { haptic.soft(); return }
    haptic.success()
    const list = [...new Set([...savedList(), `${r}/${surah}`])]
    localStorage.setItem(SAVED_KEY, JSON.stringify(list)); setSaved(list)
  }
  const cancelSaving = () => { cancelSave.current = true }

  const removeSurah = async (surah: number) => {
    const r = state.current.reciter
    if (canSave()) {
      const cache = await caches.open(CACHE)
      await Promise.all(Array.from({ length: counts[surah] || 0 }, (_, i) => cache.delete(ayahUrl(r, surah, i + 1))))
    }
    const list = savedList().filter((x) => x !== `${r}/${surah}`)
    localStorage.setItem(SAVED_KEY, JSON.stringify(list)); setSaved(list)
  }

  useEffect(() => () => { audio.current?.pause(); if (blob.current) URL.revokeObjectURL(blob.current) }, [])

  return {
    reciter, setReciter, current, playing, loading, play, pause, resume, stop,
    canSave: canSave(), isSaved: (surah: number) => saved.includes(`${reciter}/${surah}`), saving, saveSurah, cancelSaving, removeSurah,
  }
}
