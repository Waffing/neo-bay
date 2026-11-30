import { QUALITY, QUALITY_LABEL, QualityTier } from '../config'
import { CameraMode, TIME_PRESETS, useUI } from '../store'

const MODES: Array<{ id: CameraMode; label: string; title: string }> = [
  { id: 'orbit', label: '漫游', title: '自由环绕，拖拽旋转 / 滚轮缩放 / 右键平移' },
  { id: 'tour', label: '巡游', title: '五个机位自动环线，每站停留后平滑转场' },
  { id: 'river', label: '滨水', title: '贴河面低空前进，掠过斜拉桥' },
]

function formatTime(t: number): string {
  const hours = t * 24
  const h = Math.floor(hours) % 24
  const m = Math.floor((hours - Math.floor(hours)) * 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function ControlPanel() {
  const timeOfDay = useUI((s) => s.timeOfDay)
  const quality = useUI((s) => s.quality)
  const qualityAuto = useUI((s) => s.qualityAuto)
  const mode = useUI((s) => s.cameraMode)
  const paused = useUI((s) => s.trafficPaused)
  const setTime = useUI((s) => s.setTime)
  const setQuality = useUI((s) => s.setQuality)
  const setCameraMode = useUI((s) => s.setCameraMode)
  const toggleTraffic = useUI((s) => s.toggleTraffic)
  const replayIntro = useUI((s) => s.replayIntro)
  const lens = useUI((s) => s.lens)
  const setLens = useUI((s) => s.setLens)

  const activePreset = TIME_PRESETS.find((p) => Math.abs(p.t - timeOfDay) < 0.012)?.label

  return (
    <section className="panel control-panel" aria-label="场景控制">
      <div className="panel-head">
        <span className="panel-title">时刻</span>
        <span className="time-readout">{formatTime(timeOfDay)}</span>
      </div>

      <input
        className="time-slider"
        type="range"
        min={0}
        max={24}
        step={0.05}
        value={timeOfDay * 24}
        onChange={(e) => setTime(Number(e.target.value) / 24)}
        onInput={(e) => setTime(Number((e.target as HTMLInputElement).value) / 24)}
        aria-label="时刻滑杆，0–24 时"
      />

      <div className="preset-row">
        {TIME_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className={`preset ${activePreset === p.label ? 'active' : ''}`}
            onClick={() => setTime(p.t)}
            title={`${p.label} ${formatTime(p.t)}`}
          >
            <span className={`preset-dot dot-${p.label}`} />
            {p.label}
          </button>
        ))}
      </div>

      <div className="divider" />

      <div className="seg-row">
        <span className="seg-label">
          画质
          {qualityAuto && <em className="auto-tag">自动</em>}
        </span>
        <div className="seg" role="group" aria-label="画质">
          {(Object.keys(QUALITY) as QualityTier[]).map((q) => (
            <button
              key={q}
              type="button"
              className={quality === q ? 'on' : ''}
              onClick={() => setQuality(q)}
              aria-pressed={quality === q}
              title={`${q === 'high' ? '高' : q === 'medium' ? '中' : '低'}画质 · 切换不刷新、不重建城市`}
            >
              {QUALITY_LABEL[q]}
            </button>
          ))}
        </div>
      </div>

      <div className="seg-row">
        <span className="seg-label">镜头</span>
        <div className="seg" role="group" aria-label="镜头模式">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={mode === m.id ? 'on' : ''}
              onClick={() => setCameraMode(m.id)}
              aria-pressed={mode === m.id}
              title={m.title}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="seg-row">
        <span className="seg-label">视角</span>
        <div className="seg" role="group" aria-label="取景">
          <button
            type="button"
            className={lens === 'wide' ? 'on' : ''}
            onClick={() => setLens('wide')}
            aria-pressed={lens === 'wide'}
            title="全景：前景河面 / 中景斜拉桥 / 远景塔群"
          >
            全景
          </button>
          <button
            type="button"
            className={lens === 'cinema' ? 'on' : ''}
            onClick={() => setLens('cinema')}
            aria-pressed={lens === 'cinema'}
            title="影棚：更近的电影式三分之四机位"
          >
            影棚
          </button>
        </div>
      </div>

      <div className="toggle-row">
        <button
          type="button"
          className={`toggle ${!paused ? 'on' : ''}`}
          onClick={toggleTraffic}
          aria-pressed={!paused}
          title="暂停 / 继续全城车流"
        >
          <span className="dot" />
          {paused ? '车流已暂停' : '车流运行中'}
        </button>
        <button type="button" className="ghost" onClick={replayIntro} title="重新播放 9.5 秒开场运镜">
          重播运镜
        </button>
      </div>
    </section>
  )
}
