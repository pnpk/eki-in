import { expect, test } from 'vitest'
import { createDay, score, tickDay } from '../../src/core/day'

test('doing nothing scores between -600 and 0 for seeds 1-5', () => {
  for (let seed = 1; seed <= 5; seed++) {
    let s = createDay(seed)
    while (!s.ended) s = tickDay(s, 0.1)
    const total = score(s)
    expect(total, `seed ${seed}`).toBeGreaterThanOrEqual(-600)
    expect(total, `seed ${seed}`).toBeLessThanOrEqual(0)
  }
})
