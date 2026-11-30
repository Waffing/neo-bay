import { useUI } from '../store'

interface Phase {
  name: string
  en: string
}

function phaseOf(t: number): Phase {
  if (t < 0.26) return { name: '夜色', en: 'NIGHT' }
  if (t < 0.31) return { name: '黎明', en: 'DAWN' }
  if (t < 0.4) return { name: '清晨', en: 'MORNING' }
  if (t < 0.58) return { name: '正午', en: 'NOON' }
  if (t < 0.72) return { name: '午后', en: 'AFTERNOON' }
  if (t < 0.83) return { name: '黄金黄昏', en: 'GOLDEN DUSK' }
  if (t < 0.9) return { name: '入夜', en: 'BLUE HOUR' }
  return { name: '夜晚', en: 'NIGHT' }
}

export function Brand() {
  const timeOfDay = useUI((s) => s.timeOfDay)
  const phase = phaseOf(timeOfDay)
  return (
    <header className="brand">
      <div className="brand-title">
        <span className="brand-en">NEO BAY</span>
        <span className="brand-cn">暮光新湾</span>
      </div>
      <div className="brand-sub">
        <span className="brand-phase">{phase.name}</span>
        <span className="brand-sep">·</span>
        <span className="brand-en-sub">{phase.en}</span>
        <span className="brand-sep">·</span>
        <span className="brand-en-sub">程序化生成城市</span>
      </div>
      <div className="brand-line" />
    </header>
  )
}
