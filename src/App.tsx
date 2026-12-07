import { GameCanvas } from './scene/GameCanvas'
import { useGame, useGameLoop } from './store/game'

export default function App() {
  useGameLoop()
  const screen = useGame((s) => s.screen)
  const startDay = useGame((s) => s.startDay)
  if (screen === 'title') {
    return <button onClick={() => startDay(Date.now() % 1e9)}>1日を始める</button>
  }
  if (screen === 'playing') return <GameCanvas />
  return null
}
