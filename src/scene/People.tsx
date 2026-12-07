import { useFrame } from '@react-three/fiber'
import { use, useMemo, useRef } from 'react'
import { MeshStandardMaterial, Object3D, type Group, type InstancedMesh, type Mesh } from 'three'
import type { Walker } from '../core/crowd'
import { COUNTER_X, CONCOURSE_Y, PLATFORM_Y, STAIR_BOTTOM, STAIR_TOP, doorX } from '../core/layout'
import { staffWorldPosition, type StaffPos } from '../core/staff'
import { runnerDistance, runnerPlatformLeg } from '../core/tasks/rush'
import { CROWD_MAX } from '../core/tuning'
import { useGame } from '../store/game'
import { COUNTER_STAFF_Z, STAFF_Z, WALKER_Z } from './depth'
import { nightnessAt, paletteAt } from './palette'
import { peopleModels } from './peopleModels'

/**
 * 駅員: 乗客と同じ人のモデルのうち 1 人（黒いスーツに緑のネクタイ）。乗客にはこの人を出さない。
 * 制帽をかぶせ、足もとにオレンジの輪を置いて、人混みでも見つけやすくする。
 */
const STAFF_VARIANT = 3
const STAFF_RING_COLOR = paletteAt(0).staff
const CAP_COLOR = '#1E2430'
const CAP_BAND_COLOR = '#E07A1F'
const CAP_R = 0.115
const CAP_H = 0.07

/** 駆け込みの乗客: 同じ人のモデルを青く光らせ、前のめりにして見分ける。 */
const RUNNER_COLOR = '#7FA8D4'
const RUNNER_EMISSIVE_INTENSITY = 0.55
const RUNNER_LEAN = 0.18
const RUNNER_Z = -1.5
const RUNNER_POOL = 4
/** 階段（Station の Stair と同じ奥行き）。 */
const STAIR_Z = 1.2
const STAIR_LEN = Math.hypot(STAIR_BOTTOM.x - STAIR_TOP.x, PLATFORM_Y - CONCOURSE_Y)

/** 歩く向き: 真横から少しだけ手前（カメラ側）へ振る。 */
const WALK_TURN = 0.35
/** 待つ人はホームの線路側へ、斜め後ろを向く。 */
const WAIT_YAW = Math.PI / 2 + 0.6
/** 歩くときの上下の揺れ（m）と、1 m 進むあたりの歩数の速さ。 */
const BOB = 0.045
const STRIDE = 3.2
/** 夜は乗客を少し暗く（照明だけだと昼と同じに見えるため）。 */
const NIGHT_DIM = 0.3

/** id から 0..1 の決まった値。 */
function hash01(id: number): number {
  let h = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 0x100000000
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** 階段の途中（pos.t あり）では z も床の間を補間する。x と y は staffWorldPosition と同じ。 */
function worldOf(pos: StaffPos, zConcourse: number, zPlatform: number): [number, number, number] {
  const [x, y] = staffWorldPosition({ pos, path: [], atCounter: false })
  const z = pos.t !== undefined ? lerp(zConcourse, zPlatform, pos.t) : pos.floor === 'platform' ? zPlatform : zConcourse
  return [x, y, z]
}

function walkerWorld(w: Walker): [number, number, number] {
  const h = hash01(w.id)
  return worldOf(w.pos, lerp(...WALKER_Z.concourse, h), lerp(...WALKER_Z.platform, h))
}

/** 文字列から 0..1 の決まった値。 */
function hashStr01(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193)
  return hash01(h)
}

/** 歩いている向き（Y 軸回り）。モデルは +Z（カメラ側）を向いている。 */
function headingYaw(dx: number, h: number): number {
  if (Math.abs(dx) < 0.05) return (h < 0.5 ? 1 : -1) * WAIT_YAW
  return Math.sign(dx) * (Math.PI / 2 - WALK_TURN)
}

/** 乗客の形（駅員の形は使わない）。 */
function passengerVariant(h: number, n: number): number {
  const v = Math.floor(h * (n - 1))
  return v >= STAFF_VARIANT ? v + 1 : v
}

function walkerYaw(w: Walker): number {
  const next = w.path[0]
  return headingYaw(next ? next.x - w.pos.x : 0, hash01(w.id))
}

const dummy = new Object3D()

export function People() {
  const { geometries, atlas } = use(peopleModels)
  const crowdMat = useMemo(() => new MeshStandardMaterial({ map: atlas, roughness: 0.85 }), [atlas])
  const runnerMat = useMemo(
    () => new MeshStandardMaterial({ map: atlas, roughness: 0.85, emissive: RUNNER_COLOR, emissiveIntensity: RUNNER_EMISSIVE_INTENSITY }),
    [atlas],
  )
  const staffGeo = geometries[STAFF_VARIANT]
  const staffTop = useMemo(() => {
    staffGeo.computeBoundingBox()
    return staffGeo.boundingBox!.max.y
  }, [staffGeo])
  const crowd = useRef<(InstancedMesh | null)[]>([])
  const staff = useRef<Group>(null)
  const ring = useRef<Mesh>(null)
  const runners = useRef<(Mesh | null)[]>([])
  const colorSec = useRef(-1)

  useFrame(() => {
    const day = useGame.getState().day
    if (!day) return
    const now = day.elapsedSec

    const sec = Math.floor(now)
    if (sec !== colorSec.current) {
      colorSec.current = sec
      const k = 1 - NIGHT_DIM * nightnessAt(sec)
      crowdMat.color.setScalar(k)
      runnerMat.color.setScalar(k)
    }

    // 乗客: id ごとに決まった 1 人のモデル。形ごとに 1 つの InstancedMesh にまとめる
    const counts = new Array<number>(geometries.length).fill(0)
    const ws = day.crowd.walkers
    const n = Math.min(ws.length, CROWD_MAX)
    for (let i = 0; i < n; i++) {
      const w = ws[i]
      const h = hash01(w.id)
      const v = passengerVariant(hash01(w.id + 0x5bd1), geometries.length)
      const mesh = crowd.current[v]
      if (!mesh) continue
      const [x, y, z] = walkerWorld(w)
      const walking = w.path.length > 0
      const phase = now * w.speed * STRIDE + h * 10
      dummy.position.set(x, y + (walking ? Math.abs(Math.sin(phase)) * BOB : 0), z)
      dummy.rotation.set(0, walkerYaw(w), walking ? Math.sin(phase) * 0.04 : 0, 'YXZ')
      dummy.updateMatrix()
      mesh.setMatrixAt(counts[v]++, dummy.matrix)
    }
    crowd.current.forEach((mesh, v) => {
      if (!mesh) return
      mesh.count = counts[v]
      mesh.instanceMatrix.needsUpdate = true
    })

    // 駅員
    const g = staff.current
    if (g) {
      // 窓口の中ではカウンターに隠れる輪は出さない
      if (ring.current) ring.current.visible = !day.staff.atCounter
      if (day.staff.atCounter) {
        g.position.set(COUNTER_X, CONCOURSE_Y, COUNTER_STAFF_Z)
        g.rotation.set(0, 0, 0)
      } else {
        const [x, y, z] = worldOf(day.staff.pos, STAFF_Z.concourse, STAFF_Z.platform)
        const next = day.staff.path[0]
        const dx = next ? next.x - x : 0
        const walking = Math.abs(dx) >= 0.05
        const phase = now * 1.8 * STRIDE
        g.position.set(x, y + (walking ? Math.abs(Math.sin(phase)) * BOB : 0), z)
        // 歩く向きへ。止まっているときはカメラの方を向く
        g.rotation.set(0, walking ? Math.sign(dx) * (Math.PI / 2 - WALK_TURN) : 0, 0)
      }
    }

    // 駆け込みの乗客: 階段の途中から駆け上がり、ホームをドアへ走る
    for (let i = 0; i < RUNNER_POOL; i++) {
      const r = runners.current[i]
      if (!r) continue
      const t = day.rushTasks[i]
      r.visible = !!t
      if (!t) continue
      r.geometry = geometries[passengerVariant(hashStr01(t.id), geometries.length)]
      const target = doorX(t.car, t.door)
      const left = runnerDistance(t, now)
      const leg = runnerPlatformLeg(t)
      const phase = now * 9
      const bob = left > 0 ? Math.abs(Math.sin(phase)) * BOB * 1.5 : 0
      if (left > leg) {
        const u = 1 - (left - leg) / STAIR_LEN
        r.position.set(
          STAIR_BOTTOM.x + (STAIR_TOP.x - STAIR_BOTTOM.x) * u,
          CONCOURSE_Y + (PLATFORM_Y - CONCOURSE_Y) * u + bob,
          STAIR_Z + (RUNNER_Z - STAIR_Z) * u,
        )
        r.rotation.set(RUNNER_LEAN, headingYaw(STAIR_TOP.x - STAIR_BOTTOM.x, 0), 0, 'YXZ')
      } else {
        const sign = Math.sign(target - t.runnerX)
        r.position.set(target - sign * left, PLATFORM_Y + bob, RUNNER_Z)
        r.rotation.set(left > 0 ? RUNNER_LEAN : 0, headingYaw(left > 0 ? sign : 0, 0.25), 0, 'YXZ')
      }
    }
  })

  return (
    <>
      {geometries.map((geo, v) => (
        <instancedMesh
          key={v}
          ref={(el) => {
            crowd.current[v] = el
          }}
          args={[geo, crowdMat, CROWD_MAX]}
          frustumCulled={false}
        />
      ))}

      <group ref={staff}>
        <mesh geometry={staffGeo} material={crowdMat} />
        <group position={[0, staffTop - CAP_H * 0.6, 0.01]}>
          <mesh position={[0, CAP_H / 2, 0]}>
            <cylinderGeometry args={[CAP_R, CAP_R * 0.95, CAP_H, 16]} />
            <meshStandardMaterial color={CAP_COLOR} />
          </mesh>
          <mesh position={[0, CAP_H * 0.25, 0]}>
            <cylinderGeometry args={[CAP_R * 1.01, CAP_R * 1.01, CAP_H * 0.3, 16]} />
            <meshStandardMaterial color={CAP_BAND_COLOR} />
          </mesh>
          <mesh position={[0, 0.005, CAP_R * 0.9]}>
            <boxGeometry args={[CAP_R * 1.6, 0.012, CAP_R * 0.9]} />
            <meshStandardMaterial color={CAP_COLOR} />
          </mesh>
        </group>
        <mesh ref={ring} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.42, 0.75, 32]} />
          <meshBasicMaterial color={STAFF_RING_COLOR} />
        </mesh>
      </group>

      {Array.from({ length: RUNNER_POOL }, (_, i) => (
        <mesh
          key={i}
          visible={false}
          geometry={geometries[0]}
          material={runnerMat}
          ref={(el) => {
            runners.current[i] = el
          }}
        />
      ))}
    </>
  )
}
