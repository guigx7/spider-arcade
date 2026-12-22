import { AnimatePresence, MotionConfig } from 'motion/react'
import { useEffect, useSyncExternalStore } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Backdrop } from './components/fx/Backdrop'
import { CrtOver, CrtUnder, Curtain, ParticleLayer } from './components/fx/Effects'
import { ArcadeScreen } from './components/screens/ArcadeScreen'
import { AccountLayer } from './components/account/AccountLayer'
import { AccountPanel, AccountScreen } from './components/account/AccountScreen'
import { AchievementsScreen, LevelsScreen } from './components/account/AchievementsScreen'
import { AuthScreen } from './components/account/AuthScreen'
import { EditProfileScreen, ProfileScreen } from './components/account/ProfileScreen'
import { DailyScreen } from './components/screens/DailyScreen'
import { GameScreen } from './components/screens/GameScreen'
import { HelpPanel } from './components/screens/HelpPanel'
import { MenuScreen } from './components/screens/MenuScreen'
import { NewGameScreen } from './components/screens/NewGameScreen'
import { PowersPanel } from './components/screens/PowersPanel'
import { SettingsPanel } from './components/screens/SettingsPanel'
import { StatsScreen } from './components/screens/StatsScreen'
import { Button } from './components/ui/Button'
import { Dialog } from './components/ui/Dialog'
import { ScreenFrame } from './components/ui/ScreenFrame'
import { ToastLayer } from './components/ui/Toast'
import { StageLayer } from './components/fx/StageLayer'
import { AchievementLayer } from './components/fx/AchievementLayer'
import { unlockAudio } from './services/audio'
import { startFeedback } from './services/feedback'
import { startSync, useAccount } from './store/accountStore'
import { useGame } from './store/gameStore'
import { isReduced, onSystemMotionChange, useSettings } from './store/settingsStore'
import { useUi, type Screen } from './store/uiStore'
import { applyTheme } from './themes/themes'

function ScreenSwitch({ screen }: { screen: Screen }) {
  switch (screen) {
    case 'menu': return <MenuScreen />
    case 'new': return <NewGameScreen />
    case 'daily': return <DailyScreen />
    case 'arcade': return <ArcadeScreen />
    case 'game': return <GameScreen />
    case 'stats': return <StatsScreen />
    case 'settings': return <ScreenFrame title="Configurações"><AccountPanel /><SettingsPanel /></ScreenFrame>
    case 'auth': return <AuthScreen />
    case 'profile': return <ProfileScreen />
    case 'edit-profile': return <EditProfileScreen />
    case 'achievements': return <AchievementsScreen />
    case 'levels': return <LevelsScreen />
    case 'account': return <AccountScreen />
    case 'powers': return <ScreenFrame title="Guia do Arcade" back="arcade"><PowersPanel /></ScreenFrame>
    case 'help': return <ScreenFrame title="Como jogar"><HelpPanel onPowers={() => { useUi.getState().navigate('powers') }} /></ScreenFrame>
  }
}

function useAppLifecycle(): void {
  const theme = useSettings((s) => s.theme)
  const deck = useSettings((s) => s.deck)
  useEffect(() => { applyTheme(theme) }, [theme])
  useEffect(() => { document.documentElement.dataset['deck'] = deck }, [deck])

  useEffect(() => {
    const stop = startFeedback()
    const persist = () => { useGame.getState().persist() }
    const onHide = () => { if (document.hidden) persist() }
    const onBack = () => {
      const { screen, navigate } = useUi.getState()
      if (screen !== 'menu') navigate('menu', () => { if (screen === 'game') useGame.getState().leave() })
    }
    const timer = setInterval(persist, 5000)
    addEventListener('pagehide', persist)
    document.addEventListener('visibilitychange', onHide)
    // Depois do onHide: na saída, primeiro grava aqui, depois envia.
    const stopSync = startSync()
    addEventListener('popstate', onBack)
    addEventListener('pointerdown', unlockAudio)
    addEventListener('keydown', unlockAudio)
    return () => {
      stop()
      stopSync()
      clearInterval(timer)
      removeEventListener('pagehide', persist)
      document.removeEventListener('visibilitychange', onHide)
      removeEventListener('popstate', onBack)
      removeEventListener('pointerdown', unlockAudio)
      removeEventListener('keydown', unlockAudio)
    }
  }, [])
}

export function App() {
  useAppLifecycle()
  const { screen, confirm, ask } = useUi()
  const asking = useAccount((s) => s.offer || s.conflict !== null)
  const motion = useSettings((s) => s.motion)
  const reduced = useSyncExternalStore(onSystemMotionChange, () => isReduced(motion))
  useEffect(() => { document.documentElement.dataset['motion'] = reduced ? 'reduced' : 'full' }, [reduced])

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <Backdrop />
      <CrtUnder />
      <div className="stage" inert={confirm !== null || asking}><ScreenSwitch screen={screen} /></div>
      <AccountLayer />
      <AnimatePresence>
        {confirm && (
          <Dialog key="confirm" title={confirm.title} tone="danger" onClose={() => { ask(null) }}>
            <p>{confirm.text}</p>
            <div className="actions">
              <Button data-autofocus onClick={() => { ask(null) }}>Cancelar</Button>
              <Button tone="danger" onClick={() => { ask(null); confirm.onYes() }}>{confirm.yes}</Button>
            </div>
          </Dialog>
        )}
      </AnimatePresence>
      <UpdateNotice />
      <ToastLayer />
      <ParticleLayer />
      <StageLayer />
      <AchievementLayer />
      <Curtain />
      <CrtOver />
    </MotionConfig>
  )
}

function UpdateNotice() {
  const { needRefresh: [ready, setReady], updateServiceWorker } = useRegisterSW()
  const screen = useUi((s) => s.screen)
  // Nunca no meio de uma partida.
  if (!ready || screen === 'game') return null
  return (
    <div className="update" role="status">
      <p>Há uma versão nova do jogo.</p>
      <Button size="sm" onClick={() => { setReady(false) }}>Depois</Button>
      <Button size="sm" tone="primary" onClick={() => { void updateServiceWorker(true) }}>Atualizar</Button>
    </div>
  )
}
