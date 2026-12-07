import { describe, expect, test } from 'vitest'
import { createRng } from '../../../src/core/rng'
import { CAR_CENTERS, DOOR_OFFSETS, STAIR_TOP, doorX, type CarIndex, type DoorIndex } from '../../../src/core/layout'
import { RUNNER_SPEED, RUSH_LEAD_SEC, RUSH_POINTS, TRAP_DELAY_SEC } from '../../../src/core/tuning'
import { canMakeIt, decideRush, inRushReach, runnerDistance, spawnRush, unattendedRush } from '../../../src/core/tasks/rush'
import type { RushTask } from '../../../src/core/tasks/types'

const base: RushTask = { id: 'r1', kind: 'rush', runId: 'run1', car: 1, door: 3, spawnSec: 100, departSec: 100 + RUSH_LEAD_SEC, runnerX: STAIR_TOP.x }
// 近い: 階段 9.5 m ＋ホーム 1.5 m、遠い: 階段 9.5 m ＋ 3 両目の端のドアまで約 10 m
const near: RushTask = { ...base, car: 1, door: 0, runnerX: doorX(1, 0) - 1.5 }
const far: RushTask = { ...base, car: 2, door: 3, runnerX: STAIR_TOP.x }

describe('rush rules', () => {
  test('fixtures: near makes it, far does not', () => {
    expect(canMakeIt(near, 100)).toBe(true)
    expect(canMakeIt(far, 100)).toBe(false)
  })
  test('board when it can make it scores correct', () => {
    const o = decideRush(near, 100, 'board', 'amRush')
    expect(o).toMatchObject({ taskId: 'r1', kind: 'rush', slot: 'amRush', points: RUSH_POINTS.correct, success: true, label: '無事に乗せた' })
    expect(o.delaySec).toBeUndefined()
  })
  test('stop when it cannot make it scores correct', () => {
    const o = decideRush(far, 100, 'stop', 'midday')
    expect(o).toMatchObject({ points: RUSH_POINTS.correct, success: true, label: '次の電車へ案内' })
    expect(o.delaySec).toBeUndefined()
  })
  test('stop when it could make it is a needless stop', () => {
    const o = decideRush(near, 100, 'stop', 'midday')
    expect(o).toMatchObject({ points: RUSH_POINTS.needlessStop, success: false, label: '乗れたのに止めた' })
    expect(o.delaySec).toBeUndefined()
  })
  test('board when it cannot make it traps', () => {
    const o = decideRush(far, 100, 'board', 'night')
    expect(o).toMatchObject({ points: RUSH_POINTS.trapped, success: false, label: 'ドアに挟まった', delaySec: TRAP_DELAY_SEC })
  })
  test('unattended and lucky: boards on its own', () => {
    const rng = { next: () => 0, int: () => 0, pick: <T,>(xs: readonly T[]) => xs[0], chance: () => true }
    const o = unattendedRush(base, rng, 'early')
    expect(o).toMatchObject({ points: RUSH_POINTS.unattendedOk, success: true, label: '自力で乗った', slot: 'early' })
    expect(o.delaySec).toBeUndefined()
  })
  test('unattended and unlucky: gets trapped', () => {
    const rng = { next: () => 0, int: () => 0, pick: <T,>(xs: readonly T[]) => xs[0], chance: () => false }
    const o = unattendedRush(base, rng, 'early')
    expect(o).toMatchObject({ points: RUSH_POINTS.unattendedTrapped, success: false, label: '見ていない間に挟まった', delaySec: TRAP_DELAY_SEC })
  })
  test('runner closes in at RUNNER_SPEED', () => {
    const t = { ...base, spawnSec: 100, runnerX: STAIR_TOP.x }
    const d0 = runnerDistance(t, 100)
    expect(runnerDistance(t, 101)).toBeCloseTo(d0 - RUNNER_SPEED)
  })
  test('runner stops at the door', () => {
    expect(runnerDistance(base, 1000)).toBe(0)
  })
  test('reach is the whole car', () => {
    expect(inRushReach(CAR_CENTERS[1] + 3, { ...base, car: 1 })).toBe(true)
    expect(inRushReach(CAR_CENTERS[1] + 4, { ...base, car: 1 })).toBe(false)
  })
  test('at spawn, 9 of the 16 doors are makeable, none of them a near thing', () => {
    const reach = RUSH_LEAD_SEC * RUNNER_SPEED
    const all = CAR_CENTERS.flatMap((_, c) => DOOR_OFFSETS.map((_, d) => ({ ...base, car: c as CarIndex, door: d as DoorIndex })))
    expect(all).toHaveLength(16)
    expect(all.filter((t) => canMakeIt(t, t.spawnSec))).toHaveLength(9)
    for (const t of all) expect(Math.abs(runnerDistance(t, t.spawnSec) - reach)).toBeGreaterThanOrEqual(0.35)
  })
  test('spawnRush times itself before departure', () => {
    const run = { id: 'run7', dir: 'up' as const, arriveSec: 50, departSec: 60 }
    const t = spawnRush(run, createRng(1), 'r7')
    expect(t).toMatchObject({ id: 'r7', kind: 'rush', runId: 'run7', departSec: 60, spawnSec: 60 - RUSH_LEAD_SEC, runnerX: STAIR_TOP.x })
    expect([0, 1, 2, 3]).toContain(t.car)
    expect([0, 1, 2, 3]).toContain(t.door)
  })
})
