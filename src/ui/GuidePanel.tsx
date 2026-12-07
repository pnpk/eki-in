import { EXITS, GUIDE_PLACES, GUIDE_QUESTIONS } from '../data/guideMap'
import { useGame } from '../store/game'
import { ACCENT, box, btn, dock, row, useLiveDay } from './style'

export function GuideMap() {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
      {EXITS.map((exit) => (
        <div key={exit} style={{ minWidth: 140, flex: 1 }}>
          <div style={{ fontWeight: 700, color: ACCENT, marginBottom: 4 }}>{exit}</div>
          {GUIDE_PLACES.filter((p) => p.exit === exit).map((p) => (
            <div key={p.id} style={{ marginBottom: 6 }}>
              <div style={{ fontWeight: 700 }}>{p.name}</div>
              <div style={{ fontSize: 13 }}>{p.hint}</div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export function GuidePanel({ taskId }: { taskId: string }) {
  const day = useLiveDay()
  const dispatch = useGame((s) => s.dispatch)
  const task = day?.guideTasks.find((t) => t.id === taskId)
  const q = task && GUIDE_QUESTIONS.find((x) => x.id === task.questionId)
  if (!task || !q) return null
  return (
    <div style={dock}>
      <div style={box}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{q.text}</div>
          <div style={row}>
            {q.answers.map((a) => (
              <button key={a.id} type="button" style={btn()} onClick={() => dispatch({ type: 'answerGuide', taskId, answerId: a.id })}>
                {a.text}
              </button>
            ))}
          </div>
        </div>
        <GuideMap />
      </div>
    </div>
  )
}
