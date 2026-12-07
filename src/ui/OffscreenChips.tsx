import type { CSSProperties } from 'react'
import { cameraView, offscreenSide } from '../scene/camera'
import { URGENT_FRACTION, clickMarker, markerList, type MarkerInfo } from '../scene/markers'
import { useGame } from '../store/game'
import { DOCK_WIDTH, FONT, useLiveDay } from './style'

const column: CSSProperties = {
  position: 'absolute',
  top: '50%',
  transform: 'translateY(-50%)',
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  pointerEvents: 'none',
  fontFamily: FONT,
  zIndex: 35,
}

function Chip({ m, side }: { m: MarkerInfo; side: 'left' | 'right' }) {
  const urgent = m.remaining <= URGENT_FRACTION
  return (
    <button type="button" className={`edge-chip${urgent ? ' task-marker--urgent' : ''}`} onClick={() => clickMarker(m.target)}>
      {side === 'left' ? `◀ ${m.label}` : `${m.label} ▶`}
    </button>
  )
}

/** 画面の外にある仕事を、左右の端に小さく出す。押すとマーカーと同じく駅員が向かう。 */
export function OffscreenChips() {
  const day = useLiveDay()
  const panelOpen = useGame((s) => s.panel !== null)
  const mapOpen = useGame((s) => s.mapOpen)
  if (!day) return null
  const left: MarkerInfo[] = []
  const right: MarkerInfo[] = []
  for (const m of markerList(day)) {
    const side = offscreenSide(m.position[0], cameraView.x, cameraView.width)
    if (side === 'left') left.push(m)
    if (side === 'right') right.push(m)
  }
  // 右のパネルや左の案内図と重ならないよう、その外側に並べる
  const beside = `calc(${DOCK_WIDTH} + 24px)`
  return (
    <>
      {left.length > 0 && (
        <div style={{ ...column, left: mapOpen ? beside : 12, alignItems: 'flex-start' }}>
          {left.map((m) => <Chip key={m.key} m={m} side="left" />)}
        </div>
      )}
      {right.length > 0 && (
        <div style={{ ...column, right: panelOpen ? beside : 12, alignItems: 'flex-end' }}>
          {right.map((m) => <Chip key={m.key} m={m} side="right" />)}
        </div>
      )}
    </>
  )
}
