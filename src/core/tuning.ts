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

/** 駆け込み客が出発の何秒前に階段から現れるか。 */
export const RUSH_LEAD_SEC = 6
/** 駆け込み客の走る速さ（m/秒）。 */
export const RUNNER_SPEED = 3
export const RUSH_POINTS = { correct: 100, needlessStop: -10, trapped: -40, unattendedOk: 0, unattendedTrapped: -20 }
/** ドアに挟まったときの遅延（秒）。 */
export const TRAP_DELAY_SEC = 4
/** 誰も対応しなかった駆け込み客が自力で乗れる確率。 */
export const UNATTENDED_OK_CHANCE = 0.5
