// ============================================================================
// textures.ts — all art is generated procedurally on <canvas>.
// No external images, no network assets.
//   • 8 facade atlases: 1024 diffuse + 512 emissive + 256 roughness
//   • 2048 city ground map (asphalt / pads / parks / plaza / river bed)
//   • paving, roof, concrete, glow sprites
// ============================================================================
import * as THREE from 'three'
import { CITY_SEED, CITY_SIZE, HALF, PALETTE } from '../config'
import { FacadeKey, ROAD_LINES, RIVER_HALF, riverCenterX, zoneAt } from './cityLayout'
import { hash2, mulberry32, valueNoise2D } from './rng'

function makeCanvas(w: number, h = w): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  return { canvas, ctx }
}

function toTexture(canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas)
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.needsUpdate = true
  return t
}

function shade(hex: string, f: number): string {
  const c = new THREE.Color(hex)
  c.multiplyScalar(f)
  return `#${c.getHexString()}`
}

function rgba(hex: string, a: number): string {
  const c = new THREE.Color(hex)
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`
}

// ---------------------------------------------------------------------------
// Facade definitions
// ---------------------------------------------------------------------------
interface FacadeParam {
  base: string
  spandrel: string
  mullion: string
  glassTop: string
  glassBottom: string
  cols: number
  rows: number
  bay: number // metres per window bay
  floor: number // metres per floor
  warmRatio: number
  litRatio: number
  roughness: number
  metalness: number
  glassiness: number
  dirt: number
  balcony: boolean
  awning: boolean
}

const FACADE_PARAMS: Record<FacadeKey, FacadeParam> = {
  glassTower: {
    base: '#2a3744',
    spandrel: '#202a35',
    mullion: '#121a22',
    glassTop: '#4d6478',
    glassBottom: '#18232e',
    cols: 24,
    rows: 56,
    bay: 1.1,
    floor: 1.9,
    warmRatio: 0.58,
    litRatio: 0.44,
    roughness: 0.2,
    metalness: 0.55,
    glassiness: 0.95,
    dirt: 0.22,
    balcony: false,
    awning: false,
  },
  stoneOffice: {
    base: '#8b8377',
    spandrel: '#726b60',
    mullion: '#4f493f',
    glassTop: '#52616c',
    glassBottom: '#252d33',
    cols: 18,
    rows: 40,
    bay: 1.4,
    floor: 1.7,
    warmRatio: 0.72,
    litRatio: 0.43,
    roughness: 0.78,
    metalness: 0.06,
    glassiness: 0.55,
    dirt: 0.52,
    balcony: false,
    awning: false,
  },
  residential: {
    base: '#9a8974',
    spandrel: '#8b7a67',
    mullion: '#5c4f40',
    glassTop: '#5c6a70',
    glassBottom: '#2b3134',
    cols: 14,
    rows: 28,
    bay: 1.5,
    floor: 1.3,
    warmRatio: 0.9,
    litRatio: 0.46,
    roughness: 0.88,
    metalness: 0.02,
    glassiness: 0.34,
    dirt: 0.46,
    balcony: true,
    awning: false,
  },
  podium: {
    base: '#5a6168',
    spandrel: '#474e54',
    mullion: '#2c3237',
    glassTop: '#63717a',
    glassBottom: '#232c32',
    cols: 16,
    rows: 12,
    bay: 1.6,
    floor: 1.6,
    warmRatio: 0.76,
    litRatio: 0.5,
    roughness: 0.42,
    metalness: 0.34,
    glassiness: 0.66,
    dirt: 0.28,
    balcony: false,
    awning: true,
  },
  shop: {
    base: '#7c5844',
    spandrel: '#634333',
    mullion: '#3f2b21',
    glassTop: '#77665a',
    glassBottom: '#2f2a26',
    cols: 10,
    rows: 8,
    bay: 2,
    floor: 1.9,
    warmRatio: 0.94,
    litRatio: 0.56,
    roughness: 0.72,
    metalness: 0.05,
    glassiness: 0.42,
    dirt: 0.55,
    balcony: false,
    awning: true,
  },
  twist: {
    base: '#22343e',
    spandrel: '#1a282f',
    mullion: '#0e171c',
    glassTop: '#4a6a78',
    glassBottom: '#15232a',
    cols: 28,
    rows: 64,
    bay: 0.9,
    floor: 2.8,
    warmRatio: 0.55,
    litRatio: 0.42,
    roughness: 0.14,
    metalness: 0.62,
    glassiness: 1,
    dirt: 0.12,
    balcony: false,
    awning: false,
  },
  stepped: {
    base: '#a69c8a',
    spandrel: '#8e8473',
    mullion: '#655c4e',
    glassTop: '#5f6c6d',
    glassBottom: '#2a3030',
    cols: 20,
    rows: 36,
    bay: 1.4,
    floor: 2.2,
    warmRatio: 0.74,
    litRatio: 0.44,
    roughness: 0.68,
    metalness: 0.1,
    glassiness: 0.58,
    dirt: 0.42,
    balcony: false,
    awning: false,
  },
  cylinder: {
    base: '#31444d',
    spandrel: '#26363d',
    mullion: '#152127',
    glassTop: '#4f6f79',
    glassBottom: '#192930',
    cols: 32,
    rows: 56,
    bay: 0.85,
    floor: 2.8,
    warmRatio: 0.62,
    litRatio: 0.44,
    roughness: 0.18,
    metalness: 0.58,
    glassiness: 0.92,
    dirt: 0.16,
    balcony: false,
    awning: false,
  },
}

export interface FacadeSet {
  map: THREE.CanvasTexture
  emissiveMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  metalness: number
  roughness: number
  tileW: number
  tileH: number
  envIntensity: number
}

function drawFacade(key: FacadeKey): FacadeSet {
  const p = FACADE_PARAMS[key]
  const S = 1024
  const { canvas, ctx } = makeCanvas(S)
  const { canvas: eCanvas, ctx: ectx } = makeCanvas(512)
  const { canvas: rCanvas, ctx: rctx } = makeCanvas(256)
  const rng = mulberry32(CITY_SEED ^ (key.length * 2654435761))

  const cw = S / p.cols
  const ch = S / p.rows
  const winW = cw * (p.glassiness > 0.7 ? 0.86 : 0.6)
  const winH = ch * (p.glassiness > 0.7 ? 0.82 : p.balcony ? 0.46 : 0.54)
  const offX = (cw - winW) / 2
  const offY = (ch - winH) / 2

  // --- diffuse base ---------------------------------------------------------
  ctx.fillStyle = p.base
  ctx.fillRect(0, 0, S, S)

  // coarse weathering: soft tonal blobs
  for (let i = 0; i < 90; i++) {
    const x = rng() * S
    const y = rng() * S
    const r = 40 + rng() * 220
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    const dark = rng() < 0.55
    g.addColorStop(0, dark ? 'rgba(18,16,14,0.05)' : 'rgba(255,245,225,0.035)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }

  // spandrel banding per floor
  ctx.fillStyle = p.spandrel
  for (let ry = 0; ry < p.rows; ry++) {
    ctx.fillRect(0, ry * ch, S, ch * 0.2)
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  for (let ry = 0; ry <= p.rows; ry++) {
    ctx.fillRect(0, ry * ch - 1, S, Math.max(1, S / p.rows / 14))
  }

  // --- windows --------------------------------------------------------------
  ectx.fillStyle = '#000000'
  ectx.fillRect(0, 0, 512, 512)
  const rVal = Math.round(p.roughness * 255)
  rctx.fillStyle = `rgb(${rVal},${rVal},${rVal})`
  rctx.fillRect(0, 0, 256, 256)

  const warm = new THREE.Color(PALETTE.windowWarm)
  const cool = new THREE.Color(PALETTE.windowCool)
  const ecw = 512 / p.cols
  const ech = 512 / p.rows
  const ew = ecw * (winW / cw)
  const eh = ech * (winH / ch)
  const eox = (ecw - ew) / 2
  const eoy = (ech - eh) / 2
  const rcw = 256 / p.cols
  const rch = 256 / p.rows
  const rw = rcw * (winW / cw)
  const rh = rch * (winH / ch)
  const rox = (rcw - rw) / 2
  const roy = (rch - rh) / 2

  for (let ry = 0; ry < p.rows; ry++) {
    for (let cx = 0; cx < p.cols; cx++) {
      const x = cx * cw + offX
      const y = ry * ch + offY
      const h1 = hash2(cx * 7 + 1, ry * 13 + 3)

      // glass: sky gradient + slight per-window tone
      const g = ctx.createLinearGradient(x, y, x, y + winH)
      const top = shade(p.glassTop, 0.82 + h1 * 0.34)
      const bottom = shade(p.glassBottom, 0.85 + h1 * 0.3)
      g.addColorStop(0, top)
      g.addColorStop(0.55, shade(p.glassTop, 0.42 + h1 * 0.12))
      g.addColorStop(1, bottom)
      ctx.fillStyle = g
      ctx.fillRect(x, y, winW, winH)

      // a diagonal reflection streak inside the glass
      if (p.glassiness > 0.5) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(x, y, winW, winH)
        ctx.clip()
        const rg = ctx.createLinearGradient(x, y + winH, x + winW, y)
        rg.addColorStop(0, 'rgba(255,255,255,0)')
        rg.addColorStop(0.48, `rgba(200,220,235,${0.03 + h1 * 0.06})`)
        rg.addColorStop(0.55, 'rgba(255,255,255,0)')
        ctx.fillStyle = rg
        ctx.fillRect(x, y, winW, winH)
        ctx.restore()
      }

      // interior blinds / curtains for a lived-in feel
      if (h1 > 0.72 && !p.glassiness) {
        ctx.fillStyle = `rgba(225,215,196,${0.05 + (h1 - 0.72) * 0.22})`
        ctx.fillRect(x + winW * 0.08, y + winH * 0.1, winW * 0.84, winH * 0.3)
      }

      // frame + depth (thin, so the grid stays crisp instead of blobby)
      ctx.strokeStyle = p.mullion
      ctx.lineWidth = Math.max(1, cw * 0.1)
      ctx.strokeRect(x, y, winW, winH)
      ctx.fillStyle = 'rgba(0,0,0,0.45)'
      ctx.fillRect(x, y, winW, Math.max(1, winH * 0.07))
      ctx.fillRect(x, y, Math.max(1, winW * 0.07), winH)
      ctx.fillStyle = 'rgba(255,255,255,0.07)'
      ctx.fillRect(x, y + winH - Math.max(1.2, winH * 0.06), winW, Math.max(1.2, winH * 0.06))

      // balcony slab (residential)
      if (p.balcony && ry % 2 === 0) {
        ctx.fillStyle = 'rgba(210,198,178,0.5)'
        ctx.fillRect(x - cw * 0.06, y + winH + ch * 0.02, winW + cw * 0.12, ch * 0.055)
        ctx.fillStyle = 'rgba(0,0,0,0.3)'
        ctx.fillRect(x - cw * 0.06, y + winH + ch * 0.075, winW + cw * 0.12, ch * 0.02)
        ctx.strokeStyle = 'rgba(40,38,34,0.45)'
        ctx.lineWidth = 1
        for (let b = 0; b < 5; b++) {
          const bx = x - cw * 0.04 + (b / 4) * (winW + cw * 0.08)
          ctx.beginPath()
          ctx.moveTo(bx, y + winH + ch * 0.02)
          ctx.lineTo(bx, y + winH + ch * 0.075)
          ctx.stroke()
        }
      }

      // shop awnings
      if (p.awning && h1 > 0.55) {
        const aw = winW * 1.02
        ctx.fillStyle = h1 > 0.8 ? '#8a4f3a' : '#3d5158'
        ctx.fillRect(x - 2, y - ch * 0.09, aw + 4, ch * 0.09)
        ctx.fillStyle = 'rgba(0,0,0,0.25)'
        ctx.fillRect(x - 2, y - ch * 0.02, aw + 4, ch * 0.02)
      }

      // roughness: window glass is smoother than the frame
      const rv = Math.round((p.glassiness > 0.6 ? 0.08 + h1 * 0.09 : 0.32 + h1 * 0.18) * 255)
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`
      rctx.fillRect(cx * rcw + rox, ry * rch + roy, rw, rh)

      // emissive: lit windows, warm/cool split by type. Per-floor occupancy
      // variation keeps the grid from reading as a uniform checkerboard.
      let rowFactor = 0.7 + hash2(7, ry * 5 + 3) * 0.5
      if (hash2(9, ry * 3 + 1) < 0.12) rowFactor *= 0.25
      const lit = hash2(cx * 3 + 11, ry * 5 + 7) < p.litRatio * rowFactor
      if (lit) {
        const isWarm = hash2(cx * 17 + 2, ry * 19 + 5) < p.warmRatio
        const col = isWarm ? warm : cool
        const inten = 0.55 + hash2(cx + ry * 3, ry * 2 + 1) * 0.45
        const r = Math.round(col.r * 255 * inten)
        const gg = Math.round(col.g * 255 * inten)
        const b = Math.round(col.b * 255 * inten)
        const ex = cx * ecw + eox
        const ey = ry * ech + eoy
        ectx.fillStyle = `rgba(${r},${gg},${b},0.16)`
        ectx.fillRect(ex - ew * 0.16, ey - eh * 0.16, ew * 1.32, eh * 1.32)
        ectx.fillStyle = `rgb(${r},${gg},${b})`
        ectx.fillRect(ex, ey, ew, eh)
        // window mullion shadow inside the lit pane
        ectx.fillStyle = 'rgba(0,0,0,0.35)'
        ectx.fillRect(ex + ew * 0.48, ey, Math.max(1, ew * 0.03), eh)
      }
    }
  }

  // --- vertical grime streaks ----------------------------------------------
  const streaks = Math.floor(46 * p.dirt) + 10
  for (let i = 0; i < streaks; i++) {
    const x = rng() * S
    const w = 3 + rng() * 22
    const grad = ctx.createLinearGradient(x, 0, x, S)
    grad.addColorStop(0, `rgba(16,14,12,${0.03 + rng() * 0.06 * p.dirt})`)
    grad.addColorStop(0.6, `rgba(16,14,12,${0.02 + rng() * 0.04 * p.dirt})`)
    grad.addColorStop(1, 'rgba(16,14,12,0)')
    ctx.fillStyle = grad
    ctx.fillRect(x, rng() * S * 0.2, w, S)
  }

  // bottom grime / street splash
  const bottom = ctx.createLinearGradient(0, S * 0.78, 0, S)
  bottom.addColorStop(0, 'rgba(0,0,0,0)')
  bottom.addColorStop(1, 'rgba(8,8,8,0.34)')
  ctx.fillStyle = bottom
  ctx.fillRect(0, S * 0.78, S, S * 0.22)

  const map = toTexture(canvas, true)
  const emissiveMap = toTexture(eCanvas, true)
  const roughnessMap = toTexture(rCanvas, false)

  return {
    map,
    emissiveMap,
    roughnessMap,
    metalness: p.metalness,
    roughness: 1,
    tileW: p.cols * p.bay,
    tileH: p.rows * p.floor,
    envIntensity: p.glassiness > 0.7 ? 1.15 : p.metalness > 0.3 ? 0.85 : 0.55,
  }
}

const facadeCache = new Map<FacadeKey, FacadeSet>()
export function getFacade(key: FacadeKey): FacadeSet {
  let s = facadeCache.get(key)
  if (!s) {
    s = drawFacade(key)
    facadeCache.set(key, s)
  }
  return s
}

// ---------------------------------------------------------------------------
// Ground map (2048²). World → canvas: X=(x+HALF)*scale, Z=(z+HALF)*scale.
// ---------------------------------------------------------------------------
export function getGroundTexture(): THREE.CanvasTexture {
  const S = 2048
  const { canvas, ctx } = makeCanvas(S)
  const scale = S / CITY_SIZE
  const X = (x: number) => (x + HALF) * scale
  const Z = (z: number) => (z + HALF) * scale
  const rng = mulberry32(CITY_SEED ^ 0x9e3779b9)

  ctx.fillStyle = '#16181c'
  ctx.fillRect(0, 0, S, S)

  // asphalt grain
  for (let i = 0; i < 26000; i++) {
    const v = 18 + Math.floor(rng() * 26)
    ctx.fillStyle = `rgba(${v},${v + 1},${v + 2},${0.1 + rng() * 0.2})`
    ctx.fillRect(rng() * S, rng() * S, 1 + rng() * 2, 1 + rng() * 2)
  }
  // broad tonal patches
  for (let i = 0; i < 90; i++) {
    const x = rng() * S
    const y = rng() * S
    const r = 30 + rng() * 170
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, rng() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(120,120,125,0.035)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }

  // block pads
  const pitch = CITY_SIZE / 18
  for (let i = 0; i < 18; i++) {
    for (let j = 0; j < 18; j++) {
      const bx = -HALF + i * pitch
      const bz = -HALF + j * pitch
      const cx = bx + pitch / 2
      const cz = bz + pitch / 2
      const zone = zoneAt(cx, cz)
      if (zone === 'water') continue

      const inset = 7.4
      const x0 = X(bx + inset)
      const y0 = Z(bz + inset)
      const w = (pitch - inset * 2) * scale
      const pad = zone === 'park' ? '#3e5339' : zone === 'promenade' ? '#485440' : zone === 'cbd' ? '#5c5e62' : zone === 'commercial' ? '#56585b' : '#4d4f53'
      ctx.fillStyle = pad
      ctx.fillRect(x0, y0, w, w)

      if (zone === 'park' || zone === 'promenade') {
        for (let k = 0; k < 90; k++) {
          const gx = x0 + rng() * w
          const gy = y0 + rng() * w
          const r = 3 + rng() * 18
          const c = 0.65 + rng() * 0.55
          ctx.fillStyle = `rgba(${Math.round(58 * c)},${Math.round(82 * c)},${Math.round(50 * c)},${0.25 + rng() * 0.25})`
          ctx.beginPath()
          ctx.arc(gx, gy, r, 0, Math.PI * 2)
          ctx.fill()
        }
        // a few dirt paths
        ctx.strokeStyle = 'rgba(120,105,82,0.18)'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(x0 + w * 0.15, y0 + w * 0.8)
        ctx.quadraticCurveTo(x0 + w * 0.55, y0 + w * 0.4, x0 + w * 0.9, y0 + w * 0.15)
        ctx.stroke()
      } else {
        // paving joints
        ctx.strokeStyle = 'rgba(18,18,20,0.22)'
        ctx.lineWidth = 1
        const step = 4 * scale
        for (let lx = x0; lx <= x0 + w; lx += step) {
          ctx.beginPath()
          ctx.moveTo(lx, y0)
          ctx.lineTo(lx, y0 + w)
          ctx.stroke()
        }
        for (let ly = y0; ly <= y0 + w; ly += step) {
          ctx.beginPath()
          ctx.moveTo(x0, ly)
          ctx.lineTo(x0 + w, ly)
          ctx.stroke()
        }
        // curb shadow around the pad
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'
        ctx.lineWidth = 2
        ctx.strokeRect(x0, y0, w, w)
      }
    }
  }

  // central plaza
  const pcx = X(96)
  const pcy = Z(-18)
  const pr = 40 * scale
  ctx.save()
  ctx.beginPath()
  ctx.arc(pcx, pcy, pr, 0, Math.PI * 2)
  ctx.fillStyle = '#6a6560'
  ctx.fill()
  ctx.strokeStyle = 'rgba(210,198,176,0.28)'
  ctx.lineWidth = 2
  for (let r = pr * 0.25; r < pr; r += pr * 0.15) {
    ctx.beginPath()
    ctx.arc(pcx, pcy, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
    ctx.beginPath()
    ctx.moveTo(pcx, pcy)
    ctx.lineTo(pcx + Math.cos(a) * pr, pcy + Math.sin(a) * pr)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(pcx, pcy, pr * 0.2, 0, Math.PI * 2)
  ctx.fillStyle = '#39434b'
  ctx.fill()
  ctx.restore()

  // river bed + stone banks
  const N = 240
  const left: Array<[number, number]> = []
  const right: Array<[number, number]> = []
  const bedL: Array<[number, number]> = []
  const bedR: Array<[number, number]> = []
  for (let i = 0; i <= N; i++) {
    const z = -HALF - 40 + (i / N) * (CITY_SIZE + 80)
    const c = riverCenterX(z)
    left.push([X(c - RIVER_HALF - 7), Z(z)])
    right.push([X(c + RIVER_HALF + 7), Z(z)])
    bedL.push([X(c - RIVER_HALF), Z(z)])
    bedR.push([X(c + RIVER_HALF), Z(z)])
  }
  const fillBand = (a: Array<[number, number]>, b: Array<[number, number]>, color: string) => {
    ctx.beginPath()
    ctx.moveTo(a[0][0], a[0][1])
    for (let i = 1; i < a.length; i++) ctx.lineTo(a[i][0], a[i][1])
    for (let i = b.length - 1; i >= 0; i--) ctx.lineTo(b[i][0], b[i][1])
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  fillBand(left, right, '#262c33')
  fillBand(bedL, bedR, '#0a141b')

  const tex = toTexture(canvas, true)
  tex.flipY = false
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  return tex
}

// ---------------------------------------------------------------------------
// Small tiling materials
// ---------------------------------------------------------------------------
export function getPavingTexture(): THREE.CanvasTexture {
  const S = 256
  const { canvas, ctx } = makeCanvas(S)
  const rng = mulberry32(CITY_SEED ^ 0x51ed270b)
  ctx.fillStyle = '#6c6c6b'
  ctx.fillRect(0, 0, S, S)
  for (let i = 0; i < 2600; i++) {
    const v = 78 + Math.floor(rng() * 48)
    ctx.fillStyle = `rgba(${v},${v},${v - 2},${0.12 + rng() * 0.2})`
    ctx.fillRect(rng() * S, rng() * S, 1 + rng() * 2, 1 + rng() * 2)
  }
  ctx.strokeStyle = 'rgba(22,22,24,0.4)'
  ctx.lineWidth = 1.4
  const step = 32
  for (let x = 0; x <= S; x += step) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, S)
    ctx.stroke()
  }
  for (let y = 0; y <= S; y += step) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(S, y)
    ctx.stroke()
  }
  return toTexture(canvas, true)
}

export function getRoofTexture(): THREE.CanvasTexture {
  const S = 256
  const { canvas, ctx } = makeCanvas(S)
  const rng = mulberry32(CITY_SEED ^ 0x2f8a3d11)
  ctx.fillStyle = '#4a4a49'
  ctx.fillRect(0, 0, S, S)
  for (let i = 0; i < 4200; i++) {
    const v = 46 + Math.floor(rng() * 44)
    ctx.fillStyle = `rgba(${v},${v},${v - 1},${0.15 + rng() * 0.3})`
    ctx.fillRect(rng() * S, rng() * S, 1 + rng() * 2.4, 1 + rng() * 2.4)
  }
  // membrane seams
  ctx.strokeStyle = 'rgba(20,20,20,0.32)'
  ctx.lineWidth = 1.2
  for (let x = 0; x <= S; x += 64) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, S)
    ctx.stroke()
  }
  for (let y = 0; y <= S; y += 64) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(S, y)
    ctx.stroke()
  }
  // stains
  for (let i = 0; i < 16; i++) {
    const x = rng() * S
    const y = rng() * S
    const r = 8 + rng() * 34
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, 'rgba(20,18,16,0.18)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  return toTexture(canvas, true)
}

export function getConcreteTexture(): THREE.CanvasTexture {
  const S = 256
  const { canvas, ctx } = makeCanvas(S)
  const rng = mulberry32(CITY_SEED ^ 0x6b4f2a13)
  ctx.fillStyle = '#7d7a73'
  ctx.fillRect(0, 0, S, S)
  for (let i = 0; i < 3400; i++) {
    const v = 80 + Math.floor(rng() * 52)
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 6},${0.1 + rng() * 0.22})`
    ctx.fillRect(rng() * S, rng() * S, 1 + rng() * 2, 1 + rng() * 2)
  }
  ctx.strokeStyle = 'rgba(28,26,24,0.3)'
  ctx.lineWidth = 1
  for (let x = 0; x <= S; x += 64) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, S)
    ctx.stroke()
  }
  return toTexture(canvas, true)
}

export function getGlowTexture(
  inner = 'rgba(255,238,206,1)',
  mid = 'rgba(255,196,120,0.5)',
  outer = 'rgba(255,160,90,0)',
): THREE.CanvasTexture {
  const S = 128
  const { canvas, ctx } = makeCanvas(S)
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  g.addColorStop(0, inner)
  g.addColorStop(0.22, mid)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

// ---------------------------------------------------------------------------
// Neon / advertising signs for the commercial district.
// ---------------------------------------------------------------------------
let signCache: THREE.CanvasTexture[] | null = null

export function getSignTextures(): THREE.CanvasTexture[] {
  if (signCache) return signCache
  const designs = [
    { bg: '#15110d', accent: '#ffb36b', title: 'NEO BAY', sub: 'WATERFRONT', color: '#ffd9ae' },
    { bg: '#0b1218', accent: '#8fd6e6', title: 'BAY LINE', sub: '24 HOURS', color: '#d7f4ff' },
    { bg: '#140d12', accent: '#e0a0b8', title: 'NOVA', sub: 'HOTEL', color: '#ffe2ec' },
    { bg: '#160e0b', accent: '#ff8a5c', title: 'RAMEN', sub: 'OPEN LATE', color: '#ffe0c8' },
  ]
  signCache = designs.map((d, idx) => {
    const W = 512
    const H = 256
    const { canvas, ctx } = makeCanvas(W, H)
    ctx.fillStyle = d.bg
    ctx.fillRect(0, 0, W, H)
    // panel border
    ctx.strokeStyle = d.accent
    ctx.globalAlpha = 0.55
    ctx.lineWidth = 4
    ctx.strokeRect(10, 10, W - 20, H - 20)
    ctx.globalAlpha = 1
    // accent bar
    ctx.fillStyle = d.accent
    ctx.fillRect(28, 34, 8, H - 68)
    // title
    ctx.fillStyle = d.color
    ctx.font = '700 78px "Segoe UI", "Arial", sans-serif'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText(d.title, 62, H * 0.44)
    // subtitle
    ctx.fillStyle = d.accent
    ctx.font = '600 26px "Segoe UI", "Arial", sans-serif'
    ctx.globalAlpha = 0.85
    ctx.fillText(d.sub, 64, H * 0.72)
    ctx.globalAlpha = 1
    // small index dots
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.arc(W - 48 - i * 22, H - 40, 4, 0, Math.PI * 2)
      ctx.fillStyle = i === idx % 3 ? d.accent : 'rgba(255,255,255,0.18)'
      ctx.fill()
    }
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    t.needsUpdate = true
    return t
  })
  return signCache
}

export function getCarLightTexture(): THREE.CanvasTexture {
  const S = 64
  const { canvas, ctx } = makeCanvas(S)
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.3, 'rgba(255,255,255,0.55)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

export function disposeTextures(): void {
  facadeCache.forEach((s) => {
    s.map.dispose()
    s.emissiveMap.dispose()
    s.roughnessMap.dispose()
  })
  facadeCache.clear()
}
