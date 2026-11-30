import { useUI } from '../store'

function phaseName(t: number): string {
  if (t < 0.28) return 'DAWN'
  if (t < 0.42) return 'MORNING'
  if (t < 0.62) return 'NOON'
  if (t < 0.84) return 'GOLDEN DUSK'
  return 'NIGHT'
}

export function Brand() {
  const timeOfDay = useUI((s) => s.timeOfDay)
  return (
    <header className="brand">
      <div className="brand-title">NEO BAY</div>
      <div className="brand-sub">
        <span className="brand-cn">暮光新湾</span>
        <span className="brand-sep">/</span>
        <span className="brand-en">{phaseName(timeOfDay)}</span>
      </div>
      <div className="brand-line" />
    </header>
  )
}
