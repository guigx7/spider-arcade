import { appVersion } from '../../utils/version'
import { DECKS, type DeckId } from '../../art/cardArt'
import { DECK_LEVEL, deckOpen, levelOf, PROGRESSION } from '../../modes/progress'
import { useProgress } from '../../store/progressStore'
import { faceUrl, backUrl } from '../../art/sprites'
import { install, needsManualInstall, useCanInstall } from '../../services/install'
import { SPEEDS, useSettings } from '../../store/settingsStore'
import { THEMES, type ThemeId } from '../../themes/themes'
import { canFullscreen, toggleFullscreen, useFullscreen } from '../../utils/fullscreen'
import { Button } from '../ui/Button'
import { Segmented, Slider, Toggle } from '../ui/Controls'
import { play, unlockAudio } from '../../services/audio'
import { PixelIcon } from '../ui/PixelIcon'

export function SettingsPanel() {
  const s = useSettings()
  const level = levelOf(useProgress((p) => p.xp)).level
  const fullscreen = useFullscreen()
  const installable = useCanInstall()
  const set = s.update
  return (
    <div className="settings-box"><div className="settings">
      <section className="panel settings-look">
        <h2>Aparência</h2>
        <fieldset className="setting setting-stack">
          <legend>Tema</legend>
          <div className="theme-grid">
            {(Object.keys(THEMES) as ThemeId[]).map((id) => (
              <label key={id} className="theme" style={{ '--swatch': THEMES[id].css['--table'], '--swatch-line': THEMES[id].css['--primary'] } as React.CSSProperties}>
                <input type="radio" name="theme" checked={s.theme === id} onChange={() => { unlockAudio(); play('button'); set({ theme: id }) }} />
                <span className="theme-art" aria-hidden="true">
                  <img src={backUrl(id, s.deck)} alt="" />
                  <img src={faceUrl('spades', 1, false, s.deck)} alt="" />
                </span>
                {THEMES[id].name}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="setting setting-stack">
          <legend>Baralho</legend>
          <div className="theme-grid deck-grid">
            {(Object.keys(DECKS) as DeckId[]).map((id) => {
              // O baralho em uso nunca tranca, mesmo se veio de antes dos níveis.
              const open = deckOpen(id, level) || s.deck === id
              return (
              <label key={id} className={open ? 'theme' : 'theme deck-locked'} style={{ '--swatch': 'var(--table)', '--swatch-line': 'var(--primary)' } as React.CSSProperties}>
                <input type="radio" name="deck" checked={s.deck === id} disabled={!open} onChange={() => { unlockAudio(); play('flip'); set({ deck: id }) }} />
                <span className="theme-art" aria-hidden="true">
                  <img src={backUrl(s.theme, id)} alt="" />
                  <img src={faceUrl('hearts', 12, false, id)} alt="" />
                  <img src={faceUrl('spades', 1, false, id)} alt="" />
                </span>
                {!open && <span className="deck-lock"><PixelIcon name="lock" />Nível {DECK_LEVEL[id]}</span>}
                {DECKS[id].name}
              </label>
              )
            })}
          </div>
          {PROGRESSION && <p className="setting-note">Nível {level}. Vença partidas para ganhar experiência e liberar baralhos.</p>}
        </fieldset>
      </section>
      <section className="panel">
        <h2>Som</h2>
        <Toggle label="Som ligado" checked={!s.muted} onChange={(on) => { set({ muted: !on }) }} />
        <Slider label="Volume geral" value={s.master} disabled={s.muted} onChange={(master) => { set({ master }) }} />
        <Slider label="Efeitos sonoros" value={s.sfx} disabled={s.muted} onChange={(sfx) => { set({ sfx }) }} />
        <Slider label="Música" value={s.music} disabled={s.muted} onChange={(music) => { set({ music }) }} />
      </section>
      <section className="panel settings-motion">
        <h2>Movimento</h2>
        <Segmented label="Velocidade das animações" options={SPEEDS} value={s.speed} onChange={(speed) => { set({ speed }) }} />
        <Segmented
          label="Movimento reduzido"
          options={[{ value: 'auto', label: 'Do sistema' }, { value: 'reduced', label: 'Ligado' }, { value: 'full', label: 'Desligado' }] as const}
          value={s.motion}
          onChange={(motion) => { set({ motion }) }}
        />
        <Slider label="Partículas" value={s.particles} onChange={(particles) => { set({ particles }) }} />
      </section>
      <section className="panel">
        <h2>Monitor CRT</h2>
        <Toggle label="Efeitos CRT" checked={s.crt} onChange={(crt) => { set({ crt }) }} />
        <Slider label="Linhas de varredura" value={s.scanlines} disabled={!s.crt} onChange={(scanlines) => { set({ scanlines }) }} />
        <Slider label="Vinheta" value={s.vignette} disabled={!s.crt} onChange={(vignette) => { set({ vignette }) }} />
        <Slider label="Granulação" value={s.grain} disabled={!s.crt} onChange={(grain) => { set({ grain }) }} />
      </section>
      <section className="panel settings-foot">
        {canFullscreen() && <Toggle label="Tela cheia" checked={fullscreen} onChange={() => { void toggleFullscreen() }} />}
        <div className="actions">
          {installable && <Button tone="primary" icon={<PixelIcon name="download" />} onClick={() => { void install() }}>Instalar o jogo</Button>}
          <Button icon={<PixelIcon name="restart" />} onClick={s.reset}>Restaurar padrões</Button>
        </div>
        {needsManualInstall() && <p className="note">Para instalar no iPhone ou iPad, toque em Compartilhar e depois em Adicionar à Tela de Início.</p>}
        {appVersion() && <p className="setting-note">Versão {appVersion()}</p>}
      </section>
    </div></div>
  )
}
