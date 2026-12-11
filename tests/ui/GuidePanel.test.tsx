import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { GUIDE_QUESTIONS } from '../../src/data/guideMap'
import { GuidePanel } from '../../src/ui/GuidePanel'
import { inject } from './helpers'

describe('GuidePanel', () => {
  it('dispatches chosen answer', () => {
    const q = GUIDE_QUESTIONS.find((x) => x.id === 'transfer-bus')!
    const task = { id: 'g1', kind: 'guide' as const, questionId: q.id, spot: { floor: 'concourse' as const, x: 0 }, arrivedSec: 0 }
    const dispatch = inject({ guideTasks: [task] }, { kind: 'guide', taskId: 'g1' })
    render(<GuidePanel taskId="g1" />)
    expect(screen.getByText(q.text)).toBeInTheDocument()
    expect(screen.getByText('市役所')).toBeInTheDocument()
    fireEvent.click(screen.getByText('南口を出て右'))
    expect(dispatch).toHaveBeenCalledWith({ type: 'answerGuide', taskId: 'g1', answerId: 'b' })
  })
})
