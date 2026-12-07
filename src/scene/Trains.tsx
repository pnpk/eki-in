import { useFrame } from '@react-three/fiber'
import { use, useMemo } from 'react'
import { Group, Material, MeshStandardMaterial, type Object3D } from 'three'
import { CAR_CENTERS, FAR_TRACK_Z, NEAR_TRACK_Z } from '../core/layout'
import { trainAt, type PassRun } from '../core/timetable'
import { useGame } from '../store/game'
import { nightnessAt, paletteAt } from './palette'
import { TRACK_TOP_Y } from './Station'
import { trainModels } from './trainModels'
import { carRotated, platformDoorSide, type CarIndex, type DoorSide } from './trainDoors'


/** 入ってくる・出ていくときの距離（m）。 */
const RUN_IN_DIST = 120
/** 奥の線路の通過: -150 から +150 まで 6 秒。 */
const PASS_FROM_X = -150
const PASS_TO_X = 150
const PASS_SEC = 6
/** 片開きの扉: まず車内側へ DOOR_INSET 引き込み、それから DOOR_TRAVEL 横に滑らせる。 */
const DOOR_INSET = 0.13
const DOOR_TRAVEL = 0.5
/** 開く時間のうち、引き込みに使う割合。 */
const DOOR_INSET_SHARE = 0.25
const DOOR_NAME = /^Door_([LR])[1-4]_([AB])$/
const TINTED = new Set(['Body', 'Stripe', 'Headlight', 'Taillight'])

type Door = { node: Object3D; side: DoorSide; dir: 1 | -1; closedX: number; closedZ: number }
type Formation = { group: Group; cars: Door[][] }

/** 1 両ぶんのドア。マルチマテリアルの扉は子メッシュを持つ Group なので、名前が完全に一致するノードだけ拾う。 */
function collectDoors(car: Object3D): Door[] {
  const doors: Door[] = []
  car.traverse((o) => {
    const m = DOOR_NAME.exec(o.name)
    if (m) doors.push({ node: o, side: m[1] as DoorSide, dir: m[2] === 'A' ? 1 : -1, closedX: o.position.x, closedZ: o.position.z })
  })
  return doors
}

function buildFormation(lead: Object3D, middle: Object3D): Formation {
  const group = new Group()
  const last = CAR_CENTERS.length - 1
  const cars = CAR_CENTERS.map((_, i) => {
    const car = (i === 0 || i === last ? lead : middle).clone(true)
    car.position.x = CAR_CENTERS[i]
    if (carRotated(i as CarIndex)) car.rotation.y = Math.PI
    group.add(car)
    return collectDoors(car)
  })
  group.visible = false
  return { group, cars }
}

/** 0 = 閉、1 = 開。ホーム側だけ開け、反対側は必ず閉める（同じ編成を上り・下りで使い回すため）。 */
function setDoors(f: Formation, dir: 'up' | 'down', t: number) {
  f.cars.forEach((doors, i) => {
    const open = platformDoorSide(dir, i as CarIndex)
    const inset = Math.min(1, t / DOOR_INSET_SHARE)
    const slide = Math.max(0, (t - DOOR_INSET_SHARE) / (1 - DOOR_INSET_SHARE))
    for (const d of doors) {
      const opening = d.side === open
      // L は車両の +Z 側なので車内は -Z、R はその逆
      d.node.position.z = d.closedZ + (opening ? (d.side === 'L' ? -1 : 1) * DOOR_INSET * inset : 0)
      d.node.position.x = d.closedX + (opening ? d.dir * DOOR_TRAVEL * slide : 0)
    }
  })
}

/** 色を変えるマテリアル（clone は共有するので元のシーンから集めれば全車両に効く）。 */
function tintableMaterials(...roots: Object3D[]): MeshStandardMaterial[] {
  const out = new Set<MeshStandardMaterial>()
  for (const root of roots) {
    root.traverse((o) => {
      const mat = (o as { material?: Material | Material[] }).material
      for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
        if (m instanceof MeshStandardMaterial && TINTED.has(m.name)) out.add(m)
      }
    })
  }
  return [...out]
}

const easeOutSq = (t: number) => (1 - t) * (1 - t)

type TrainScene = { near: Formation; far: Formation; mats: MeshStandardMaterial[]; colorSec: number }

function buildScene(lead: Object3D, middle: Object3D): TrainScene {
  const near = buildFormation(lead, middle)
  const far = buildFormation(lead, middle)
  near.group.position.set(0, TRACK_TOP_Y, NEAR_TRACK_Z)
  far.group.position.set(0, TRACK_TOP_Y, FAR_TRACK_Z)
  return { near, far, mats: tintableMaterials(lead, middle), colorSec: -1 }
}

/** 色は 1 秒に 1 回だけ合わせる。深夜は前照灯・尾灯を強く光らせる。 */
function applyColors(ts: TrainScene, sec: number) {
  if (sec === ts.colorSec) return
  ts.colorSec = sec
  const p = paletteAt(sec)
  const glow = 0.4 + 3 * nightnessAt(sec)
  for (const m of ts.mats) {
    if (m.name === 'Body') m.color.set(p.body)
    else if (m.name === 'Stripe') m.color.set(p.stripe)
    else m.emissiveIntensity = glow
  }
}

/** 手前の線路: 止まる電車。上りは -X から +X へ、下りは編成ごと 180° 回して逆向き。 */
function applyStop(f: Formation, tr: ReturnType<typeof trainAt>) {
  if (!tr) {
    f.group.visible = false
    return
  }
  const s = tr.run.dir === 'up' ? 1 : -1
  let x = 0
  let doorT = 0
  switch (tr.phase) {
    case 'approaching':
      x = -s * RUN_IN_DIST * easeOutSq(tr.phaseT)
      break
    case 'leaving':
      x = s * RUN_IN_DIST * tr.phaseT * tr.phaseT
      break
    case 'doorsOpening':
      doorT = tr.phaseT
      break
    case 'boarding':
      doorT = 1
      break
    case 'doorsClosing':
      doorT = 1 - tr.phaseT
      break
  }
  f.group.visible = true
  f.group.rotation.y = tr.run.dir === 'up' ? 0 : Math.PI
  f.group.position.x = x
  setDoors(f, tr.run.dir, doorT)
}

/** 奥の線路: 通過。atSec を中心に 6 秒で -150 → +150。ドアは閉じたまま。 */
function applyPass(f: Formation, passes: PassRun[], now: number) {
  const pass = passes.find((p) => Math.abs(now - p.atSec) < PASS_SEC / 2)
  f.group.visible = !!pass
  if (!pass) return
  const u = (now - (pass.atSec - PASS_SEC / 2)) / PASS_SEC
  f.group.position.x = PASS_FROM_X + (PASS_TO_X - PASS_FROM_X) * u
}

function applyFrame(ts: TrainScene) {
  const day = useGame.getState().day
  if (!day) {
    ts.near.group.visible = false
    ts.far.group.visible = false
    return
  }
  const now = day.elapsedSec
  applyColors(ts, Math.floor(now))
  applyStop(ts.near, trainAt(day.timetable.stops, now, day.delays))
  applyPass(ts.far, day.timetable.passes, now)
}

export function Trains() {
  const models = use(trainModels)
  const lead = models.lead.scene
  const middle = models.middle.scene
  const ts = useMemo(() => buildScene(lead, middle), [lead, middle])
  useFrame(() => applyFrame(ts))
  return (
    <>
      <primitive object={ts.near.group} />
      <primitive object={ts.far.group} />
    </>
  )
}

