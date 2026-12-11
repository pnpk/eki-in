import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DAY_LENGTH_SEC } from '../../src/core/clock'
import { createDay, type DayState } from '../../src/core/day'
import { CAR_CENTERS, COUNTER_X, doorX } from '../../src/core/layout'
import type { GuideTask } from '../../src/core/tasks/guide'
import { inGuideReach } from '../../src/core/tasks/guide'
import { inRushReach } from '../../src/core/tasks/rush'
import type { RushTask } from '../../src/core/tasks/types'
import { scheduledAt } from '../../src/core/day'
import { GUIDE_QUESTIONS } from '../../src/data/guideMap'
import { FIXED_STEP, frameDt, useGame } from '../../src/store/game'

const g = () => useGame.getState()

function guideAt(id: string, x: number, arrivedSec = 0): GuideTask {
  return { id, kind: 'guide', questionId: 'q', spot: { floor: 'concourse', x }, arrivedSec }
}

function withGuide(task: GuideTask) {
  const day: DayState = { ...g().day!, guideTasks: [task] }
  useGame.setState({ day })
}

function walkUntil(cond: () => boolean, maxTicks = 600) {
  for (let i = 0; i < maxTicks && !cond(); i++) g().tick(0.1)
}

beforeEach(() => {
  g().startDay(1)
})

describe('game store', () => {
  it('starts playing', () => {
    expect(g().screen).toBe('playing')
    expect(g().day?.elapsedSec).toBe(0)
  })

  it('clamps large dt', () => {
    g().tick(30)
    expect(g().day!.elapsedSec).toBeGreaterThan(0)
    expect(g().day!.elapsedSec).toBeLessThanOrEqual(0.1)
  })

  it('advances the day in fixed steps, carrying the remainder', () => {
    expect(FIXED_STEP).toBe(0.05)
    g().tick(0.03)
    expect(g().day!.elapsedSec).toBe(0)
    g().tick(0.03)
    expect(g().day!.elapsedSec).toBeCloseTo(0.05)
    g().tick(0.04)
    expect(g().day!.elapsedSec).toBeCloseTo(0.1)
  })

  it('fast mode allows 10x the clamp', () => {
    useGame.setState({ fast: true })
    g().tick(30)
    expect(g().day!.elapsedSec).toBeGreaterThan(0.1)
    expect(g().day!.elapsedSec).toBeLessThanOrEqual(1.0 + 1e-9)
    useGame.setState({ fast: false })
  })

  it('spawns the same tasks at 60 and 144 fps', () => {
    const run = (fps: number) => {
      g().startDay(42)
      const seen: string[] = []
      while (g().day!.elapsedSec < 120) {
        g().tick(1 / fps)
        const d = g().day!
        for (const t of [...d.rushTasks, ...d.passQueue.waiting, ...d.guideTasks]) {
          const key = `${t.id}@${scheduledAt(t)}`
          if (!seen.includes(key)) seen.push(key)
        }
      }
      return { seen, elapsed: g().day!.elapsedSec }
    }
    const a = run(60)
    const b = run(144)
    expect(a.seen.length).toBeGreaterThan(5)
    expect(b.seen).toEqual(a.seen)
  })

  it('ignores dt <= 0 without consuming rng', () => {
    const before = g().day
    g().tick(0)
    g().tick(-1)
    expect(g().day).toBe(before)
  })

  it('clickTask far away walks then opens panel', () => {
    withGuide(guideAt('guide-x', 20))
    g().clickTask('guide-x')
    expect(g().pendingTaskId).toBe('guide-x')
    expect(g().panel).toBeNull()
    walkUntil(() => g().panel !== null)
    expect(g().panel).toEqual({ kind: 'guide', taskId: 'guide-x' })
    expect(g().pendingTaskId).toBeNull()
  })

  it('clickTask in reach opens the panel immediately', () => {
    withGuide(guideAt('guide-x', -6))
    g().clickTask('guide-x')
    expect(g().panel).toEqual({ kind: 'guide', taskId: 'guide-x' })
    expect(g().pendingTaskId).toBeNull()
  })

  it('opens a pending guide as soon as it is in reach and stops walking', () => {
    withGuide(guideAt('guide-x', 20))
    g().clickTask('guide-x')
    walkUntil(() => g().panel !== null)
    expect(g().panel).toEqual({ kind: 'guide', taskId: 'guide-x' })
    const staff = g().day!.staff
    expect(staff.path).toEqual([])
    expect(staff.pos.x).toBeLessThan(20 - 1)
    const x = staff.pos.x
    g().tick(0.5)
    expect(g().day!.staff.pos.x).toBe(x)
    expect(g().panel).toEqual({ kind: 'guide', taskId: 'guide-x' })
  })

  it('opens a pending rush on entering the car and stops the staff', () => {
    const day = g().day!
    const rush: RushTask = { id: 'rush-x', kind: 'rush', runId: 'tx', car: 0, door: 0, spawnSec: 0, departSec: 500, runnerX: 4 }
    useGame.setState({ day: { ...day, rushTasks: [rush], staff: { pos: { floor: 'platform', x: CAR_CENTERS[2] }, path: [], atCounter: false } } })
    g().clickTask('rush-x')
    expect(g().panel).toBeNull()
    walkUntil(() => g().panel !== null)
    expect(g().panel).toEqual({ kind: 'rush', taskId: 'rush-x' })
    const staff = g().day!.staff
    expect(staff.path).toEqual([])
    expect(inRushReach(staff.pos.x, rush)).toBe(true)
    expect(staff.pos.x).toBeLessThan(doorX(0, 0) - 5)
  })

  it('clicking a guide while walking past it stops the staff, and the answer counts', () => {
    const q = GUIDE_QUESTIONS[0]
    withGuide({ ...guideAt('guide-x', 4), questionId: q.id, arrivedSec: 0 })
    g().clickFloor('concourse', 30)
    walkUntil(() => inGuideReach(g().day!.staff.pos, g().day!.guideTasks[0]))
    expect(g().day!.staff.path.length).toBeGreaterThan(0)
    g().clickTask('guide-x')
    expect(g().panel).toEqual({ kind: 'guide', taskId: 'guide-x' })
    expect(g().day!.staff.path).toEqual([])
    g().tick(0.2)
    expect(g().panel).toEqual({ kind: 'guide', taskId: 'guide-x' })
    g().dispatch({ type: 'answerGuide', taskId: 'guide-x', answerId: q.correctId })
    expect(g().day!.outcomes.find((o) => o.taskId === 'guide-x')).toMatchObject({ success: true })
    expect(g().panel).toBeNull()
  })

  it('closes a guide panel when the task is no longer in reach', () => {
    withGuide(guideAt('guide-x', -6))
    g().clickTask('guide-x')
    expect(g().panel).not.toBeNull()
    useGame.setState({ day: { ...g().day!, staff: { pos: { floor: 'concourse', x: 10 }, path: [], atCounter: false } } })
    g().tick(0.1)
    expect(g().panel).toBeNull()
  })

  it('panel closes when its task expires', () => {
    withGuide(guideAt('guide-x', -6))
    g().clickTask('guide-x')
    expect(g().panel).not.toBeNull()
    useGame.setState({ day: { ...g().day!, elapsedSec: 100, guideTasks: [guideAt('guide-x', -6, 0)] } })
    g().tick(0.1)
    expect(g().panel).toBeNull()
  })

  it('panel closes when the task is resolved by dispatch', () => {
    withGuide(guideAt('guide-x', -6))
    g().clickTask('guide-x')
    g().dispatch({ type: 'answerGuide', taskId: 'guide-x', answerId: 'nope' })
    expect(g().day!.guideTasks).toHaveLength(0)
    expect(g().panel).toBeNull()
  })

  it('pending task that vanishes is just cleared', () => {
    withGuide(guideAt('guide-x', 30))
    g().clickTask('guide-x')
    useGame.setState({ day: { ...g().day!, guideTasks: [] } })
    g().tick(0.1)
    expect(g().pendingTaskId).toBeNull()
    expect(g().panel).toBeNull()
  })

  it('clickCounter walks, enters, and opens the pass panel', () => {
    g().clickCounter()
    expect(g().pendingCounter).toBe(true)
    walkUntil(() => g().panel !== null)
    expect(g().panel).toEqual({ kind: 'pass' })
    expect(g().day!.staff.atCounter).toBe(true)
    expect(g().pendingCounter).toBe(false)
  })

  it('clickCounter when already there opens immediately; leaveCounter closes', () => {
    useGame.setState({ day: { ...g().day!, staff: { ...g().day!.staff, pos: { floor: 'concourse', x: COUNTER_X } } } })
    g().clickCounter()
    expect(g().panel).toEqual({ kind: 'pass' })
    expect(g().day!.staff.atCounter).toBe(true)
    g().leaveCounter()
    expect(g().panel).toBeNull()
    expect(g().day!.staff.atCounter).toBe(false)
  })

  it('while at counter floor clicks are ignored', () => {
    g().clickCounter()
    walkUntil(() => g().day!.staff.atCounter)
    withGuide(guideAt('guide-x', 20))
    const before = g().day
    g().clickFloor('platform', 10)
    g().clickTask('guide-x')
    expect(g().day).toBe(before)
    expect(g().panel).toEqual({ kind: 'pass' })
    expect(g().pendingTaskId).toBeNull()
  })

  it('clickFloor closes the panel and cancels pending', () => {
    withGuide(guideAt('guide-x', 30))
    g().clickTask('guide-x')
    g().clickFloor('concourse', -20)
    expect(g().pendingTaskId).toBeNull()
    expect(g().day!.staff.path).toEqual([{ floor: 'concourse', x: -20 }])
  })

  it('ended day shows report', () => {
    useGame.setState({ day: { ...createDay(1), elapsedSec: DAY_LENGTH_SEC - 0.05 } })
    g().tick(0.1)
    expect(g().screen).toBe('report')
    expect(g().report).not.toBeNull()
    expect(g().panel).toBeNull()
  })
})

describe('guide map', () => {
  it('closes on every screen change, including report and back to playing', () => {
    g().toggleMap()
    expect(g().mapOpen).toBe(true)
    g().toggleMap()
    expect(g().mapOpen).toBe(false)
    g().toggleMap()
    useGame.setState({ day: { ...g().day!, elapsedSec: DAY_LENGTH_SEC - 0.05 } })
    g().tick(0.1)
    expect(g().screen).toBe('report')
    expect(g().mapOpen).toBe(false)
    g().replaySameDay()
    expect(g().screen).toBe('playing')
    expect(g().mapOpen).toBe(false)
    g().toggleMap()
    g().nextDay()
    expect(g().mapOpen).toBe(false)
  })
})

describe('frameDt', () => {
  it('is the real seconds between frames', () => {
    expect(frameDt(1016, 1000, false)).toBeCloseTo(0.016)
  })
  it('is 0 while hidden, on the first frame, or if the clock goes back', () => {
    expect(frameDt(1016, 1000, true)).toBe(0)
    expect(frameDt(1016, null, false)).toBe(0)
    expect(frameDt(900, 1000, false)).toBe(0)
  })
})

describe('replay and next day', () => {
  it('replaySameDay keeps the seed', () => {
    g().startDay(777)
    g().tick(0.1)
    g().replaySameDay()
    expect(g().day!.seed).toBe(777)
    expect(g().day!.elapsedSec).toBe(0)
    expect(g().screen).toBe('playing')
  })

  it('nextDay changes the seed', () => {
    g().startDay(777)
    g().nextDay()
    expect(g().day!.seed).not.toBe(777)
    expect(g().screen).toBe('playing')
  })

  it('nextDay avoids the old seed even when the clock gives the same one', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(555)
    g().startDay(555)
    g().nextDay()
    expect(g().day!.seed).toBe(556)
    now.mockRestore()
  })
})
