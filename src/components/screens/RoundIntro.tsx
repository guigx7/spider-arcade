import { BOSS_ROUNDS, BOSSES, DIFFICULTIES, MODIFIERS, objectiveText, PERKS, TAGS, TOTAL_ROUNDS } from '../../modes/arcade/catalog'
import { bossFor, canSkip, isBossRound, tagFor } from '../../modes/arcade/run'
import type { TagId } from '../../modes/arcade/types'
import { useGame } from '../../store/gameStore'
import { arcadeSnapshotOf, type Session } from '../../store/session'
import { useUi } from '../../store/uiStore'
import { formatNumber, suitsLabel } from '../../utils/format'
import { PerkIcon } from '../game/arcadeIcons'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { PixelIcon } from '../ui/PixelIcon'
import type { IconName } from '../../art/icons'

type ArcadeSession = Extract<Session, { kind: 'arcade' }>

const TAG_ICONS: Record<TagId, IconName> = { purse: 'coins', arsenal: 'bolt', gift: 'pouch', sale: 'tag', rare: 'gem' }
export const TagIcon = ({ id }: { id: TagId }) => <PixelIcon name={TAG_ICONS[id]} />

/** Antes de cada rodada: o que vem pela frente, e a escolha entre jogar e pular. */
export function RoundIntro({ session, onQuit }: { session: ArcadeSession; onQuit: () => void }) {
  const { run, config } = session
  const begin = useGame((s) => s.beginRound)
  const navigate = useUi((s) => s.navigate)
  const moves = arcadeSnapshotOf(session).arcade.movesLeft
  const boss = config.boss ? BOSSES[config.boss] : null
  const modifier = MODIFIERS[config.modifier]
  const tag = tagFor(run)
  const nextBoss = BOSS_ROUNDS.find((r) => r > run.round)
  const upcoming = nextBoss && !boss ? bossFor(run.seed, nextBoss) : null
  const level = DIFFICULTIES[run.difficulty].name + (run.stake > 0 ? `, aposta ${run.stake}` : '')
  return (
    <Dialog
      title={boss ? boss.name : `Rodada ${run.round}`}
      tone={boss ? 'danger' : 'plain'}
      className="round-intro"
      wide
    >
      <p className="round-kicker">{boss ? 'Chefe' : 'Rodada'} {run.round} de {TOTAL_ROUNDS} · {level}</p>
      <dl className="facts round-facts">
        <div><dt>Meta</dt><dd>{formatNumber(config.target)}</dd></div>
        <div><dt>Movimentos</dt><dd>{moves}</dd></div>
        <div><dt>Baralho</dt><dd>{suitsLabel(config.suits)}</dd></div>
      </dl>
      <div className="round-rules">
        {boss
          ? <p className="rule-card" data-tone="boss"><PixelIcon name="skull" /><b>{boss.name}</b><span>{boss.text}</span></p>
          : <p className="rule-card" data-tone={modifier.tone}><PixelIcon name="web" /><b>{modifier.name}</b><span>{modifier.text}</span></p>}
        <p className="rule-card" data-tone="goal"><PixelIcon name="trophy" /><b>Objetivo especial</b><span>{objectiveText(config.objective)}. Vale 3 moedas.</span></p>
        {config.stolen && (
          <p className="rule-card" data-tone="boss"><PerkIcon id={config.stolen} /><b>Talento desligado</b><span>{PERKS[config.stolen].name} não vale nesta rodada.</span></p>
        )}
        {run.tags.length > 0 && (
          <p className="rule-card" data-tone="good"><PixelIcon name="tag" /><b>Na próxima loja</b><span>{run.tags.map((t) => TAGS[t].name).join(', ')}</span></p>
        )}
      </div>
      {upcoming && nextBoss && (
        <p className="round-next"><PixelIcon name="skull" /><span>Chefe na rodada {nextBoss}: <b>{BOSSES[upcoming].name}</b>. {BOSSES[upcoming].text}</span></p>
      )}
      <div className="round-choice">
        <Button tone={boss ? 'danger' : 'primary'} size="lg" data-autofocus onClick={begin}>
          {boss ? 'Enfrentar o chefe' : 'Jogar rodada'}
        </Button>
        {canSkip(run) && (
          <Button tone="select" size="lg" icon={<TagIcon id={tag} />} onClick={() => { navigate('game', () => { useGame.getState().skipRound() }) }}>
            Pular rodada<small>Sem pontos nem loja. Ganha {TAGS[tag].name}: {TAGS[tag].text.toLowerCase()}</small>
          </Button>
        )}
        {!canSkip(run) && isBossRound(run.round) && <p className="note">Chefes não podem ser pulados.</p>}
      </div>
      <div className="actions"><Button onClick={onQuit}>Salvar e sair</Button></div>
    </Dialog>
  )
}
