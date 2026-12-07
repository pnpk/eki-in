import { runnerDistance } from '../core/tasks/rush'
import { RUNNER_SPEED } from '../core/tuning'
import { useGame } from '../store/game'
import { box, btn, dock, row, useLiveDay } from './style'

export function RushPanel({ taskId }: { taskId: string }) {
  // 残り秒を小数 1 桁で出すので 10 Hz で描き直す
  const day = useLiveDay(10)
  const dispatch = useGame((s) => s.dispatch)
  const task = day?.rushTasks.find((t) => t.id === taskId)
  if (!day || !task) return null
  const sec = Math.max(0, task.departSec - day.elapsedSec).toFixed(1)
  const dist = runnerDistance(task, day.elapsedSec)
  const m = Math.round(dist)
  const k = (dist / RUNNER_SPEED).toFixed(1)
  const decide = (decision: 'board' | 'stop') => dispatch({ type: 'rushDecide', taskId, decision })
  return (
    <div style={dock}>
      <div style={{ ...box, flexDirection: 'column' }}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>発車まで あと {sec} 秒</div>
        <div>ドアまで {m} m（走って約 {k} 秒）</div>
        <div style={row}>
          <button type="button" style={btn(false, true)} onClick={() => decide('board')}>乗せる</button>
          <button type="button" style={btn()} onClick={() => decide('stop')}>次の電車へ</button>
        </div>
      </div>
    </div>
  )
}
