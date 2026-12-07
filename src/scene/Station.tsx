import { Html } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useMemo } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'
import {
  COUNTER_X,
  FAR_TRACK_Z,
  FLOOR_X_MAX,
  FLOOR_X_MIN,
  GATE_XS,
  NEAR_TRACK_Z,
  PLATFORM_Y,
  STAIR_BOTTOM,
  STAIR_TOP,
  CONCOURSE_Y,
  spotFromWorld,
  type Floor,
} from '../core/layout'
import { useGame } from '../store/game'
import { COUNTER_STAFF_Z, STAFF_Z } from './depth'
import { nightnessAt, type Palette } from './palette'

const WIDTH = FLOOR_X_MAX - FLOOR_X_MIN
const SLAB = 0.5
const ROOF_Y = 10
const BACK_Z = -12
const SIGN_BG = '#1E2430'
/** 出口の看板（北口は -X、南口は +X）。 */
const EXIT_SIGN_X = 31
/** クリック面の高さの区切り（m）。コンコースは 0〜5.5、ホームは 5.5〜10。 */
const PLANE_SPLIT_Y = 5.5
const PLANE_TOP_Y = 10
/** 窓口の部品に付ける印。床のクリック面はこれを見たら窓口に譲る。 */
const COUNTER_TAG = { counter: true }

type Props = { palette: Palette; elapsedSec: number }

function FloorBox({ floor, z, depth, palette }: { floor: Floor; z: number; depth: number; palette: Palette }) {
  const y = (floor === 'platform' ? PLATFORM_Y : CONCOURSE_Y) - SLAB / 2
  return (
    <mesh position={[0, y, z]}>
      <boxGeometry args={[WIDTH, SLAB, depth]} />
      <meshStandardMaterial color={palette.slab} />
    </mesh>
  )
}

/** 階ごとの透明なクリック面（駅員の奥行き）。床より上や壁をクリックしても、その階へ歩く。 */
function ClickPlane({ y0, y1, z }: { y0: number; y1: number; z: number }) {
  const clickFloor = useGame((s) => s.clickFloor)
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    // 手前の面が先に受けるので、窓口に当たっていたらそちらに任せる
    if (e.intersections.some((i) => i.object.userData.counter)) return
    e.stopPropagation()
    const spot = spotFromWorld(e.point.x, e.point.y)
    clickFloor(spot.floor, spot.x)
  }
  return (
    <mesh position={[0, (y0 + y1) / 2, z]} onPointerDown={onDown}>
      <planeGeometry args={[WIDTH, y1 - y0]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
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

/** 出口の看板。Html で板の形にする（文字の大きさは画面で一定）。 */
function Signboard({ position, children }: { position: [number, number, number]; children: string }) {
  return (
    <Html
      position={position}
      center
      zIndexRange={[5, 0]}
      style={{
        pointerEvents: 'none',
        userSelect: 'none',
        whiteSpace: 'nowrap',
        color: '#E8C547',
        background: SIGN_BG,
        fontSize: 18,
        fontWeight: 700,
        padding: '3px 10px',
        borderRadius: 4,
      }}
    >
      {children}
    </Html>
  )
}

/** 看板の文字を描いたテクスチャ（2.2 × 0.55 の板に貼る）。drei の Text は CDN からフォントを取るので使わない。 */
function plateTexture(text: string, color: string): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 440
  canvas.height = 110
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = SIGN_BG
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = color
    ctx.font = "700 64px 'Hiragino Sans', 'Noto Sans JP', sans-serif"
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 4)
  }
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/** 開いた窓口: 手前のカウンター、奥の壁、ひさしと看板。駅員はカウンターの向こう（z ≈ -1.6）に立つ。 */
function Counter({ palette }: { palette: Palette }) {
  const clickCounter = useGame((s) => s.clickCounter)
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    clickCounter()
  }
  const signTexture = useMemo(() => plateTexture('窓口', '#FFFFFF'), [])
  const backZ = COUNTER_STAFF_Z - 0.7
  const frontZ = COUNTER_STAFF_Z + 0.6
  const canopyY = 2.6
  return (
    <group position={[COUNTER_X, CONCOURSE_Y, 0]}>
      <mesh position={[0, 0.5, frontZ]} userData={COUNTER_TAG} onPointerDown={onDown}>
        <boxGeometry args={[4, 1.0, 0.4]} />
        <meshStandardMaterial color={palette.stripe} />
      </mesh>
      <mesh position={[0, 1.3, backZ]} userData={COUNTER_TAG} onPointerDown={onDown}>
        <boxGeometry args={[4, 2.6, 0.2]} />
        <meshStandardMaterial color={palette.body} />
      </mesh>
      <mesh position={[0, canopyY, (backZ + frontZ) / 2]} userData={COUNTER_TAG} onPointerDown={onDown}>
        <boxGeometry args={[4.4, 0.15, frontZ - backZ + 0.4]} />
        <meshStandardMaterial color={palette.stripe} />
      </mesh>
      <mesh position={[0, canopyY + 0.4, frontZ + 0.2]} userData={COUNTER_TAG} onPointerDown={onDown}>
        <boxGeometry args={[2.2, 0.55, 0.05]} />
        <meshBasicMaterial color={SIGN_BG} />
      </mesh>
      <mesh position={[0, canopyY + 0.4, frontZ + 0.23]} userData={COUNTER_TAG} onPointerDown={onDown}>
        <planeGeometry args={[2.2, 0.55]} />
        <meshBasicMaterial map={signTexture} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 電車の glb は原点がレール面。上面をレール面（TRACK_TOP_Y）に合わせたバラスト。 */
export const TRACK_TOP_Y = PLATFORM_Y - 0.9
const BALLAST_H = 0.4

function Tracks({ palette }: { palette: Palette }) {
  return (
    <>
      {[NEAR_TRACK_Z, FAR_TRACK_Z].map((z) => (
        <mesh key={z} position={[0, TRACK_TOP_Y - BALLAST_H / 2, z]}>
          <boxGeometry args={[WIDTH, BALLAST_H, 3.4]} />
          <meshStandardMaterial color={palette.ballast} />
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
      <ClickPlane y0={CONCOURSE_Y} y1={PLANE_SPLIT_Y} z={STAFF_Z.concourse} />
      <ClickPlane y0={PLANE_SPLIT_Y} y1={PLANE_TOP_Y} z={STAFF_Z.platform} />
      <PlatformEdge palette={palette} />
      <Tracks palette={palette} />
      <Stair palette={palette} />
      <Gates palette={palette} />
      <Counter palette={palette} />
      <Signboard position={[-EXIT_SIGN_X, 3.2, -3.4]}>
        ← 北口
      </Signboard>
      <Signboard position={[EXIT_SIGN_X, 3.2, -3.4]}>
        南口 →
      </Signboard>
      {/* コンコースの奥の壁 */}
      <mesh position={[0, 2.75, -3.9]}>
        <boxGeometry args={[WIDTH, 5.5, 0.3]} />
        <meshStandardMaterial color={palette.wall} />
      </mesh>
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
