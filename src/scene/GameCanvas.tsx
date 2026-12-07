import { PerspectiveCamera } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useRef } from 'react'
import type { PerspectiveCamera as Cam } from 'three'
import { COUNTER_X } from '../core/layout'
import { useGame } from '../store/game'
import {
  DEFAULT_VIEW_W,
  FOV_DEG,
  FRAME_Y,
  PAN_HOLD_SEC,
  PAN_SPEED,
  ZOOM_RATE,
  cameraDistance,
  cameraView,
  clampCamX,
  followStep,
  zoomTarget,
} from './camera'
import { paletteAt } from './palette'
import { People } from './People'
import { Station } from './Station'
import { TaskMarkers } from './TaskMarkers'
import { Trains } from './Trains'

/** 見下ろす角度: 距離に対するカメラの高さの割合（約 5°）。 */
const TILT = 0.09
const CENTER_Y = (FRAME_Y[0] + FRAME_Y[1]) / 2

function staffX(): number | null {
  const day = useGame.getState().day
  if (!day) return null
  return day.staff.atCounter ? COUNTER_X : day.staff.pos.x
}

/**
 * ふだんは幅 42 m を見せて駅員を追いかける。ホイールで駅全体まで引ける。
 * 矢印キーで左右に動かすと、手を離してから 3 秒は追いかけない。
 */
function FollowCamera() {
  const cam = useRef<Cam>(null)
  const size = useThree((s) => s.size)
  const gl = useThree((s) => s.gl)
  const st = useRef({ x: 0, width: DEFAULT_VIEW_W, targetWidth: DEFAULT_VIEW_W, time: 0, manualUntil: 0, ready: false })
  const keys = useRef({ left: false, right: false })

  useEffect(() => {
    const set = (v: boolean) => (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') keys.current.left = v
      if (e.key === 'ArrowRight') keys.current.right = v
    }
    const down = set(true)
    const up = set(false)
    const target = gl.domElement.parentElement ?? gl.domElement
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      st.current.targetWidth = zoomTarget(st.current.targetWidth, e.deltaY)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    target.addEventListener('wheel', wheel, { passive: false })
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      target.removeEventListener('wheel', wheel)
    }
  }, [gl])

  useFrame((_, dt) => {
    const c = cam.current
    if (!c) return
    const s = st.current
    s.time += dt
    const sx = staffX()
    if (!s.ready && sx !== null) {
      s.x = sx
      s.ready = true
    }
    const dir = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0)
    if (dir !== 0) {
      s.x += dir * PAN_SPEED * dt
      s.manualUntil = s.time + PAN_HOLD_SEC
    } else if (s.time >= s.manualUntil && sx !== null) {
      s.x = followStep(s.x, sx, dt)
    }
    s.width = followStep(s.width, s.targetWidth, dt, ZOOM_RATE)
    s.x = clampCamX(s.x, s.width)
    cameraView.x = s.x
    cameraView.width = s.width

    const d = cameraDistance(s.width, size.width / Math.max(1, size.height))
    c.position.set(s.x, CENTER_Y + d * TILT, d)
    c.lookAt(s.x, CENTER_Y, 0)
  })

  return <PerspectiveCamera ref={cam} makeDefault fov={FOV_DEG} position={[0, CENTER_Y, 50]} />
}

export function GameCanvas() {
  const elapsedSec = useGame((s) => Math.floor(s.day?.elapsedSec ?? 0))
  const p = paletteAt(elapsedSec)
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Canvas>
        <Suspense fallback={null}>
          <color attach="background" args={[p.bg]} />
          <FollowCamera />
          <ambientLight intensity={p.ambient} />
          <directionalLight position={[20, 40, 60]} intensity={p.sun} />
          <Station palette={p} elapsedSec={elapsedSec} />
          <Trains />
          <People />
          <TaskMarkers />
        </Suspense>
      </Canvas>
    </div>
  )
}
