import type { SlotId } from '../clock'
import { CAR_CENTERS, CAR_LENGTH, STAIR_TOP, doorX, type CarIndex, type DoorIndex } from '../layout'
import type { Rng } from '../rng'
import type { TrainRun } from '../timetable'
import { RUNNER_SPEED, RUNNER_STAIR_M, RUSH_LEAD_SEC, RUSH_POINTS, TRAP_DELAY_SEC, UNATTENDED_OK_CHANCE } from '../tuning'
import type { Outcome, RushTask } from './types'

export function spawnRush(run: TrainRun, rng: Rng, id: string): RushTask {
  return {
    id,
    kind: 'rush',
    runId: run.id,
    car: rng.int(0, CAR_CENTERS.length - 1) as CarIndex,
    door: rng.int(0, 3) as DoorIndex,
    spawnSec: run.departSec - RUSH_LEAD_SEC,
    departSec: run.departSec,
    runnerX: STAIR_TOP.x,
  }
}

/** ホームに上がってから（runnerX から）ドアまでの距離（m）。 */
export function runnerPlatformLeg(t: RushTask): number {
  return Math.abs(doorX(t.car, t.door) - t.runnerX)
}

/** ドアまでの残り距離（m）。階段の途中（RUNNER_STAIR_M 手前）から走り出す。 */
export function runnerDistance(t: RushTask, nowSec: number): number {
  const total = RUNNER_STAIR_M + runnerPlatformLeg(t)
  return Math.max(0, total - RUNNER_SPEED * Math.max(0, nowSec - t.spawnSec))
}

export function canMakeIt(t: RushTask, nowSec: number): boolean {
  return runnerDistance(t, nowSec) / RUNNER_SPEED <= t.departSec - nowSec
}

export function inRushReach(staffX: number, t: RushTask): boolean {
  return Math.abs(staffX - CAR_CENTERS[t.car]) <= CAR_LENGTH / 2
}

export function decideRush(t: RushTask, nowSec: number, d: 'board' | 'stop', slot: SlotId): Outcome {
  const make = canMakeIt(t, nowSec)
  const o = { taskId: t.id, kind: 'rush' as const, slot }
  if (make && d === 'board') return { ...o, points: RUSH_POINTS.correct, success: true, label: '無事に乗せた' }
  if (!make && d === 'stop') return { ...o, points: RUSH_POINTS.correct, success: true, label: '次の電車へ案内' }
  if (make) return { ...o, points: RUSH_POINTS.needlessStop, success: false, label: '乗れたのに止めた' }
  return { ...o, points: RUSH_POINTS.trapped, success: false, label: 'ドアに挟まった', delaySec: TRAP_DELAY_SEC }
}

export function unattendedRush(t: RushTask, rng: Rng, slot: SlotId): Outcome {
  const o = { taskId: t.id, kind: 'rush' as const, slot }
  if (rng.chance(UNATTENDED_OK_CHANCE)) return { ...o, points: RUSH_POINTS.unattendedOk, success: true, label: '自力で乗った' }
  return { ...o, points: RUSH_POINTS.unattendedTrapped, success: false, label: '見ていない間に挟まった', delaySec: TRAP_DELAY_SEC }
}
