import type { Place } from './prayer'

export interface Weather { temp: number; code: number; icon: string; label: string; at: number }

const CODES: [number[], string, string][] = [
  [[0], '☀️', 'Clear'], [[1], '🌤️', 'Mostly clear'], [[2], '⛅', 'Partly cloudy'], [[3], '☁️', 'Cloudy'],
  [[45, 48], '🌫️', 'Fog'], [[51, 53, 55, 56, 57], '🌦️', 'Drizzle'], [[61, 63, 65, 66, 67, 80, 81, 82], '🌧️', 'Rain'],
  [[71, 73, 75, 77, 85, 86], '❄️', 'Snow'], [[95, 96, 99], '⛈️', 'Thunderstorm'],
]

export function describe(code: number) {
  const hit = CODES.find(([c]) => c.includes(code))
  return { icon: hit?.[1] || '🌡️', label: hit?.[2] || 'Weather' }
}

/** Free, key-less weather from Open-Meteo. Cached for 30 minutes. */
export async function getWeather(place: Place): Promise<Weather | null> {
  const key = `nk.weather.${place.lat.toFixed(2)},${place.lng.toFixed(2)}`
  try {
    const cached = JSON.parse(localStorage.getItem(key) || 'null') as Weather | null
    if (cached && Date.now() - cached.at < 30 * 60000) return cached
  } catch { /* ignore */ }
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lng}&current=temperature_2m,weather_code`)
    const j = await r.json()
    const w: Weather = { temp: Math.round(j.current.temperature_2m), code: j.current.weather_code, ...describe(j.current.weather_code), at: Date.now() }
    try { localStorage.setItem(key, JSON.stringify(w)) } catch { /* ignore */ }
    return w
  } catch {
    return null
  }
}
