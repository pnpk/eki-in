import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VIEW_W,
  FULL_VIEW_W,
  FRAME_Y,
  cameraDistance,
  clampCamX,
  followStep,
  offscreenSide,
  zoomTarget,
} from '../../src/scene/camera'

describe('camera math', () => {
  it('default view is 42 m, full view is the station width', () => {
    expect(DEFAULT_VIEW_W).toBe(42)
    expect(FULL_VIEW_W).toBe(70)
    expect(FRAME_Y).toEqual([-0.6, 10.3])
  })

  it('clamps camX so the view stays inside ±35', () => {
    expect(clampCamX(0, 42)).toBe(0)
    expect(clampCamX(30, 42)).toBe(14)
    expect(clampCamX(-30, 42)).toBe(-14)
    expect(clampCamX(10, 42)).toBe(10)
    expect(clampCamX(20, 70)).toBe(0)
    expect(clampCamX(-5, 80)).toBe(0)
  })

  it('follows smoothly at ~4/s and never overshoots', () => {
    const one = followStep(0, 10, 1 / 60)
    expect(one).toBeGreaterThan(0)
    expect(one).toBeLessThan(10 * (4 / 60) + 1e-9)
    let x = 0
    for (let i = 0; i < 60; i++) x = followStep(x, 10, 1 / 60)
    expect(x).toBeGreaterThan(9)
    expect(x).toBeLessThan(10)
    expect(followStep(3, 3, 0.1)).toBe(3)
    expect(followStep(3, 8, 0)).toBe(3)
  })

  it('fits the width, and never less than the frame height', () => {
    const tan = Math.tan((30 * Math.PI) / 360)
    // 横長: 幅で決まる
    expect(cameraDistance(42, 16 / 9, 30)).toBeCloseTo(42 / (16 / 9) / (2 * tan))
    // 縦長: 高さ 10.9 m が入るように下がる
    expect(cameraDistance(42, 1, 30)).toBeCloseTo(42 / (2 * tan))
    expect(cameraDistance(42, 5, 30)).toBeCloseTo(10.9 / (2 * tan))
  })

  it('wheel zooms between the default and full width', () => {
    expect(zoomTarget(42, 100)).toBeGreaterThan(42)
    expect(zoomTarget(42, -100)).toBe(42)
    expect(zoomTarget(70, 1000)).toBe(70)
    expect(zoomTarget(60, -100)).toBeLessThan(60)
  })

  it('tells which edge an off-screen marker is past', () => {
    expect(offscreenSide(0, 0, 42)).toBeNull()
    expect(offscreenSide(20, 0, 42)).toBeNull()
    expect(offscreenSide(22, 0, 42)).toBe('right')
    expect(offscreenSide(-25, 0, 42)).toBe('left')
    expect(offscreenSide(-25, -10, 42)).toBeNull()
  })
})
