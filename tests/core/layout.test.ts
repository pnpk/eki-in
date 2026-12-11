import { describe, expect, test } from 'vitest'
import { CAR_CENTERS, DOOR_OFFSETS, STAIR_BOTTOM, STAIR_TOP, doorX, pathBetween, snapToWalkable, spotFromWorld } from '../../src/core/layout'

describe('layout', () => {
  test('path across floors goes via the stair', () => {
    expect(pathBetween({ floor: 'concourse', x: -22 }, { floor: 'platform', x: 15 }))
      .toEqual([STAIR_BOTTOM, STAIR_TOP, { floor: 'platform', x: 15 }])
    expect(pathBetween({ floor: 'platform', x: 15 }, { floor: 'concourse', x: -22 }))
      .toEqual([STAIR_TOP, STAIR_BOTTOM, { floor: 'concourse', x: -22 }])
  })
  test('same floor path is direct', () => {
    expect(pathBetween({ floor: 'platform', x: 0 }, { floor: 'platform', x: 9 })).toEqual([{ floor: 'platform', x: 9 }])
  })
  test('snaps unreachable clicks to nearest walkable spot', () => {
    expect(snapToWalkable('platform', 80)).toEqual({ floor: 'platform', x: 35 })
    expect(snapToWalkable('concourse', -80)).toEqual({ floor: 'concourse', x: -35 })
    expect(snapToWalkable('concourse', 3)).toEqual({ floor: 'concourse', x: 3 })
  })
  test('spotFromWorld picks the storey by height and snaps x', () => {
    expect(spotFromWorld(5, 0.2)).toEqual({ floor: 'concourse', x: 5 })
    expect(spotFromWorld(5, 2.99)).toEqual({ floor: 'concourse', x: 5 })
    expect(spotFromWorld(5, 3)).toEqual({ floor: 'platform', x: 5 })
    expect(spotFromWorld(-12, 9.5)).toEqual({ floor: 'platform', x: -12 })
    expect(spotFromWorld(50, 1)).toEqual({ floor: 'concourse', x: 35 })
    expect(spotFromWorld(-50, 8)).toEqual({ floor: 'platform', x: -35 })
  })
  test('doorX is car center plus door offset', () => {
    expect(doorX(0, 0)).toBeCloseTo(CAR_CENTERS[0] + DOOR_OFFSETS[0])
    expect(doorX(3, 3)).toBeCloseTo(-10.8 - 2.53)
  })
})
