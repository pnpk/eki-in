import { describe, expect, it } from 'vitest'
import { createRng } from '../../../src/core/rng'
import { GUIDE_PLACES, GUIDE_QUESTIONS } from '../../../src/data/guideMap'
import { answerGuide, expireGuide, guideExpired, inGuideReach, spawnGuide, type GuideTask } from '../../../src/core/tasks/guide'
import { GUIDE_LEFT, GUIDE_MIN_POINTS, GUIDE_PATIENCE_SEC, GUIDE_POINTS, GUIDE_REACH, GUIDE_WRONG } from '../../../src/core/tuning'
import { NORTH_EXIT_X, SOUTH_EXIT_X } from '../../../src/core/layout'

const task = (questionId: string): GuideTask => ({ id: 'g1', kind: 'guide', questionId, spot: { floor: 'concourse', x: -6 }, arrivedSec: 100 })

describe('guide map data', () => {
  it('has 10 places', () => expect(GUIDE_PLACES).toHaveLength(10))
  it('every question has its correct answer among choices', () => {
    for (const q of GUIDE_QUESTIONS) expect(q.answers.map((a) => a.id)).toContain(q.correctId)
  })
  it('transfer questions have 3 options', () => {
    const t = GUIDE_QUESTIONS.filter((q) => !q.id.startsWith('exit-'))
    expect(t).toHaveLength(3)
    for (const q of t) expect(q.answers).toHaveLength(3)
  })
  it('map answers agree with GUIDE_PLACES exits', () => {
    for (const q of GUIDE_QUESTIONS) {
      const p = GUIDE_PLACES.find((x) => x.id === q.placeId)
      expect(p, q.id).toBeDefined()
      const correct = q.answers.find((a) => a.id === q.correctId)!
      expect(correct.text).toContain(p!.exit)
      const other = p!.exit === '北口' ? '南口' : '北口'
      expect(correct.text).not.toContain(other)
    }
  })
})

describe('guide task', () => {
  it('spawns on the concourse at gate or exit spots', () => {
    const rng = createRng(1)
    const xs = new Set<number>()
    for (let i = 0; i < 60; i++) {
      const t = spawnGuide(rng, 5, `g${i}`)
      expect(t.spot.floor).toBe('concourse')
      expect(GUIDE_QUESTIONS.some((q) => q.id === t.questionId)).toBe(true)
      xs.add(t.spot.x)
    }
    expect([...xs].sort((a, b) => a - b)).toEqual([NORTH_EXIT_X + 3, -6, SOUTH_EXIT_X - 3])
  })
  it('correct answer scores', () => {
    const o = answerGuide(task('exit-city-hall'), 'north', 100, 'midday')
    expect(o).toMatchObject({ points: GUIDE_POINTS, success: true, label: '道案内をした', kind: 'guide', taskId: 'g1' })
    expect(answerGuide(task('exit-city-hall'), 'north', 110, 'midday').points).toBe(GUIDE_POINTS - 2 * 5)
    expect(answerGuide(task('exit-city-hall'), 'north', 100 + 29, 'midday').points).toBe(GUIDE_POINTS - 5 * 5)
    expect(answerGuide(task('exit-city-hall'), 'north', 100 + 500, 'midday').points).toBe(GUIDE_MIN_POINTS)
  })
  it('wrong answer is a mistake', () => {
    const o = answerGuide(task('exit-city-hall'), 'south', 100, 'midday')
    expect(o).toMatchObject({ points: GUIDE_WRONG, success: false, label: '違う道を教えてしまった' })
  })
  it('unknown answer id counts as wrong', () => {
    expect(answerGuide(task('exit-city-hall'), 'zzz', 100, 'midday').success).toBe(false)
  })
  it('expires after patience', () => {
    const t = task('exit-city-hall')
    expect(guideExpired(t, 100 + GUIDE_PATIENCE_SEC)).toBe(false)
    expect(guideExpired(t, 100 + GUIDE_PATIENCE_SEC + 0.1)).toBe(true)
    expect(expireGuide(t, 'night')).toMatchObject({ points: GUIDE_LEFT, success: false, label: '声をかけられずに行ってしまった', slot: 'night' })
  })
  it('reach is same floor only', () => {
    const t = task('exit-city-hall')
    expect(inGuideReach({ floor: 'concourse', x: -6 + GUIDE_REACH }, t)).toBe(true)
    expect(inGuideReach({ floor: 'concourse', x: -6 + GUIDE_REACH + 0.1 }, t)).toBe(false)
    expect(inGuideReach({ floor: 'platform', x: -6 }, t)).toBe(false)
  })
})
