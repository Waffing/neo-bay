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
        <div className="loading-kicker">程序化城市 · 种子 20261129</div>
        <h1 className="loading-title">NEO BAY</h1>
        <div className="loading-sub">暮 光 新 湾</div>
        <div className="loading-bar">
          <span />
        </div>
        <div className="loading-meta">正在生成河流 · 路网 · 天际线 · 灯光</div>
      </div>
    </div>
  )
}
