import type { DayState } from '../core/day'
import { COUNTER_X, PLATFORM_Y, doorX } from '../core/layout'
import { GUIDE_PATIENCE_SEC, PASS_PATIENCE_SEC, RUSH_LEAD_SEC } from '../core/tuning'
import { useGame } from '../store/game'

/** 残りがこの割合以下で点滅。 */
export const URGENT_FRACTION = 0.3
const PLATFORM_MARKER_Z = -1.5
const CONCOURSE_MARKER_Z = 1.5
/** 窓口の看板の上。 */
const PASS_MARKER_POS: [number, number, number] = [COUNTER_X, 4.2, 0]

export type MarkerTarget = { kind: 'task'; id: string } | { kind: 'counter' }
export type MarkerInfo = {
  key: string
  position: [number, number, number]
  label: string
  /** 残り時間の割合（1 = 出たばかり、0 = 期限）。 */
  remaining: number
  target: MarkerTarget
}

/** いま出ている仕事のマーカー。シーンのマーカーと画面端の表示で共有する。 */
export function markerList(day: DayState): MarkerInfo[] {
  const now = day.elapsedSec
  const queue = day.passQueue.waiting
  const head = queue[0]
  const out: MarkerInfo[] = day.rushTasks.map((t) => ({
    key: t.id,
    position: [doorX(t.car, t.door), PLATFORM_Y + 2.6, PLATFORM_MARKER_Z],
    label: '駆け込み',
    remaining: (t.departSec - now) / RUSH_LEAD_SEC,
    target: { kind: 'task', id: t.id },
  }))
  if (head) {
    out.push({
      key: 'pass',
      position: PASS_MARKER_POS,
      label: queue.length > 1 ? `定期券 ×${queue.length}` : '定期券',
      remaining: 1 - (now - head.arrivedSec) / PASS_PATIENCE_SEC,
      target: { kind: 'counter' },
    })
  }
  for (const t of day.guideTasks) {
    out.push({
      key: t.id,
      position: [t.spot.x, 2.6, CONCOURSE_MARKER_Z],
      label: '道案内',
      remaining: 1 - (now - t.arrivedSec) / GUIDE_PATIENCE_SEC,
      target: { kind: 'task', id: t.id },
    })
  }
  return out
}

/** マーカーを押したときの動き。画面端の表示からも使う。 */
export function clickMarker(target: MarkerTarget): void {
  const { clickTask, clickCounter } = useGame.getState()
  if (target.kind === 'counter') clickCounter()
  else clickTask(target.id)
}
