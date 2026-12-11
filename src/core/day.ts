import { DAY_LENGTH_SEC, slotAt } from './clock'
import { emptyCrowd, stepCrowd, type Crowd } from './crowd'
import type { Spot } from './layout'
import { createRng, type Rng } from './rng'
import { enterCounter, initialStaff, leaveCounter, moveStaff, stepStaff, stopStaff, type StaffState } from './staff'
import { answerGuide, expireGuide, guideExpired, inGuideReach, spawnGuide, type GuideTask } from './tasks/guide'
import { expirePasses, issuePass, spawnPass, type PassQueue, type PassRequest, type PassTask } from './tasks/pass'
import { decideRush, inRushReach, spawnRush, unattendedRush } from './tasks/rush'
import type { Outcome, RushTask } from './tasks/types'
import { buildTimetable, trainAt } from './timetable'
import {
  GUIDE_MAX_OPEN,
  GUIDE_PER_SEC,
  PASS_CLOSE_SEC,
  PASS_OPEN_SEC,
  PASS_PATIENCE_SEC,
  PASS_PER_SEC,
  PASS_QUEUE_MAX,
  RUSH_CHANCE,
  RUSH_LEAD_SEC,
} from './tuning'

/** 1日の仕事の予定。createDay で全部決めておき、tickDay は時刻が来たら出すだけ。 */
export type Scheduled = RushTask | PassTask | GuideTask

export function scheduledAt(t: Scheduled): number {
  return t.kind === 'rush' ? t.spawnSec : t.arrivedSec
}

/** 予定を引くときの刻み（1 秒を何回に分けるか）。実行時の dt とは関係ない。 */
const SCHEDULE_STEPS_PER_SEC = 10
const SCHEDULE_STEP = 1 / SCHEDULE_STEPS_PER_SEC
/** 1日の最初の道案内（駅員の目の前）と定期券の客。静かな出だしを待ち時間にしない。 */
const FIRST_GUIDE_SEC = 5
const FIRST_PASS_SEC = PASS_OPEN_SEC
/** 背景の乗客と、放置した駆け込みの結果に使う乱数は、予定とは別の流れにする。 */
const CROWD_STREAM = 0x9e3779b9

/** シードだけで決まる1日の予定。時刻順に並べ、id は「種類-通し番号」。 */
export function buildSchedule(seed: number, timetable: ReturnType<typeof buildTimetable>): Scheduled[] {
  const rng = createRng(seed)
  const out: Scheduled[] = [spawnGuide(rng, FIRST_GUIDE_SEC, '', initialStaff().pos.x), spawnPass(rng, FIRST_PASS_SEC, '')]
  for (const run of timetable.stops) {
    const at = run.departSec - RUSH_LEAD_SEC
    if (at > 0 && rng.chance(RUSH_CHANCE[slotAt(at)])) out.push(spawnRush(run, rng, ''))
  }
  for (let i = 1; i <= DAY_LENGTH_SEC * SCHEDULE_STEPS_PER_SEC; i++) {
    const t = i / SCHEDULE_STEPS_PER_SEC
    const slot = slotAt(t)
    if (t > FIRST_PASS_SEC && t < PASS_CLOSE_SEC && rng.chance(PASS_PER_SEC[slot] * SCHEDULE_STEP)) out.push(spawnPass(rng, t, ''))
    if (t > FIRST_GUIDE_SEC && rng.chance(GUIDE_PER_SEC[slot] * SCHEDULE_STEP)) out.push(spawnGuide(rng, t, ''))
  }
  // sort は安定なので、同じ時刻なら上で入れた順のまま
  return out.sort((a, b) => scheduledAt(a) - scheduledAt(b)).map((t, i) => ({ ...t, id: `${t.kind}-${i}` }))
}

export type DayState = {
  seed: number
  /** 背景の乗客と放置した駆け込みの結果だけに使う。仕事の出方は schedule で決まっている。 */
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
  schedule: Scheduled[]
  /** schedule のうち、まだ出していない最初の位置。 */
  nextScheduled: number
}

export type Action =
  | { type: 'moveTo'; spot: Spot }
  | { type: 'stop' }
  | { type: 'enterCounter' }
  | { type: 'leaveCounter' }
  | { type: 'issuePass'; choice: PassRequest }
  | { type: 'rushDecide'; taskId: string; decision: 'board' | 'stop' }
  | { type: 'answerGuide'; taskId: string; answerId: string }

export function createDay(seed: number): DayState {
  const timetable = buildTimetable()
  return {
    seed,
    rng: createRng(seed ^ CROWD_STREAM),
    elapsedSec: 0,
    ended: false,
    staff: initialStaff(),
    timetable,
    delays: {},
    rushTasks: [],
    passQueue: { waiting: [] },
    guideTasks: [],
    crowd: emptyCrowd(),
    outcomes: [],
    schedule: buildSchedule(seed, timetable),
    nextScheduled: 0,
  }
}

const addDelay = (delays: Record<string, number>, runId: string, sec: number | undefined): Record<string, number> =>
  sec ? { ...delays, [runId]: (delays[runId] ?? 0) + sec } : delays

export function tickDay(s: DayState, dt: number): DayState {
  if (s.ended) return s

  // 1. 時間を進める
  const prev = s.elapsedSec
  const elapsed = Math.min(DAY_LENGTH_SEC, prev + Math.max(0, dt))
  const step = elapsed - prev
  const slot = slotAt(elapsed)

  // 2. 駅員を歩かせる
  const staff = stepStaff(s.staff, step)

  // 3. 予定の時刻が来た仕事を出す。窓口の列や道案内が埋まっていたら、その客は来なかったことにする
  //    （乱数は使わないので、後の予定はずれない）。埋まり具合は予定の時刻で数える。
  let rushTasks = s.rushTasks
  let passQueue = s.passQueue
  let guideTasks = s.guideTasks
  let nextScheduled = s.nextScheduled
  while (nextScheduled < s.schedule.length && scheduledAt(s.schedule[nextScheduled]) <= elapsed) {
    const t = s.schedule[nextScheduled++]
    if (t.kind === 'rush') {
      rushTasks = [...rushTasks, t]
    } else if (t.kind === 'pass') {
      const waiting = passQueue.waiting.filter((w) => t.arrivedSec - w.arrivedSec <= PASS_PATIENCE_SEC).length
      if (waiting < PASS_QUEUE_MAX) passQueue = { waiting: [...passQueue.waiting, t] }
    } else {
      const open = guideTasks.filter((g) => !guideExpired(g, t.arrivedSec)).length
      if (open < GUIDE_MAX_OPEN) guideTasks = [...guideTasks, t]
    }
  }

  // 4. 期限切れを処理する（駆け込み → 定期券 → 道案内）
  const resolved: Outcome[] = []
  let delays = s.delays
  const departed = rushTasks.filter((t) => elapsed >= t.departSec)
  if (departed.length > 0) {
    for (const t of departed) {
      const o = unattendedRush(t, s.rng, slot)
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
  const crowd = stepCrowd(s.crowd, elapsed, step, s.rng, trainAt(s.timetable.stops, elapsed, delays))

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
    nextScheduled,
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
    case 'stop':
      return withStaff(stopStaff(s.staff))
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
