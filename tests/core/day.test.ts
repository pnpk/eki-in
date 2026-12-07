import { describe, expect, test } from 'vitest'
import { act, createDay, score, tickDay, type DayState } from '../../src/core/day'
import { CAR_CENTERS, COUNTER_X } from '../../src/core/layout'
import { GUIDE_QUESTIONS } from '../../src/data/guideMap'
import { GUIDE_PATIENCE_SEC, GUIDE_PER_SEC, PASS_PER_SEC, PASS_POINTS, PASS_WAIT_STEP, RUSH_LEAD_SEC, TRAP_DELAY_SEC } from '../../src/core/tuning'
import type { GuideTask } from '../../src/core/tasks/guide'
import type { PassTask } from '../../src/core/tasks/pass'
import type { RushTask } from '../../src/core/tasks/types'

const runFor = (s: DayState, sec: number, dt = 0.1): DayState => {
  const n = Math.round(sec / dt)
  for (let i = 0; i < n; i++) s = tickDay(s, dt)
  return s
}

/** 1 本目の電車に、遠いドア（3 号車の端）へ走る駆け込み客。 */
const farRush = (s: DayState): RushTask => {
  const run = s.timetable.stops[0]
  return { id: 'rush-test', kind: 'rush', runId: run.id, car: 2, door: 3, spawnSec: run.departSec - RUSH_LEAD_SEC, departSec: run.departSec, runnerX: 4 }
}
const onPlatform = (s: DayState, x: number): DayState => ({ ...s, staff: { pos: { floor: 'platform', x }, path: [], atCounter: false } })

describe('day loop', () => {
  test('day ends after 900s', () => {
    let s = createDay(1)
    for (let i = 0; i < 9010; i++) s = tickDay(s, 0.1)
    expect(s.ended).toBe(true)
    expect(s.elapsedSec).toBe(900)
  })

  test('ticking an ended day returns the same state', () => {
    const s = runFor(createDay(1), 901, 1)
    expect(s.ended).toBe(true)
    expect(tickDay(s, 0.1)).toBe(s)
  })

  test('same seed same day', () => {
    const run = (seed: number) => {
      let s = createDay(seed)
      for (let i = 0; i < 3000; i++) s = tickDay(s, 0.1)
      return s.outcomes
    }
    const a = run(7)
    expect(a.length).toBeGreaterThan(0)
    expect(a).toEqual(run(7))
  })

  test('quiet slots still produce counter and guide work', () => {
    let s = createDay(1)
    const seen = new Set<string>()
    while (s.elapsedSec < 510) {
      s = tickDay(s, 0.1)
      const open: (PassTask | GuideTask)[] = [...s.passQueue.waiting, ...s.guideTasks]
      for (const t of open) if (t.arrivedSec >= 270 && t.arrivedSec < 510) seen.add(t.id)
    }
    expect(seen.size).toBeGreaterThanOrEqual(8)
  })

  test('task ids are kind-number and unique', () => {
    const s = runFor(createDay(3), 900, 0.5)
    const ids = s.outcomes.map((o) => o.taskId)
    expect(new Set(ids).size).toBe(ids.length)
    for (const o of s.outcomes) expect(o.taskId).toMatch(new RegExp(`^${o.kind}-\\d+$`))
  })

  test('ignores actions on expired tasks', () => {
    const q = GUIDE_QUESTIONS[0]
    const base = createDay(1)
    const task: GuideTask = { id: 'guide-test', kind: 'guide', questionId: q.id, spot: { floor: 'concourse', x: base.staff.pos.x }, arrivedSec: 0 }
    const s0: DayState = { ...base, guideTasks: [task] }
    // 期限内なら答えられる（駅員は声の届く距離にいる）
    const answered = act(s0, { type: 'answerGuide', taskId: task.id, answerId: q.correctId })
    expect(answered.outcomes).toHaveLength(1)
    expect(answered.outcomes[0]).toMatchObject({ taskId: task.id, success: true })

    const s1 = runFor(s0, GUIDE_PATIENCE_SEC + 1)
    const failed = s1.outcomes.filter((o) => o.taskId === task.id)
    expect(failed).toHaveLength(1)
    expect(failed[0].success).toBe(false)
    const s2 = act(s1, { type: 'answerGuide', taskId: task.id, answerId: q.correctId })
    expect(s2).toBe(s1)
    expect(s2.outcomes).toHaveLength(s1.outcomes.length)
  })

  test('resolving twice scores once', () => {
    const base = createDay(1)
    const task = farRush(base)
    const s0 = { ...onPlatform(base, CAR_CENTERS[task.car]), rushTasks: [task] }
    const s1 = act(s0, { type: 'rushDecide', taskId: task.id, decision: 'stop' })
    expect(s1.outcomes).toHaveLength(1)
    expect(s1.rushTasks).toHaveLength(0)
    const s2 = act(s1, { type: 'rushDecide', taskId: task.id, decision: 'stop' })
    expect(s2).toBe(s1)
    expect(s2.outcomes).toHaveLength(1)
  })

  test('rushDecide out of reach does nothing', () => {
    const base = createDay(1)
    const task = farRush(base)
    const s0 = { ...base, rushTasks: [task] }
    expect(s0.staff.pos.floor).toBe('concourse')
    expect(act(s0, { type: 'rushDecide', taskId: task.id, decision: 'board' })).toBe(s0)
    // ホームにいても車両から遠ければ何もしない
    const s1 = { ...onPlatform(base, CAR_CENTERS[0]), rushTasks: [task] }
    expect(act(s1, { type: 'rushDecide', taskId: task.id, decision: 'board' })).toBe(s1)
    // 階段の途中でも何もしない
    const s2: DayState = { ...base, staff: { pos: { floor: 'platform', x: CAR_CENTERS[2], t: 0.5 }, path: [], atCounter: false }, rushTasks: [task] }
    expect(act(s2, { type: 'rushDecide', taskId: task.id, decision: 'board' })).toBe(s2)
  })

  test('trapped door delays that train only', () => {
    const base = createDay(1)
    const task = farRush(base)
    const s0: DayState = { ...onPlatform(base, CAR_CENTERS[task.car]), rushTasks: [task], elapsedSec: task.departSec - 0.5 }
    const s1 = act(s0, { type: 'rushDecide', taskId: task.id, decision: 'board' })
    expect(s1.outcomes[0]).toMatchObject({ label: 'ドアに挟まった', delaySec: TRAP_DELAY_SEC })
    expect(s1.delays).toEqual({ [task.runId]: TRAP_DELAY_SEC })
  })

  test('unattended rush resolves at departure and only its train is delayed', () => {
    let s = createDay(11)
    const delayed = new Set<string>()
    while (!s.ended) {
      const before = s.outcomes.length
      s = tickDay(s, 0.1)
      for (const o of s.outcomes.slice(before)) {
        if (o.kind !== 'rush') continue
        expect(s.rushTasks.some((t) => t.id === o.taskId)).toBe(false)
        if (o.delaySec) delayed.add(o.taskId)
      }
    }
    const rushOutcomes = s.outcomes.filter((o) => o.kind === 'rush')
    expect(rushOutcomes.length).toBeGreaterThan(0)
    const totalDelay = Object.values(s.delays).reduce((a, b) => a + b, 0)
    expect(totalDelay).toBe(delayed.size * TRAP_DELAY_SEC)
  })

  test('counter actions', () => {
    const base = createDay(1)
    // 窓口にいないと入れない・発行できない
    expect(act(base, { type: 'enterCounter' })).toBe(base)
    expect(act(base, { type: 'leaveCounter' })).toBe(base)
    const req = { to: 'x', months: 1, kind: 'commute' } as const
    const pass: PassTask = { id: 'pass-test', kind: 'pass', request: req, arrivedSec: 0, speech: '' }
    const s0: DayState = { ...base, passQueue: { waiting: [pass] } }
    expect(act(s0, { type: 'issuePass', choice: req })).toBe(s0)

    const atDesk: DayState = { ...s0, staff: { pos: { floor: 'concourse', x: COUNTER_X }, path: [], atCounter: false } }
    const inside = act(atDesk, { type: 'enterCounter' })
    expect(inside.staff.atCounter).toBe(true)
    const issued = act(inside, { type: 'issuePass', choice: req })
    expect(issued.outcomes).toHaveLength(1)
    expect(issued.outcomes[0]).toMatchObject({ taskId: 'pass-test', success: true, slot: 'early' })
    expect(issued.passQueue.waiting).toHaveLength(0)
    // 誰も待っていなければ何もしない
    expect(act(issued, { type: 'issuePass', choice: req })).toBe(issued)
    expect(act(inside, { type: 'leaveCounter' }).staff.atCounter).toBe(false)
  })

  test('leaving the counter keeps the head customer; the wait includes the time away', () => {
    const base = createDay(1)
    const req = { to: '川辺', months: 1, kind: 'commute' } as const
    const pass: PassTask = { id: 'pass-head', kind: 'pass', request: req, arrivedSec: 0, speech: '' }
    let s: DayState = { ...base, passQueue: { waiting: [pass] }, staff: { pos: { floor: 'concourse', x: COUNTER_X }, path: [], atCounter: false } }
    s = act(s, { type: 'enterCounter' })
    expect(s.passQueue.waiting[0].id).toBe('pass-head')
    s = act(s, { type: 'leaveCounter' })
    expect(s.staff.atCounter).toBe(false)
    s = runFor(s, 10, 0.5)
    expect(s.elapsedSec).toBe(10)
    s = act(s, { type: 'enterCounter' })
    expect(s.staff.atCounter).toBe(true)
    expect(s.passQueue.waiting[0].id).toBe('pass-head')
    const issued = act(s, { type: 'issuePass', choice: req })
    expect(issued.outcomes.at(-1)).toMatchObject({ taskId: 'pass-head', success: true, points: PASS_POINTS - 2 * PASS_WAIT_STEP })
  })

  test('quiet-slot arrival rates', () => {
    expect(GUIDE_PER_SEC.early).toBe(0.03)
    expect(GUIDE_PER_SEC.night).toBe(0.035)
    expect(PASS_PER_SEC.night).toBe(0.02)
  })

  test('moveTo walks the staff', () => {
    const s0 = act(createDay(1), { type: 'moveTo', spot: { floor: 'platform', x: 10 } })
    expect(s0.staff.path.length).toBeGreaterThan(0)
    const s1 = runFor(s0, 10)
    expect(s1.staff.pos).toEqual({ floor: 'platform', x: 10 })
  })

  test('score sums outcome points', () => {
    const s = runFor(createDay(2), 900, 0.5)
    expect(score(s)).toBe(s.outcomes.reduce((a, o) => a + o.points, 0))
  })
})
