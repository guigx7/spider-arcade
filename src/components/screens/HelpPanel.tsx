import type { ReactNode } from 'react'
import type { Rank } from '../../game/types'
import { MiniColumn } from '../game/MiniCards'
import { Button } from '../ui/Button'
import { PixelIcon } from '../ui/PixelIcon'

const KEYS: readonly [readonly string[], string][] = [
  [['←', '→', '↑', '↓'], 'Mover o cursor'],
  [['Enter', 'Espaço'], 'Selecionar e soltar'],
  [['D'], 'Distribuir'],
  [['H'], 'Dica'],
  [['Z'], 'Desfazer'],
  [['Y'], 'Refazer'],
  [['R'], 'Recomeçar'],
  [['P', 'Esc'], 'Pausar'],
  [['M'], 'Som'],
  [['F'], 'Tela cheia'],
  [['1', '2', '3', '4'], 'Usar poder no Arcade'],
  [['I'], 'Guia de poderes'],
]
const RUN = Array.from({ length: 13 }, (_, i) => ['spades', (13 - i) as Rank] as const)

function Verdict({ ok, children }: { ok: boolean; children: ReactNode }) {
  return <span className="verdict" data-ok={ok}><PixelIcon name={ok ? 'check' : 'cross'} />{children}</span>
}

function Rule({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <li className="panel rule">
      <div className="rule-art" aria-hidden="true">{children}</div>
      <h3>{title}</h3>
      <p>{text}</p>
    </li>
  )
}

export function HelpPanel({ onPowers }: { onPowers: () => void }) {
  return (
    <div className="help">
      <section className="panel goal">
        <div>
          <h2>O objetivo</h2>
          <p>Monte uma sequência do Rei ao Ás, toda do mesmo naipe. Ela sai da mesa sozinha. <b>Com oito, você vence.</b></p>
        </div>
        <div className="goal-run" aria-hidden="true"><MiniColumn cards={RUN} /></div>
      </section>

      <ul className="rules">
        <Rule title="Desça de um em um" text="Solte uma carta sobre outra que valha exatamente um a mais. O naipe pode ser qualquer um.">
          <figure><MiniColumn cards={[['spades', 8], ['hearts', 7]]} lift={1} glow="good" /><Verdict ok>Pode</Verdict></figure>
          <figure><MiniColumn cards={[['spades', 8], ['hearts', 5]]} lift={1} glow="bad" /><Verdict ok={false}>Não pode</Verdict></figure>
        </Rule>
        <Rule title="Leve o grupo inteiro" text="Várias cartas andam juntas só quando estão em ordem e são do mesmo naipe.">
          <figure><MiniColumn cards={[['spades', 6], ['spades', 5], ['spades', 4]]} glow="good" /><Verdict ok>Anda junto</Verdict></figure>
          <figure><MiniColumn cards={[['spades', 6], ['hearts', 5], ['spades', 4]]} glow="bad" /><Verdict ok={false}>Não anda</Verdict></figure>
        </Rule>
        <Rule title="Aproveite o espaço vazio" text="Uma coluna vazia aceita qualquer carta ou grupo. É o melhor lugar para reorganizar a mesa.">
          <figure><MiniColumn cards={[]} /></figure>
          <PixelIcon name="arrow" />
          <figure><MiniColumn cards={[['hearts', 12], ['hearts', 11]]} glow="good" /></figure>
        </Rule>
        <Rule title="Sem jogada? Distribua" text="Cai uma carta em cada coluna, até cinco vezes. Antes, preencha as colunas vazias.">
          <figure><MiniColumn cards={['back']} /></figure>
          <PixelIcon name="arrow" />
          <figure className="deal-art"><MiniColumn cards={[['clubs', 10]]} /><MiniColumn cards={[['hearts', 3]]} /><MiniColumn cards={[['spades', 13]]} /></figure>
        </Rule>
      </ul>

      <section className="panel">
        <h2>Pontos no Clássico</h2>
        <dl className="scores">
          <div><dd>500</dd><dt>para começar</dt></div>
          <div data-tone="bad"><dd>−1</dd><dt>por movimento</dt></div>
          <div data-tone="good"><dd>+100</dd><dt>por sequência</dt></div>
          <div><dd>0</dd><dt>para distribuir</dt></div>
        </dl>
        <p className="note">Desfazer devolve o ponto gasto.</p>
      </section>

      <section className="panel">
        <h2>Para jogar melhor</h2>
        <ul className="plain-list">
          <li>Vire primeiro as cartas fechadas das colunas mais curtas.</li>
          <li>Entre duas jogadas, prefira a que junta cartas do mesmo naipe.</li>
          <li>Esvazie uma coluna assim que der, e só a ocupe com um bom motivo.</li>
          <li>Esgote as jogadas úteis antes de distribuir.</li>
        </ul>
      </section>

      <section className="panel">
        <h2>Mouse e toque</h2>
        <ul className="plain-list">
          <li><b>Arraste</b> a carta até a coluna, ou toque nela e depois no destino.</li>
          <li><b>Toque duas vezes</b> na mesma carta para ela ir ao melhor lugar.</li>
          <li><b>Toque no baralho</b> para distribuir.</li>
        </ul>
      </section>

      <section className="panel help-arcade">
        <div>
          <h2>Modo Arcade</h2>
          <p>No Arcade há meta de pontos, limite de movimentos, combos e poderes. O guia mostra o que cada poder faz, com exemplos.</p>
        </div>
        <Button tone="reward" icon={<PixelIcon name="bolt" />} onClick={onPowers}>Ver os poderes</Button>
      </section>

      <section className="panel help-keys">
        <h2>Teclado</h2>
        <dl className="keys">{KEYS.map(([keys, text]) => <div key={text}><dt>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt><dd>{text}</dd></div>)}</dl>
      </section>
    </div>
  )
}
