import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { computeLayout, placeCards, setLiveBoard, type BoardLayout } from '../../animation/layout'
import { freezeTimeline } from '../../animation/timeline'
import { RANK_NAME, SUIT_NAME } from '../../game/constants'
import { movableStart, validateDeal } from '../../game/rules'
import type { Card } from '../../game/types'
import { powerTargets } from '../../modes/arcade/mode'
import { useBoard } from '../../store/boardStore'
import { deal, pickTargets } from '../../store/interactions'
import { arcadeSnapshotOf, snapshotOf, type Session } from '../../store/session'
import { useSettings } from '../../store/settingsStore'
import { DIFFICULTY_NAME, suitsLabel } from '../../utils/format'
import { DIFFICULTIES } from '../../modes/arcade/catalog'
import { PlayingCard, type CardMark } from './PlayingCard'
import { useBoardPointer } from './useBoardPointer'
import { TableEmblem } from './TableEmblem'
import { Web } from './Web'

const MODE_NAME = { classic: 'Clássico', daily: 'Desafio diário', arcade: 'Arcade' } as const

export function Board({ session }: { session: Session }) {
  const ref = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<BoardLayout | null>(null)
  useBoardPointer(ref)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const next = computeLayout(element.clientWidth, element.clientHeight, devicePixelRatio || 1)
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
  }, [])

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
      {layout && <BoardContents session={session} layout={layout} />}
    </div>
  )
}

function BoardContents({ session, layout }: { session: Session; layout: BoardLayout }) {
  const theme = useSettings((s) => s.theme)
  const deck = useSettings((s) => s.deck)
  const b = useBoard()
  const { table } = snapshotOf(session)
  const wild = session.kind === 'arcade' && arcadeSnapshotOf(session).arcade.wild

  const places = useMemo(() => placeCards(table, layout), [table, layout])
  // Ordem fixa por id: a posição no DOM nunca muda, só o transform.
  const cards = useMemo(
    () => [...table.columns.flat(), ...table.stock, ...table.completed.flatMap((r) => r.cards)].toSorted((a, c) => a.id - c.id),
    [table],
  )
  const starts = useMemo(() => table.columns.map(movableStart), [table])
  const targets = useMemo(() => {
    if (b.targeting && session.kind === 'arcade') return powerTargets(session.config, arcadeSnapshotOf(session), b.targeting)
    return b.selection ? pickTargets(b.selection.column, b.selection.index) : []
    // `table` e `wild` entram porque pickTargets lê a partida atual da store.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.targeting, b.selection, session, table, wild])

  const hintMove = b.hint?.kind === 'move' ? b.hint.move : null
  const dealError = validateDeal(table)
  const deals = table.stock.length / 10

  const markOf = (zone: string, column: number, index: number): CardMark => {
    if (zone === 'stock') return b.hint?.kind === 'deal' && index >= table.stock.length - 10 ? 'hint' : 'none'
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
      {layout.slots.map((slot, i) => (
        <div key={i} className="run-slot" style={{ left: slot.x, top: slot.y, width: layout.cardW * layout.slotScale, height: layout.cardH * layout.slotScale }}>
          <Web rings={3} />
        </div>
      ))}
      {!layout.compact && layout.width > 900 && (
        <p className="board-tag" style={{ top: layout.slots[0]?.y, height: layout.cardH * layout.slotScale }}>
          {MODE_NAME[session.kind]}
          <span>{session.kind === 'arcade' ? DIFFICULTIES[session.run.difficulty].name : DIFFICULTY_NAME[session.config.suits]}, {suitsLabel(session.config.suits)}</span>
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
            style={{ left: layout.columnX[i], top: layout.columnY, width: layout.cardW, height: layout.columnH }}
          >
            <span style={{ height: layout.cardH }}><Web rings={4} /></span>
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
          />
        )
      })}
      {deals > 0 && (
        <button
          type="button"
          className="stock-button"
          onClick={deal}
          aria-label={`Distribuir 10 cartas. Restam ${deals} distribuições`}
          aria-disabled={dealError !== null}
          style={{
            left: layout.stock.x - 6, top: layout.stock.y - 6,
            width: layout.cardW * layout.stock.scale + (deals - 1) * layout.stock.step + 12, height: layout.cardH * layout.stock.scale + 12,
          }}
        />
      )}
      {!layout.compact && layout.width > 760 && (
        <p className="stock-label" style={{ right: layout.width - layout.stock.x + 16, top: layout.stock.y, height: layout.cardH * layout.stock.scale }}>
          {deals > 0 ? `${table.stock.length} cartas` : 'Baralho vazio'}
          <span>{deals === 1 ? '1 distribuição' : deals > 0 ? `${deals} distribuições` : 'Use só a mesa'}</span>
        </p>
      )}
      <TableReader columns={table.columns} />
    </>
  )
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
