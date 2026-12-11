import { describe, expect, test } from 'vitest'
import { act, createDay, scheduledAt, tickDay, type DayState, type Scheduled } from '../../src/core/day'
import { inRushReach } from '../../src/core/tasks/rush'
import { CAR_CENTERS } from '../../src/core/layout'
import { PASS_OPEN_SEC, RUNNER_SPEED, RUSH_LEAD_SEC } from '../../src/core/tuning'

type Spawned = { id: string; kind: string; at: number }

/** dt ごとに進め、新しく現れた仕事を（id・種類・時刻）で記録する。before は毎 tick の前に呼ぶ操作。 */
function spawnedTasks(seed: number, dt: number, before?: (s: DayState) => DayState): { list: Spawned[]; tasks: Scheduled[]; end: DayState } {
  let s = createDay(seed)
  const seen = new Set<string>()
  const list: Spawned[] = []
  const tasks: Scheduled[] = []
  while (!s.ended) {
    if (before) s = before(s)
    s = tickDay(s, dt)
    for (const t of [...s.rushTasks, ...s.passQueue.waiting, ...s.guideTasks]) {
      if (seen.has(t.id)) continue
      seen.add(t.id)
      list.push({ id: t.id, kind: t.kind, at: scheduledAt(t) })
      tasks.push(t)
    }
  }
  return { list, tasks, end: s }
}

describe('day schedule', () => {
  test('is built up front, sorted by time, with unique kind-number ids', () => {
    const { schedule } = createDay(4)
    expect(schedule.length).toBeGreaterThan(50)
    const times = schedule.map(scheduledAt)
    expect([...times].sort((a, b) => a - b)).toEqual(times)
    const ids = schedule.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const t of schedule) expect(t.id).toMatch(new RegExp(`^${t.kind}-\\d+$`))
    expect(createDay(4).schedule).toEqual(schedule)
  })

  test('starts with a guide near the staff at 5 s and a pass customer at 20 s', () => {
    for (const seed of [1, 2, 3]) {
      const { schedule, staff } = createDay(seed)
      const guide = schedule.find((t) => t.kind === 'guide')!
      expect(scheduledAt(guide)).toBe(5)
      expect(guide.kind === 'guide' && guide.spot).toEqual({ floor: 'concourse', x: staff.pos.x })
      const pass = schedule.find((t) => t.kind === 'pass')!
      expect(scheduledAt(pass)).toBe(PASS_OPEN_SEC)
      expect(PASS_OPEN_SEC).toBe(20)
    }
  })

  test('the scripted tasks really appear', () => {
    let s = createDay(1)
    while (s.elapsedSec < 5.05) s = tickDay(s, 0.05)
    expect(s.guideTasks.map((t) => t.arrivedSec)).toContain(5)
    while (s.elapsedSec < 20.05) s = tickDay(s, 0.05)
    expect(s.passQueue.waiting.map((t) => t.arrivedSec)).toContain(20)
  })

  test('the same seed spawns the same tasks at 1/60 and 1/144', () => {
    const a = spawnedTasks(9, 1 / 60)
    const b = spawnedTasks(9, 1 / 144)
    expect(a.list.length).toBeGreaterThan(50)
    expect(b.list).toEqual(a.list)
  })

  test('player actions that do not clear tasks do not shift the schedule; resolving rushes does not either', () => {
    const idle = spawnedTasks(3, 0.05)
    // 行ったり来たりしながら、届く駆け込みには全部「次の電車へ」と答える（放置の乱数を使わなくなる）
    let n = 0
    const busy = spawnedTasks(3, 0.05, (s) => {
      n++
      if (n % 400 === 0) s = act(s, { type: 'moveTo', spot: { floor: 'platform', x: n % 800 === 0 ? CAR_CENTERS[0] : CAR_CENTERS[2] } })
      for (const t of s.rushTasks) {
        if (s.staff.pos.t === undefined && s.staff.pos.floor === 'platform' && inRushReach(s.staff.pos.x, t)) {
          s = act(s, { type: 'rushDecide', taskId: t.id, decision: 'stop' })
        }
      }
      return s
    })
    expect(busy.end.outcomes.filter((o) => o.kind === 'rush' && (o.label === '次の電車へ案内' || o.label === '乗れたのに止めた')).length).toBeGreaterThan(0)
    expect(busy.list).toEqual(idle.list)
  })

  test('every spawned task is exactly its schedule entry, even when the player clears tasks', () => {
    const day = createDay(2)
    const byId = new Map(day.schedule.map((t) => [t.id, t]))
    const { tasks } = spawnedTasks(2, 0.05, (s) => {
      const g = s.guideTasks[0]
      return g ? act({ ...s, staff: { pos: { ...g.spot }, path: [], atCounter: false } }, { type: 'answerGuide', taskId: g.id, answerId: 'x' }) : s
    })
    expect(tasks.length).toBeGreaterThan(50)
    for (const t of tasks) expect(t).toEqual(byId.get(t.id))
  })
})

describe('rush tuning', () => {
  test('lead and runner speed keep the reachable distance at 17.5 m', () => {
    expect(RUSH_LEAD_SEC).toBe(10)
    expect(RUNNER_SPEED).toBe(1.75)
    expect(RUSH_LEAD_SEC * RUNNER_SPEED).toBeCloseTo(17.5)
  })
})
