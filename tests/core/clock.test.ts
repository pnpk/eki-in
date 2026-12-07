import { expect, test } from 'vitest'
import { SLOTS, formatClock, slotAt, stationMinuteAt } from '../../src/core/clock'

test('slot lengths sum to the day', () => expect(SLOTS.reduce((s, x) => s + x.realSec, 0)).toBe(900))
test('slot boundaries', () => {
  expect(slotAt(0)).toBe('early'); expect(slotAt(119.9)).toBe('early'); expect(slotAt(120)).toBe('amRush')
  expect(slotAt(270)).toBe('midday'); expect(slotAt(510)).toBe('pmRush'); expect(slotAt(660)).toBe('night'); expect(slotAt(950)).toBe('night')
})
test('station clock', () => {
  expect(stationMinuteAt(0)).toBe(300)          // 5:00
  expect(stationMinuteAt(120)).toBe(420)        // 7:00
  expect(stationMinuteAt(195)).toBe(495)        // 朝ラッシュの半分 = 8:15
  expect(stationMinuteAt(900)).toBe(1490)       // 0:50
  expect(formatClock(1490)).toBe('0:50'); expect(formatClock(425)).toBe('7:05')
})
