import { vi } from 'vitest'
import { createDay, type DayState } from '../../src/core/day'
import { useGame } from '../../src/store/game'

export function inject(patch: Partial<DayState>, panel: ReturnType<typeof useGame.getState>['panel']) {
  const dispatch = vi.fn()
  useGame.setState({ screen: 'playing', day: { ...createDay(1), ...patch }, panel, dispatch })
  return dispatch
}
