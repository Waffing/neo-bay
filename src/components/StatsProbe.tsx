import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { perf } from '../lib/perf'
import { useUI } from '../store'

/**
 * Reads renderer.info once per frame (autoReset disabled so all passes count),
 * aggregates FPS over 0.5 s and publishes the numbers to the HUD.
 */
export function StatsProbe() {
  const gl = useThree((s) => s.gl)
  const quality = useUI((s) => s.quality)
  const frames = useRef(0)
  const acc = useRef(0)
  const started = useRef(false)

  useEffect(() => {
    gl.info.autoReset = false
    return () => {
      gl.info.autoReset = true
    }
  }, [gl])

  useEffect(() => {
    perf.quality = quality
  }, [quality])

  useFrame((_, delta) => {
    if (!started.current) {
      started.current = true
      gl.info.reset()
      return
    }
    perf.calls = gl.info.render.calls
    perf.triangles = gl.info.render.triangles
    gl.info.reset()

    frames.current += 1
    acc.current += delta
    if (acc.current >= 0.5) {
      perf.fps = Math.round(frames.current / acc.current)
      frames.current = 0
      acc.current = 0
      window.__NEO_BAY_STATS__ = { ...perf }
    }
  })

  return null
}
