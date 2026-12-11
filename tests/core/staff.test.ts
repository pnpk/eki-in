import { describe, expect, test } from 'vitest'
import { enterCounter, initialStaff, isAt, leaveCounter, moveStaff, staffWorldPosition, stepStaff } from '../../src/core/staff'
import { COUNTER_X, PLATFORM_Y } from '../../src/core/layout'

describe('staff', () => {
  test('walking takes distance / speed', () => {
    let s = moveStaff(initialStaff(), { floor: 'concourse', x: 6 }) // 12 m
    s = stepStaff(s, 1)
    expect(s.pos.x).toBeCloseTo(0)
    s = stepStaff(s, 1.5)
    expect(isAt(s, { floor: 'concourse', x: 6 })).toBe(true)
  })
  test('cannot walk while at the counter', () => {
    let s = stepStaff(moveStaff(initialStaff(), { floor: 'concourse', x: COUNTER_X }), 10)
    s = enterCounter(s)
    expect(s.atCounter).toBe(true)
    expect(moveStaff(s, { floor: 'platform', x: 0 }).path).toEqual([])
    expect(leaveCounter(s).atCounter).toBe(false)
  })
  test('enterCounter does nothing away from the counter', () => {
    expect(enterCounter(initialStaff()).atCounter).toBe(false)
  })
  test('stair segment is walked along the 10 m diagonal and interpolates height', () => {
    // concourse 12 -> stair bottom (12): 0 m, then 10 m stair, then platform 4 -> 4
    let s = stepStaff(moveStaff({ ...initialStaff(), pos: { floor: 'concourse', x: 12 } }, { floor: 'platform', x: 4 }), 5 / 6)
    expect(s.pos.t).toBeCloseTo(0.5)
    expect(s.pos.x).toBeCloseTo(8)
    expect(staffWorldPosition(s)[1]).toBeCloseTo(PLATFORM_Y / 2)
    s = stepStaff(s, 5 / 6)
    expect(isAt(s, { floor: 'platform', x: 4 })).toBe(true)
    expect(s.pos.t).toBeUndefined()
    expect(staffWorldPosition(s)).toEqual([4, PLATFORM_Y])
  })
  test('crossing floors from afar takes walk + stair + walk time', () => {
    let s = moveStaff(initialStaff(), { floor: 'platform', x: 10 }) // 18 + 10 + 6 = 34 m
    s = stepStaff(s, 33 / 6)
    expect(isAt(s, { floor: 'platform', x: 10 }, 0.5)).toBe(false)
    s = stepStaff(s, 1 / 6)
    expect(isAt(s, { floor: 'platform', x: 10 })).toBe(true)
  })
  test('retargeting mid-stair finishes the stair end first', () => {
    let s = stepStaff(moveStaff({ ...initialStaff(), pos: { floor: 'concourse', x: 12 } }, { floor: 'platform', x: 20 }), 5 / 6)
    s = moveStaff(s, { floor: 'concourse', x: 20 })
    s = stepStaff(s, 100)
    expect(isAt(s, { floor: 'concourse', x: 20 })).toBe(true)
  })
})
