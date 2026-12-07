import { DAY_LENGTH_SEC, slotAt } from './clock'
import { emptyCrowd, stepCrowd, type Crowd } from './crowd'
import type { Spot } from './layout'
import { createRng, type Rng } from './rng'
import { enterCounter, initialStaff, leaveCounter, moveStaff, stepStaff, type StaffState } from './staff'
import { answerGuide, expireGuide, guideExpired, inGuideReach, spawnGuide, type GuideTask } from './tasks/guide'
import { expirePasses, issuePass, spawnPass, type PassQueue, type PassRequest } from './tasks/pass'
import { decideRush, inRushReach, spawnRush, unattendedRush } from './tasks/rush'
import type { Outcome, RushTask, TaskKind } from './tasks/types'
import { buildTimetable, trainAt } from './timetable'
import {
  GUIDE_MAX_OPEN,
  GUIDE_PER_SEC,
  PASS_CLOSE_SEC,
  PASS_OPEN_SEC,
  PASS_PER_SEC,
  PASS_QUEUE_MAX,
  RUSH_CHANCE,
  RUSH_LEAD_SEC,
} from './tuning'

export type DayState = {
  seed: number
  /** 状態を持つ唯一のもの。同じシードなら同じ順で引くので、同じ1日になる。 */
  rng: Rng
  elapsedSec: number
  ended: boolean
  staff: StaffState
  timetable: ReturnType<typeof buildTimetable>
  /** runId → 遅れ（秒）。その電車にだけ効く。 */
  delays: Record<string, number>
  rushTasks: RushTask[]
  passQueue: PassQueue
  guideTasks: GuideTask[]
  crowd: Crowd
  outcomes: Outcome[]
  nextTaskNo: number
}

export type Action =
  | { type: 'moveTo'; spot: Spot }
  | { type: 'enterCounter' }
  | { type: 'leaveCounter' }
  | { type: 'issuePass'; choice: PassRequest }
  | { type: 'rushDecide'; taskId: string; decision: 'board' | 'stop' }
  | { type: 'answerGuide'; taskId: string; answerId: string }

export function createDay(seed: number): DayState {
  return {
    seed,
    rng: createRng(seed),
    elapsedSec: 0,
    ended: false,
    staff: initialStaff(),
    timetable: buildTimetable(),
    delays: {},
    rushTasks: [],
    passQueue: { waiting: [] },
    guideTasks: [],
    crowd: emptyCrowd(),
    outcomes: [],
    nextTaskNo: 0,
  }
}

const addDelay = (delays: Record<string, number>, runId: string, sec: number | undefined): Record<string, number> =>
  sec ? { ...delays, [runId]: (delays[runId] ?? 0) + sec } : delays

export function tickDay(s: DayState, dt: number): DayState {
  if (s.ended) return s
  const { rng } = s

  // 1. 時間を進める
  const prev = s.elapsedSec
  const elapsed = Math.min(DAY_LENGTH_SEC, prev + Math.max(0, dt))
  const step = elapsed - prev
  const slot = slotAt(elapsed)

  // 2. 駅員を歩かせる
  const staff = stepStaff(s.staff, step)

  // 3. 仕事を出す
  let nextTaskNo = s.nextTaskNo
  const newId = (kind: TaskKind) => `${kind}-${nextTaskNo++}`
  let rushTasks = s.rushTasks
  for (const run of s.timetable.stops) {
    const at = run.departSec - RUSH_LEAD_SEC
    if (prev < at && at <= elapsed && rng.chance(RUSH_CHANCE[slotAt(at)])) {
      rushTasks = [...rushTasks, spawnRush(run, rng, newId('rush'))]
    }
  }
  let passQueue = s.passQueue
  if (
    elapsed >= PASS_OPEN_SEC &&
    elapsed < PASS_CLOSE_SEC &&
    passQueue.waiting.length < PASS_QUEUE_MAX &&
    rng.chance(PASS_PER_SEC[slot] * step)
  ) {
    passQueue = { waiting: [...passQueue.waiting, spawnPass(rng, elapsed, newId('pass'))] }
  }
  let guideTasks = s.guideTasks
  if (guideTasks.length < GUIDE_MAX_OPEN && rng.chance(GUIDE_PER_SEC[slot] * step)) {
    guideTasks = [...guideTasks, spawnGuide(rng, elapsed, newId('guide'))]
  }

  // 4. 期限切れを処理する（駆け込み → 定期券 → 道案内）
  const resolved: Outcome[] = []
  let delays = s.delays
  const departed = rushTasks.filter((t) => elapsed >= t.departSec)
  if (departed.length > 0) {
    for (const t of departed) {
      const o = unattendedRush(t, rng, slot)
      resolved.push(o)
      delays = addDelay(delays, t.runId, o.delaySec)
    }
    rushTasks = rushTasks.filter((t) => !departed.includes(t))
  }
  const expiredPasses = expirePasses(passQueue, elapsed, slot)
  passQueue = expiredPasses.queue
  resolved.push(...expiredPasses.outcomes)
  const gone = guideTasks.filter((t) => guideExpired(t, elapsed))
  if (gone.length > 0) {
    resolved.push(...gone.map((t) => expireGuide(t, slot)))
    guideTasks = guideTasks.filter((t) => !gone.includes(t))
  }

  // 5. 乗客を進める
  const crowd = stepCrowd(s.crowd, elapsed, step, rng, trainAt(s.timetable.stops, elapsed, delays))

  return {
    ...s,
    elapsedSec: elapsed,
    // 6. 1日の終わり
    ended: elapsed >= DAY_LENGTH_SEC,
    staff,
    delays,
    rushTasks,
    passQueue,
    guideTasks,
    crowd,
    outcomes: resolved.length > 0 ? [...s.outcomes, ...resolved] : s.outcomes,
    nextTaskNo,
  }
}

/** 条件を満たさない操作や、もうない仕事への操作は、同じ state をそのまま返す。 */
export function act(s: DayState, a: Action): DayState {
  if (s.ended) return s
  const slot = slotAt(s.elapsedSec)
  const withStaff = (staff: StaffState) => (staff === s.staff ? s : { ...s, staff })

  switch (a.type) {
    case 'moveTo':
      return withStaff(moveStaff(s.staff, a.spot))
    case 'enterCounter':
      return withStaff(enterCounter(s.staff))
    case 'leaveCounter':
      return s.staff.atCounter ? withStaff(leaveCounter(s.staff)) : s
    case 'issuePass': {
      if (!s.staff.atCounter) return s
      const { queue, outcome } = issuePass(s.passQueue, a.choice, s.elapsedSec, slot)
      if (!outcome) return s
      return { ...s, passQueue: queue, outcomes: [...s.outcomes, outcome] }
    }
    case 'rushDecide': {
      const task = s.rushTasks.find((t) => t.id === a.taskId)
      const { pos } = s.staff
      if (!task || pos.t !== undefined || pos.floor !== 'platform' || !inRushReach(pos.x, task)) return s
      const outcome = decideRush(task, s.elapsedSec, a.decision, slot)
      return {
        ...s,
        rushTasks: s.rushTasks.filter((t) => t !== task),
        delays: addDelay(s.delays, task.runId, outcome.delaySec),
        outcomes: [...s.outcomes, outcome],
      }
    }
    case 'answerGuide': {
      const task = s.guideTasks.find((t) => t.id === a.taskId)
      if (!task || s.staff.pos.t !== undefined || !inGuideReach(s.staff.pos, task)) return s
      const outcome = answerGuide(task, a.answerId, s.elapsedSec, slot)
      return { ...s, guideTasks: s.guideTasks.filter((t) => t !== task), outcomes: [...s.outcomes, outcome] }
    }
  }
}

export function score(s: DayState): number {
  return s.outcomes.reduce((sum, o) => sum + o.points, 0)
}
