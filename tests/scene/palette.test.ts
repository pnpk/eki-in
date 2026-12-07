import { describe, expect, it } from 'vitest'
import { paletteAt } from '../../src/scene/palette'

describe('paletteAt', () => {
  it('day colors at 200s', () => {
    const p = paletteAt(200)
    expect(p.bg).toBe('#e3e7e9')
    expect(p.roof).toBe('#8c8478')
    expect(p.slab).toBe('#8c8478')
    expect(p.person).toBe('#3b4652')
    expect(p.body).toBe('#c9d3da')
    expect(p.stripe).toBe('#2f7d5b')
    expect(p.edgeLine).toBe('#e8c547')
    expect(p.staff).toBe('#e07a1f')
    expect(p.wall).toBe('#b8b1a5')
    expect(p.ballast).toBe('#4a463f')
  })
  it('night colors at 850s', () => {
    const p = paletteAt(850)
    expect(p.bg).toBe('#141a24')
    expect(p.roof).toBe('#0b0e14')
    expect(p.slab).toBe('#3a4456')
    expect(p.person).toBe('#8e9aad')
    expect(p.lamp).toBe('#f3d27a')
    expect(p.wall).toBe('#2a3242')
    expect(p.ballast).toBe('#1a1e26')
  })
  it('is in between at 60s', () => {
    const p = paletteAt(60)
    expect(p.bg).not.toBe(paletteAt(200).bg)
    expect(p.bg).not.toBe(paletteAt(850).bg)
    expect(p.sun).toBeGreaterThan(paletteAt(850).sun)
    expect(p.sun).toBeLessThan(paletteAt(200).sun)
  })
  it('fades to night during the evening rush', () => {
    expect(paletteAt(585).bg).toBe('#e3e7e9')
    expect(paletteAt(660).bg).toBe('#141a24')
    expect(paletteAt(620).bg).not.toBe('#141a24')
  })
})
