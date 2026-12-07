import { describe, expect, it } from 'vitest'
import { createDay, type DayState } from '../../src/core/day'
import { COUNTER_X, doorX } from '../../src/core/layout'
import { markerList } from '../../src/scene/markers'

describe('markerList', () => {
  it('lists rush, pass and guide markers with their click targets', () => {
    const base = createDay(1)
    const day: DayState = {
      ...base,
      elapsedSec: 10,
      rushTasks: [{ id: 'rush-1', kind: 'rush', runId: 't0', car: 1, door: 2, spawnSec: 8, departSec: 18, runnerX: 4 }],
      passQueue: { waiting: [{ id: 'pass-2', kind: 'pass', request: { to: '川辺', months: 1, kind: 'commute' }, arrivedSec: 4, speech: '' }] },
      guideTasks: [{ id: 'guide-3', kind: 'guide', questionId: 'q', spot: { floor: 'concourse', x: -6 }, arrivedSec: 9 }],
    }
    const ms = markerList(day)
    expect(ms.map((m) => m.label)).toEqual(['駆け込み', '定期券', '道案内'])
    expect(ms[0]).toMatchObject({ key: 'rush-1', target: { kind: 'task', id: 'rush-1' } })
    expect(ms[0].position[0]).toBeCloseTo(doorX(1, 2))
    expect(ms[0].remaining).toBeCloseTo(0.8)
    expect(ms[1]).toMatchObject({ key: 'pass', position: [COUNTER_X, 4.2, 0], target: { kind: 'counter' } })
    expect(ms[2]).toMatchObject({ key: 'guide-3', target: { kind: 'task', id: 'guide-3' } })
  })
})

describe('clickMarker', () => {
  it('routes tasks to clickTask and the counter to clickCounter', async () => {
    const { useGame } = await import('../../src/store/game')
    const { clickMarker } = await import('../../src/scene/markers')
    const { vi } = await import('vitest')
    const clickTask = vi.fn()
    const clickCounter = vi.fn()
    useGame.setState({ clickTask, clickCounter })
    clickMarker({ kind: 'task', id: 'guide-1' })
    clickMarker({ kind: 'counter' })
    expect(clickTask).toHaveBeenCalledWith('guide-1')
    expect(clickCounter).toHaveBeenCalledTimes(1)
  })
})
