export type SlotId = 'early' | 'amRush' | 'midday' | 'pmRush' | 'night'

export const SLOTS: readonly { id: SlotId; label: string; realSec: number; startMin: number; endMin: number }[] = [
  { id: 'early', label: '早朝', realSec: 120, startMin: 300, endMin: 420 },
  { id: 'amRush', label: '朝ラッシュ', realSec: 150, startMin: 420, endMin: 570 },
  { id: 'midday', label: '日中', realSec: 240, startMin: 570, endMin: 1020 },
  { id: 'pmRush', label: '夕ラッシュ', realSec: 150, startMin: 1020, endMin: 1170 },
  { id: 'night', label: '深夜', realSec: 240, startMin: 1170, endMin: 1490 },
]

export const DAY_LENGTH_SEC = 900

function slotIndexAt(elapsedSec: number): number {
  let end = 0
  for (let i = 0; i < SLOTS.length; i++) {
    end += SLOTS[i].realSec
    if (elapsedSec < end) return i
  }
  return SLOTS.length - 1
}

export function slotAt(elapsedSec: number): SlotId {
  return SLOTS[slotIndexAt(Math.max(0, elapsedSec))].id
}

/** 経過実時間を、0:00 からの駅の時刻（分）に直す。1日の終わりで頭打ち。 */
export function stationMinuteAt(elapsedSec: number): number {
  const t = Math.min(Math.max(0, elapsedSec), DAY_LENGTH_SEC)
  const i = slotIndexAt(t)
  const start = SLOTS.slice(0, i).reduce((s, x) => s + x.realSec, 0)
  const slot = SLOTS[i]
  return slot.startMin + ((t - start) / slot.realSec) * (slot.endMin - slot.startMin)
}

export function formatClock(minute: number): string {
  const m = Math.floor(minute)
  const h = Math.floor(m / 60) % 24
  return `${h}:${String(m % 60).padStart(2, '0')}`
}
