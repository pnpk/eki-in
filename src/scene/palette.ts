export type Palette = {
  bg: string
  roof: string
  slab: string
  person: string
  body: string
  stripe: string
  edgeLine: string
  staff: string
  lamp: string
  /** コンコースの奥の壁。 */
  wall: string
  /** 線路のバラスト。 */
  ballast: string
  ambient: number
  sun: number
}

const DAY: Palette = {
  bg: '#E3E7E9',
  roof: '#8C8478',
  slab: '#8C8478',
  person: '#3B4652',
  body: '#C9D3DA',
  stripe: '#2F7D5B',
  edgeLine: '#E8C547',
  staff: '#E07A1F',
  lamp: '#F3D27A',
  wall: '#B8B1A5',
  ballast: '#4A463F',
  ambient: 0.9,
  sun: 1.4,
}

const NIGHT: Palette = {
  bg: '#141A24',
  roof: '#0B0E14',
  slab: '#3A4456',
  person: '#8E9AAD',
  body: '#4A5568',
  stripe: '#2F7D5B',
  edgeLine: '#E8C547',
  staff: '#E07A1F',
  lamp: '#F3D27A',
  wall: '#2A3242',
  ballast: '#1A1E26',
  ambient: 0.35,
  sun: 0.25,
}

function lerpHex(a: string, b: string, t: number): string {
  const ch = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16)
  let out = '#'
  for (let i = 0; i < 3; i++) {
    out += Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t)
      .toString(16)
      .padStart(2, '0')
  }
  return out
}

/** 0 = 昼、1 = 深夜。早朝の間に夜から昼へ、夕ラッシュの後半から夜へ。 */
export function nightnessAt(elapsedSec: number): number {
  if (elapsedSec < 120) return 1 - Math.max(0, elapsedSec) / 120
  if (elapsedSec < 585) return 0
  if (elapsedSec < 660) return (elapsedSec - 585) / 75
  return 1
}

export function paletteAt(elapsedSec: number): Palette {
  const n = nightnessAt(elapsedSec)
  const out = {} as Record<string, string | number>
  for (const k of Object.keys(DAY) as (keyof Palette)[]) {
    const d = DAY[k]
    const m = NIGHT[k]
    out[k] = typeof d === 'number' ? d + ((m as number) - d) * n : lerpHex(d, m as string, n)
  }
  return out as Palette
}
