import { useEffect } from 'react'
import { create } from 'zustand'
import { act, createDay, tickDay, type Action, type DayState } from '../core/day'
import { COUNTER_X, doorX, snapToWalkable, type Floor } from '../core/layout'
import { buildReport, type DayReport } from '../core/report'
import { isAt } from '../core/staff'
import { inGuideReach } from '../core/tasks/guide'
import { inRushReach } from '../core/tasks/rush'

export type Screen = 'title' | 'playing' | 'report'
export type ActivePanel = { kind: 'rush' | 'guide'; taskId: string } | { kind: 'pass' } | null

/** 1 フレームで進める実時間の上限（秒）。×10 のときはこの 10 倍。 */
const MAX_DT = 0.1
const FAST_SCALE = 10
/** 1日を進める固定の刻み（秒）。フレームの間隔によらず同じ1日になる。 */
export const FIXED_STEP = 0.05
const STEP_EPS = 1e-9
const DEV = import.meta.env.DEV

/** 前のフレームからの実時間（秒）。最初のフレーム・タブが隠れている間・時計が戻ったときは 0。 */
export function frameDt(now: number, last: number | null, hidden: boolean): number {
  if (hidden || last === null) return 0
  return Math.max(0, (now - last) / 1000)
}

type GameState = {
  screen: Screen
  day: DayState | null
  panel: ActivePanel
  pendingTaskId: string | null
  pendingCounter: boolean
  report: DayReport | null
  fast: boolean
  lastSeed: number | null
  /** 固定刻みに足りなかった実時間（秒）。 */
  carry: number
  /** 案内図。画面が変わったら必ず閉じる。 */
  mapOpen: boolean
  toggleMap(): void
  closeMap(): void
  startDay(seed: number): void
  tick(dt: number): void
  replaySameDay(): void
  nextDay(): void
  toggleFast(): void
  clickFloor(floor: Floor, x: number): void
  clickTask(taskId: string): void
  clickCounter(): void
  leaveCounter(): void
  dispatch(a: Action): void
}

type Derived = Pick<GameState, 'screen' | 'day' | 'panel' | 'pendingTaskId' | 'pendingCounter' | 'report' | 'mapOpen'>

const COUNTER_SPOT = { floor: 'concourse', x: COUNTER_X } as const

/** 階段の途中では届かない。rush は x だけ見る inRushReach に床と t の判定を足す。 */
function taskInReach(day: DayState, taskId: string): boolean {
  const { pos } = day.staff
  if (pos.t !== undefined) return false
  const rush = day.rushTasks.find((t) => t.id === taskId)
  if (rush) return pos.floor === 'platform' && inRushReach(pos.x, rush)
  const guide = day.guideTasks.find((t) => t.id === taskId)
  return guide ? inGuideReach(pos, guide) : false
}

const taskExists = (day: DayState, taskId: string): boolean =>
  day.rushTasks.some((t) => t.id === taskId) || day.guideTasks.some((t) => t.id === taskId)

function taskKind(day: DayState, taskId: string): 'rush' | 'guide' | null {
  if (day.rushTasks.some((t) => t.id === taskId)) return 'rush'
  if (day.guideTasks.some((t) => t.id === taskId)) return 'guide'
  return null
}

/**
 * day が更新された後に、パネルと「着いたら開く」予約と終了を整える。tick と dispatch の両方から通す。
 * 予約した駆け込み・道案内は、届く距離に入った時点で開き、駅員をそこで止める（歩き切るのを待たない）。
 */
function settle(prev: Derived, day: DayState, moved: boolean): Partial<Derived> {
  let { panel, pendingTaskId, pendingCounter } = prev
  let nextDay = day

  if (moved && pendingCounter && day.staff.path.length === 0) {
    pendingCounter = false
    nextDay = act(nextDay, { type: 'enterCounter' })
    if (nextDay.staff.atCounter) panel = { kind: 'pass' }
  }
  if (moved && pendingTaskId !== null) {
    const kind = taskKind(nextDay, pendingTaskId)
    if (kind && taskInReach(nextDay, pendingTaskId)) {
      panel = { kind, taskId: pendingTaskId }
      pendingTaskId = null
      nextDay = act(nextDay, { type: 'stop' })
    } else if (nextDay.staff.path.length === 0) {
      pendingTaskId = null
    }
  }

  if (panel && panel.kind !== 'pass' && !(taskExists(nextDay, panel.taskId) && taskInReach(nextDay, panel.taskId))) panel = null
  if (panel?.kind === 'pass' && !nextDay.staff.atCounter) panel = null
  if (pendingTaskId !== null && !taskExists(nextDay, pendingTaskId)) pendingTaskId = null

  if (nextDay.ended) {
    return {
      day: nextDay,
      panel: null,
      pendingTaskId: null,
      pendingCounter: false,
      report: buildReport(nextDay),
      screen: 'report',
      mapOpen: false,
    }
  }
  return { day: nextDay, panel, pendingTaskId, pendingCounter }
}

export const useGame = create<GameState>((set, get) => ({
  screen: 'title',
  day: null,
  panel: null,
  pendingTaskId: null,
  pendingCounter: false,
  report: null,
  fast: false,
  lastSeed: null,
  carry: 0,
  mapOpen: false,

  toggleMap() {
    if (get().screen === 'playing') set({ mapOpen: !get().mapOpen })
  },

  closeMap() {
    set({ mapOpen: false })
  },

  startDay(seed) {
    set({
      lastSeed: seed,
      carry: 0,
      mapOpen: false,
      screen: 'playing',
      day: createDay(seed),
      panel: null,
      pendingTaskId: null,
      pendingCounter: false,
      report: null,
    })
  },

  /** dt は実時間（秒）。上限で切ってから貯め、FIXED_STEP ずつ進める。1 刻みごとに settle を通す。 */
  tick(dt) {
    const s = get()
    if (s.screen !== 'playing' || !s.day) return
    if (!(dt > 0)) return
    const scale = s.fast ? FAST_SCALE : 1
    let carry = s.carry + Math.min(dt * scale, MAX_DT * scale)
    let cur: Derived = s
    while (carry >= FIXED_STEP - STEP_EPS && cur.screen === 'playing' && cur.day) {
      carry -= FIXED_STEP
      cur = { ...cur, ...settle(cur, tickDay(cur.day, FIXED_STEP), true) }
    }
    const { screen, day, panel, pendingTaskId, pendingCounter, report, mapOpen } = cur
    set({ screen, day, panel, pendingTaskId, pendingCounter, report, mapOpen, carry: Math.max(0, carry) })
  },

  replaySameDay() {
    const s = get()
    get().startDay(s.day?.seed ?? s.lastSeed ?? 1)
  },

  nextDay() {
    const s = get()
    const old = s.day?.seed ?? s.lastSeed
    let seed = Date.now() % 1e9
    if (seed === old) seed += 1
    get().startDay(seed)
  },

  toggleFast() {
    if (DEV) set({ fast: !get().fast })
  },

  clickFloor(floor, x) {
    const { day, screen } = get()
    if (screen !== 'playing' || !day || day.staff.atCounter) return
    const next = act(day, { type: 'moveTo', spot: snapToWalkable(floor, x) })
    set({ day: next, panel: null, pendingTaskId: null, pendingCounter: false })
  },

  clickTask(taskId) {
    const s = get()
    const { day } = s
    if (s.screen !== 'playing' || !day || day.staff.atCounter) return
    const kind = taskKind(day, taskId)
    if (!kind) return
    if (taskInReach(day, taskId)) {
      set({ day: act(day, { type: 'stop' }), panel: { kind, taskId }, pendingTaskId: null, pendingCounter: false })
      return
    }
    const rush = day.rushTasks.find((t) => t.id === taskId)
    const guide = day.guideTasks.find((t) => t.id === taskId)
    const spot = rush ? { floor: 'platform' as const, x: doorX(rush.car, rush.door) } : guide!.spot
    set({
      day: act(day, { type: 'moveTo', spot }),
      panel: null,
      pendingTaskId: taskId,
      pendingCounter: false,
    })
  },

  clickCounter() {
    const s = get()
    const { day } = s
    if (s.screen !== 'playing' || !day) return
    if (day.staff.atCounter) {
      set({ panel: { kind: 'pass' } })
      return
    }
    if (isAt(day.staff, COUNTER_SPOT)) {
      const next = act(day, { type: 'enterCounter' })
      set({ day: next, panel: next.staff.atCounter ? { kind: 'pass' } : null, pendingTaskId: null, pendingCounter: false })
      return
    }
    set({
      day: act(day, { type: 'moveTo', spot: COUNTER_SPOT }),
      panel: null,
      pendingTaskId: null,
      pendingCounter: true,
    })
  },

  leaveCounter() {
    get().dispatch({ type: 'leaveCounter' })
    set({ panel: null })
  },

  dispatch(a) {
    const s = get()
    if (s.screen !== 'playing' || !s.day) return
    set(settle(s, act(s.day, a), false))
  },
}))

/** playing の間だけ requestAnimationFrame で tick を回す。タブが隠れている間は止め、戻ったとき時刻を取り直す。 */
export function useGameLoop(): void {
  const playing = useGame((s) => s.screen === 'playing')
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last: number | null = null
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const hidden = document.hidden
      useGame.getState().tick(frameDt(now, last, hidden))
      last = hidden ? null : now
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [playing])
  useEffect(() => {
    if (!DEV) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') useGame.getState().toggleFast()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
