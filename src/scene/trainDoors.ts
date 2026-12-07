export type TrainDir = 'up' | 'down'
export type CarIndex = 0 | 1 | 2
export type DoorSide = 'L' | 'R'

/** 3 両目は Y 軸で 180° 回した先頭車。 */
export function carRotated(car: CarIndex): boolean {
  return car === 2
}

/**
 * ホーム側（手前の線路から見て +Z）のドア。L は車両ローカルの +Z。
 * 車両の回転と下り電車の編成ごとの回転が打ち消し合えば L、片方だけなら R。
 */
export function platformDoorSide(dir: TrainDir, car: CarIndex): DoorSide {
  return carRotated(car) !== (dir === 'down') ? 'R' : 'L'
}
