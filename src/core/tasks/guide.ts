import type { Rng } from '../rng'
import type { SlotId } from '../clock'
import { GUIDE_QUESTIONS } from '../../data/guideMap'
import { NORTH_EXIT_X, SOUTH_EXIT_X, type Spot } from '../layout'
import { GUIDE_LEFT, GUIDE_MIN_POINTS, GUIDE_PATIENCE_SEC, GUIDE_POINTS, GUIDE_REACH, GUIDE_WAIT_STEP, GUIDE_WRONG } from '../tuning'
import type { Outcome } from './types'

export type GuideTask = { id: string; kind: 'guide'; questionId: string; spot: Spot; arrivedSec: number }

/** 改札前と、南北の出口の近く。 */
const GUIDE_SPOT_XS = [-6, NORTH_EXIT_X + 3, SOUTH_EXIT_X - 3]

/** x を渡すとその場所に出す（1日の最初の台本どおりの客）。 */
export function spawnGuide(rng: Rng, nowSec: number, id: string, at?: number): GuideTask {
  const x = at ?? rng.pick(GUIDE_SPOT_XS)
  const q = rng.pick(GUIDE_QUESTIONS)
  return { id, kind: 'guide', questionId: q.id, spot: { floor: 'concourse', x }, arrivedSec: nowSec }
}

export function inGuideReach(staff: Spot, t: GuideTask): boolean {
  return staff.floor === t.spot.floor && Math.abs(staff.x - t.spot.x) <= GUIDE_REACH
}

export function answerGuide(t: GuideTask, answerId: string, nowSec: number, slot: SlotId): Outcome {
  const q = GUIDE_QUESTIONS.find((x) => x.id === t.questionId)
  if (!q || q.correctId !== answerId || !q.answers.some((a) => a.id === answerId)) {
    return { taskId: t.id, kind: 'guide', slot, points: GUIDE_WRONG, success: false, label: '違う道を教えてしまった' }
  }
  const waitSec = nowSec - t.arrivedSec
  const points = Math.max(GUIDE_MIN_POINTS, GUIDE_POINTS - Math.floor(waitSec / 5) * GUIDE_WAIT_STEP)
  return { taskId: t.id, kind: 'guide', slot, points, success: true, label: '道案内をした' }
}

export function guideExpired(t: GuideTask, nowSec: number): boolean {
  return nowSec - t.arrivedSec > GUIDE_PATIENCE_SEC
}

export function expireGuide(t: GuideTask, slot: SlotId): Outcome {
  return { taskId: t.id, kind: 'guide', slot, points: GUIDE_LEFT, success: false, label: '声をかけられずに行ってしまった' }
}
