# Spidercade — Arcade V2: Game Design & Implementation Specification

> Documento de referência para implementação com Claude Code. Idioma da interface: PT-BR, salvo convenção já adotada pelo projeto. Os nomes técnicos neste documento são sugestões; respeitar a arquitetura, o estilo de código e a identidade visual existentes.

**Status:** proposta de redesenho do modo Arcade sobre um MVP existente.  
**Escopo:** gameplay, sistemas de roguelike, economia, progressão, rejogabilidade, balanceamento e arquitetura.  
**Prioridade:** tornar o Arcade divertido e distinto do modo clássico antes de aumentar o volume de conteúdo.

---

## 0. Instruções para o Claude Code

O Spidercade já possui um MVP com identidade visual aprovada, interface funcional e jogabilidade de Paciência Spider satisfatória no modo Clássico. O modo Arcade existe, mas ainda não oferece profundidade, progressão ou incentivo suficientes para repetir partidas.

### Objetivo da implementação

Transformar o modo Arcade em um roguelike original baseado nas regras do Paciência Spider. Usar como inspiração os princípios de design de roguelikes de cartas: builds emergentes, economia, decisões de risco, descoberta de sinergias, escalada de poder e vontade de tentar novamente. **Não copiar a interface, os nomes, os personagens, os assets ou as mecânicas específicas de outro jogo.**

### Processo obrigatório

1. Antes de alterar qualquer arquivo, inspecionar o repositório, identificar a stack real, o motor do Spider, os modos existentes, a persistência, a estrutura de conteúdo, os componentes visuais e os testes.
2. Mapear quais sistemas do Arcade já existem e quais precisam ser corrigidos, substituídos ou ampliados. Não presumir que esta especificação corresponde à implementação atual.
3. Elaborar um plano incremental por fase, indicando arquivos afetados, dependências e critérios de aceite.
4. Preservar integralmente o modo Clássico, a identidade visual, as interações de cartas, a responsividade e os recursos já funcionais. Não reescrever o motor base se ele puder ser reaproveitado.
5. Implementar primeiro o núcleo jogável descrito nas fases 1 e 2; validar cada fase antes de avançar.
6. Centralizar regras em serviços, reducers ou módulos de domínio testáveis. Não espalhar regras de artefatos ou chefes pelos componentes de apresentação.
7. Usar dados configuráveis para conteúdo e balanceamento; evitar números mágicos e duplicação de lógica.
8. Adicionar testes automatizados de regras, pontuação, seeds, persistência, economia e regressão do modo Clássico.
9. Executar os comandos de build, lint, typecheck e testes disponíveis no projeto. Corrigir falhas introduzidas pelas mudanças.
10. Registrar decisões e divergências justificadas em relação a esta especificação. Não inventar recursos existentes e não declarar funcionalidades concluídas sem validá-las.

**Convenção:** MUST = requisito obrigatório; SHOULD = recomendação forte; LATER = expansão posterior. Todos os números de balanceamento são hipóteses iniciais, não requisitos imutáveis. Caso exista conflito entre aparência e lógica, manter a identidade visual e corrigir a lógica.

---

## 1. Visão de produto

O Arcade não deve ser simplesmente o modo Clássico com itens especiais. Deve ser um jogo de construção de estratégia cujo mecanismo de execução é o Paciência Spider.

### Pilares

- **Decisão:** o jogador escolhe, em vez de apenas receber melhorias aleatórias.
- **Sinergia:** dois ou três efeitos complementares criam uma build significativamente melhor que a soma de itens isolados.
- **Escalada:** a pontuação, o poder e a complexidade aumentam durante a run.
- **Variedade:** diferentes seeds, ofertas, desafios e baralhos permitem estratégias distintas.
- **Justiça:** perdas devem resultar de decisões, riscos assumidos ou limites compreensíveis, não de impossibilidade arbitrária.
- **Domínio:** jogar novamente aumenta o conhecimento do jogador e amplia as opções de jogo.
- **Recompensa:** mesmo uma derrota pode gerar descobertas, recordes ou desbloqueios legítimos.

### O que preservar do Spider

- Regras intuitivas de ordem decrescente.
- Organização de colunas e uso estratégico de espaços vazios.
- Revelação de cartas ocultas.
- Compras do monte.
- Remoção de sequências completas Rei–Ás do mesmo naipe, salvo exceções explicitamente concedidas por um efeito Arcade.
- Respostas visuais e mecânicas das cartas que já funcionam no Clássico.

### O que evitar

- Oito ou nove partidas clássicas completas em sequência.
- Limite de tempo obrigatório ou movimentação excessivamente punitiva.
- Pontos por movimentar cartas inutilmente.
- Upgrades permanentes que tornam o grind necessário para vencer.
- Artefatos que apenas aumentam números, sem complementar estratégias.
- Chefes que impossibilitam uma determinada build sem aviso.
- Embaralhamento arbitrário, destruição permanente de itens ou alterações imprevisíveis do tabuleiro.
- Aumento da quantidade de conteúdo antes da validação do loop central.

---

## 2. Loop principal da run

```mermaid
flowchart TD
    A[Escolher baralho e dificuldade] --> B[Gerar rodada]
    B --> C[Jogar Spider e completar objetivos]
    C --> D{Resultado}
    D -->|Vitória| E[Receber moedas e escolher recompensa]
    D -->|Derrota| J[Resumo da run e descobertas]
    E --> F[Loja / evento opcional]
    F --> G{Última rodada?}
    G -->|Não| B
    G -->|Sim| H[Registrar vitória]
    H --> I{Continuar no infinito?}
    I -->|Sim| B
    I -->|Não| J
    J --> A
```

- Uma run principal tem **3 atos e 9 rodadas**, sendo duas rodadas normais e um chefe por ato.
- Ato 1: formação da build e familiarização com os efeitos.
- Ato 2: especialização e desenvolvimento das sinergias.
- Ato 3: teste dos limites da build.
- Duração pretendida: **25–40 minutos** para uma run completa, sem contar o infinito.
- A primeira escolha relevante deve acontecer em até aproximadamente 3 minutos.
- O jogador pode pausar, fechar o jogo e retomar a run.
- As rodadas normais e chefes utilizam o mesmo motor do Spider com parâmetros específicos.
- Após o chefe final, registrar a vitória imediatamente; continuar no infinito não deve anular essa vitória.

### Fluxo de navegação

`MENU_ARCADE -> SELECT_DECK -> SELECT_DIFFICULTY -> ROUND -> REWARD -> SHOP/ENCOUNTER -> ROUND ... -> RUN_SUMMARY`

A oferta de evento não deve bloquear a progressão. Comandos inválidos para a fase atual devem ser rejeitados pelo domínio.

---

## 3. Rodadas menores, objetivos e derrota

Ao contrário do Clássico, não é obrigatório limpar todo o tabuleiro para vencer a rodada Arcade.

### Condições de vitória

Uma rodada deve exigir simultaneamente:

1. `score >= targetScore`;
2. `completedSequences >= minimumSequences`;
3. Ausência de objetivo obrigatório de chefe pendente, quando aplicável.

Quando atingir as condições, oferecer **Avançar**. Permitir continuar voluntariamente para cumprir objetivos secundários, conseguir bônus por limpar a mesa ou melhorar o resultado, desde que ainda haja jogadas válidas. Se a vitória já estiver habilitada, o jogador não pode perder a rodada apenas por continuar tentando limpar a mesa; permitir encerrar preservando a vitória. Recompensas e transição são concedidas apenas uma vez.

### Condições de derrota

- Objetivos não atingidos e nenhuma jogada, compra válida do monte ou poder legal capaz de progredir.
- Limite específico de recursos imposto por um desafio, quando esgotado.
- Desistência explícita confirmada pelo jogador.

Se houver ciclos de movimentos válidos sem progresso, não declarar derrota automaticamente sem prova; oferecer desistência e, quando possível, análise/hint. Nunca usar um cronômetro real obrigatório. Não impor limite de movimentos às rodadas normais.

### Configuração inicial de balanceamento

| Rodada | Tipo | Colunas | Cartas disponíveis (referência) | Meta de pontos | Mínimo de sequências |
|---|---|---:|---:|---:|---:|
| 1 | Normal | 6 | 39 | 160 | 1 |
| 2 | Normal | 6 | 39 | 280 | 2 |
| 3 | Chefe | 6 | 39 | 500 | 2 |
| 4 | Normal | 8 | 52 | 1.000 | 3 |
| 5 | Normal | 8 | 52–78 | 1.300 | 3 |
| 6 | Chefe | 8 | 78 | 1.800 | 3 |
| 7 | Normal | 10 | 78–104 | 2.400 | 3 |
| 8 | Normal | 10 | 104 | 3.000 | 4 |
| 9 | Chefe | 10 | 104 | 4.000 | 4 |

Os valores acima só devem ser usados como pontos de partida. Ajustar metas e distribuição após simular builds e fazer playtests. Cada tabuleiro precisa conter cartas suficientes para atingir os objetivos, respeitar a regra de compra do monte e o número de colunas.

### Objetivos opcionais

Distribuir 0–1 objetivo secundário por rodada normal, com recompensa clara:

- Liberar três colunas distintas.
- Completar uma sequência antes da primeira compra do monte.
- Completar uma cascata de duas sequências entre compras.
- Revelar um número específico de cartas.
- Vencer sem utilizar consumíveis.
- Limpar completamente o tabuleiro.

Não usar um objetivo que seja incompatível com o baralho ou com o modificador da rodada.

### HUD de gameplay

Mostrar, sem poluir a mesa: ato/rodada, pontuação atual/meta, sequências completas/mínimo, cartas ou compras restantes, moedas, artefatos ativos, consumíveis, objetivo secundário e modificador de chefe. Exibir efeito completo ao selecionar ou passar sobre um artefato. Não substituir a identidade visual atual.

---

## 4. Motor de pontuação

### Eventos pontuáveis iniciais

| Evento | Pontos base |
|---|---:|
| Revelar carta inicialmente oculta pela primeira vez | +5 |
| Liberar uma coluna pela primeira vez na rodada | +20 |
| Completar sequência válida Rei–Ás | +100 |
| Completar uma sequência adicional desde a última compra do monte | +30 (bônus de cascata) |
| Cumprir objetivo secundário pela primeira vez | +50 |
| Limpar completamente o tabuleiro pela primeira vez | +300 |

O evento de completar sequência é o núcleo da pontuação. Artefatos indicam explicitamente quais eventos modificam. Para simplificar e prevenir farming, não multiplicar pontuações de movimentos, revelações ou colunas por padrão.

### Fórmula de pontuação por evento

```text
flat = basePoints + sum(applicableFlatBonuses)
additiveMultiplier = 1 + sum(applicableAdditiveMultiplierBonuses)
finalMultiplier = product(applicableFinalMultipliers)
score = floor(max(0, flat * additiveMultiplier * finalMultiplier * bossModifier))
```

- Bônus como `+0.5x` são aditivos: 1 + 0,5 = 1,5.
- Efeitos como `x2` são multiplicadores finais: x2 e x3 resultam em x6.
- Arredondamento ocorre uma vez ao final. Definir limites numéricos seguros para o infinito e uso de inteiro seguro/representação grande conforme a stack.
- Os efeitos devem ter ordem determinística e prioridades explícitas. Restrições de chefe que desativem uma família de efeitos devem filtrar esses efeitos antes da aplicação.
- Pontos totais da rodada são zerados ao começar a próxima rodada. Pontos totais da run acumulam os valores confirmados.

### Exemplo

```text
Sequência completa: 100
Bônus de artefatos: +60 +60
Multiplicadores finais: x2 e x3
Total: (100 + 60 + 60) * 2 * 3 = 1.320 pontos
```

### Cascatas

Uma cascata é uma série de sequências completas sem uma nova compra do monte entre elas. A compra reinicia o contador; movimentos regulares não. O contador é reiniciado entre rodadas. O bônus base de cascata e os artefatos de cascata são efeitos distintos e devem ser exibidos separadamente. Não descontar o tempo de reflexão do usuário.

### Prevenção de exploits MUST

- Cada carta tem ID único; revelações pontuam uma vez por carta/rodada.
- Colunas pontuam uma vez por ID de coluna/rodada.
- Uma sequência removida tem um ID de evento estável; não permitir processá-la duas vezes.
- Não conceder pontuação por mover cartas entre colunas repetidamente.
- Undo restaura atomicamente o estado da jogada (inclusive pontos, moedas, contadores, flags, cargas e elegibilidade de recompensas), ou é tratado mediante política equivalente comprovadamente livre de duplicação.
- Undo não restaura sua própria carga de uso indefinidamente; tratar o custo como uma transação separada não reversível no Arcade.
- Eventos e recompensas precisam ser idempotentes.
- Reabrir o jogo não pode duplicar recompensas, ofertas ou moedas.

---

## 5. Artefatos: sistema principal de builds

Artefatos são efeitos passivos que sobrevivem entre rodadas **da mesma run**. Começar com cinco espaços. Permitir equipar, comprar, vender, substituir e, posteriormente, aprimorar. A limitação obriga o jogador a escolher.

### Requisitos de design de conteúdo

- Todo artefato tem ID, nome, descrição objetiva, raridade, preço, tags de sinergia, eventos, efeito, condição e estado opcional.
- Toda descrição deve corresponder ao comportamento real.
- Um item comum precisa ser útil sozinho; itens raros e lendários podem alterar profundamente uma estratégia.
- Itens que copiam efeitos não podem copiar a si mesmos ou iniciar recursão infinita. Definir prevenção de ciclos e ordem de ativação.
- Não oferecer itens cuja função seja impossível no baralho atual.
- Recompensar especialização, mas não impedir que o jogador altere o rumo de uma build.
- Separar efeitos de pontuação, manipulação, economia, defesa e escalada.

### Catálogo inicial de 24 artefatos para a Fase 2

Os efeitos são propostas testáveis. Começar por quatro arquétipos totalmente implementados antes de ampliar o catálogo. Grupos podem compartilhar itens.

| ID | Nome | Raridade | Efeito | Tags |
|---|---|---|---|---|
| golden-core | Núcleo de Ouro | Comum | +$3 por sequência completa. | economy, sequence |
| glass-eye | Olho de Vidro | Comum | Ao completar sequência, revelar uma carta oculta adicional elegível. | reveal, control |
| domino | Efeito Dominó | Incomum | +30 pontos por sequência anterior desde a última compra. | cascade, flat |
| solar-crown | Coroa Solar | Incomum | +50 pontos em sequência de ouros; somente oferecer se houver ouros. | suit, flat |
| spectral-engine | Motor Espectral | Raro | Sequências completadas sem consumíveis usados na rodada recebem x1,5. | purity, final-mult |
| dark-mirror | Espelho Negro | Raro | Repete uma vez o efeito elegível do primeiro artefato de pontuação equipado. | copy, synergy |
| empty-dungeon | Masmorra Vazia | Incomum | +20 pontos por coluna vazia no instante da conclusão. | empty, flat |
| broken-clock | Relógio Quebrado | Raro | Primeiro consumível da rodada não gasta carga, quando aplicável. | manipulation, recovery |
| chaos-heart | Coração do Caos | Lendário | Sequência com pelo menos uma carta modificada recebe x2. | manipulation, modified |
| golden-spider | Aranha Dourada | Lendário | +0,1 de multiplicador aditivo por sequência anterior concluída na run. | scaling, sequence |
| overload | Sobrecarga | Raro | x2 a partir da terceira sequência da mesma cascata. | cascade, final-mult |
| copper-web | Teia de Cobre | Comum | +15 pontos por sequência. | flat, sequence |
| vault-key | Chave do Cofre | Comum | +$2 por primeira coluna liberada, com teto de $6 por rodada. | economy, empty |
| polished-glass | Vidro Polido | Comum | +10 pontos adicionais por carta revelada pela primeira vez. | reveal, flat |
| silver-thread | Fio de Prata | Incomum | +20 pontos por sequência de cascata depois da primeira. | cascade, flat |
| hidden-map | Mapa Oculto | Incomum | Revela a identidade da próxima carta oculta em duas colunas no início da rodada, sem alterar sua posição. | control, info |
| lucky-token | Ficha da Sorte | Comum | Primeira atualização da loja da rodada custa $1 a menos. | economy, shop |
| open-gate | Portão Aberto | Comum | +40 pontos na primeira sequência com uma coluna vazia. | empty, flat |
| reserve-battery | Bateria Reserva | Incomum | Ao vencer rodada com consumível não utilizado, +$2. | economy, purity |
| alchemy-kit | Kit Alquímico | Incomum | Primeira modificação de carta da rodada concede +$2. | manipulation, economy |
| etched-sigil | Selo Gravado | Raro | +0,5 de multiplicador aditivo em sequência com carta encantada. | enchant, add-mult |
| cursed-coin | Moeda Maldita | Raro | +$6 ao concluir rodada contendo uma maldição ativa; não concede bônus por reaplicação. | curse, economy |
| deep-reserve | Reserva Profunda | Raro | Ao concluir duas sequências na rodada, recebe um consumível aleatório elegível se houver espaço. | control, recovery |
| web-of-fate | Teia do Destino | Lendário | A primeira sequência após cada compra recebe x2 se revelar pelo menos uma carta anteriormente oculta ao ser removida. | reveal, sequence |

Catálogo-alvo de lançamento: 40 artefatos balanceados, não necessariamente todos disponíveis inicialmente. Expansões: até 120+ após validação.

### Arquétipos de builds

| Build | Estratégia | Exemplos de sinergia |
|---|---|---|
| Cascata | Completar várias sequências entre compras. | Dominó + Espelho Negro + Sobrecarga |
| Fortuna | Gerar moedas e transformar economia em poder. | Núcleo de Ouro + Chave do Cofre + Ficha da Sorte |
| Alquimia | Modificar e encantar cartas. | Kit Alquímico + Selo Gravado + Coração do Caos |
| Vazio | Criar e manter colunas vazias. | Masmorra Vazia + Portão Aberto + Chave do Cofre |
| Oráculo | Controlar informação e revelar cartas. | Olho de Vidro + Mapa Oculto + Teia do Destino |
| Caos | Aceitar desvantagens em troca de benefícios. | Moeda Maldita + Coração do Caos |
| Evolução | Escalar ao longo da run. | Aranha Dourada + Selo Gravado + itens escaláveis |
| Pureza | Evitar consumíveis e maximizar bônus. | Motor Espectral + Bateria Reserva |

### Exemplo de build Cascata

Considerando apenas os artefatos (sem o bônus de cascata base):

- Efeito Dominó: +30 por sequência anterior na cascata.
- Espelho Negro: repete o bônus do Dominó.
- Sobrecarga: x2 a partir da terceira sequência.

| Sequência | Pontuação |
|---:|---:|
| 1 | 100 |
| 2 | 160 |
| 3 | 440 |
| 4 | 560 |
| 5 | 680 |
| Total | 1.940 |

O jogador precisa entender essa combinação pela interface, e querer experimentar outra na próxima run.

---

## 6. Poderes consumíveis

Consumíveis são poderes ativos para manipular a mesa ou recuperar recursos. Inventário inicial: até três consumíveis simultâneos. Efeitos com seleção de alvo precisam de prévia, confirmação, validação e possibilidade de cancelar antes da confirmação. Um uso inválido não gasta carga.

| Poder | Efeito sugerido | Prioridade |
|---|---|---|
| Visão | Revela a identidade de até três cartas ocultas elegíveis; definir se vira a carta ou apenas mostra informação. | Alta |
| Transmutação | Altera temporariamente o naipe de uma carta exposta. | Alta |
| Armazenamento | Coloca uma carta exposta em slot temporário desbloqueado; sua saída respeita regras definidas. | Alta |
| Escavação | Revela uma carta oculta elegível sem mover as restantes. | Alta |
| Segunda Chance | Desfaz uma jogada anterior por custo de carga, sem permitir duplicação. | Alta |
| Reorganização | Permite ordenar uma janela definida de cartas futuras do monte. | Média |
| Teleporte | Move uma carta exposta para um destino permitido por esse efeito. | Média |
| Purificação | Remove uma maldição da carta selecionada. | Média |
| Mutação | Sobe/desce um valor em um nível, garantindo que a regra de sequência permaneça consistente. | Posterior |

Priorizar os seis primeiros poderes seguros para a Fase 2; lançar oito quando validados. Não implementar mutação de valor até que invariantes de baralho e solucionabilidade sejam definidos e testados. Mudança temporária de naipe deve expirar/restaurar-se de forma previsível. Por padrão, não destruir cartas do baralho.

Sinergias: gerar moedas por uso, fortalecer cartas modificadas, recuperar cargas e ganhar bônus quando finalizar sem usar poderes. O uso deve ser uma estratégia legítima, não só uma ferramenta de emergência.

---

## 7. Encantamentos de cartas

Encantamentos modificam cartas específicas e persistem durante a run. Não desbloquear poder numérico permanentemente entre runs. A carta encantada continua sendo uma carta reconhecível do Spider.

| Encantamento | Efeito inicial |
|---|---|
| Dourada | +$3 ao integrar sequência concluída. |
| Espectral | +40 pontos à sequência concluída que a contém. |
| Cristal | Amplifica uma sequência; começar com x1,2, máximo uma ativação por sequência. |
| Evolutiva | Aumenta seu bônus a cada conclusão que a utiliza durante a run. |
| Camaleão | Pode assumir outro naipe por uma regra explícita e limitada. |
| Amaldiçoada | Penalidade enquanto ativa, com recompensa ou sinergia ao integrá-la em sequência. |

### Identidade e composição de cartas

- O baralho da run possui IDs persistentes, ranks, suits, encantamentos e atributos definidos. O tabuleiro da rodada referencia instâncias elegíveis do baralho.
- Em rodadas menores, selecionar conjuntos completos de Rei a Ás compatíveis com as regras. As cartas não selecionadas continuam existindo no baralho da run.
- Encantamentos persistem no ID da carta; informar ao usuário se uma carta encantada não participa da próxima rodada. Preferir conjuntos que incluam os investimentos feitos, sem alterar artificialmente a solução.
- Mudanças permanentes de valor/naipes, remoção e duplicação de cartas exigem validação de contagem e solucionabilidade da composição futura. São LATER; não quebrar o gerador para implementá-las cedo.
- Evitar efeitos recursivos ou empilhamento infinito sem limite estabelecido.

---

## 8. Economia e loja

Moeda exclusiva da run. Não usar dinheiro real, não misturar com progresso permanente e não vender vantagem fora da run.

### Recompensas monetárias iniciais

| Origem | Valor |
|---|---:|
| Início da run | $6 |
| Vitória em rodada normal | $8 |
| Vitória em chefe | $14 |
| Objetivo secundário | +$3 |
| Mesa totalmente limpa | +$5 |
| Venda de artefato | 50% do preço de compra, arredondado para baixo |

Moedas não podem ficar negativas. Recompensas por evento são idempotentes. Itens vendidos não concedem novamente benefícios de aquisição.

### Raridade e preços

| Raridade | Peso inicial | Preço inicial |
|---|---:|---:|
| Comum | 55% | $4–6 |
| Incomum | 30% | $7–9 |
| Raro | 13% | $10–15 |
| Lendário | 2% | $16–22 |

Pesos normalizados depois de filtrar itens elegíveis; não garantir itens incompatíveis. Ponderar parcialmente tags de sinergias existentes, mantendo uma parcela de ofertas divergentes. Não garantir uma build completa.

### Composição da loja

- Três ofertas de artefatos.
- Uma oferta de consumível, preço inicial $4.
- Uma oferta de encantamento após seu desbloqueio, preço inicial $6.
- Atualizar as ofertas por $3; usar escalada por atualizações sucessivas se necessário para evitar abuso.
- Vender artefato equipado; exigir confirmação.
- Ampliar inventário apenas em recompensa especial ou oferta rara.
- Comprar com inventário cheio exige escolher um item a substituir/vender; nunca descartar automaticamente.
- As ofertas permanecem estáveis ao reabrir a loja ou recarregar a página.
- Escolher comprar, atualizar ou ignorar a loja deve ser uma decisão válida.

A vitória em rodada normal concede moedas + escolha pequena. A loja não deve permitir que todos os itens sejam adquiridos sem sacrifício. Mostrar preço, efeito, raridade, compatibilidade e inventário disponível.

---

## 9. Recompensas de rodada e chefes

### Normal

- Imediatamente receber a recompensa monetária anunciada.
- Escolher uma de três recompensas menores e compatíveis: consumível, melhoria/encantamento modesto ou bônus monetário. Pode ignorar se não interessar.
- Abrir a loja.

### Chefe

Escolher uma de três opções que alterem a build significativamente:

1. Artefato raro elegível, com opção de escolher de uma pequena seleção.
2. Expansão de um espaço do inventário, até limite configurável.
3. Fortuna: $20.

Oferecer alternativas quando um inventário já tiver alcançado o máximo. A recompensa escolhida não deve mudar quando recarregar o jogo, nem ser concedida repetidamente. A escolha é irreversível após confirmação.

### Final da run

- Vitória: registrar dificuldade/baralho vencidos, recordes, desbloqueios e opção de infinito.
- Derrota: registrar descobertas reais, estatísticas, recordes obtidos, conquistas elegíveis e oferecer nova run sem penalidade permanente.

---

## 10. Chefes

O chefe altera uma regra de forma explícita e previsível. Seu modificador deve ser revelado antes da rodada, idealmente durante a loja anterior, para permitir preparação. Dificuldades avançadas podem combinar modificadores compatíveis.

| ID | Chefe | Modificador | Aprendizado |
|---|---|---|---|
| warden | O Carcereiro | Uma coluna anunciada fica bloqueada até a primeira sequência; validar que outras colunas ainda permitem progresso. | Organização |
| reflection | O Reflexo | Multiplicadores finais desativados até duas sequências concluídas. | Pontos base |
| cursed-king | O Rei Amaldiçoado | Cartas amaldiçoadas reduzem pontos; completar a primeira sequência afetada remove a penalidade conforme a regra anunciada. | Manipulação |
| weaver | A Tecelã | Duas restrições anunciadas e meta elevada. | Teste final |
| collector | O Colecionador | Colunas vazias concedem menos benefícios ou não contam para um efeito definido. Não bloquear esvaziamento. | Flexibilidade |
| fog | A Névoa | Limita poderes de informação, sem apagar informações já reveladas. | Raciocínio |
| tollkeeper | O Pedágio | O primeiro uso de cada tipo de poder exige custo adicional anunciado, respeitando alternativas legais. | Gestão |
| monolith | O Monólito | Bônus de cascata limitado até alcançar uma meta secundária clara. | Adaptação |

### Restrições MUST

- Modificador não invalida totalmente uma build escolhida sem possibilidade de adaptação.
- Validar o tabuleiro com o modificador ativo.
- Não destruir artefatos permanentemente; restrições temporárias devem estar claramente marcadas.
- Não embaralhar arbitrariamente posições já conhecidas.
- Combinações de chefes precisam passar por validação de compatibilidade.
- Se um tabuleiro gerado não satisfizer os requisitos mínimos sob as restrições, rejeitá-lo antes de apresentá-lo.

---

## 11. Eventos de risco e recompensa

Eventos opcionais após algumas rodadas. Nunca ocultar o custo ou tornar a recusa punitiva. Mostrar consequências antes de confirmar.

1. Ganhar $15 e receber duas cartas amaldiçoadas elegíveis.
2. Sacrificar um artefato para aprimorar outro.
3. Receber um lendário e perder um espaço de inventário, desde que o estado continue válido.
4. Enfrentar rodada bônus para receber recompensa rara; oferecer saída segura se recusado.
5. Futuras lojas oferecem itens mais raros e mais caros.
6. Encantar uma carta gratuitamente em troca de penalidade temporária na próxima rodada.
7. Trocar dois consumíveis por um raro, quando elegíveis.
8. Abrir uma oferta de artefato com desconto; pagar agora ou recusar.
9. Aceitar um objetivo secundário mais exigente em troca de bônus monetário.
10. Trocar uma melhoria por outra compatível com a build.

A escolha e o resultado devem ser determinísticos conforme a seed e o histórico, persistidos e resistentes a reload.

---

## 12. Progressão permanente e recompensas de longo prazo

**Diretriz principal:** progressão horizontal. O jogador desbloqueia possibilidades e variedade, não uma árvore de força que torne o grind necessário para vencer.

### Baralhos iniciais

| Nome | Estilo / trade-off | Desbloqueio sugerido |
|---|---|---|
| Clássico | Equilibrado, sem modificadores. | Inicial |
| Dourado | Começa com mais dinheiro; quatro espaços de artefatos. | Acumular $50 em uma run |
| Espectral | Começa com poderes de manipulação; menos moedas iniciais. | Utilizar 20 poderes em uma run |
| Caótico | Começa com artefato raro e maldição aleatória. | Vencer uma run com maldição ativa |
| Oráculo | Começa com informação adicional; recebe menos dinheiro. | Vencer sem poderes de revelação |
| Infinito | Especializado em artefatos evolutivos, com compensação econômica ou de espaço. | Alcançar a décima rodada pós-vitória no infinito (rodada global 19) |

Começar com quatro baralhos validados; ampliar para 8–12. O Clássico deve conseguir vencer sem desbloqueios. Cada baralho deve preservar uma identidade mecânica com custo/benefício, e não ser uma evolução estritamente superior ao anterior.

### Coleção / enciclopédia

Registrar artefatos, consumíveis, encantamentos, chefes, baralhos, sinergias especiais e dificuldades.

Estados distintos:

- `locked`: ainda indisponível no pool.
- `unlocked`: pode aparecer nas runs.
- `discovered`: foi encontrado/usado de acordo com a regra exibida.
- `mastered`: venceu uma run utilizando o conteúdo, quando aplicável.

Mostrar progresso `descobertos/total`, filtros por raridade e arquétipo, efeito e condições de desbloqueio. Permitir consultar itens durante e depois da run. Para chefes e outros tipos de conteúdo, adaptar a definição de domínio ao comportamento real, sem marcar um item como utilizado quando ele apenas apareceu na loja.

### Conquistas e recompensas

| Conquista | Recompensa proposta |
|---|---|
| Primeiro chefe derrotado | Novo poder |
| Primeira vitória | Novo baralho |
| 10.000 pontos em uma rodada | Novo artefato |
| Vitória sem comprar artefatos | Verso de carta exclusivo |
| Vitória sem utilizar poderes | Novo desafio |
| Cinco vitórias com baralhos diferentes | Baralho especial |
| Derrotar todos os chefes disponíveis | Tema visual exclusivo |

Conectar opcionalmente conquistas já existentes do Clássico a cosméticos/conteúdos Arcade. Não modificar requisitos preexistentes nem obrigar quem prefere um modo a jogar o outro.

---

## 13. Dificuldades

Cada vitória desbloqueia a dificuldade seguinte. Registrar resultados por baralho e dificuldade. Começar com quatro níveis; ampliar após balanceamento.

| Nível | Modificador adicional |
|---|---|
| I — Iniciante | Regras padrão |
| II — Desafiante | Metas de pontuação mais altas |
| III — Escassez | Menos moedas por rodada |
| IV — Ruína | Lojas mais caras e maldições adicionais compatíveis |
| V — Abismo | Chefes com restrições mais exigentes |
| VI — Imortal | Modificadores acumulados e metas elevadas |

Os modificadores propostos são acumulativos, com exceções claramente descritas. Não bloquear artefatos essenciais ou o acesso à jogabilidade normal atrás de dificuldade extrema. Recompensas dos níveis avançados devem privilegiar domínio, desafios e cosméticos.

---

## 14. Modo infinito

Após o chefe final, oferecer **Encerrar com vitória** ou **Continuar no infinito**. A vitória principal é contabilizada uma única vez.

- Metas crescem de maneira progressiva; referência inicial: `nextTarget = floor(currentTarget * 1.4)`.
- Exemplo: 4.000 -> 5.600 -> 7.840 -> 10.976 -> 15.366 -> 21.513.
- Chefes e modificadores retornam em combinações compatíveis.
- Lojas, economia e upgrades continuam respeitando limites e a progressão numérica.
- Registrar melhor rodada, melhor sequência e maior pontuação de infinito.
- O jogador pode encerrar voluntariamente a qualquer momento entre rodadas.
- Evitar overflow, recursão de efeitos, números ilegíveis e animações excessivamente longas.

O infinito deve ser o espaço para builds extraordinárias, não uma obrigação para completar a progressão principal.

---

## 15. Rejogabilidade: por que iniciar outra run?

| Motivação | Sistema |
|---|---|
| Curiosidade | Descobertas e sinergias ainda desconhecidas |
| Poder | Multiplicadores e builds que ultrapassam expectativas |
| Experimentação | Baralhos, ofertas e estratégias diferentes |
| Domínio | Dificuldades e vitórias por arquétipo |
| Colecionismo | Enciclopédia e cosméticos |
| Competição | Recordes e desafios compartilhados |
| Narrativa emergente | Eventos e escolhas que tornam cada run memorável |

### Tela de fim de run MUST

Não apresentar apenas Game Over. Mostrar:

- Vitória ou derrota e motivo verificável.
- Ato, rodada, baralho, dificuldade, duração e seed.
- Pontuação total, melhor sequência, maior multiplicador, sequências completas.
- Comparação com recordes pessoais relevantes, destacando recorde novo.
- Build final: artefatos, encantamentos e consumíveis usados.
- Descobertas, conquistas e desbloqueios efetivamente obtidos.
- Progresso de um próximo objetivo, somente quando representar progresso verdadeiro.
- Botões: Nova run, Repetir seed, Copiar/compartilhar seed e Histórico.

**Regra:** Nova run deve ser acessível em poucos cliques. Uma vitória não precisa ser o único resultado recompensador, mas não criar progresso artificial, pressão de retorno, recompensas fictícias ou perda de streak obrigatória.

### Estatísticas pessoais

- Histórico completo, filtrável por baralho e dificuldade.
- Recordes de pontuação total, pontuação de uma sequência, rodada infinita e vitórias.
- Artefatos e builds mais utilizados, quando útil.
- Registro de melhores runs para revisitar e compartilhar.
- Salvamento local inicialmente; sincronização opcional se o projeto já possuir infraestrutura para perfil.

---

## 16. Desafios diários e semanais (LATER)

### Diário

Mesmo conteúdo e mesma seed de configuração para todos: baralho inicial, dificuldade, tabuleiros, chefes e ofertas iniciais. Decisões podem alterar o estado e ofertas futuras de maneira determinística. Definir versão do conteúdo, fuso/data de corte e regras de desempate.

### Semanal

Exemplos:

- Sem multiplicadores finais.
- Apenas cartas de dois naipes.
- Economia dobrada e preços triplicados.
- Chefes com dois modificadores compatíveis.
- Três artefatos lendários iniciais, sem loja.

### Rankings

Recordes locais primeiro. Rankings online posteriormente, separados por versão de regras, seed/desafio, baralho e dificuldade. Validar runs em servidor por replay determinístico ou outra estratégia confiável; não confiar apenas na pontuação reportada pelo cliente. Não tratar o modo competitivo como obrigatório.

---

## 17. Geração de tabuleiros e balanceamento

Este é um risco técnico central. Uma distribuição impossível não deve decidir a derrota do jogador antes que ele tenha oportunidade de agir.

### Invariantes de composição

- Gerar baralhos a partir de conjuntos completos de ranks K–A e naipes válidos.
- Quantidade total distribuída = cartas no tabuleiro inicial + monte + quaisquer pilhas/reservas previstas. IDs não podem desaparecer ou duplicar.
- Cada compra do monte deve ter uma quantidade/regra compatível com o número de colunas do Arcade. Se o motor clássico exigir uma carta por coluna e colunas não vazias, respeitar isso ou definir explicitamente uma regra exclusiva do Arcade sem alterar o Clássico.
- Para tabuleiros pequenos, ajustar quantidade inicial e compras de forma que não sobrem cartas indevidamente. O número de cartas por rodada é parâmetro; não hardcodear o baralho clássico de 104 em todos os casos.
- O número de sequências exigidas nunca supera o número de conjuntos realmente formáveis.
- Validar chefes e restrições antes de exibir a rodada.

### Seeds e RNG determinístico

- Gerar uma seed de run e manter fluxos separados para `board`, `shop`, `rewards`, `bosses` e `encounters` (ou estratégia equivalente).
- Mesma seed + versão de conteúdo + ações = mesmo resultado lógico.
- Não usar `Math.random()` diretamente em decisões de gameplay determinístico.
- Persistir estado do RNG, índices/streams e ofertas já geradas, inclusive durante ações e reload.
- RNG cosmético separado para não alterar os resultados de gameplay.

### Validar jogabilidade

- Gerar tabuleiros construtivamente ou usar um solver com limite de custo, rejeitando candidatos inválidos.
- A validação deve testar a possibilidade de atingir pelo menos o objetivo de sequências sob as regras ativas. A meta de pontos depende da build, portanto também testar envelopes de builds plausíveis para a progressão.
- Não alegar que um solver limitado provou impossibilidade se a busca apenas excedeu o orçamento. Distinguir `solvable`, `unsolvable` e `unknown`.
- Um recurso de emergência inicial pode reduzir frustração, sem garantir vitória.
- Testar centenas/milhares de seeds offline de forma automatizada; registrar falhas reprodutíveis.
- Testar a economia e a curva de metas simulando builds diferentes. Nenhum arquétipo precisa vencer toda seed, mas vários devem ter caminhos viáveis.

---

## 18. Game feel e experiência visual

**Preservar a identidade visual existente.** Reutilizar componentes, assets, paletas, tipografia e animações já aprovados. Evoluir apenas os feedbacks necessários ao Arcade.

### Ao completar uma sequência

1. Destacar e remover as cartas com a animação existente ou equivalente.
2. Exibir pontos base.
3. Ativar visualmente cada artefato que contribuiu.
4. Exibir bônus fixos, multiplicadores e restrições em ordem real de cálculo.
5. Mostrar total final e atualizar a progressão da rodada.
6. Usar efeitos sonoros e partículas proporcionais ao resultado, desde que compatíveis com o visual.
7. Se completar o objetivo, comunicar vitória habilitada de forma clara.

Exemplo ilustrativo de breakdown (os dois multiplicadores finais são hipotéticos):

```text
SEQUÊNCIA COMPLETA
Base                         100
Efeito Dominó               +60
Espelho Negro               +60
Multiplicador final A        x2
Multiplicador final B        x3
TOTAL                       1.320
```

- As animações refletem o cálculo do motor, não calculam a pontuação.
- Permitir acelerar/ignorar animações longas, ajustar volume e reduzir efeitos visuais.
- Usar texto e ícones além de cor para comunicar raridade/estado.
- Antecipar a regra de chefe e mostrar tooltip acessível.
- Loja: nome, efeito, raridade, preço e condições de compra claramente visíveis.
- Feedback de estado inválido sem perder consumíveis nem alterar a mesa.

---

## 19. Arquitetura técnica orientativa

Adaptar nomes aos padrões existentes do repositório. Separar motor base, regras Arcade, conteúdo e apresentação. Implementar migrações compatíveis quando necessário.

```text
src/
  game/
    core/                 # motor Spider existente: cards, board, moves, sequences, validation
    modes/
      classic/            # preservado; testes de regressão
      arcade/
        run/
        rounds/
        scoring/
        economy/
        shop/
        artifacts/
        consumables/
        enchantments/
        bosses/
        encounters/
    events/
    rng/
    persistence/
  content/
    artifacts/
    consumables/
    enchantments/
    bosses/
    decks/
    unlocks/
  progression/
    collection/
    achievements/
    statistics/
    challenges/
```

### Eventos de domínio

```ts
// Tipo ilustrativo; preferir discriminated unions com payload próprio no código real.
type GameEventKind =
  | 'CARD_REVEALED'
  | 'CARD_MOVED'
  | 'COLUMN_EMPTIED'
  | 'SEQUENCE_COMPLETED'
  | 'STOCK_DEALT'
  | 'CONSUMABLE_USED'
  | 'SCORE_CALCULATED'
  | 'ROUND_STARTED'
  | 'ROUND_WON'
  | 'ROUND_LOST'
  | 'ARTIFACT_PURCHASED'
  | 'BOSS_DEFEATED'
  | 'RUN_COMPLETED'
  | 'RUN_FAILED';

interface DomainEvent<TPayload> {
  id: string;
  kind: GameEventKind;
  runId: string;
  roundId: string;
  actionId: string;
  payload: TPayload;
}

type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';

interface ArtifactDefinition {
  id: string;
  name: string;
  description: string;
  rarity: Rarity;
  price: number;
  tags: string[];
  triggers: GameEventKind[];
  effectId: string;
}

const goldenCore: ArtifactDefinition = {
  id: 'golden-core',
  name: 'Núcleo de Ouro',
  description: 'Ganhe $3 por sequência completa.',
  rarity: 'common',
  price: 5,
  tags: ['economy', 'sequence'],
  triggers: ['SEQUENCE_COMPLETED'],
  effectId: 'grant-coins-on-sequence',
};
```

### Motor de regras

- UI emite comandos; domínio valida e aplica transações; domínio emite eventos sem depender de React/DOM.
- Registry de efeitos resolve `effectId` em implementações testáveis.
- Separar `definition` (conteúdo estático) de `instance` (ID, estado, nível, contadores da run).
- Uma ação é processada atomicamente: validar -> modificar tabuleiro -> detectar eventos -> resolver efeitos -> registrar score/moedas -> verificar transição -> persistir.
- Efeitos têm prioridade e ordenação estáveis; prevenir ciclos e cascatas infinitas.
- Evitar efeitos colaterais diretos no render.
- `ScoreBreakdown` deve retornar base, entradas de bônus fixo, multiplicadores aditivos e finais, modificadores, total e IDs dos efeitos.
- Estado serializável e versionado; não persistir funções ou referências de UI.

### Modelo conceitual de estado

```ts
type RunPhase = 'round' | 'reward' | 'shop' | 'encounter' | 'summary' | 'completed';

interface RoundState {
  id: string;
  index: number;
  act: number;
  targetScore: number;
  minimumSequences: number;
  score: number;
  completedSequences: number;
  cascadeCount: number;
  revealedCardIds: string[];
  rewardedColumnIds: string[];
  appliedEventIds: string[];
  victoryEligible: boolean;
  rewardClaimed: boolean;
  bossId?: string;
  // board, stock, modifier state, objective state, undo and action history
}

interface RunState {
  schemaVersion: number;
  contentVersion: string;
  id: string;
  seed: string;
  deckId: string;
  difficultyId: string;
  phase: RunPhase;
  coins: number;
  totalScore: number;
  round: RoundState;
  artifactSlotLimit: number;
  consumableSlotLimit: number;
  // persistent deck, artifact instances, consumable instances, offers, RNG, run history, victory status
}
```

Tipos acima não são um contrato para substituir tipos já existentes. Expandir apenas o necessário e usar payloads tipados. Para alto desempenho, manter índices em memória quando apropriado e serializar de modo consistente.

### Persistência

Separar a run ativa do perfil permanente.

**Run:** seed, content/rules version, estados RNG, ato/rodada, pontos, moedas, tabuleiro, baralho, encantamentos, artefatos, inventário, cargas, ofertas, objetivos, restrições, recompensas e histórico de eventos.

**Perfil:** desbloqueios, descobertas, conquistas, recordes, resultados por baralho/dificuldade, histórico de runs e configurações.

- Salvar após toda ação confirmada relevante, com escrita consistente.
- Restaurar exatamente o estado após reload, inclusive se estiver na loja ou seleção de recompensas.
- Manter versionamento e migrar saves existentes do Clássico, quando necessário. Se um save Arcade antigo tornar-se incompatível, informar e oferecer encerramento/recomeço; não apagar silenciosamente estatísticas existentes.
- Registrar vitória final sem dupla contagem ao continuar no infinito.
- Não armazenar funções em JSON; derivar comportamento por IDs de conteúdo e versão.

---

## 20. Roadmap de implementação incremental

### Fase 0 — Auditoria

- [ ] Identificar motor, componentes, estado, persistência, RNG, interface e limitações existentes.
- [ ] Especificar diferença entre Clássico e Arcade atual.
- [ ] Reunir testes de regressão antes de alterar o núcleo.
- [ ] Definir plano de integração com os padrões do projeto.

### Fase 1 — Corrigir o núcleo Arcade

- [ ] Máquina de estados da run, 3 atos, 9 rodadas configuráveis.
- [ ] Tabuleiros menores e objetivos baseados em pontos + sequências.
- [ ] Pontuação por eventos e proteção contra farming/undo.
- [ ] Seed determinística e persistência.
- [ ] Pelo menos um modificador de chefe representativo.
- [ ] HUD e resumo da rodada integrados à identidade atual.
- [ ] Validar geração e regressão do Clássico.

**Aceite:** um jogador completa uma run curta com regras compreensíveis; recarregar ou desfazer não duplica recompensas.

### Fase 2 — Builds realmente divertidas

- [ ] Registry de artefatos, 24 opções iniciais, quatro arquétipos validados.
- [ ] Seis poderes consumíveis seguros.
- [ ] Economia, loja, venda, ofertas e atualização determinística.
- [ ] Recompensa de rodada e escolha pós-chefe.
- [ ] Pipeline com breakdown e feedback dos artefatos.
- [ ] Testar builds de Cascata, Fortuna, Vazio e Oráculo; posteriormente integrar Alquimia e outros arquétipos.

**Aceite:** o jogador possui escolhas relevantes, pelo menos quatro builds conseguem concluir runs em seeds plausíveis, e consegue reconhecer sinergias pelo feedback da UI.

### Fase 3 — Profundidade

- [ ] Encantamentos persistentes por carta da run.
- [ ] Oito chefes distintos com restrições compatíveis.
- [ ] Dez eventos opcionais de risco.
- [ ] Expandir os arquétipos e catálogo até 40 artefatos conforme balanceamento.
- [ ] Expandir para oito consumíveis estáveis.

### Fase 4 — Rejogabilidade

- [ ] Tela de resumo de run completa.
- [ ] Coleção, descobertas e domínio.
- [ ] Quatro baralhos iniciais validados e desbloqueios horizontais.
- [ ] Conquistas, histórico e recordes locais.
- [ ] Quatro dificuldades iniciais; progressão por baralho.
- [ ] Infinito opcional e compartilhamento de seed.

### Fase 5 — Validação e balanceamento

- [ ] Testes de seeds, compatibilidade de chefes e solver com resultados tri-state.
- [ ] Testes de exploits, recursão, undo, reload e proteção de economia.
- [ ] Ajuste iterativo de metas, preços, raridades e efeitos.
- [ ] Playtests com jogadores iniciantes e familiarizados com o Spider.
- [ ] Métricas de abandono, repetição e viabilidade de builds.

### Fase 6 — Competição (LATER)

- [ ] Desafios diários e semanais com seed/versionamento compartilhados.
- [ ] Replay determinístico ou validação confiável no servidor.
- [ ] Rankings segmentados e compartilhamento de builds.

### Volume de conteúdo

| Conteúdo | Primeira versão completa | Expansão futura |
|---|---:|---:|
| Artefatos | 40 | 120+ |
| Baralhos | 4 | 12 |
| Poderes | 8 | 20 |
| Encantamentos | 6 | 15 |
| Chefes | 8 | 20 |
| Eventos especiais | 10 | 30 |
| Arquétipos | 6 | 12 |
| Dificuldades | 4 | 8 |
| Conquistas | 30 | 100+ |

A ordem e a quantidade não devem incentivar implementação superficial. Priorizar qualidade do núcleo e até quatro arquétipos robustos, antes de aumentar o catálogo.

---

## 21. Métricas e critérios de sucesso

Valores abaixo são hipóteses internas de playtest, não benchmarks de mercado.

| Indicador | Meta inicial |
|---|---|
| Primeira decisão de build relevante | Até 3 minutos |
| Duração de run completa | 25–40 minutos |
| Jogadores que começam outra run após a primeira | Acima de 50% nos playtests |
| Tabuleiros comprovadamente impossíveis entregues | 0 |
| Arquétipos viáveis para vencer | Pelo menos 4 |

Monitorar também abandono por rodada, taxa de vitória por baralho/dificuldade, frequência de uso de consumíveis, compras por artefato, item nunca utilizado, mortes por falta de jogadas, opções de recompensa mais escolhidas, tempo em loja e distribuição de pontuações.

Usar métricas para diagnosticar qualidade. Não manipular o jogador para elevar tempo de sessão, nem incentivar grind obrigatório. Se fizer telemetria, respeitar as práticas de privacidade do projeto; começar com logs de testes locais e dados agregados.

### Testes mínimos de regressão e invariantes

- [ ] O modo Clássico continua com as regras, layout, configurações, saves e interações anteriores.
- [ ] Seed + versão + ações idênticas produzem resultado idêntico.
- [ ] Mesma seed, ações diferentes podem produzir builds diferentes sem inconsistência.
- [ ] IDs de cartas são únicos; conservação do total de cartas da rodada.
- [ ] Movimento inválido não produz evento recompensável.
- [ ] Mover cartas em loop nunca aumenta pontos ou moedas.
- [ ] Revelar e liberar coluna só recompensam uma vez conforme regras.
- [ ] Sequências são reconhecidas e removidas corretamente.
- [ ] Pontuação do exemplo de 1.320 confere com o breakdown.
- [ ] Cascatas reiniciam ao comprar do monte.
- [ ] Copiar efeito não cria recursão infinita.
- [ ] Consumível inválido não gasta carga.
- [ ] Undo não permite recuperar carga repetidamente nem farmar moeda/pontuação.
- [ ] Compra, venda, atualização de loja e recompensa são válidas e idempotentes.
- [ ] Reload na mesa, loja e escolha de recompensa restaura estado sem duplicação.
- [ ] Não é possível comprar sem dinheiro nem exceder slots.
- [ ] Chefes só aplicam restrições anunciadas, dentro de estados válidos.
- [ ] Condição de vitória exige pontos + sequências + objetivos obrigatórios.
- [ ] Vitória já alcançada permanece habilitada ao tentar bônus opcionais.
- [ ] Derrota registra histórico uma vez e não apaga progresso permanente.
- [ ] Vitória do chefe final conta uma vez; infinito preserva vitória e suporta números altos.
- [ ] Desbloqueios só são concedidos quando seus critérios reais forem atendidos.

---

## 22. Definição de pronto

O Arcade V2 está pronto para lançamento quando:

1. O loop completo `rodada -> recompensa -> loja -> próxima rodada` é funcional e satisfatório.
2. A diferença entre Clássico e Arcade é percebida nos primeiros minutos.
3. O jogador faz escolhas de build com consequências visíveis e consegue explicar por que elas funcionam.
4. Pelo menos quatro estratégias completas possuem caminhos viáveis.
5. Os chefes são desafios compreensíveis, não punições arbitrárias.
6. A derrota apresenta aprendizado e descobertas verdadeiras; a vitória oferece novos objetivos.
7. A progressão permanece horizontal.
8. A persistência e a geração são reproduzíveis e robustas.
9. O modo Clássico, a identidade visual e a experiência de interação continuam preservados.
10. Os testes automatizados, build e playtests relevantes foram executados e seus resultados registrados.

---

## 23. Decisão central de design

O Arcade deve incentivar o pensamento **“E se, na próxima run, eu tentar uma build completamente diferente?”**

Implementar essa proposta antes de expandir o número de sistemas. Se a combinação de três artefatos, a conclusão de uma sequência e a escolha pós-rodada já forem divertidas, o núcleo está no caminho correto. Se não forem, melhorar o loop, a clareza e as sinergias antes de adicionar mais conteúdo.

### Nota de escopo

Este documento descreve uma proposta de design e integração, não uma auditoria do código atual. Arquitetura, números, nomes e efeitos devem ser confrontados com o projeto real, ajustados após testes e documentados quando divergirem. O modo Clássico e a identidade visual aprovada são restrições do projeto, não pontos de redesign.
