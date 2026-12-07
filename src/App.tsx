import { useState } from 'react'
import { GameCanvas } from './scene/GameCanvas'
import { useGame, useGameLoop } from './store/game'
import { GuideMap, GuidePanel } from './ui/GuidePanel'
import { Hud } from './ui/Hud'
import { PassCounter } from './ui/PassCounter'
import { RushPanel } from './ui/RushPanel'
import { TitleScreen } from './ui/TitleScreen'
import { box, btn, dock } from './ui/style'

export default function App() {
  useGameLoop()
  const screen = useGame((s) => s.screen)
  const panel = useGame((s) => s.panel)
  const [mapOpen, setMapOpen] = useState(false)
  if (screen === 'title') return <TitleScreen />
  if (screen === 'playing') {
    return (
      <>
        <GameCanvas />
        <Hud onToggleMap={() => setMapOpen((v) => !v)} />
        {panel?.kind === 'rush' && <RushPanel taskId={panel.taskId} />}
        {panel?.kind === 'guide' && <GuidePanel taskId={panel.taskId} />}
        {panel?.kind === 'pass' && <PassCounter />}
        {mapOpen && (
          <div style={{ ...dock, top: 64, bottom: 'auto', zIndex: 40 }}>
            <div style={{ ...box, flexDirection: 'column', alignItems: 'flex-start' }}>
              <GuideMap />
              <button type="button" style={btn()} onClick={() => setMapOpen(false)}>閉じる</button>
            </div>
          </div>
        )}
      </>
    )
  }
  return null
}
