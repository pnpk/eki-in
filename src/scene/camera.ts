import { FLOOR_X_MAX } from '../core/layout'

/** ふだん見せる幅（m）。駅員を追いかける。 */
export const DEFAULT_VIEW_W = 42
/** ホイールで引いたときの幅（m）。駅の端から端まで。 */
export const FULL_VIEW_W = FLOOR_X_MAX * 2
/** 少なくとも見せる高さ（m）: コンコースの床下からホームの屋根まで。 */
export const FRAME_Y: readonly [number, number] = [-0.6, 10.3]
export const FOV_DEG = 30
/** 追いかける速さ（1/秒）。 */
export const FOLLOW_RATE = 4
/** ズームが目標に寄る速さ（1/秒）。 */
export const ZOOM_RATE = 8
/** 矢印キーで動かす速さ（m/秒）と、手を離してから追いかけを止めておく時間（秒）。 */
export const PAN_SPEED = 20
export const PAN_HOLD_SEC = 3
/** ホイール 1 ノッチ（deltaY 100）で幅が約 15% 変わる。 */
const WHEEL_SCALE = 0.0014
/** 画面の端からこの距離（m）より外のマーカーは端に寄せて出す。 */
const EDGE_MARGIN = 1

/** 見える範囲が ±FLOOR_X_MAX の中に収まるように camX を切る。 */
export function clampCamX(x: number, viewWidth: number): number {
  const limit = Math.max(0, FLOOR_X_MAX - viewWidth / 2)
  if (limit === 0) return 0
  return Math.min(limit, Math.max(-limit, x))
}

/** cur を target へ、毎秒 rate の割合で近づける（フレームの長さによらない）。 */
export function followStep(cur: number, target: number, dt: number, rate = FOLLOW_RATE): number {
  if (dt <= 0 || cur === target) return cur
  return cur + (target - cur) * (1 - Math.exp(-rate * dt))
}

/** 幅 viewWidth が入り、高さ FRAME_Y も必ず入るカメラの距離（z=0 の面まで）。 */
export function cameraDistance(viewWidth: number, aspect: number, fovDeg = FOV_DEG): number {
  const height = Math.max(viewWidth / aspect, FRAME_Y[1] - FRAME_Y[0])
  return height / (2 * Math.tan((fovDeg * Math.PI) / 360))
}

/** ホイールの deltaY から次のズームの目標幅。 */
export function zoomTarget(width: number, deltaY: number): number {
  return Math.min(FULL_VIEW_W, Math.max(DEFAULT_VIEW_W, width * Math.exp(deltaY * WHEEL_SCALE)))
}

/** x が見える範囲の左右どちらの外にあるか。中なら null。 */
export function offscreenSide(x: number, camX: number, viewWidth: number): 'left' | 'right' | null {
  const half = viewWidth / 2 - EDGE_MARGIN
  if (x > camX + half) return 'right'
  if (x < camX - half) return 'left'
  return null
}

/** いまのカメラ。シーンが毎フレーム書き、画面端の表示（DOM）が読む。 */
export const cameraView = { x: 0, width: DEFAULT_VIEW_W }
