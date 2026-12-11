import type { SlotId } from '../clock'
import type { CarIndex, DoorIndex } from '../layout'

export type TaskKind = 'rush' | 'pass' | 'guide'

export type Outcome = {
  taskId: string
  kind: TaskKind
  slot: SlotId
  points: number
  success: boolean
  label: string
  delaySec?: number
}

export type RushTask = {
  id: string
  kind: 'rush'
  runId: string
  car: CarIndex
  door: DoorIndex
  spawnSec: number
  departSec: number
  runnerX: number
}
