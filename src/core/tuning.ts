import type { SlotId } from './clock'

/** 駅員の歩く速さ（m/秒）。階段も同じ。 */
export const STAFF_SPEED = 6

/** 時間帯ごとの電車の到着間隔（秒）。 */
export const HEADWAY_SEC: Record<SlotId, number> = { early: 30, amRush: 16, midday: 40, pmRush: 16, night: 45 }
/** ドアが開いている時間（秒）。 */
export const DWELL_SEC = 8
export const APPROACH_SEC = 3
export const LEAVE_SEC = 3
export const DOOR_ANIM_SEC = 1
/** 終電の出発時刻（実時間・秒）。 */
export const LAST_TRAIN_DEPART_SEC = 890
