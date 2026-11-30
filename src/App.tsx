import { Component, ReactNode, useEffect, useState } from 'react'
import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { HERO_CAMERA } from './config'
import { Scene } from './components/Scene'
import { useUI } from './store'
import { Brand } from './ui/Brand'
import { ControlPanel } from './ui/ControlPanel'
import { Stats } from './ui/Stats'
import { Loading } from './ui/Loading'

function createRenderer(canvas: HTMLCanvasElement | OffscreenCanvas): THREE.WebGLRenderer {
  const el = canvas as HTMLCanvasElement
  const context = el.getContext('webgl2', {
    alpha: false,
    antialias: true,
    depth: true,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  })
  if (!context) throw new Error('NEO BAY 需要 WebGL2 支持：当前浏览器或显卡未提供 WebGL2 上下文。')

  const renderer = new THREE.WebGLRenderer({
    canvas: el,
    context,
    antialias: true,
    alpha: false,
    stencil: false,
    powerPreference: 'high-performance',
  })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.setClearColor(0x070a10, 1)
  renderer.info.autoReset = false
  return renderer
}

class SceneBoundary extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null }

  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : String(error) }
  }

  render() {
    if (this.state.message) {
      return (
        <div className="fatal">
          <div className="fatal-card">
            <div className="fatal-kicker">渲染器未能启动</div>
            <h2>无法加载 3D 场景</h2>
            <p>{this.state.message}</p>
            <p className="fatal-hint">
              请使用支持 WebGL2 的 Chrome / Edge / Firefox，并确认浏览器已开启硬件加速；刷新页面可重试。
            </p>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  const loaded = useUI((s) => s.loaded)
  const qualitySettings = useUI((s) => s.qualitySettings)
  const [mounted, setMounted] = useState(false)
  const baseDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  const dpr = Math.min(baseDpr, qualitySettings.dpr)

  useEffect(() => {
    const id = window.setTimeout(() => setMounted(true), 40)
    return () => window.clearTimeout(id)
  }, [])

  return (
    <div className="app">
      {mounted && (
        <SceneBoundary>
          <Canvas
            gl={createRenderer}
            dpr={dpr}
            camera={{
              fov: HERO_CAMERA.fov,
              near: 1,
              far: 20000,
              position: HERO_CAMERA.position,
            }}
            shadows
            onCreated={({ gl }) => {
              gl.setClearColor(0x070a10, 1)
            }}
            style={{ position: 'absolute', inset: 0 }}
          >
            <Scene />
          </Canvas>
        </SceneBoundary>
      )}

      <div className="hud">
        <Brand />
        <ControlPanel />
        <Stats />
        <div className="hint">拖拽旋转 · 滚轮缩放 · 右键平移</div>
      </div>
      <Loading loaded={loaded} />
    </div>
  )
}
