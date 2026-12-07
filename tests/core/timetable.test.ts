import { describe, expect, test } from 'vitest'
import { buildTimetable, trainAt } from '../../src/core/timetable'
import { APPROACH_SEC, DOOR_ANIM_SEC, DWELL_SEC, LAST_TRAIN_DEPART_SEC, LEAVE_SEC } from '../../src/core/tuning'

const { stops, passes } = buildTimetable()

describe('timetable', () => {
  test('trains never overlap on the near track', () => {
    for (let i = 1; i < stops.length; i++) expect(stops[i].arriveSec - APPROACH_SEC).toBeGreaterThanOrEqual(stops[i - 1].departSec + LEAVE_SEC)
  })
  test('rush has more trains than midday per second', () => {
    const per = (a: number, b: number) => stops.filter(s => s.arriveSec >= a && s.arriveSec < b).length / (b - a)
    expect(per(120, 270)).toBeGreaterThan(per(270, 510) * 2)
  })
  test('last train departs at the end of the day', () => expect(stops.at(-1)!.departSec).toBe(LAST_TRAIN_DEPART_SEC))
  test('first train arrives at 10s, depart = arrive + dwell', () => {
    expect(stops[0].arriveSec).toBe(10)
    for (const s of stops) expect(s.departSec).toBe(s.arriveSec + DWELL_SEC)
  })
  test('directions alternate', () => expect(stops.slice(0, 4).map(s => s.dir)).toEqual(['up', 'down', 'up', 'down']))
  test('is deterministic', () => expect(buildTimetable()).toEqual({ stops, passes }))
  test('passes are in the gaps between stops', () => {
    for (const p of passes) {
      const clear = stops.every(s => p.atSec < s.arriveSec - APPROACH_SEC || p.atSec > s.departSec + LEAVE_SEC)
      expect(clear).toBe(true)
    }
  })
})

describe('trainAt', () => {
  test('delay keeps doors open longer', () => {
    const r = stops[3]
    expect(trainAt(stops, r.departSec + 1, {})!.phase).not.toBe('boarding')
    expect(trainAt(stops, r.departSec + 1, { [r.id]: 5 })!.phase).toBe('boarding')
  })
  test('phases follow the ruled boundaries', () => {
    const r = stops[0]
    const at = (t: number) => trainAt(stops, t, {})
    expect(at(r.arriveSec - APPROACH_SEC - 0.01)).toBeNull()
    expect(at(r.arriveSec - APPROACH_SEC)!.phase).toBe('approaching')
    expect(at(r.arriveSec)!.phase).toBe('doorsOpening')
    expect(at(r.arriveSec + DOOR_ANIM_SEC)!.phase).toBe('boarding')
    expect(at(r.departSec - DOOR_ANIM_SEC)!.phase).toBe('doorsClosing')
    expect(at(r.departSec)!.phase).toBe('leaving')
    expect(at(r.departSec + LEAVE_SEC)).toBeNull()
  })
  test('phaseT runs 0 to 1 within a phase', () => {
    const r = stops[0]
    expect(trainAt(stops, r.arriveSec - APPROACH_SEC, {})!.phaseT).toBe(0)
    expect(trainAt(stops, r.arriveSec - APPROACH_SEC / 2, {})!.phaseT).toBeCloseTo(0.5)
  })
  test('no train between runs', () => expect(trainAt(stops, 5, {})).toBeNull())
})
