import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { Object3D, type Group, type InstancedMesh, type Mesh, type MeshStandardMaterial } from 'three'
import type { Walker } from '../core/crowd'
import { COUNTER_X, CONCOURSE_Y, PLATFORM_Y, doorX } from '../core/layout'
import { staffWorldPosition, type StaffPos } from '../core/staff'
import { runnerDistance } from '../core/tasks/rush'
import { CROWD_MAX } from '../core/tuning'
import { useGame } from '../store/game'
import { COUNTER_STAFF_Z, STAFF_Z, WALKER_Z } from './depth'
import { paletteAt } from './palette'

/** 乗客のカプセル（全高 1.6 m）。 */
const PERSON_R = 0.2
const PERSON_LEN = 1.2
const PERSON_HALF = PERSON_R + PERSON_LEN / 2
/** 駅員のカプセル（全高 1.9 m）と帽子。少し光らせ、足もとに白い輪を置いて見つけやすくする。 */
const STAFF_R = 0.3
const STAFF_LEN = 1.3
const STAFF_HALF = STAFF_R + STAFF_LEN / 2
const STAFF_COLOR = paletteAt(0).staff
const STAFF_EMISSIVE = '#E07A1F'
const STAFF_EMISSIVE_INTENSITY = 0.35
const CAP_COLOR = '#1E2430'
const CAP_H = 0.15

const RUNNER_COLOR = '#7FA8D4'
const RUNNER_Z = -1.5
const RUNNER_POOL = 4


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

const dummy = new Object3D()

export function People() {
  const crowd = useRef<InstancedMesh>(null)
  const crowdMat = useRef<MeshStandardMaterial>(null)
  const staff = useRef<Group>(null)
  const ring = useRef<Mesh>(null)
  const runners = useRef<(Group | null)[]>([])
  const colorSec = useRef(-1)

  useFrame(() => {
    const day = useGame.getState().day
    const mesh = crowd.current
    if (!day || !mesh) return

    const sec = Math.floor(day.elapsedSec)
    if (sec !== colorSec.current && crowdMat.current) {
      colorSec.current = sec
      crowdMat.current.color.set(paletteAt(sec).person)
    }

    // 乗客
    const ws = day.crowd.walkers
    const n = Math.min(ws.length, CROWD_MAX)
    for (let i = 0; i < n; i++) {
      const [x, y, z] = walkerWorld(ws[i])
      dummy.position.set(x, y + PERSON_HALF, z)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true

    // 駅員
    const g = staff.current
    if (g) {
      // 窓口の中ではカウンターに隠れる輪は出さない
      if (ring.current) ring.current.visible = !day.staff.atCounter
      if (day.staff.atCounter) {
        g.position.set(COUNTER_X, CONCOURSE_Y, COUNTER_STAFF_Z)
      } else {
        g.position.set(...worldOf(day.staff.pos, STAFF_Z.concourse, STAFF_Z.platform))
      }
    }

    // 駆け込みの乗客: 階段の上からドアへ走る
    for (let i = 0; i < RUNNER_POOL; i++) {
      const r = runners.current[i]
      if (!r) continue
      const t = day.rushTasks[i]
      r.visible = !!t
      if (!t) continue
      const target = doorX(t.car, t.door)
      const sign = Math.sign(target - t.runnerX)
      r.position.set(target - sign * runnerDistance(t, day.elapsedSec), PLATFORM_Y, RUNNER_Z)
    }
  })

  return (
    <>
      <instancedMesh ref={crowd} args={[undefined, undefined, CROWD_MAX]} frustumCulled={false}>
        <capsuleGeometry args={[PERSON_R, PERSON_LEN, 4, 8]} />
        <meshStandardMaterial ref={crowdMat} />
      </instancedMesh>

      <group ref={staff}>
        <mesh position={[0, STAFF_HALF, 0]}>
          <capsuleGeometry args={[STAFF_R, STAFF_LEN, 4, 8]} />
          <meshStandardMaterial color={STAFF_COLOR} emissive={STAFF_EMISSIVE} emissiveIntensity={STAFF_EMISSIVE_INTENSITY} />
        </mesh>
        <mesh position={[0, STAFF_HALF * 2 + CAP_H / 2 - 0.05, 0]}>
          <boxGeometry args={[0.62, CAP_H, 0.62]} />
          <meshStandardMaterial color={CAP_COLOR} />
        </mesh>
        <mesh ref={ring} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.45, 0.62, 32]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>
      </group>

      {Array.from({ length: RUNNER_POOL }, (_, i) => (
        <group
          key={i}
          visible={false}
          ref={(el) => {
            runners.current[i] = el
          }}
        >
          <mesh position={[0, PERSON_HALF, 0]}>
            <capsuleGeometry args={[PERSON_R, PERSON_LEN, 4, 8]} />
            <meshStandardMaterial color={RUNNER_COLOR} />
          </mesh>
        </group>
      ))}
    </>
  )
}
