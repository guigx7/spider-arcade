const KEYS: readonly [string, string][] = [
  ['← → ↑ ↓', 'Mover o cursor'],
  ['Enter ou Espaço', 'Selecionar e soltar'],
  ['D', 'Distribuir 10 cartas'],
  ['H', 'Dica'],
  ['Z', 'Desfazer'],
  ['Y', 'Refazer'],
  ['R', 'Recomeçar'],
  ['P ou Esc', 'Pausar'],
  ['M', 'Ligar ou desligar o som'],
  ['F', 'Tela cheia'],
  ['1 a 4', 'Usar um poder no Arcade'],
]

export function HelpPanel() {
  return (
    <div className="help">
      <section className="panel">
        <h2>Regras</h2>
        <ul className="plain-list">
          <li>Monte sequências do Rei ao Ás do mesmo naipe. Cada sequência pronta sai da mesa, e oito delas vencem o jogo.</li>
          <li>Uma carta pode pousar sobre outra um valor acima, de qualquer naipe. Coluna vazia aceita qualquer carta.</li>
          <li>Várias cartas só andam juntas se estiverem em ordem e forem do mesmo naipe.</li>
          <li>Sem saída? Distribua mais dez cartas, uma por coluna. Nenhuma coluna pode estar vazia.</li>
        </ul>
      </section>
      <section className="panel">
        <h2>Pontos</h2>
        <ul className="plain-list">
          <li>Você começa com 500 pontos.</li>
          <li>Cada movimento custa 1 ponto. Distribuir não custa nada.</li>
          <li>Cada sequência completa vale 100.</li>
          <li>Desfazer devolve o ponto gasto.</li>
        </ul>
      </section>
      <section className="panel">
        <h2>Mouse e toque</h2>
        <ul className="plain-list">
          <li>Arraste a carta até a coluna, ou toque nela e depois no destino.</li>
          <li>Toque duas vezes na mesma carta para enviá-la ao melhor destino.</li>
          <li>Toque no baralho para distribuir.</li>
        </ul>
      </section>
      <section className="panel">
        <h2>Teclado</h2>
        <dl className="keys">{KEYS.map(([key, text]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{text}</dd></div>)}</dl>
      </section>
    </div>
  )
}
