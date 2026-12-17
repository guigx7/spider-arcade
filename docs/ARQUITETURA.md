# Notas técnicas do SpiderArcade

Documento interno, coberto pela mesma [licença proprietária](../LICENSE) do projeto.

## Comandos

Requer Node 24 ou mais novo, porque os scripts rodam TypeScript direto.

```bash
npm install
npm run dev
```

| Comando | O que faz |
| --- | --- |
| `npm run check` | Typecheck, lint, testes e build, nesta ordem |
| `npm run build` e `npm run preview` | Build de produção em `dist/` e servidor local |
| `npm run balance` | Simula partidas para calibrar o Arcade |
| `npm run icons` | Regera favicon e ícones do app a partir da mascote |
| `npm run readme-art` | Regera a logo e a vitrine de baralhos em `docs/` |
| `node scripts/card-sheet.ts saida.png` | Folha de contato do baralho (aceita `compact` e o nome do baralho: `escuro`, `neon` ou `gatos`) |

`dist/` é estático e usa caminhos relativos: serve em qualquer hospedagem, inclusive em subpasta. A PWA precisa de HTTPS ou localhost.

## Arquitetura

```
src/
  game/        motor puro: baralho, regras, histórico, dicas, seeds
  modes/       classic, daily e arcade/ sobre o mesmo contrato GameMode
  store/       Zustand: partida, mesa, ajustes, estatísticas, interações
  services/    áudio, saves, instalação, ligação entre eventos e efeitos
  animation/   linha do tempo, geometria da mesa, partículas
  art/         pixel art gerada por código
  themes/      paletas
  components/  game/, screens/, ui/, fx/
```

O fluxo tem mão única:

1. `store/interactions.ts` traduz mouse, toque e teclado em ações.
2. O modo aplica a ação com o motor e devolve um estado novo e uma lista de eventos.
3. `animation/timeline.ts` transforma os eventos em tempos. Cartas, sons e partículas leem essa mesma linha do tempo.

### Decisões

- **O save é seed + log de ações.** Restaurar reaplica o log pelo motor. Um save adulterado ou de versão antiga é descartado, nunca vira estado ilegal. Mudar `game/rng.ts`, `game/deck.ts` ou as regras invalida saves e muda os desafios diários; há um teste que trava a sequência do gerador.
- **As 104 cartas ficam em uma só camada** e só o `transform` muda. O arraste escreve direto na posição, sem passar pelo React.
- **Pixels exatos.** Quando cabe, a carta é ajustada a um múltiplo inteiro da arte de 51×71. Abaixo de 60 px de largura entra um desenho compacto, com índice em dobro.
- **Seis temas, três cenas.** Petróleo, Rubi, Ametista e Fósforo usam a teia de seda; Vórtice e Arcano têm fundo animado, verso de carta e desenho de mesa próprios (`scene` em `themes/themes.ts`).
- **Guia de poderes.** Abre pela tela do Arcade, pelo botão `?` ou pela tecla `I` durante a corrida, e deixa usar dali o poder que está na mão.
- **Quatro baralhos.** Claro, Sombrio (`art/horror.ts`), Neon (`art/neon.ts`) e Gatos (`art/cats.ts`) dividem grade e índices, e são independentes do tema. A escolha fica em Configurações, em Aparência.
- **A logo é arte do jogo.** `art/logo.ts` desenha as letras e a Aranha de Espadas, que faz as vezes do segundo "A" e também gera o favicon.
- **Ícones próprios.** `art/icons.ts` guarda os ícones em grade de 12×12, no lugar de uma biblioteca de traço fino que destoava da pixel art.
- **Carta parada não tem transform no corpo.** Inclinação, salto e virada só existem durante o movimento, para manter 60 FPS com 104 cartas.
- **O prefixo `spidercade`** em saves e seeds é o nome antigo do projeto. Trocá-lo apagaria recordes e mudaria os desafios diários.
- **Arcade separado.** Fica em `modes/arcade/`, com estado, pontuação, save e estatísticas próprios. O Clássico não importa nada dele.

### Regras da casa

- Distribuir não conta como movimento e não custa pontos.
- Desfazer devolve pontos e movimentos. No Arcade há limite por rodada.
- Trocar uma partida clássica já iniciada por outra conta como derrota. Recomeçar o mesmo baralho não conta.
- Recordes só são marcados em vitórias.
- O desafio diário usa a data local. A dificuldade do dia também vem da seed.

## Diferenças em relação ao guia visual

- Rank e naipe ficam lado a lado no índice, e não empilhados, para o naipe continuar visível em colunas comprimidas.
- Numerais, B, T e C usam uma fonte própria. Na Pixelify Sans, 5 parece S e C parece O.
- Paus e ouros têm um leve desvio de matiz em relação a espadas e copas, para facilitar a partida com quatro naipes.
- Há uma música ambiente sintetizada, com volume próprio. Para removê-la, basta zerar o controle.
