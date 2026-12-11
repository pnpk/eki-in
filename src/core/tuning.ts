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
export const RUSH_LEAD_SEC = 10
/** 駆け込み客の走る速さ（m/秒）。RUSH_LEAD_SEC × RUNNER_SPEED = 17.5 m（間に合う距離）は変えない。 */
export const RUNNER_SPEED = 1.75
/**
 * 駆け込み客は階段の途中、ホームまで 9.5 m 手前から走り出す。
 * 4 両編成（全長 28.5 m）でも 16 か所のドアのうち 9 か所だけが間に合う距離になり、
 * 間に合う・間に合わないの境目にどのドアも 0.35 m 以上の余裕がある。
 */
export const RUNNER_STAIR_M = 9.5
export const RUSH_POINTS = { correct: 100, needlessStop: -10, trapped: -40, unattendedOk: 0, unattendedTrapped: -20 }
/** ドアに挟まったときの遅延（秒）。 */
export const TRAP_DELAY_SEC = 4
/** 誰も対応しなかった駆け込み客が自力で乗れる確率。 */
export const UNATTENDED_OK_CHANCE = 0.5

/** 定期券の窓口。 */
export const PASS_POINTS = 120
/** 5秒待たせるごとの減点。 */
export const PASS_WAIT_STEP = 5
export const PASS_MIN_POINTS = 40
export const PASS_WRONG = -15
export const PASS_LEFT = -10
/** 客が帰るまでの待ち時間（秒）。 */
export const PASS_PATIENCE_SEC = 60
export const PASS_QUEUE_MAX = 5

/** 道案内。 */
export const GUIDE_POINTS = 80
/** 5秒待たせるごとの減点。 */
export const GUIDE_WAIT_STEP = 5
export const GUIDE_MIN_POINTS = 30
export const GUIDE_WRONG = -10
export const GUIDE_LEFT = -5
/** 客が行ってしまうまでの待ち時間（秒）。 */
export const GUIDE_PATIENCE_SEC = 30
/** 声をかけられる距離（m）。 */
export const GUIDE_REACH = 2.5

/** 背景の乗客。 */
export const CROWD_MAX = 120
/** 1 秒あたりに入ってくる人数の期待値。 */
export const CROWD_IN_PER_SEC: Record<SlotId, number> = { early: 0.5, amRush: 4, midday: 0.6, pmRush: 4, night: 0.3 }
/** 1 本の電車から降りる人数。 */
export const ALIGHT_PER_STOP: Record<SlotId, number> = { early: 3, amRush: 20, midday: 4, pmRush: 20, night: 3 }
/** 通行人の歩く速さ（m/秒）。人ごとに範囲から乱数で決める。 */
export const WALKER_SPEED = { min: 1.4, max: 2.0 }

/**
 * 仕事の出方。brief の値（駆け込み 0.2/0.7/0.15/0.7/0.3、定期券 0.03/0.02/0.06/0.02/0.02、道案内 0.02/0.03/0.05/0.03/0.03）を
 * 一律 0.8 倍にした。何もしないときの減点が -600 を超えないようにするため（tests/core/balance.test.ts）。
 * そのうえで静かな時間帯がただの待ち時間にならないよう、早朝・深夜の道案内と深夜の定期券を増やした。
 * 駆け込みは各電車につき 1 回だけ、出発 RUSH_LEAD_SEC 秒前にこの確率で出る。 */
export const RUSH_CHANCE: Record<SlotId, number> = { early: 0.16, amRush: 0.56, midday: 0.12, pmRush: 0.56, night: 0.24 }
/** 定期券の客が 1 秒あたりに来る確率。静かな時間帯ほど多い。 */
export const PASS_PER_SEC: Record<SlotId, number> = { early: 0.024, amRush: 0.016, midday: 0.048, pmRush: 0.016, night: 0.02 }
/** 道案内の客が 1 秒あたりに来る確率。 */
export const GUIDE_PER_SEC: Record<SlotId, number> = { early: 0.03, amRush: 0.024, midday: 0.04, pmRush: 0.024, night: 0.035 }
/** 定期券の窓口が開いている時間（実時間・秒）。 */
export const PASS_OPEN_SEC = 20
export const PASS_CLOSE_SEC = 840
/** 同時に出ている道案内の上限。 */
export const GUIDE_MAX_OPEN = 3

/** 日報の星。total がこれ以上で 2・3。 */
export const STAR_THRESHOLDS = [1500, 3000] as const
