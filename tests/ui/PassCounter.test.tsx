import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useGame } from '../../src/store/game'
import { act } from '@testing-library/react'
import { requestSpeech, type PassRequest, type PassTask } from '../../src/core/tasks/pass'
import { PassCounter } from '../../src/ui/PassCounter'
import { inject } from './helpers'

const request: PassRequest = { to: '桜台', months: 3, kind: 'student' }
const task: PassTask = { id: 'p1', kind: 'pass', request, arrivedSec: 0, speech: requestSpeech(request) }

describe('PassCounter', () => {
  it('issue button disabled until all chosen', () => {
    inject({ passQueue: { waiting: [task] } }, { kind: 'pass' })
    render(<PassCounter />)
    expect(screen.getByText(task.speech, { exact: false })).toBeInTheDocument()
    const issue = screen.getByText('発行する')
    expect(issue).toBeDisabled()
    fireEvent.click(screen.getByText('桜台'))
    fireEvent.click(screen.getByText('3か月'))
    expect(issue).toBeDisabled()
    fireEvent.click(screen.getByText('通学'))
    expect(issue).toBeEnabled()
  })

  it('dispatches the chosen request', () => {
    const dispatch = inject({ passQueue: { waiting: [task] } }, { kind: 'pass' })
    render(<PassCounter />)
    fireEvent.click(screen.getByText('桜台'))
    fireEvent.click(screen.getByText('3か月'))
    fireEvent.click(screen.getByText('通学'))
    fireEvent.click(screen.getByText('発行する'))
    expect(dispatch).toHaveBeenCalledWith({ type: 'issuePass', choice: request })
  })

  it('shows empty message', () => {
    inject({}, { kind: 'pass' })
    render(<PassCounter />)
    expect(screen.getByText('お客さんはいません')).toBeInTheDocument()
  })

  it('shows the next customer immediately after the head changes', () => {
    inject({ passQueue: { waiting: [task] } }, { kind: 'pass' })
    render(<PassCounter />)
    const next: PassTask = { ...task, id: 'p2', request: { to: '港町', months: 1, kind: 'commute' }, speech: 'つぎのおきゃくさん' }
    act(() => {
      useGame.setState({ day: { ...useGame.getState().day!, passQueue: { waiting: [next] } } })
    })
    expect(screen.getByText('つぎのおきゃくさん', { exact: false })).toBeInTheDocument()
  })
})
