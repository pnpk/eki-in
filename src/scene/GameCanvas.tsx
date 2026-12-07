import { PerspectiveCamera } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Suspense, useEffect, useRef } from 'react'
import type { PerspectiveCamera as Cam } from 'three'
import { useGame } from '../store/game'
import { paletteAt } from './palette'
import { People } from './People'
import { Station } from './Station'
import { TaskMarkers } from './TaskMarkers'
import { Trains } from './Trains'

const SCROLL_LIMIT = 15
const SCROLL_SPEED = 20

function ScrollCamera() {
  const cam = useRef<Cam>(null)
  const x = useRef(0)
  const keys = useRef({ left: false, right: false })

  useEffect(() => {
    const set = (v: boolean) => (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') keys.current.left = v
      if (e.key === 'ArrowRight') keys.current.right = v
    }
    const down = set(true)
    const up = set(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  useFrame((_, dt) => {
    const c = cam.current
    if (!c) return
    const dir = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0)
    x.current = Math.max(-SCROLL_LIMIT, Math.min(SCROLL_LIMIT, x.current + dir * SCROLL_SPEED * dt))
    c.position.set(x.current, 9, 75)
    c.lookAt(x.current, 3.5, -3)
  })

  return <PerspectiveCamera ref={cam} makeDefault fov={30} position={[0, 9, 75]} />
}

export function GameCanvas() {
  const elapsedSec = useGame((s) => Math.floor(s.day?.elapsedSec ?? 0))
  const p = paletteAt(elapsedSec)
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Canvas>
        <Suspense fallback={null}>
          <color attach="background" args={[p.bg]} />
          <ScrollCamera />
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
