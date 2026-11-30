import { useEffect, useState } from 'react'
import { QUALITY_FULL_LABEL } from '../config'
import { perf, PerfStats } from '../lib/perf'
import { useUI } from '../store'

export function Stats() {
  const show = useUI((s) => s.showStats)
  const toggle = useUI((s) => s.toggleStats)
  const quality = useUI((s) => s.quality)
  const [snap, setSnap] = useState<PerfStats>({ ...perf })

  useEffect(() => {
    const id = window.setInterval(() => {
      setSnap({ ...perf })
    }, 500)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className={`stats ${show ? 'open' : 'closed'}`}>
      <button type="button" className="stats-head" onClick={toggle} aria-expanded={show} title="FPS / 绘制调用 / 三角形数">
        <span>性能</span>
        <span className="chev">{show ? '−' : '+'}</span>
      </button>
      {show && (
        <div className="stats-body">
          <div className="stat">
            <span className="stat-num fps">{snap.fps || '—'}</span>
            <span className="stat-label">帧率 FPS</span>
          </div>
          <div className="stat">
            <span className="stat-num">{snap.calls || '—'}</span>
            <span className="stat-label">绘制调用</span>
          </div>
          <div className="stat">
            <span className="stat-num">{snap.triangles ? `${Math.round(snap.triangles / 1000)}k` : '—'}</span>
            <span className="stat-label">三角形</span>
          </div>
          <div className="stat">
            <span className="stat-num">{QUALITY_FULL_LABEL[quality]}</span>
            <span className="stat-label">画质档位</span>
          </div>
        </div>
      )}
    </div>
  )
}
