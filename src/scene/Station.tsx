import { Html } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import {
  COUNTER_X,
  FAR_TRACK_Z,
  FLOOR_X_MAX,
  FLOOR_X_MIN,
  GATE_XS,
  NEAR_TRACK_Z,
  NORTH_EXIT_X,
  PLATFORM_Y,
  SOUTH_EXIT_X,
  STAIR_BOTTOM,
  STAIR_TOP,
  CONCOURSE_Y,
  type Floor,
} from '../core/layout'
import { useGame } from '../store/game'
import { nightnessAt, type Palette } from './palette'

const WIDTH = FLOOR_X_MAX - FLOOR_X_MIN
const SLAB = 0.5
const ROOF_Y = 13
const BACK_Z = -12

type Props = { palette: Palette; elapsedSec: number }

function FloorBox({ floor, z, depth, palette }: { floor: Floor; z: number; depth: number; palette: Palette }) {
  const clickFloor = useGame((s) => s.clickFloor)
  const y = (floor === 'platform' ? PLATFORM_Y : CONCOURSE_Y) - SLAB / 2
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    clickFloor(floor, e.point.x)
  }
  return (
    <mesh position={[0, y, z]} onPointerDown={onDown}>
      <boxGeometry args={[WIDTH, SLAB, depth]} />
      <meshStandardMaterial color={palette.slab} />
    </mesh>
  )
}

function PlatformEdge({ palette }: { palette: Palette }) {
  return (
    <mesh position={[0, PLATFORM_Y + 0.01, -3.4]}>
      <boxGeometry args={[WIDTH, 0.02, 0.2]} />
      <meshStandardMaterial color={palette.edgeLine} />
    </mesh>
  )
}

function Stair({ palette }: { palette: Palette }) {
  const dx = STAIR_BOTTOM.x - STAIR_TOP.x
  const dy = PLATFORM_Y - CONCOURSE_Y
  const len = Math.hypot(dx, dy)
  return (
    <mesh position={[(STAIR_BOTTOM.x + STAIR_TOP.x) / 2, dy / 2, 1.2]} rotation={[0, 0, Math.atan2(dy, -dx)]}>
      <boxGeometry args={[len, 0.4, 2]} />
      <meshStandardMaterial color={palette.slab} />
    </mesh>
  )
}

function Gates({ palette }: { palette: Palette }) {
  return (
    <>
      {GATE_XS.map((x) => (
        <mesh key={x} position={[x, CONCOURSE_Y + 0.55, 1]}>
          <boxGeometry args={[0.5, 1.1, 1.4]} />
          <meshStandardMaterial color={palette.body} />
        </mesh>
      ))}
    </>
  )
}

function Label({ position, color, children }: { position: [number, number, number]; color: string; children: string }) {
  return (
    <Html position={position} center style={{ pointerEvents: 'none', color, fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', userSelect: 'none' }}>
      {children}
    </Html>
  )
}

function Counter({ palette }: { palette: Palette }) {
  const clickCounter = useGame((s) => s.clickCounter)
  return (
    <group position={[COUNTER_X, CONCOURSE_Y, -1]}>
      <mesh
        position={[0, 1.1, 0]}
        onPointerDown={(e) => {
          e.stopPropagation()
          clickCounter()
        }}
      >
        <boxGeometry args={[4, 2.2, 2]} />
        <meshStandardMaterial color={palette.stripe} />
      </mesh>
      <Label position={[0, 3, 1]} color={palette.person}>
        窓口
      </Label>
    </group>
  )
}

function ExitSign({ x, label, palette }: { x: number; label: string; palette: Palette }) {
  return (
    <Label position={[x, 3.4, -4]} color={palette.person}>
      {label}
    </Label>
  )
}

/** 電車の glb は原点がレール面。上面をレール面（TRACK_TOP_Y）に合わせた暗いバラスト。 */
export const TRACK_TOP_Y = PLATFORM_Y - 1.1
const BALLAST_H = 1
const BALLAST_COLOR = '#2B2A28'

function Tracks() {
  return (
    <>
      {[NEAR_TRACK_Z, FAR_TRACK_Z].map((z) => (
        <mesh key={z} position={[0, TRACK_TOP_Y - BALLAST_H / 2, z]}>
          <boxGeometry args={[WIDTH, BALLAST_H, 3.4]} />
          <meshStandardMaterial color={BALLAST_COLOR} />
        </mesh>
      ))}
    </>
  )
}

function Lamps({ palette, night }: { palette: Palette; night: number }) {
  if (night < 0.5) return null
  const xs = [-24, -8, 8, 24]
  return (
    <>
      {xs.map((x) => (
        <group key={x} position={[x, ROOF_Y - 0.4, -2]}>
          <mesh>
            <boxGeometry args={[2, 0.2, 0.6]} />
            <meshStandardMaterial color={palette.lamp} emissive={palette.lamp} emissiveIntensity={1.5} />
          </mesh>
          <pointLight color={palette.lamp} intensity={600} distance={30} position={[0, -1, 0]} />
        </group>
      ))}
    </>
  )
}

export function Station({ palette, elapsedSec }: Props) {
  return (
    <group>
      <FloorBox floor="concourse" z={-1} depth={8} palette={palette} />
      <FloorBox floor="platform" z={-1.75} depth={3.5} palette={palette} />
      <PlatformEdge palette={palette} />
      <Tracks />
      <Stair palette={palette} />
      <Gates palette={palette} />
      <Counter palette={palette} />
      <ExitSign x={NORTH_EXIT_X} label="北口" palette={palette} />
      <ExitSign x={SOUTH_EXIT_X} label="南口" palette={palette} />
      <mesh position={[0, ROOF_Y, -4]}>
        <boxGeometry args={[WIDTH + 2, 0.6, 18]} />
        <meshStandardMaterial color={palette.roof} />
      </mesh>
      <mesh position={[0, ROOF_Y / 2, BACK_Z]}>
        <boxGeometry args={[WIDTH + 2, ROOF_Y, 0.4]} />
        <meshStandardMaterial color={palette.slab} />
      </mesh>
      <Lamps palette={palette} night={nightnessAt(elapsedSec)} />
    </group>
  )
}
