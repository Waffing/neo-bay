import { useEffect, useState } from 'react'
import { perf, PerfStats } from '../lib/perf'
import { useUI } from '../store'

export function Stats() {
  const show = useUI((s) => s.showStats)
  const toggle = useUI((s) => s.toggleStats)
  const [snap, setSnap] = useState<PerfStats>({ ...perf })

  useEffect(() => {
    const id = window.setInterval(() => {
      setSnap({ ...perf })
    }, 500)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className={`stats ${show ? 'open' : 'closed'}`}>
      <button type="button" className="stats-head" onClick={toggle} aria-expanded={show}>
        <span>PERFORMANCE</span>
        <span className="chev">{show ? '−' : '+'}</span>
      </button>
      {show && (
        <div className="stats-body">
          <div className="stat">
            <span className="stat-num fps">{snap.fps || '—'}</span>
            <span className="stat-label">FPS</span>
          </div>
          <div className="stat">
            <span className="stat-num">{snap.calls || '—'}</span>
            <span className="stat-label">DRAW CALLS</span>
          </div>
          <div className="stat">
            <span className="stat-num">{snap.triangles ? `${Math.round(snap.triangles / 1000)}k` : '—'}</span>
            <span className="stat-label">TRIANGLES</span>
          </div>
          <div className="stat">
            <span className="stat-num">{snap.quality.toUpperCase()}</span>
            <span className="stat-label">QUALITY</span>
          </div>
        </div>
      )}
    </div>
  )
}
