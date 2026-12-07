import { slotAt } from './clock'
import {
  CAR_CENTERS,
  DOOR_OFFSETS,
  GATE_XS,
  NORTH_EXIT_X,
  SOUTH_EXIT_X,
  STAIR_BOTTOM,
  STAIR_TOP,
  TRAIN_HALF_LENGTH,
  pathBetween,
  type Spot,
} from './layout'
import type { Rng } from './rng'
import { advanceAlongPath, type StaffPos } from './staff'
import type { trainAt } from './timetable'
import { ALIGHT_PER_STOP, CROWD_IN_PER_SEC, CROWD_MAX, LAST_TRAIN_DEPART_SEC, WALKER_SPEED } from './tuning'

/**
 * mode: in = ホームへ向かう / wait = ホームで待つ / board = ドアへ向かう / out = 降りて出口へ / leave = 終電後に引き返す
 * pos.t は階段の上にいる間だけ持つ。
 */
export type WalkerMode = 'in' | 'wait' | 'board' | 'out' | 'leave'
export type Walker = {
  id: number
  pos: StaffPos
  path: Spot[]
  speed: number
  mode: WalkerMode
  boardRunId?: string
}
export type Crowd = { walkers: Walker[]; nextId: number; alighted?: string[] }
export type TrainNow = ReturnType<typeof trainAt>

export const emptyCrowd = (): Crowd => ({ walkers: [], nextId: 0, alighted: [] })

/** 待つ人は編成の端から 0.5 m 内側までに立つ（ドアが開いたらすぐ乗れるように）。 */
const PLATFORM_MIN_X = -(TRAIN_HALF_LENGTH - 0.5)
const PLATFORM_MAX_X = TRAIN_HALF_LENGTH - 0.5
const EXITS = [NORTH_EXIT_X, SOUTH_EXIT_X]
const ALL_DOOR_XS = CAR_CENTERS.flatMap((c) => DOOR_OFFSETS.map((o) => c + o))

function pathLength(from: Spot, path: Spot[]): number {
  let len = 0
  let p = from
  for (const q of path) {
    len += Math.hypot(q.x - p.x, q.floor === p.floor ? 0 : 6)
    p = q
  }
  return len
}

/** いまの位置から、いちばん近い出口までの経路。階段の途中なら向かい先を経由。 */
function pathToNearestExit(w: Walker): Spot[] {
  const anchor: Spot = w.pos.t !== undefined && w.path.length > 0 ? w.path[0] : w.pos
  const lead = anchor === w.pos ? [] : [anchor]
  const routes = EXITS.map((x) => [...lead, ...pathBetween(anchor, { floor: 'concourse', x })])
  return routes.reduce((best, r) => (pathLength(w.pos, r) < pathLength(w.pos, best) ? r : best))
}

function makeWalker(c: Crowd, rng: Rng, mode: WalkerMode, pos: Spot, path: Spot[]): Walker {
  const speed = WALKER_SPEED.min + rng.next() * (WALKER_SPEED.max - WALKER_SPEED.min)
  return { id: c.nextId++, pos, path, speed, mode }
}

export function stepCrowd(c: Crowd, elapsedSec: number, dt: number, rng: Rng, train: TrainNow): Crowd {
  const next: Crowd = { walkers: [], nextId: c.nextId, alighted: [...(c.alighted ?? [])] }
  const afterLast = elapsedSec > LAST_TRAIN_DEPART_SEC
  const boarding = train?.phase === 'boarding' ? train : null

  // 1. 歩く。着いたら、待つ人は待機、それ以外は消える
  for (const w of c.walkers) {
    let cur: Walker = { ...w, ...advanceAlongPath(w.pos, w.path, w.speed * dt) }
    if (cur.path.length === 0 && w.path.length > 0) {
      if (cur.mode !== 'in') continue
      cur = { ...cur, mode: 'wait' }
    }
    // 2. 終電が出たあと、入ってくる途中・待っている人は引き返す
    if (afterLast && (cur.mode === 'in' || cur.mode === 'wait')) {
      cur = { ...cur, mode: 'leave', path: pathToNearestExit(cur) }
    }
    // 3. ドアが開いている間、待っている人は一番近いドアへ
    if (boarding && cur.mode === 'wait') {
      const x = ALL_DOOR_XS.reduce((b, d) => (Math.abs(d - cur.pos.x) < Math.abs(b - cur.pos.x) ? d : b))
      cur = { ...cur, mode: 'board', boardRunId: boarding.run.id, path: [{ floor: 'platform', x }] }
    }
    next.walkers.push(cur)
  }

  const room = () => CROWD_MAX - next.walkers.length

  // 4. 降りる人: 1 本につき 1 回、ドアが動き出した最初の tick に
  if (train && (train.phase === 'doorsOpening' || train.phase === 'boarding') && !next.alighted!.includes(train.run.id)) {
    next.alighted!.push(train.run.id)
    const n = Math.min(ALIGHT_PER_STOP[slotAt(elapsedSec)], room())
    for (let i = 0; i < n; i++) {
      const from: Spot = { floor: 'platform', x: rng.pick(ALL_DOOR_XS) }
      const gate: Spot = { floor: 'concourse', x: rng.pick(GATE_XS) }
      const exit: Spot = { floor: 'concourse', x: rng.pick(EXITS) }
      next.walkers.push(makeWalker(next, rng, 'out', from, [STAIR_TOP, STAIR_BOTTOM, gate, exit]))
    }
  }

  // 5. 入ってくる人
  if (elapsedSec < LAST_TRAIN_DEPART_SEC) {
    const expected = CROWD_IN_PER_SEC[slotAt(elapsedSec)] * dt
    const whole = Math.floor(expected)
    const n = Math.min(whole + (rng.chance(expected - whole) ? 1 : 0), room())
    for (let i = 0; i < n; i++) {
      const start: Spot = { floor: 'concourse', x: rng.pick(EXITS) }
      const gate: Spot = { floor: 'concourse', x: rng.pick(GATE_XS) }
      const wait: Spot = { floor: 'platform', x: PLATFORM_MIN_X + rng.next() * (PLATFORM_MAX_X - PLATFORM_MIN_X) }
      next.walkers.push(makeWalker(next, rng, 'in', start, [gate, ...pathBetween(gate, wait)]))
    }
  }
  return next
}
