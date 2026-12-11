import { describe, expect, it } from 'vitest'
import { stepCrowd, type Crowd } from '../../src/core/crowd'
import { createRng } from '../../src/core/rng'
import { buildTimetable, trainAt } from '../../src/core/timetable'
import { slotAt } from '../../src/core/clock'
import { ALIGHT_PER_STOP, CROWD_MAX, LAST_TRAIN_DEPART_SEC } from '../../src/core/tuning'

const { stops } = buildTimetable()

function run(seed: number, from: number, until: number, c: Crowd = { walkers: [], nextId: 0 }, dt = 0.5) {
  const rng = createRng(seed)
  let max = c.walkers.length
  for (let t = from; t < until; t += dt) {
    c = stepCrowd(c, t, dt, rng, trainAt(stops, t, {}))
    max = Math.max(max, c.walkers.length)
  }
  return { c, max }
}

describe('crowd', () => {
  it('rush is much busier than midday', () => {
    const rush = run(1, 0, 200).c.walkers.length
    const midday = run(1, 0, 400).c.walkers.length
    expect(rush).toBeGreaterThanOrEqual(midday * 3)
  })

  it('never exceeds CROWD_MAX', () => {
    expect(run(1, 0, 900, undefined, 0.25).max).toBeLessThanOrEqual(CROWD_MAX)
  })

  it('empties after the last train', () => {
    for (const seed of [1, 2, 3]) {
      const mid = run(seed, 0, 900).c
      expect(mid.walkers.length).toBeGreaterThan(0)
      expect(run(seed, 900, 960, mid).c.walkers.length).toBe(0)
    }
    expect(LAST_TRAIN_DEPART_SEC).toBeLessThan(900)
  })

  it('waiting walkers head for the nearest door while boarding, then vanish on arrival', () => {
    const t = stops[3].arriveSec + 2
    const train = trainAt(stops, t, {})
    expect(train?.phase).toBe('boarding')
    const waiting = [1, 2, 3].map((id) => ({
      id,
      pos: { floor: 'platform' as const, x: id * 5 },
      path: [],
      speed: 1.5,
      mode: 'wait' as const,
    }))
    const rng = createRng(5)
    // dt=0: 動かず、新しい入場もなし
    const started = stepCrowd({ walkers: waiting, nextId: 10, alighted: [] }, t, 0, rng, train)
    for (const id of [1, 2, 3]) {
      const w = started.walkers.find((x) => x.id === id)!
      expect(w.mode).toBe('board')
      expect(w.boardRunId).toBe(train!.run.id)
      expect(w.path).toHaveLength(1)
    }
    const arrived = stepCrowd(started, t, 60, rng, train)
    expect(arrived.walkers.some((w) => [1, 2, 3].includes(w.id))).toBe(false)
  })

  it('alighters spawn once per run: ALIGHT_PER_STOP on the first tick, none after', () => {
    const run = stops[3]
    const rng = createRng(5)
    const outs = (c: Crowd) => c.walkers.filter((w) => w.mode === 'out').length
    const t1 = run.arriveSec + 0.5
    const train1 = trainAt(stops, t1, {})
    expect(train1?.phase).toBe('doorsOpening')
    const c1 = stepCrowd({ walkers: [], nextId: 0, alighted: [] }, t1, 0, rng, train1)
    expect(outs(c1)).toBe(ALIGHT_PER_STOP[slotAt(t1)])
    const t2 = run.arriveSec + 3
    const train2 = trainAt(stops, t2, {})
    expect(train2?.phase).toBe('boarding')
    const c2 = stepCrowd(c1, t2, 0, rng, train2)
    expect(outs(c2)).toBe(outs(c1))
    // 次の電車にはまた降りる
    const next = stops[4]
    const t3 = next.arriveSec + 0.5
    const c3 = stepCrowd(c2, t3, 0, rng, trainAt(stops, t3, {}))
    expect(outs(c3)).toBe(outs(c2) + ALIGHT_PER_STOP[slotAt(t3)])
  })
})
