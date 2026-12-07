import { COUNTER_X, CONCOURSE_Y, PLATFORM_Y, floorY, pathBetween, type Spot } from './layout'
import { STAFF_SPEED } from './tuning'

/** t: 階段の上を移動中だけ持つ。0 = 下、1 = 上。そのとき x は直線補間済み、floor は向かう先の床。 */
export type StaffPos = Spot & { t?: number }
export type StaffState = { pos: StaffPos; path: Spot[]; atCounter: boolean }

export function initialStaff(): StaffState {
  return { pos: { floor: 'concourse', x: -6 }, path: [], atCounter: false }
}

export function isAt(s: StaffState, spot: Spot, tol = 0.5): boolean {
  return s.pos.t === undefined && s.pos.floor === spot.floor && Math.abs(s.pos.x - spot.x) <= tol
}

function currentY(p: StaffPos): number {
  return p.t === undefined ? floorY(p.floor) : CONCOURSE_Y + p.t * (PLATFORM_Y - CONCOURSE_Y)
}

export function moveStaff(s: StaffState, target: Spot): StaffState {
  if (s.atCounter) return s
  if (s.pos.t !== undefined && s.path.length > 0) {
    // 階段の途中: いまの向かい先まで行ってから経路を引き直す
    const anchor = s.path[0]
    return { ...s, path: [anchor, ...pathBetween(anchor, target)] }
  }
  return { ...s, path: pathBetween(s.pos, target) }
}

/** 経路 path を budget(m) だけ進める。階段の上では t を持つ。駅員と通行人で共有。 */
export function advanceAlongPath(start: StaffPos, route: Spot[], distance: number): { pos: StaffPos; path: Spot[] } {
  let pos = start
  let path = route
  let budget = distance
  while (path.length > 0) {
    const next = path[0]
    const y0 = currentY(pos)
    const dx = next.x - pos.x
    const dy = floorY(next.floor) - y0
    const dist = Math.hypot(dx, dy)
    if (dist <= budget) {
      budget -= dist
      pos = { floor: next.floor, x: next.x }
      path = path.slice(1)
      continue
    }
    const f = budget / dist
    const x = pos.x + dx * f
    if (dy === 0) {
      pos = { floor: next.floor, x }
    } else {
      pos = { floor: next.floor, x, t: (y0 + dy * f - CONCOURSE_Y) / (PLATFORM_Y - CONCOURSE_Y) }
    }
    break
  }
  return { pos, path }
}

/** その場で止まる。階段の途中では止まらない（床に着くまで歩く）。 */
export function stopStaff(s: StaffState): StaffState {
  return s.path.length === 0 || s.pos.t !== undefined ? s : { ...s, path: [] }
}

export function stepStaff(s: StaffState, dt: number): StaffState {
  if (s.atCounter || s.path.length === 0) return s
  return { ...s, ...advanceAlongPath(s.pos, s.path, STAFF_SPEED * dt) }
}

export function enterCounter(s: StaffState): StaffState {
  return isAt(s, { floor: 'concourse', x: COUNTER_X }) ? { ...s, atCounter: true, path: [] } : s
}

export function leaveCounter(s: StaffState): StaffState {
  return { ...s, atCounter: false }
}

/** scene 用。[x, y]（y は階段の上では床の間を補間）。 */
export function staffWorldPosition(s: StaffState): [number, number] {
  return [s.pos.x, currentY(s.pos)]
}
