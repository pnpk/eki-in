import { useState } from 'react'
import type { PassRequest } from '../core/tasks/pass'
import { DESTINATIONS } from '../data/stations'
import { useGame } from '../store/game'
import { box, btn, dock, row, useLiveDay } from './style'

const MONTHS = [1, 3, 6] as const
const KINDS = [
  { id: 'commute', label: '通勤' },
  { id: 'student', label: '通学' },
] as const

function Choices({ speech }: { speech: string }) {
  const dispatch = useGame((s) => s.dispatch)
  const leaveCounter = useGame((s) => s.leaveCounter)
  const [to, setTo] = useState<string | null>(null)
  const [months, setMonths] = useState<PassRequest['months'] | null>(null)
  const [kind, setKind] = useState<PassRequest['kind'] | null>(null)
  const ready = to !== null && months !== null && kind !== null
  const issue = () => {
    if (to !== null && months !== null && kind !== null) dispatch({ type: 'issuePass', choice: { to, months, kind } })
  }
  return (
    <>
      <div style={{ background: '#F3F5F6', borderRadius: 12, padding: 12, fontWeight: 700 }}>「{speech}」</div>
      <div style={row}>
        {DESTINATIONS.map((d) => (
          <button key={d} type="button" aria-pressed={to === d} style={btn(to === d)} onClick={() => setTo(d)}>{d}</button>
        ))}
      </div>
      <div style={row}>
        {MONTHS.map((m) => (
          <button key={m} type="button" aria-pressed={months === m} style={btn(months === m)} onClick={() => setMonths(m)}>{m}か月</button>
        ))}
        {KINDS.map((k) => (
          <button key={k.id} type="button" aria-pressed={kind === k.id} style={btn(kind === k.id)} onClick={() => setKind(k.id)}>{k.label}</button>
        ))}
      </div>
      <div style={row}>
        <button type="button" disabled={!ready} style={btn(false, true, !ready)} onClick={issue}>発行する</button>
        <button type="button" style={btn()} onClick={leaveCounter}>窓口を出る</button>
      </div>
    </>
  )
}

export function PassCounter() {
  const day = useLiveDay()
  const leaveCounter = useGame((s) => s.leaveCounter)
  const head = day?.passQueue.waiting[0]
  return (
    <div style={dock}>
      <div style={{ ...box, flexDirection: 'column', gap: 10 }}>
        {head ? (
          <Choices key={head.id} speech={head.speech} />
        ) : (
          <>
            <div>お客さんはいません</div>
            <div style={row}>
              <button type="button" style={btn()} onClick={leaveCounter}>窓口を出る</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
