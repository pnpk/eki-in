import { describe, expect, test } from 'vitest'
import { createDay, type DayState } from '../../src/core/day'
import { buildReport } from '../../src/core/report'
import type { Outcome } from '../../src/core/tasks/types'
import type { GuideTask } from '../../src/core/tasks/guide'
import type { PassTask } from '../../src/core/tasks/pass'
import type { RushTask } from '../../src/core/tasks/types'

const o = (p: Partial<Outcome> & Pick<Outcome, 'kind' | 'slot' | 'points' | 'success' | 'label'>): Outcome => ({ taskId: 'x', ...p })
const withOutcomes = (outcomes: Outcome[], extra: Partial<DayState> = {}): DayState => ({ ...createDay(1), outcomes, ...extra })

describe('daily report', () => {
  test('report totals match outcomes and groups by slot', () => {
    const outcomes: Outcome[] = [
      o({ kind: 'rush', slot: 'amRush', points: 100, success: true, label: '無事に乗せた' }),
      o({ kind: 'rush', slot: 'amRush', points: -40, success: false, label: 'ドアに挟まった', delaySec: 4 }),
      o({ kind: 'rush', slot: 'pmRush', points: -20, success: false, label: '見ていない間に挟まった', delaySec: 4 }),
      o({ kind: 'rush', slot: 'pmRush', points: -20, success: false, label: '見ていない間に挟まった', delaySec: 4 }),
      o({ kind: 'rush', slot: 'night', points: 0, success: true, label: '自力で乗った' }),
      o({ kind: 'pass', slot: 'midday', points: 120, success: true, label: '定期券を発行' }),
      o({ kind: 'pass', slot: 'midday', points: -15, success: false, label: '定期券の内容を間違えた' }),
      o({ kind: 'pass', slot: 'early', points: -10, success: false, label: '待たせて帰ってしまった' }),
      o({ kind: 'pass', slot: 'early', points: -10, success: false, label: '待たせて帰ってしまった' }),
      o({ kind: 'pass', slot: 'early', points: -10, success: false, label: '待たせて帰ってしまった' }),
      o({ kind: 'guide', slot: 'midday', points: 80, success: true, label: '道案内をした' }),
      o({ kind: 'guide', slot: 'midday', points: -10, success: false, label: '違う道を教えてしまった' }),
      o({ kind: 'guide', slot: 'night', points: -5, success: false, label: '声をかけられずに行ってしまった' }),
    ]
    const rush: RushTask = { id: 'rush-9', kind: 'rush', runId: 't3', car: 0, door: 0, spawnSec: 0, departSec: 6, runnerX: 4 }
    const pass: PassTask = { id: 'pass-9', kind: 'pass', request: { to: 'x', months: 1, kind: 'commute' }, arrivedSec: 0, speech: '' }
    const guide: GuideTask = { id: 'guide-9', kind: 'guide', questionId: 'q', spot: { floor: 'concourse', x: 0 }, arrivedSec: 0 }
    const r = buildReport(withOutcomes(outcomes, { rushTasks: [rush], passQueue: { waiting: [pass, pass] }, guideTasks: [guide] }))

    expect(r.total).toBe(160)
    expect(r.stars).toBe(1)
    expect(r.bySlot).toEqual([
      { slot: 'early', label: '早朝', handled: 0, failed: 3, points: -30 },
      { slot: 'amRush', label: '朝ラッシュ', handled: 1, failed: 1, points: 60 },
      { slot: 'midday', label: '日中', handled: 2, failed: 2, points: 175 },
      { slot: 'pmRush', label: '夕ラッシュ', handled: 0, failed: 2, points: -40 },
      { slot: 'night', label: '深夜', handled: 1, failed: 1, points: -5 },
    ])
    expect(r.bySlot.reduce((a, b) => a + b.points, 0)).toBe(r.total)
    expect(r.rush).toEqual({ ok: 2, failed: 3, delaySec: 12 })
    expect(r.pass).toEqual({ issued: 1, wrong: 1, left: 3 })
    expect(r.guide).toEqual({ answered: 1, wrong: 1, left: 1 })
    expect(r.unhandledAtClose).toBe(4)
    expect(r.highlights).toEqual(['待たせて帰ってしまった ×3', '見ていない間に挟まった ×2', 'ドアに挟まった ×1'])
  })

  test('empty day', () => {
    const r = buildReport(withOutcomes([]))
    expect(r.total).toBe(0)
    expect(r.stars).toBe(1)
    expect(r.highlights).toEqual([])
    expect(r.unhandledAtClose).toBe(0)
    expect(r.bySlot).toHaveLength(5)
  })

  test('stars thresholds', () => {
    const stars = (points: number) =>
      buildReport(withOutcomes([o({ kind: 'pass', slot: 'midday', points, success: true, label: '定期券を発行' })])).stars
    expect(stars(1499)).toBe(1)
    expect(stars(1500)).toBe(2)
    expect(stars(2999)).toBe(2)
    expect(stars(3000)).toBe(3)
  })
})
