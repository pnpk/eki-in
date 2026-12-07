import type { CSSProperties } from 'react'
import { useGame } from '../store/game'
import type { DayState } from '../core/day'

export const FONT = "'Hiragino Sans', 'Noto Sans JP', sans-serif"
export const ACCENT = '#E07A1F'
export const TEXT = '#1E2328'
/** 1 秒あたりの再描画回数。TaskMarkers と同じ考え方。 */
const LIVE_HZ = 4

/** hz に丸めた時刻に加え、仕事の顔ぶれ（窓口の先頭の客・駆け込み・道案内の id）が変わったらすぐ再描画する。中身は getState から読む。 */
export function useLiveDay(hz = LIVE_HZ): DayState | null {
  useGame((s) => {
    const d = s.day
    if (!d) return '0'
    const ids = [d.passQueue.waiting[0]?.id ?? '', ...d.rushTasks.map((t) => t.id), '|', ...d.guideTasks.map((t) => t.id)]
    return `${Math.floor(d.elapsedSec * hz)}/${ids.join(',')}`
  })
  return useGame.getState().day
}

/** 仕事のパネルを置く右側の列の幅。 */
export const DOCK_WIDTH = 'min(380px, 35vw)'

/** 右側に置く外枠。枠自体はクリックを通し、中の箱だけ受ける。 */
export const dock: CSSProperties = {
  position: 'absolute',
  top: 72,
  right: 12,
  bottom: 12,
  width: DOCK_WIDTH,
  display: 'flex',
  flexDirection: 'column',
  pointerEvents: 'none',
  fontFamily: FONT,
  color: TEXT,
  zIndex: 30,
}

/** 左側に置く外枠（案内図）。 */
export const leftDock: CSSProperties = { ...dock, right: 'auto', left: 12, bottom: 'auto', maxHeight: 'calc(100vh - 84px)', zIndex: 40 }

export const box: CSSProperties = {
  pointerEvents: 'auto',
  background: '#fff',
  borderRadius: 16,
  padding: 16,
  maxHeight: '100%',
  overflowY: 'auto',
  boxSizing: 'border-box',
  boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
}

export function btn(active = false, primary = false, disabled = false): CSSProperties {
  return {
    minHeight: 44,
    padding: '8px 16px',
    borderRadius: 10,
    border: `2px solid ${ACCENT}`,
    background: active || primary ? ACCENT : '#fff',
    color: active || primary ? '#fff' : TEXT,
    font: 'inherit',
    fontWeight: 700,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.4 : 1,
  }
}

export const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8 }
