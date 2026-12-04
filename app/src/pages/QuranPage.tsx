import { lazy, Suspense } from 'react'
const QuranReader = lazy(() => import('../components/QuranReader').then((m) => ({ default: m.QuranReader })))

/** The Qur'an tab: all 114 surahs with tajweed colours. */
export function QuranPage() {
  return (
    <div className="page stack">
      <div className="page-head"><h1>The Holy Qur’an</h1></div>
      <Suspense fallback={<div className="card soft faint">Opening the Qur’an…</div>}><QuranReader /></Suspense>
    </div>
  )
}
