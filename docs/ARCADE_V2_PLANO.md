# Arcade V2: auditoria, plano e decisões

Este documento acompanha a especificação `SPIDERCADE_ARCADE_V2.md`. Registra o que já existia, o que foi reaproveitado, as decisões tomadas e onde a implementação diverge da especificação, com o motivo.

## Fase 0: auditoria

### O que já existia e foi reaproveitado

| Sistema | Onde | Situação |
|---|---|---|
| Motor do Spider (mover, distribuir, recolher sequência, revelar) | `src/game/rules.ts`, `deck.ts` | Puro e testado. Só assumia 10 colunas, 104 cartas e distribuição de 10. Foi generalizado sem mudar o Clássico. |
| Contrato de modo (`GameMode`: init, apply, status) | `src/game/types.ts` | Reaproveitado. O Arcade V2 é um novo `GameMode` para a rodada. |
| Histórico imutável com desfazer e refazer | `src/game/history.ts` | Reaproveitado. Cada passo guarda o estado inteiro da rodada (pontos, moedas da rodada, contadores), então desfazer é atômico. |
| RNG determinístico (mulberry32 com seed em texto) | `src/game/rng.ts` | Reaproveitado. Os fluxos separados são seeds derivadas: `seed:board:N`, `seed:shop:N:k`, `seed:reward:N`, `seed:boss`, `seed:event:N`. |
| Save por seed + log de ações, com replay | `src/services/sessionStorage.ts` | Reaproveitado. A corrida (fase, moedas, ofertas já geradas) é salva junto, então loja e recompensa voltam iguais depois de recarregar. |
| Dica, bot guloso e detector de mesa travada | `src/game/hints.ts`, `bot.ts` | Reaproveitados. O bot passa a validar os tabuleiros gerados. |
| Interface: mesa, cartas, animações, faixas, conta de sequência, loja, temas e baralhos | `src/components/**` | Reaproveitada. Os componentes do Arcade foram adaptados ao novo domínio. |

### O que o Arcade antigo fazia e por que mudou

| Arcade antigo | Especificação V2 | Decisão |
|---|---|---|
| 8 rodadas, sempre 10 colunas e 104 cartas | 3 atos e 9 rodadas, mesas de 6, 8 e 10 colunas | Substituído. |
| Limite de movimentos; perder quando acabam | Sem limite de movimentos nas rodadas normais | Removido. A derrota vem da mesa sem saída comprovada ou da desistência. |
| Vitória automática ao bater a meta | Meta de pontos + mínimo de sequências; o jogador escolhe Avançar | Substituído. Dá para continuar jogando depois da meta sem risco de perder. |
| Pontos por ligar cartas e combo de jogadas | Pontos por eventos únicos (revelar, liberar coluna, sequência, cascata) | Substituído. Mover cartas nunca dá pontos. |
| Conta de fichas × mult com 19 talentos | Fórmula `flat × (1 + aditivos) × finais` com 24 artefatos | Substituído. A conta continua aparecendo no meio da mesa, passo a passo. |
| 6 poderes (Lanterna, Salto, Tinta, Ampulheta, Faísca, Pente) | Visão, Transmutação, Armazenamento, Escavação, Segunda Chance, Reorganização, Teleporte, Purificação | Substituído. A Ampulheta e a Faísca não fazem sentido sem limite de movimentos. |
| Pular rodada por etiqueta, apostas do Difícil | Não previstos | Removidos. As dificuldades I a IV cumprem o papel das apostas. |
| Corrida salva com versão 2 | Versão nova do save | Corridas antigas não são compatíveis. Ao abrir o Arcade, a corrida antiga é encerrada e registrada nas estatísticas, sem apagar recordes. |

### Clássico

O Clássico não muda. As regras dele continuam com 10 colunas, 104 cartas e distribuição de 10, agora derivadas da própria mesa. Testes de regressão fixam a mesa inicial, a pontuação e o save do Clássico.

## Plano por fase

### Fase 1: núcleo

1. Motor com número de colunas e de cartas variável (`rules.ts`, `deck.ts`, `invariants.ts`, `layout.ts`).
2. Tabuleiro da rodada a partir do baralho da corrida: conjuntos completos K–A, conservação de cartas, monte múltiplo do número de colunas (`arcade/board.ts`).
3. Validação do tabuleiro com o bot: `solvable` quando o bot alcança o mínimo de sequências, `unknown` quando não alcança no limite. Gera candidatos até achar um `solvable`.
4. Pontuação por eventos com a fórmula da especificação e o detalhamento (`arcade/scoring.ts`).
5. Rodada como `GameMode`: meta, mínimo de sequências, vitória habilitada, derrota só com mesa sem saída comprovada (`arcade/round.ts`).
6. Corrida como máquina de estados: rodada, recompensa, loja, resumo (`arcade/run.ts`).
7. Um chefe representativo (O Carcereiro).
8. HUD e resumo da rodada com a identidade atual.

**Aceite:** completar uma corrida curta; recarregar ou desfazer não duplica nada.

### Fase 2: builds

1. Registro de 24 artefatos com efeitos por gancho (`arcade/artifacts.ts`).
2. Seis poderes: Visão, Transmutação, Armazenamento, Escavação, Segunda Chance e Reorganização.
3. Economia, loja com 3 artefatos e 1 poder, venda, troca de estoque e ofertas estáveis.
4. Recompensa de rodada (1 de 3) e escolha pós-chefe.
5. Conta da sequência com cada artefato na ordem real do cálculo.
6. Simulação de Cascata, Fortuna, Vazio e Oráculo (`npm run balance`).

### Fase 3: profundidade

Encantamentos por carta, oito chefes, eventos de risco, Teleporte e Purificação.

### Fase 4: rejogabilidade

Resumo da corrida completo, quatro dificuldades, infinito, repetir e copiar seed, histórico de corridas e recordes.

### Fase 5: validação

Testes de seeds, chefes, exploits, desfazer, recarga e economia; ajuste de metas com a simulação.

## Decisões e divergências

- **Desbloqueios e conquistas.** O jogo ainda não tem backend, e a orientação atual do projeto é deixar tudo liberado até lá (`PROGRESSION = false`). Os baralhos do Arcade e as dificuldades começam liberados. A coleção registra descobertas locais, sem travar conteúdo.
- **Custo dos poderes e desfazer.** Usar um poder é uma transação separada: a carga gasta não volta com o desfazer. Desfazer depois de usar um poder volta o efeito na mesa, mas o poder continua gasto. Assim não há como recuperar carga desfazendo.
- **Desfazer limitado.** Cada rodada tem um número de desfazeres pela dificuldade. A Segunda Chance desfaz uma jogada além desse limite.
- **Cascata.** O bônus base de cascata (+30) é um evento próprio, mostrado separado, e não passa pelos multiplicadores dos artefatos.
- **Espelho Negro.** Copia o efeito do primeiro artefato de pontuação à esquerda dele que tenha valido naquela conta. A ordem dos artefatos importa e pode ser trocada na loja.
- **Transmutação.** A carta do topo assume o naipe da carta logo acima, se ela estiver aberta e for um valor acima. Vale até o fim da rodada; o baralho da corrida não muda.
- **Visão e Mapa Oculto.** Mostram a carta oculta, sem virá-la. A carta continua fechada para as regras.
- **Baralho da corrida.** 8 conjuntos K–A com IDs fixos. Cada rodada escolhe os conjuntos pela quantidade de cartas da rodada, preferindo os que têm encantamento.
- **Validação da mesa.** `solve` (`src/game/solver.ts`) procura, vendo todas as cartas, um caminho que limpe a mesa inteira sem gastar poder. O caminho é refeito no motor da rodada, com chefe, artefatos e encantamentos (`proveRound`), e só mesa com essa prova é entregue. A meta fica limitada a 85% dos pontos da solução (`PROVEN_SHARE`), então também é sempre alcançável. No Clássico e no Desafio diário as mesas saem de uma lista já provada (`npm run deals`).
- **Segunda Chance.** Volta ao snapshot anterior (`prev`), mesmo com os desfazeres da rodada esgotados.
- **Pedágio.** É a única cobrança que volta com o desfazer, porque é pago por jogada, não por uso de poder.
- **Fim de rodada sem saída.** Perde a rodada quem limpa a mesa sem ser elegível, ou trava sem desfazer e sem poder útil. Desistir também conta como derrota.
- **Briefing no lugar da escolha de rodada.** A versão antiga deixava pular rodadas e escolher etiquetas. A V2 mostra um briefing fixo (meta, mínimo, mesa, chefe, objetivo), e pular rodada não existe mais.
- **Evento de rodada bônus.** Ficou de fora da primeira versão: rendia pontos fáceis e encurtava a decisão da loja.
- **Avançar.** Com a meta batida, o botão Avançar aparece na barra de baixo (tecla A). Dá para continuar jogando e pontuando. Se a conta ainda está correndo, o painel da rodada espera ela terminar.
- **Dados antigos.** A corrida em andamento do Arcade antigo é encerrada e contada como jogada. As estatísticas antigas por dificuldade são descartadas; só o total jogado fica.

## Balanceamento (Fase 2)

`npm run balance -- [corridas] [políticas] [baralho] [dificuldade] [tentativas]` simula corridas inteiras. O jogador simulado explora várias partidas por rodada e fica com a que mais pontua; o número de tentativas é a força dele (24 por padrão, 120 para um jogador atento). Ele compra pelo arquétipo da política e recusa todos os eventos. Funciona como piso: quem escolhe artefatos, poderes e eventos joga acima dele.

Curva atual (Clássico, Iniciante):

| Rodada | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|
| Meta | 220 | 400 | 600 | 1.100 | 1.300 | 1.500 | 2.200 | 2.800 | 3.200 |
| Conjuntos | 3 | 3 | 3 | 4 | 5 | 6 | 7 | 7 | 7 |

O R9 usava a mesa cheia de 8 conjuntos. Somada às duas regras da Tecelã, era um degrau abrupto demais na simulação, e a mesa cheia passou para o infinito.

Com 12 corridas por política e 120 tentativas, todas as builds passam do primeiro ato. Cascata, Fortuna e Vazio, mais a política "qualquer artefato", fecham a corrida inteira em parte das seeds (8–17%). O Oráculo chega ao R8. Os números ainda são hipóteses para ajustar com playtest humano.
