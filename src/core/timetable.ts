import { slotAt } from './clock'
import { APPROACH_SEC, DOOR_ANIM_SEC, DWELL_SEC, HEADWAY_SEC, LAST_TRAIN_DEPART_SEC, LEAVE_SEC } from './tuning'

/** 止まる電車。すべて手前の線路。 */
export type TrainRun = { id: string; dir: 'up' | 'down'; arriveSec: number; departSec: number }
/** 奥の線路の通過・回送。見た目だけ。 */
export type PassRun = { id: string; atSec: number }

export type TrainPhase = 'approaching' | 'doorsOpening' | 'boarding' | 'doorsClosing' | 'leaving'

const FIRST_ARRIVE_SEC = 10
/** 手前の線路が塞がる最小の間隔（到着から次の到着まで）。 */
const MIN_SPACING_SEC = APPROACH_SEC + DWELL_SEC + LEAVE_SEC
/** 奥の線路に通過を入れるのに必要な、手前の線路の空き時間。 */
const PASS_MIN_CLEAR_SEC = 10

export function buildTimetable(): { stops: TrainRun[]; passes: PassRun[] } {
  const lastArrive = LAST_TRAIN_DEPART_SEC - DWELL_SEC
  const arrivals: number[] = []
  let t = FIRST_ARRIVE_SEC
  // 終電の前に、間隔が足りなくなる電車は入れない
  while (t <= lastArrive - MIN_SPACING_SEC) {
    arrivals.push(t)
    t += HEADWAY_SEC[slotAt(t)]
  }
  arrivals.push(lastArrive)

  const stops: TrainRun[] = arrivals.map((arriveSec, i) => ({
    id: `t${i}`,
    dir: i % 2 === 0 ? 'up' : 'down',
    arriveSec,
    departSec: arriveSec + DWELL_SEC,
  }))

  const passes: PassRun[] = []
  for (let i = 1; i < stops.length; i++) {
    const from = stops[i - 1].departSec + LEAVE_SEC
    const to = stops[i].arriveSec - APPROACH_SEC
    if (to - from >= PASS_MIN_CLEAR_SEC) passes.push({ id: `p${passes.length}`, atSec: (from + to) / 2 })
  }
  return { stops, passes }
}

export function trainAt(
  stops: TrainRun[],
  elapsedSec: number,
  delays: Record<string, number>,
): { run: TrainRun; phase: TrainPhase; phaseT: number } | null {
  for (const run of stops) {
    const dep = run.departSec + (delays[run.id] ?? 0)
    const seg = (phase: TrainPhase, a: number, b: number) =>
      elapsedSec >= a && elapsedSec < b ? { run, phase, phaseT: (elapsedSec - a) / (b - a) } : null
    const hit =
      seg('approaching', run.arriveSec - APPROACH_SEC, run.arriveSec) ??
      seg('doorsOpening', run.arriveSec, run.arriveSec + DOOR_ANIM_SEC) ??
      seg('boarding', run.arriveSec + DOOR_ANIM_SEC, dep - DOOR_ANIM_SEC) ??
      seg('doorsClosing', dep - DOOR_ANIM_SEC, dep) ??
      seg('leaving', dep, dep + LEAVE_SEC)
    if (hit) return hit
  }
  return null
}
