import { Html } from '@react-three/drei'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useGame } from '../store/game'
import { URGENT_FRACTION, clickMarker, markerList } from './markers'

/** 1 秒あたりの再描画回数。 */
const MARKER_HZ = 4

type MarkerProps = {
  position: [number, number, number]
  label: string
  remaining: number
  onClick(): void
}

function Marker({ position, label, remaining, onClick }: MarkerProps) {
  // 床は pointerdown で反応するので、ここで止めないと clickFloor が予約を消してしまう
  const onDown = (e: ReactPointerEvent) => {
    e.stopPropagation()
    onClick()
  }
  const urgent = remaining <= URGENT_FRACTION
  return (
    <Html position={position} zIndexRange={[20, 10]}>
      <button type="button" className={`task-marker${urgent ? ' task-marker--urgent' : ''}`} onPointerDown={onDown}>
        <span className="task-marker__icon">！</span>
        <span className="task-marker__label">{label}</span>
      </button>
    </Html>
  )
}

export function TaskMarkers() {
  // 4 Hz に丸めた時刻だけを購読し、中身は getState から読む
  useGame((s) => Math.floor((s.day?.elapsedSec ?? 0) * MARKER_HZ))
  const day = useGame.getState().day
  if (!day) return null
  return (
    <>
      {markerList(day).map((m) => (
        <Marker key={m.key} position={m.position} label={m.label} remaining={m.remaining} onClick={() => clickMarker(m.target)} />
      ))}
    </>
  )
}
