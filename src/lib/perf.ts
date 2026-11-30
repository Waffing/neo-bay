// Lightweight cross-boundary performance record. Written by StatsProbe inside
// the Canvas, read by the HUD outside it — no React re-renders in the loop.
export interface PerfStats {
  fps: number
  calls: number
  triangles: number
  quality: string
}

export const perf: PerfStats = {
  fps: 0,
  calls: 0,
  triangles: 0,
  quality: 'high',
}

declare global {
  interface Window {
    __NEO_BAY_STATS__?: PerfStats
  }
}
