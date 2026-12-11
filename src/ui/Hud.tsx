import { SLOTS, formatClock, slotAt, stationMinuteAt } from '../core/clock'
import { useGame } from '../store/game'
import { score } from '../core/day'
import { FONT, TEXT, btn, useLiveDay } from './style'

const chip = {
  background: 'rgba(255,255,255,0.9)',
  borderRadius: 12,
  padding: '8px 14px',
  fontWeight: 700,
  color: TEXT,
  pointerEvents: 'auto' as const,
}

export function Hud({ onToggleMap }: { onToggleMap(): void }) {
  const day = useLiveDay()
  const fast = useGame((s) => s.fast)
  if (!day) return null
  const label = SLOTS.find((s) => s.id === slotAt(day.elapsedSec))?.label
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', fontFamily: FONT, zIndex: 30 }}>
      <div style={{ ...chip, position: 'absolute', top: 12, left: 12 }}>
        <span style={{ fontSize: 28 }}>{formatClock(stationMinuteAt(day.elapsedSec))}</span> <span>{label}</span>
      </div>
      <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 8, alignItems: 'center' }}>
        {fast && <div style={chip}>×10</div>}
        <button type="button" style={{ ...btn(), pointerEvents: 'auto' }} onClick={onToggleMap}>
          案内図
        </button>
        <div style={chip}>
          スコア <span style={{ fontSize: 24 }}>{score(day).toLocaleString('ja-JP')}</span>
        </div>
      </div>
    </div>
  )
}
