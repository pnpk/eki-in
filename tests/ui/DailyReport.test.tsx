import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SLOTS } from '../../src/core/clock'
import type { DayReport } from '../../src/core/report'
import { useGame } from '../../src/store/game'
import { DailyReport } from '../../src/ui/DailyReport'

const report: DayReport = {
  total: 12345,
  stars: 2,
  bySlot: SLOTS.map((s, i) => ({ slot: s.id, label: s.label, handled: i + 1, failed: i, points: 100 * i })),
  rush: { ok: 3, failed: 1, delaySec: 42 },
  pass: { issued: 3, wrong: 1, left: 2 },
  guide: { answered: 0, wrong: 0, left: 1 },
  unhandledAtClose: 4,
  highlights: ['ドアに挟まった ×2'],
}

describe('DailyReport', () => {
  it('shows total, stars and five slot rows', () => {
    useGame.setState({ screen: 'report', report })
    render(<DailyReport />)
    expect(screen.getByText('日報')).toBeInTheDocument()
    expect(screen.getByText('12,345')).toBeInTheDocument()
    expect(screen.getByLabelText('星 2')).toHaveTextContent('★★☆')
    expect(screen.getAllByRole('row')).toHaveLength(6)
    expect(screen.getByText(/遅れ 合計 42秒/)).toBeInTheDocument()
    expect(screen.getByText(/正確さ 75%/)).toBeInTheDocument()
    expect(screen.getByText(/正答率 —/)).toBeInTheDocument()
    expect(screen.getByText('終業時の未対応 4件')).toBeInTheDocument()
    expect(screen.getByText('ドアに挟まった ×2')).toBeInTheDocument()
  })

  it('shows the fallback when there are no highlights, and the buttons replay', () => {
    useGame.setState({ screen: 'report', report: { ...report, highlights: [] } })
    render(<DailyReport />)
    expect(screen.getByText('特になし。よい1日でした')).toBeInTheDocument()
    fireEvent.click(screen.getByText('次の日へ'))
    expect(useGame.getState().screen).toBe('playing')
  })
})
