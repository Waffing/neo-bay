import { useEffect, useState } from 'react'

export function Loading({ loaded }: { loaded: boolean }) {
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (!loaded) return
    const id = window.setTimeout(() => setGone(true), 1100)
    return () => window.clearTimeout(id)
  }, [loaded])

  if (gone) return null

  return (
    <div className={`loading ${loaded ? 'is-done' : ''}`} aria-hidden={loaded}>
      <div className="loading-inner">
        <div className="loading-kicker">PROCEDURAL CITY · 2026</div>
        <h1 className="loading-title">NEO BAY</h1>
        <div className="loading-sub">暮光新湾</div>
        <div className="loading-bar">
          <span />
        </div>
        <div className="loading-meta">SKYLINE · RIVER · LIGHT</div>
      </div>
    </div>
  )
}
