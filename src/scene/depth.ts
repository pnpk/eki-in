/** 奥行き（z）の置き場所。人の描画とクリック面で共有する。 */
export const STAFF_Z = { concourse: 2.7, platform: -0.25 } as const
/** 窓口の中に立つ駅員（カウンターの向こう、腰から上が見える）。 */
export const COUNTER_STAFF_Z = -1.6
export const WALKER_Z = { concourse: [0.2, 2.1], platform: [-3.2, -0.8] } as const
