import { describe, expect, it } from 'vitest'
import { stepCrowd, type Crowd } from '../../src/core/crowd'
import { createRng } from '../../src/core/rng'
import { buildTimetable, trainAt } from '../../src/core/timetable'
import { CROWD_MAX, LAST_TRAIN_DEPART_SEC } from '../../src/core/tuning'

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

  it('boarding removes waiting walkers and alighters appear once per run', () => {
    const arrive = stops[3].arriveSec
    const before = run(1, 0, arrive - 1).c
    const rng = createRng(9)
    const after = stepCrowd(before, arrive, 0.1, rng, trainAt(stops, arrive, {}))
    const again = stepCrowd(after, arrive + 0.1, 0.1, rng, trainAt(stops, arrive + 0.1, {}))
    expect(after.walkers.length).toBeGreaterThan(before.walkers.length)
    expect(again.walkers.length - after.walkers.length).toBeLessThan(after.walkers.length - before.walkers.length)
  })
})
