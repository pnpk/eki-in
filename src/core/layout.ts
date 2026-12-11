export type Floor = 'platform' | 'concourse'
export type Spot = { floor: Floor; x: number }

export const PLATFORM_Y = 6
export const CONCOURSE_Y = 0
export const FLOOR_X_MIN = -35
export const FLOOR_X_MAX = 35

export const STAIR_TOP: Spot = { floor: 'platform', x: 4 }
export const STAIR_BOTTOM: Spot = { floor: 'concourse', x: 12 }

export const EXIT_X = -32
/** 北口は -X、南口は +X（どちらも改札の外の階）。 */
export const NORTH_EXIT_X = EXIT_X
export const SOUTH_EXIT_X = 32
export const COUNTER_X = -22
export const GATE_XS = [-10, -8, -6, -4, -2]

export const NEAR_TRACK_Z = -5
export const FAR_TRACK_Z = -9.5

export const CAR_LENGTH = 6.9
export const CAR_GAP = 0.3
/** 4 両編成。1 号車が +X（先頭車）、4 号車は向きを変えた先頭車。中心は 0 をはさんで対称（下りは編成ごと回す）。 */
export const CAR_CENTERS = [10.8, 3.6, -3.6, -10.8]
/** 車両中心から各ドア中心まで。1 番が +X 側。どの車両も 3 cm 以内でこの位置。 */
export const DOOR_OFFSETS = [2.53, 0.83, -0.83, -2.53]
export type CarIndex = 0 | 1 | 2 | 3
export type DoorIndex = 0 | 1 | 2 | 3
/** 編成の端（m）。ホームで待つ人はこの内側に立つ。 */
export const TRAIN_HALF_LENGTH = CAR_CENTERS[0] + CAR_LENGTH / 2

export function doorX(car: CarIndex, door: DoorIndex): number {
  return CAR_CENTERS[car] + DOOR_OFFSETS[door]
}

export function floorY(floor: Floor): number {
  return floor === 'platform' ? PLATFORM_Y : CONCOURSE_Y
}

export function snapToWalkable(floor: Floor, x: number): Spot {
  return { floor, x: Math.min(FLOOR_X_MAX, Math.max(FLOOR_X_MIN, x)) }
}

const sameSpot = (a: Spot, b: Spot) => a.floor === b.floor && a.x === b.x

/** from から to までの経由点（from は含まない）。違う床なら階段の上と下を通る。 */
export function pathBetween(from: Spot, to: Spot): Spot[] {
  if (from.floor === to.floor) return [to]
  const stair = from.floor === 'concourse' ? [STAIR_BOTTOM, STAIR_TOP] : [STAIR_TOP, STAIR_BOTTOM]
  return [...stair, to].filter((p, i) => !(i === 0 && sameSpot(p, from)))
}

/** 床と床の間をクリックしたときの境目（m）。これより上はホーム。 */
export const STOREY_SPLIT_Y = 3

/** 画面上の点（ワールド座標 x, y）を、歩ける場所に直す。 */
export function spotFromWorld(x: number, y: number): Spot {
  return snapToWalkable(y >= STOREY_SPLIT_Y ? 'platform' : 'concourse', x)
}
