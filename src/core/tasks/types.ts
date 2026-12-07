import type { SlotId } from '../clock'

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
  car: 0 | 1 | 2
  door: 0 | 1 | 2 | 3
  spawnSec: number
  departSec: number
  runnerX: number
}
