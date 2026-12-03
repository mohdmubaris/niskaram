import { Geolocation } from '@capacitor/geolocation'
import type { Place } from './prayer'

const KEY = 'nk.place'

export function cachedPlace(): Place | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Place) : null
  } catch {
    return null
  }
}

export function savePlace(p: Place) {
  try { localStorage.setItem(KEY, JSON.stringify(p)) } catch { /* ignore */ }
}

/** Free, key-less reverse geocoding (city + country) so we can pick the right calculation method. */
async function reverse(lat: number, lng: number): Promise<Partial<Place>> {
  try {
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`)
    const j = await r.json()
    return { city: j.city || j.locality || undefined, country: j.countryName, countryCode: j.countryCode, region: j.principalSubdivision }
  } catch {
    return {}
  }
}

export async function locationPermission(): Promise<'granted' | 'denied' | 'prompt'> {
  try {
    const s = await Geolocation.checkPermissions()
    return s.location === 'granted' ? 'granted' : s.location === 'denied' ? 'denied' : 'prompt'
  } catch {
    return 'prompt'
  }
}

export async function detectPlace(): Promise<Place> {
  try { await Geolocation.requestPermissions() } catch { /* web: the browser prompts on getCurrentPosition */ }
  const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 15000 })
  const base = { lat: pos.coords.latitude, lng: pos.coords.longitude }
  const place = { ...base, ...(await reverse(base.lat, base.lng)) }
  savePlace(place)
  return place
}

export interface CityResult extends Place { label: string }

/** City search for people who don't want to share GPS. */
export async function searchCity(q: string): Promise<CityResult[]> {
  if (q.trim().length < 2) return []
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=en&format=json`)
  const j = await r.json()
  return (j.results || []).map((c: { latitude: number; longitude: number; name: string; country: string; country_code: string; admin1?: string }) => ({
    lat: c.latitude, lng: c.longitude, city: c.name, country: c.country, countryCode: c.country_code, region: c.admin1,
    label: [c.name, c.admin1, c.country].filter(Boolean).join(', '),
  }))
}
