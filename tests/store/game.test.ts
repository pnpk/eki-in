import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DAY_LENGTH_SEC } from '../../src/core/clock'
import { createDay, type DayState } from '../../src/core/day'
import { COUNTER_X } from '../../src/core/layout'
import type { GuideTask } from '../../src/core/tasks/guide'
import { useGame } from '../../src/store/game'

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
    expect(g().day!.elapsedSec).toBeLessThanOrEqual(0.1)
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
