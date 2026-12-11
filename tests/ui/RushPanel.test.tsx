import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { doorX } from '../../src/core/layout'
import { RushPanel } from '../../src/ui/RushPanel'
import { inject } from './helpers'

describe('RushPanel', () => {
  it('shows seconds and distance and dispatches decision', () => {
    const task = { id: 'r1', kind: 'rush' as const, runId: 'x', car: 1 as const, door: 1 as const, spawnSec: 10, departSec: 16, runnerX: doorX(1, 1) - 1.5 }
    const dispatch = inject({ rushTasks: [task], elapsedSec: 10 }, { kind: 'rush', taskId: 'r1' })
    render(<RushPanel taskId="r1" />)
    expect(screen.getByText('発車まで あと 6.0 秒')).toBeInTheDocument()
    expect(screen.getByText('ドアまで 11 m（走って約 6.3 秒）')).toBeInTheDocument()
    fireEvent.click(screen.getByText('乗せる'))
    expect(dispatch).toHaveBeenCalledWith({ type: 'rushDecide', taskId: 'r1', decision: 'board' })
    fireEvent.click(screen.getByText('次の電車へ'))
    expect(dispatch).toHaveBeenCalledWith({ type: 'rushDecide', taskId: 'r1', decision: 'stop' })
  })
})
