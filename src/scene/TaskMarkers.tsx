import { Html } from '@react-three/drei'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { COUNTER_X, PLATFORM_Y, doorX } from '../core/layout'
import { GUIDE_PATIENCE_SEC, PASS_PATIENCE_SEC, RUSH_LEAD_SEC } from '../core/tuning'
import { useGame } from '../store/game'

/** 残りがこの割合以下で点滅。 */
const URGENT_FRACTION = 0.3
/** 1 秒あたりの再描画回数。 */
const MARKER_HZ = 4
const PLATFORM_MARKER_Z = -1.5
const CONCOURSE_MARKER_Z = 1.5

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
  const { clickTask, clickCounter } = useGame.getState()
  const now = day.elapsedSec
  const queue = day.passQueue.waiting
  const head = queue[0]

  return (
    <>
      {day.rushTasks.map((t) => (
        <Marker
          key={t.id}
          position={[doorX(t.car, t.door), PLATFORM_Y + 2.6, PLATFORM_MARKER_Z]}
          label="駆け込み"
          remaining={(t.departSec - now) / RUSH_LEAD_SEC}
          onClick={() => clickTask(t.id)}
        />
      ))}
      {head && (
        <Marker
          position={[COUNTER_X, 3, -1]}
          label={queue.length > 1 ? `定期券 ×${queue.length}` : '定期券'}
          remaining={1 - (now - head.arrivedSec) / PASS_PATIENCE_SEC}
          onClick={clickCounter}
        />
      )}
      {day.guideTasks.map((t) => (
        <Marker
          key={t.id}
          position={[t.spot.x, 2.6, CONCOURSE_MARKER_Z]}
          label="道案内"
          remaining={1 - (now - t.arrivedSec) / GUIDE_PATIENCE_SEC}
          onClick={() => clickTask(t.id)}
        />
      ))}
    </>
  )
}
