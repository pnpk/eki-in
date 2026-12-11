import { useGame } from '../store/game'
import { ACCENT, FONT, TEXT, btn } from './style'

const pct = (ok: number, bad: number): string => (ok + bad === 0 ? '—' : `${Math.round((ok / (ok + bad)) * 100)}%`)

const cell = { padding: '6px 10px', textAlign: 'right' as const, borderBottom: '1px solid #E3E7E9' }

export function DailyReport() {
  const report = useGame((s) => s.report)
  const replaySameDay = useGame((s) => s.replaySameDay)
  const nextDay = useGame((s) => s.nextDay)
  if (!report) return null
  const { total, stars, bySlot, rush, pass, guide, unhandledAtClose, highlights } = report
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        overflowY: 'auto',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        background: '#E3E7E9',
        fontFamily: FONT,
        color: TEXT,
        padding: 16,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ background: '#fff', borderRadius: 16, padding: 24, maxWidth: 640, width: '100%', margin: 'auto', boxShadow: '0 4px 16px rgba(0,0,0,0.2)', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h1 style={{ margin: 0, borderBottom: `4px solid ${ACCENT}` }}>日報</h1>
        <div aria-label={`星 ${stars}`} style={{ fontSize: 40, color: ACCENT }}>
          {[1, 2, 3].map((i) => (i <= stars ? '★' : '☆')).join('')}
        </div>
        <div>
          合計スコア <span style={{ fontSize: 32, fontWeight: 700 }}>{total.toLocaleString('ja-JP')}</span>
        </div>
        <table style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead>
            <tr>
              {['時間帯', '対応', '失敗', '点数'].map((h) => (
                <th key={h} style={{ ...cell, textAlign: h === '時間帯' ? 'left' : 'right' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bySlot.map((r) => (
              <tr key={r.slot}>
                <td style={{ ...cell, textAlign: 'left' }}>{r.label}</td>
                <td style={cell}>{r.handled}</td>
                <td style={cell}>{r.failed}</td>
                <td style={cell}>{r.points.toLocaleString('ja-JP')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div>駆け込み: 無事 {rush.ok}件・失敗 {rush.failed}件・遅れ 合計 {Math.round(rush.delaySec)}秒</div>
        <div>
          定期券: 発行 {pass.issued}件・間違い {pass.wrong}件・帰った客 {pass.left}人（正確さ {pct(pass.issued, pass.wrong)}）
        </div>
        <div>
          道案内: 答えた {guide.answered}件・間違い {guide.wrong}件・行ってしまった客 {guide.left}人（正答率 {pct(guide.answered, guide.wrong)}）
        </div>
        <div>終業時の未対応 {unhandledAtClose}件</div>
        <div>
          <div style={{ fontWeight: 700 }}>気をつけること</div>
          {highlights.length === 0 ? (
            <div>特になし。よい1日でした</div>
          ) : (
            <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>
              {highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" style={btn()} onClick={replaySameDay}>もう一度この日を遊ぶ</button>
          <button type="button" style={btn(false, true)} onClick={nextDay}>次の日へ</button>
        </div>
      </div>
    </div>
  )
}
