import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { computeLayout, placeCards, setLiveBoard, type BoardLayout } from '../../animation/layout'
import { currentPace, freezeTimeline } from '../../animation/timeline'
import { RANK_NAME, SUIT_NAME } from '../../game/constants'
import { movableStart, validateDeal } from '../../game/rules'
import type { Card } from '../../game/types'
import { canDrop } from '../../game/rules'
import { DECKS, DIFFICULTIES } from '../../modes/arcade/balance'
import { enchantOf, targetsFor } from '../../modes/arcade/round'
import { heldNow } from '../../modes/arcade/run'
import { faceUrl } from '../../art/sprites'
import { useBoard } from '../../store/boardStore'
import { deal, pickStash, pickTargets, STASH } from '../../store/interactions'
import { arcadeSnapshotOf, snapshotOf, type Session } from '../../store/session'
import { useSettings } from '../../store/settingsStore'
import { DIFFICULTY_NAME, suitsLabel } from '../../utils/format'
import { PlayingCard, type CardMark } from './PlayingCard'
import { useBoardPointer } from './useBoardPointer'
import { TableEmblem } from './TableEmblem'
import { Web } from './Web'
import { BossSpider } from './BossSpider'
import { MascotEntrance } from './MascotEntrance'
import { PixelIcon } from '../ui/PixelIcon'
import { useStats } from '../../store/statsStore'
import { useGame } from '../../store/gameStore'
import type { SuitCount } from '../../game/types'

const MODE_NAME = { classic: 'Clássico', daily: 'Desafio diário', arcade: 'Arcade' } as const

const RANK_SHORT: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }
const SUIT_GLYPH = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' } as const
const cardLabel = (card: Card) => `${RANK_SHORT[card.rank] ?? card.rank}${SUIT_GLYPH[card.suit]}`

export function Board({ session }: { session: Session }) {
  const ref = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<BoardLayout | null>(null)
  useBoardPointer(ref)
  // A mesa do Arcade muda de tamanho conforme a rodada: colunas e espaços de sequência.
  const columns = snapshotOf(session).table.columns.length
  const slots = session.kind === 'arcade' ? session.config.sets.length : 8

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const next = computeLayout(element.clientWidth, element.clientHeight, devicePixelRatio || 1, columns, slots)
      setLiveBoard({ layout: next, element })
      setLayout(next)
    }
    measure()
    let first = true
    const observer = new ResizeObserver(() => {
      // O primeiro aviso é só a medida inicial, que já foi feita.
      if (first) {
        first = false
        return
      }
      freezeTimeline()
      measure()
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      setLiveBoard(null)
    }
  }, [columns, slots])

  return (
    <div
      ref={ref}
      className="board"
      role="application"
      tabIndex={0}
      aria-label="Mesa de jogo. Setas movem o cursor, Enter seleciona e solta, D distribui, H mostra uma dica."
      data-autofocus
    >
      <TableEmblem className="board-web" />
      {!(session.kind === 'arcade' && session.config.boss) && <span className="board-spider" aria-hidden="true"><PixelIcon name="spider" /></span>}
      {layout && <BoardContents session={session} layout={layout} />}
    </div>
  )
}

function BoardContents({ session, layout }: { session: Session; layout: BoardLayout }) {
  const theme = useSettings((s) => s.theme)
  const deck = useSettings((s) => s.deck)
  const b = useBoard()
  // A aranha do chefe só desce quando o jogador aceita o desafio.
  const briefing = useGame((g) => g.briefing)
  const { table } = snapshotOf(session)
  const round = session.kind === 'arcade' ? arcadeSnapshotOf(session).round : null
  const wild = round?.teleport ?? false
  const size = table.columns.length
  // A Coluna Presa do Carcereiro abre na primeira sequência.
  const blocked = session.kind === 'arcade' && table.completed.length === 0 ? session.config.blocked : null

  const places = useMemo(() => placeCards(table, layout), [table, layout])
  // Ordem fixa por id: a posição no DOM nunca muda, só o transform.
  const cards = useMemo(
    () => [...table.columns.flat(), ...table.stock, ...table.completed.flatMap((r) => r.cards)].toSorted((a, c) => a.id - c.id),
    [table],
  )
  const starts = useMemo(() => table.columns.map(movableStart), [table])
  const targets = useMemo(() => {
    if (b.targeting === STASH && round?.stash) {
      const card = round.stash
      return table.columns.flatMap((column, i) => (canDrop(card, column) && i !== blocked ? [i] : []))
    }
    if (b.targeting && session.kind === 'arcade') {
      const held = heldNow(arcadeSnapshotOf(session), session.spent).find((h) => h.key === b.targeting)
      return held ? targetsFor(session.config, arcadeSnapshotOf(session), held) : []
    }
    return b.selection ? pickTargets(b.selection.column, b.selection.index) : []
    // `table` e `wild` entram porque pickTargets lê a partida atual da store.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.targeting, b.selection, session, table, wild])

  const hintMove = b.hint?.kind === 'move' ? b.hint.move : null
  // Com o espaço do Armazenamento à esquerda do monte, o rótulo do monte anda para a esquerda dele.
  const stashShown = session.kind === 'arcade' && round !== null
    && (round.stash !== null || heldNow(arcadeSnapshotOf(session), session.spent).some((h) => h.id === 'storage'))
  const stockLeft = layout.stock.x - (stashShown ? layout.cardW * layout.stock.scale + 22 : 0)
  const dealError = validateDeal(table)
  const deals = table.stock.length / size

  const markOf = (zone: string, column: number, index: number): CardMark => {
    if (zone === 'stock') return b.hint?.kind === 'deal' && index >= table.stock.length - size ? 'hint' : 'none'
    if (zone !== 'column') return 'none'
    if (b.selection?.column === column && index >= b.selection.index) return 'selected'
    const isTop = index === (table.columns[column]?.length ?? 0) - 1
    if (isTop && b.dropColumn === column) return 'drop'
    if (isTop && targets.includes(column)) return 'target'
    if (hintMove?.from === column && index >= hintMove.index) return 'hint'
    if (isTop && hintMove?.to === column) return 'hint-target'
    return 'none'
  }

  return (
    <>
      <RunSlots layout={layout} done={table.completed.length} ghost={session.kind === 'classic' ? session.config.suits : null} calm={session.kind === 'arcade'} />
      {session.kind === 'arcade' && session.config.boss && !briefing && (
        <BossSpider key={`${session.run.seed}:${session.run.round}`} boss={session.config.boss} layout={layout} />
      )}
      {!(session.kind === 'arcade' && (session.config.boss || briefing)) && (
        <MascotEntrance key={session.kind === 'arcade' ? `${session.run.seed}:${session.run.round}` : session.kind} layout={layout} />
      )}
      {!layout.compact && layout.width > 900 && !(session.kind === 'arcade' && session.config.boss) && (
        <p className="board-tag" style={{ top: layout.slots[0]?.y, height: layout.cardH * layout.slotScale }}>
          {MODE_NAME[session.kind]}
          <span>{session.kind === 'arcade' ? `${DECKS[session.run.deck].name}, ${DIFFICULTIES[session.run.difficulty].name}` : `${DIFFICULTY_NAME[session.config.suits]}, ${suitsLabel(session.config.suits)}`}</span>
        </p>
      )}
      {table.columns.map((column, i) => {
        const empty = column.length === 0
        const mark = !empty ? 'none' : b.dropColumn === i ? 'drop' : targets.includes(i) ? 'target' : hintMove?.to === i ? 'hint-target' : 'none'
        return (
          <div
            key={i}
            className="column-slot"
            data-slot
            data-column={i}
            data-mark={mark}
            data-focused={(b.focusVisible && b.focus.column === i && empty) || undefined}
            data-blocked={blocked === i || undefined}
            style={{ left: layout.columnX[i], top: layout.columnY, width: layout.cardW, height: layout.columnH }}
          >
            <span style={{ height: layout.cardH }}><Web rings={4} /></span>
            {blocked === i && <b className="column-lock" title="Coluna presa até a primeira sequência"><PixelIcon name="lock" /></b>}
          </div>
        )
      })}
      {cards.map((card) => {
        const place = places.get(card.id)
        if (!place) return null
        const { zone, column, index } = place
        const inColumn = zone === 'column'
        return (
          <PlayingCard
            key={card.id}
            id={card.id}
            suit={card.suit}
            rank={card.rank}
            faceUp={card.faceUp}
            x={place.x}
            y={place.y}
            z={place.z}
            scale={place.scale}
            column={column}
            index={index}
            zone={zone}
            buried={place.buried}
            movable={inColumn && index >= (starts[column] ?? 0)}
            mark={markOf(zone, column, index)}
            focused={inColumn && b.focusVisible && b.focus.column === column
              && Math.min(b.focus.index, (table.columns[column]?.length ?? 1) - 1) === index}
            dimmed={inColumn && b.targeting !== null && !targets.includes(column)}
            shake={b.shake?.ids.includes(card.id) ? b.shake.key : 0}
            layout={layout}
            theme={theme}
            deck={deck}
            peek={round?.known.includes(card.id) ? cardLabel(card) : undefined}
            enchant={session.kind === 'arcade' && round ? enchantOf(session.config, round, card.id)?.id : undefined}
          />
        )
      })}
      {round && <StashSlot layout={layout} card={round.stash} active={b.targeting === STASH} has={stashShown} />}
      {deals > 0 && (
        <button
          type="button"
          className="stock-button"
          onClick={deal}
          aria-label={`Distribuir ${size} cartas. Restam ${deals} distribuições`}
          aria-disabled={dealError !== null}
          style={{
            left: layout.stock.x - 6, top: layout.stock.y - 6,
            width: layout.cardW * layout.stock.scale + (deals - 1) * layout.stock.step + 12, height: layout.cardH * layout.stock.scale + 12,
          }}
        />
      )}
      {!layout.compact && layout.width > 760 && (
        <p className="stock-label" style={{ right: layout.width - stockLeft + 16, top: layout.stock.y, height: layout.cardH * layout.stock.scale }}>
          {deals > 0 ? `${table.stock.length} cartas` : 'Baralho vazio'}
          <span>{deals === 1 ? '1 distribuição' : deals > 0 ? `${deals} distribuições` : 'Use só a mesa'}</span>
        </p>
      )}
      <TableReader columns={table.columns} />
    </>
  )
}

/** Espaço do Armazenamento, à esquerda do monte: a carta guardada volta com um toque e outro na coluna. */
function StashSlot({ layout, card, active, has }: { layout: BoardLayout; card: Card | null; active: boolean; has: boolean }) {
  const deck = useSettings((s) => s.deck)
  if (!has) return null
  const w = layout.cardW * layout.stock.scale
  const h = layout.cardH * layout.stock.scale
  const style = { left: layout.stock.x - w - 22, top: layout.stock.y, width: w, height: h }
  if (!card) return <div className="stash-slot" style={style} title="Espaço do Armazenamento" aria-hidden="true"><PixelIcon name="pouch" /></div>
  return (
    <button
      type="button"
      className="stash-slot"
      data-full
      aria-pressed={active}
      aria-label={`Carta guardada: ${RANK_NAME[card.rank]} de ${SUIT_NAME[card.suit]}. Toque e escolha a coluna`}
      style={style}
      onClick={pickStash}
    >
      <img src={faceUrl(card.suit, card.rank, true, deck)} alt="" draggable={false} />
    </button>
  )
}

/**
 * Os 8 espaços do topo são o contador da partida: cada um acende quando a
 * última carta da sequência pousa, os acesos pulsam juntos e o próximo
 * vazio fica mais inquieto conforme a vitória se aproxima.
 */
function RunSlots({ layout, done, ghost, calm }: { layout: BoardLayout; done: number; ghost: SuitCount | null; calm: boolean }) {
  const lit = useBoard((s) => s.lit)
  const splits = useStats((s) => (ghost ? s.classic[ghost].splits : null))
  // Quantas sequências a sua vitória mais rápida já tinha a esta altura.
  const ghostRuns = useGame((s) => (splits ? splits.filter((t) => t <= s.elapsed).length : 0))
  const shown = Math.min(lit, done)
  const before = useRef(shown)
  const refs = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    // Desfazer, recomeçar ou retomar: acende o que está na mesa, sem festa.
    if (lit > done) useBoard.getState().patch({ lit: done })
    if (done <= lit) return
    // Se a festa da sequência não vier (lance desfeito no meio), acende mesmo assim.
    const timer = setTimeout(() => { if (useBoard.getState().lit < done) useBoard.getState().patch({ lit: done }) }, 4000)
    return () => { clearTimeout(timer) }
  }, [lit, done])

  useEffect(() => { useBoard.getState().patch({ lit: done }) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const grew = shown > before.current
    before.current = shown
    if (!grew || currentPace().scale === 0) return
    // Onda pelos acesos, da esquerda até o recém-chegado.
    refs.current.slice(0, shown).forEach((element, i) => {
      element?.animate(
        [{ transform: 'none' }, { transform: 'translateY(-5px) scale(1.14)', filter: 'brightness(1.8)' }, { transform: 'none' }],
        { duration: 380, delay: i * 55, easing: 'cubic-bezier(0.3, 1.6, 0.5, 1)' },
      )
    })
  }, [shown])

  // A teia do fundo se tece conforme as sequências acendem, e a aranha desce pelo fio.
  useEffect(() => {
    const board = refs.current[0]?.parentElement
    board?.style.setProperty('--weave', String(shown / layout.slots.length))
  }, [shown, layout.slots.length])

  const total = layout.slots.length
  // O pisca de tensão é do Clássico, nas 8 sequências. No Arcade os espaços ficam parados.
  const tension = calm ? 0 : shown >= total - 1 ? 2 : shown >= total - 3 ? 1 : 0
  return layout.slots.map((slot, i) => (
    <div
      key={i}
      ref={(element) => { refs.current[i] = element }}
      className="run-slot"
      data-run={i}
      data-lit={i < shown || undefined}
      data-next={i === shown || undefined}
      data-tension={i === shown && tension > 0 ? tension : undefined}
      data-ghost={(splits && i === ghostRuns - 1 && ghostRuns > shown) || undefined}
      title={splits && i === ghostRuns - 1 && ghostRuns > shown ? 'Seu recorde já estava aqui' : undefined}
      style={{ left: slot.x, top: slot.y, width: layout.cardW * layout.slotScale, height: layout.cardH * layout.slotScale, '--i': i } as React.CSSProperties}
    >
      <Web rings={3} />
    </div>
  ))
}

/** Versão em texto da mesa para leitores de tela. */
function TableReader({ columns }: { columns: readonly (readonly Card[])[] }) {
  const [text, setText] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => {
      setText(columns.map((column, i) => {
        const hidden = column.filter((c) => !c.faceUp).length
        const open = column.filter((c) => c.faceUp).map((c) => `${RANK_NAME[c.rank]} de ${SUIT_NAME[c.suit]}`)
        return `Coluna ${i + 1}: ${column.length === 0 ? 'vazia' : `${hidden > 0 ? `${hidden} ocultas, ` : ''}${open.join(', ')}`}`
      }).join('. '))
    }, 300)
    return () => { clearTimeout(timer) }
  }, [columns])
  return <p className="sr-only">{text}</p>
}
