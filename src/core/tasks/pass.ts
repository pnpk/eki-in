import type { Rng } from '../rng'
import type { SlotId } from '../clock'
import { DESTINATIONS } from '../../data/stations'
import { PASS_LEFT, PASS_MIN_POINTS, PASS_PATIENCE_SEC, PASS_POINTS, PASS_WAIT_STEP, PASS_WRONG } from '../tuning'
import type { Outcome } from './types'

export type PassRequest = { to: string; months: 1 | 3 | 6; kind: 'commute' | 'student' }
export type PassTask = { id: string; kind: 'pass'; request: PassRequest; arrivedSec: number; speech: string }
/** 先頭が受付中の客。窓口を離れても先頭は変わらない。 */
export type PassQueue = { waiting: PassTask[] }

export function requestSpeech(r: PassRequest): string {
  return `${r.to}まで、${r.kind === 'student' ? '通学' : '通勤'}定期を${r.months}か月でお願いします`
}

export function spawnPass(rng: Rng, nowSec: number, id: string): PassTask {
  const request: PassRequest = {
    to: rng.pick(DESTINATIONS),
    months: rng.pick([1, 3, 6] as const),
    kind: rng.pick(['commute', 'student'] as const),
  }
  return { id, kind: 'pass', request, arrivedSec: nowSec, speech: requestSpeech(request) }
}

const same = (a: PassRequest, b: PassRequest) => a.to === b.to && a.months === b.months && a.kind === b.kind

export function issuePass(
  q: PassQueue,
  choice: PassRequest,
  nowSec: number,
  slot: SlotId,
): { queue: PassQueue; outcome: Outcome | null } {
  const [head, ...rest] = q.waiting
  if (!head) return { queue: q, outcome: null }
  const queue = { waiting: rest }
  if (!same(head.request, choice)) {
    return { queue, outcome: { taskId: head.id, kind: 'pass', slot, points: PASS_WRONG, success: false, label: '定期券の内容を間違えた' } }
  }
  const waitSec = nowSec - head.arrivedSec
  const points = Math.max(PASS_MIN_POINTS, PASS_POINTS - Math.floor(waitSec / 5) * PASS_WAIT_STEP)
  return { queue, outcome: { taskId: head.id, kind: 'pass', slot, points, success: true, label: '定期券を発行' } }
}

export function expirePasses(q: PassQueue, nowSec: number, slot: SlotId): { queue: PassQueue; outcomes: Outcome[] } {
  const left = q.waiting.filter((t) => nowSec - t.arrivedSec > PASS_PATIENCE_SEC)
  if (left.length === 0) return { queue: q, outcomes: [] }
  return {
    queue: { waiting: q.waiting.filter((t) => !left.includes(t)) },
    outcomes: left.map((t) => ({ taskId: t.id, kind: 'pass', slot, points: PASS_LEFT, success: false, label: '待たせて帰ってしまった' })),
  }
}
