import { describe, expect, it } from 'vitest'
import { platformDoorSide } from '../../src/scene/trainDoors'

describe('platformDoorSide', () => {
  it.each([
    ['up', 0, 'L'],
    ['up', 1, 'L'],
    ['up', 2, 'L'],
    ['up', 3, 'R'],
    ['down', 0, 'R'],
    ['down', 1, 'R'],
    ['down', 2, 'R'],
    ['down', 3, 'L'],
  ] as const)('%s car %i → %s', (dir, car, side) => {
    expect(platformDoorSide(dir, car)).toBe(side)
  })
})
