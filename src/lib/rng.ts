// ============================================================================
// Deterministic RNG (mulberry32) + value-noise / fbm helpers.
// City layout MUST use mulberry32 seeded with CITY_SEED — never Math.random.
// ============================================================================

export type RNG = () => number

/** Mulberry32 — fast, deterministic 32-bit PRNG. */
export function mulberry32(seed: number): RNG {
  let a = seed >>> 0
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Hash-based 2D value in [0,1) — stable across calls, used by textures. */
export function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t)
}

/** 2D value noise in [0,1]. */
export function valueNoise2D(x: number, y: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const v00 = hash2(xi, yi)
  const v10 = hash2(xi + 1, yi)
  const v01 = hash2(xi, yi + 1)
  const v11 = hash2(xi + 1, yi + 1)
  const u = smooth(xf)
  const v = smooth(yf)
  const a = v00 + (v10 - v00) * u
  const b = v01 + (v11 - v01) * u
  return a + (b - a) * v
}

/** Fractal Brownian motion built from value noise. */
export function fbm2D(x: number, y: number, octaves = 4, lacunarity = 2.05, gain = 0.5): number {
  let amp = 0.5
  let freq = 1
  let sum = 0
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq)
    norm += amp
    amp *= gain
    freq *= lacunarity
  }
  return sum / norm
}

/** Convenience: pick a random element from a list. */
export function pick<T>(rng: RNG, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length) % list.length]
}

/** Random range. */
export function range(rng: RNG, min: number, max: number): number {
  return min + (max - min) * rng()
}

/** Gaussian-ish distribution in [-1,1] via averaging. */
export function gauss(rng: RNG): number {
  return (rng() + rng() + rng() - 1.5) / 1.5
}

/** Clamp. */
export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

/** Smoothstep. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Linear interpolation. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}
