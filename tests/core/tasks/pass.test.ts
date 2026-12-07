import { describe, expect, test } from 'vitest'
import { createRng } from '../../../src/core/rng'
import { DESTINATIONS } from '../../../src/data/stations'
import { PASS_LEFT, PASS_POINTS, PASS_WAIT_STEP, PASS_WRONG } from '../../../src/core/tuning'
import { expirePasses, issuePass, requestSpeech, spawnPass } from '../../../src/core/tasks/pass'
import type { PassTask } from '../../../src/core/tasks/pass'

let n = 0
function mk(over: { to?: string; months?: 1 | 3 | 6; kind?: 'commute' | 'student'; arrivedSec?: number } = {}): PassTask {
  const request = { to: over.to ?? '桜台', months: over.months ?? 3, kind: over.kind ?? 'commute' }
  n += 1
  return { id: `p${n}`, kind: 'pass', request, arrivedSec: over.arrivedSec ?? 0, speech: requestSpeech(request) }
}

describe('pass counter', () => {
  test('correct pass scores with wait penalty', () => {
    const t = { ...mk(), arrivedSec: 0 }
    const { outcome } = issuePass({ waiting: [t] }, t.request, 12, 'midday')
    expect(outcome!.points).toBe(PASS_POINTS - 2 * PASS_WAIT_STEP)
    expect(outcome!.success).toBe(true)
  })
  test('wrong months is a mistake', () => {
    const t = mk({ months: 3 })
    expect(issuePass({ waiting: [t] }, { ...t.request, months: 6 }, 1, 'midday').outcome!.points).toBe(PASS_WRONG)
  })
  test('leaving and returning keeps the same customer', () => {
    const q = { waiting: [mk(), mk()] }
    expect(issuePass(q, q.waiting[0].request, 30, 'midday').queue.waiting).toEqual([q.waiting[1]])
  })
  test('customers leave after patience runs out', () => {
    const r = expirePasses({ waiting: [mk({ arrivedSec: 0 }), mk({ arrivedSec: 50 })] }, 61, 'midday')
    expect(r.queue.waiting).toHaveLength(1)
    expect(r.outcomes[0].points).toBe(PASS_LEFT)
  })
  test('speech contains everything needed', () => {
    expect(requestSpeech({ to: '桜台', months: 3, kind: 'student' })).toBe('桜台まで、通学定期を3か月でお願いします')
    expect(requestSpeech({ to: '川辺', months: 1, kind: 'commute' })).toBe('川辺まで、通勤定期を1か月でお願いします')
  })
  test('wait penalty floors at minimum', () => {
    const t = mk({ arrivedSec: 0 })
    expect(issuePass({ waiting: [t] }, t.request, 100, 'midday').outcome!.points).toBe(40)
  })
  test('empty queue yields no outcome', () => {
    const q = { waiting: [] }
    const r = issuePass(q, { to: '桜台', months: 1, kind: 'commute' }, 1, 'midday')
    expect(r.queue).toBe(q)
    expect(r.outcome).toBeNull()
  })
  test('exactly at patience does not leave', () => {
    expect(expirePasses({ waiting: [mk({ arrivedSec: 0 })] }, 60, 'midday').queue.waiting).toHaveLength(1)
  })
  test('spawnPass is deterministic and valid', () => {
    const a = spawnPass(createRng(7), 10, 'p')
    expect(a).toEqual(spawnPass(createRng(7), 10, 'p'))
    expect(DESTINATIONS).toContain(a.request.to)
    expect(a.arrivedSec).toBe(10)
    expect(a.speech).toBe(requestSpeech(a.request))
  })
})
