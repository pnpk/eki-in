import { useGame } from '../store/game'
import { ACCENT, FONT, TEXT, btn } from './style'

export function TitleScreen() {
  const startDay = useGame((s) => s.startDay)
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        background: '#E3E7E9',
        fontFamily: FONT,
        color: TEXT,
      }}
    >
      <h1 style={{ margin: 0, fontSize: 56, borderBottom: `6px solid ${ACCENT}` }}>駅員の1日</h1>
      <p style={{ margin: 0, fontSize: 18 }}>始発から終電まで、ホームと窓口をひとりで守ろう</p>
      <button type="button" style={{ ...btn(false, true), fontSize: 20, padding: '12px 32px' }} onClick={() => startDay(Date.now() % 1e9)}>
        1日を始める
      </button>
    </div>
  )
}
