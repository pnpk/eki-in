import { GameCanvas } from './scene/GameCanvas'
import { useGame, useGameLoop } from './store/game'
import { DailyReport } from './ui/DailyReport'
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
  // 案内図はストアが持ち、画面が変わるたびに閉じる
  const mapOpen = useGame((s) => s.mapOpen)
  const toggleMap = useGame((s) => s.toggleMap)
  const closeMap = useGame((s) => s.closeMap)
  if (screen === 'title') return <TitleScreen />
  if (screen === 'playing') {
    return (
      <>
        <GameCanvas />
        <Hud onToggleMap={toggleMap} />
        {panel?.kind === 'rush' && <RushPanel taskId={panel.taskId} />}
        {panel?.kind === 'guide' && <GuidePanel taskId={panel.taskId} />}
        {panel?.kind === 'pass' && <PassCounter />}
        {mapOpen && (
          <div style={{ ...dock, top: 64, bottom: 'auto', zIndex: 40 }}>
            <div style={{ ...box, flexDirection: 'column', alignItems: 'flex-start' }}>
              <GuideMap />
              <button type="button" style={btn()} onClick={closeMap}>閉じる</button>
            </div>
          </div>
        )}
      </>
    )
  }
  return <DailyReport />
}
