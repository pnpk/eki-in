import { expect, test } from 'vitest'
import { createDay, score, tickDay } from '../../src/core/day'

// 0.05 秒はストアの固定刻み。0.1 秒は以前からの刻み。
test.each([0.05, 0.1])('doing nothing scores between -600 and 0 for seeds 1-5 (dt %s)', (dt) => {
  for (let seed = 1; seed <= 5; seed++) {
    let s = createDay(seed)
    while (!s.ended) s = tickDay(s, dt)
    const total = score(s)
    expect(total, `seed ${seed}`).toBeGreaterThanOrEqual(-600)
    expect(total, `seed ${seed}`).toBeLessThanOrEqual(0)
  }
})
