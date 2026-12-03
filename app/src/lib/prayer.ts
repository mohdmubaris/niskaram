import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes, Qibla, type CalculationParameters } from 'adhan'

export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const
export type Prayer = (typeof PRAYERS)[number]

export type MethodKey =
  | 'auto' | 'MuslimWorldLeague' | 'Egyptian' | 'Karachi' | 'UmmAlQura' | 'Dubai' | 'Qatar' | 'Kuwait'
  | 'MoonsightingCommittee' | 'NorthAmerica' | 'Singapore' | 'Turkey' | 'Tehran'

export const METHOD_LABELS: Record<MethodKey, string> = {
  auto: 'Automatic (by location)',
  MuslimWorldLeague: 'Muslim World League',
  Egyptian: 'Egyptian General Authority',
  Karachi: 'University of Islamic Sciences, Karachi',
  UmmAlQura: 'Umm al-Qura, Makkah',
  Dubai: 'UAE (Dubai)',
  Qatar: 'Qatar',
  Kuwait: 'Kuwait',
  MoonsightingCommittee: 'Moonsighting Committee',
  NorthAmerica: 'ISNA (North America)',
  Singapore: 'Singapore / Malaysia / Indonesia',
  Turkey: 'Diyanet (Türkiye)',
  Tehran: 'Tehran',
}

export interface Place {
  lat: number
  lng: number
  city?: string
  country?: string
  countryCode?: string
  region?: string
}

const COUNTRY_METHOD: Record<string, Exclude<MethodKey, 'auto'>> = {
  AE: 'Dubai', SA: 'UmmAlQura', BH: 'UmmAlQura', YE: 'UmmAlQura', KW: 'Kuwait', QA: 'Qatar', OM: 'MuslimWorldLeague',
  PK: 'Karachi', IN: 'Karachi', BD: 'Karachi', AF: 'Karachi', LK: 'Karachi', NP: 'Karachi',
  EG: 'Egyptian', SD: 'Egyptian', LY: 'Egyptian', SY: 'Egyptian', IQ: 'Egyptian', LB: 'Egyptian', JO: 'Egyptian', PS: 'Egyptian',
  US: 'NorthAmerica', CA: 'NorthAmerica', GB: 'MoonsightingCommittee', IE: 'MoonsightingCommittee',
  SG: 'Singapore', MY: 'Singapore', ID: 'Singapore', BN: 'Singapore', TR: 'Turkey', IR: 'Tehran',
}
const HANAFI_COUNTRIES = new Set(['PK', 'AF', 'BD', 'TR', 'UZ', 'TJ', 'KZ', 'KG', 'TM', 'AZ'])
const SHAFI_REGIONS_IN = new Set(['Kerala', 'Karnataka', 'Tamil Nadu', 'Lakshadweep'])

export function autoMethod(place: Place): Exclude<MethodKey, 'auto'> {
  return (place.countryCode && COUNTRY_METHOD[place.countryCode]) || 'MuslimWorldLeague'
}

export function autoMadhab(place: Place): 'shafi' | 'hanafi' {
  if (!place.countryCode) return 'shafi'
  if (place.countryCode === 'IN') return place.region && SHAFI_REGIONS_IN.has(place.region) ? 'shafi' : 'hanafi'
  return HANAFI_COUNTRIES.has(place.countryCode) ? 'hanafi' : 'shafi'
}

export interface PrayerSettings {
  method: MethodKey
  madhab: 'auto' | 'shafi' | 'hanafi'
}

function params(place: Place, s: PrayerSettings): CalculationParameters {
  const key = s.method === 'auto' ? autoMethod(place) : s.method
  const p = (CalculationMethod as unknown as Record<string, () => CalculationParameters>)[key]()
  const mz = s.madhab === 'auto' ? autoMadhab(place) : s.madhab
  p.madhab = mz === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi
  p.highLatitudeRule = HighLatitudeRule.recommended(new Coordinates(place.lat, place.lng))
  return p
}

export interface DayTimes {
  date: Date
  sunrise: Date
  times: Record<Prayer, Date>
}

export function getTimes(place: Place, s: PrayerSettings, date = new Date()): DayTimes {
  const pt = new PrayerTimes(new Coordinates(place.lat, place.lng), date, params(place, s))
  return {
    date,
    sunrise: pt.sunrise,
    times: { fajr: pt.fajr, dhuhr: pt.dhuhr, asr: pt.asr, maghrib: pt.maghrib, isha: pt.isha },
  }
}

/** The next upcoming prayer (rolls to tomorrow's Fajr after Isha) and the current one. */
export function nextPrayer(place: Place, s: PrayerSettings, now = new Date()) {
  const today = getTimes(place, s, now)
  for (const p of PRAYERS) {
    if (today.times[p] > now) {
      const idx = PRAYERS.indexOf(p)
      return { next: p, at: today.times[p], current: idx > 0 ? PRAYERS[idx - 1] : ('isha' as Prayer) }
    }
  }
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  return { next: 'fajr' as Prayer, at: getTimes(place, s, tomorrow).times.fajr, current: 'isha' as Prayer }
}

export function qiblaDirection(place: Place): number {
  return Qibla(new Coordinates(place.lat, place.lng))
}

/** Great-circle distance to the Kaaba in km. */
export function distanceToKaaba(place: Place): number {
  const R = 6371, toR = Math.PI / 180
  const [lat1, lon1, lat2, lon2] = [place.lat * toR, place.lng * toR, 21.4225 * toR, 39.8262 * toR]
  const a = Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

export function fmtTime(d: Date, locale = 'en') {
  return d.toLocaleTimeString(locale === 'ar' ? 'ar' : locale === 'ml' ? 'ml-IN' : 'en', { hour: 'numeric', minute: '2-digit' })
}

export function fmtCountdown(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(sec).padStart(2, '0')}s`
}

/** 01:12:05 style clock for the big countdown. */
export function fmtClock(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':')
}

export function hijriDate(d = new Date(), locale = 'en') {
  try {
    return new Intl.DateTimeFormat(`${locale === 'ar' ? 'ar' : locale === 'ml' ? 'ml-IN' : 'en'}-u-ca-islamic-umalqura`, {
      day: 'numeric', month: 'long', year: 'numeric',
    }).format(d)
  } catch {
    return ''
  }
}

export function dayKey(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
