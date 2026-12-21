import type { BossId } from '../modes/arcade/types.ts'
import { bigSuit, shadeShape } from './glyphs.ts'
import { logoInk, type LogoInk } from './logo.ts'
import { PixelGrid } from './pixelGrid.ts'

/**
 * As aranhas dos chefes do Arcade. Seguem a mascote do menu (corpo de naipe
 * com volume, contorno escuro, pernas grossas de joelho aceso, olhões), e cada
 * uma carrega a regra do chefe no próprio corpo.
 *
 * Poses: parada, passo (pernas alternadas), piscar e o gesto do chefe.
 */
export type BossPose = 'rest' | 'step' | 'blink' | 'act'
export const BOSS_POSES: readonly BossPose[] = ['rest', 'step', 'blink', 'act']
export const BOSS_W = 45
export const BOSS_H = 40
/** Linha do fio: onde o fio encosta no corpo, em pixels da grade. */
export const BOSS_THREAD_Y = 8

const C = 22
const TOP = 8
const OUTLINE = '#0b0919'
const WHITE = '#ffffff'
const GOLD = { light: '#fff0b0', base: '#e8b83a', mid: '#b98a1f', deep: '#7a5a10' }

type Point = readonly [number, number]
type Leg = readonly [Point, Point, Point]
/** Pernas do lado direito: quadril, joelho e pé, relativos ao eixo e ao topo do corpo. As mesmas da mascote. */
const LEGS: readonly Leg[] = [
  [[6, 9], [11, 1], [14, 6]],
  [[8, 11], [16, 5], [20, 13]],
  [[8, 13], [15, 11], [18, 20]],
  [[6, 15], [10, 16], [12, 23]],
]
type LegStyle = 'plain' | 'armored' | 'thin' | 'long' | 'dotted' | 'blocky'

/** Folha de trabalho: o que é sólido leva contorno; o tom de cada pixel do corpo fica guardado para os detalhes. */
class Sheet {
  readonly ink: LogoInk
  constructor(ink: LogoInk) { this.ink = ink }
  readonly solid = new PixelGrid(BOSS_W, BOSS_H)
  readonly tone: string[] = Array<string>(BOSS_W * BOSS_H).fill('.')
  put(x: number, y: number, color: string): void { this.solid.set(x, y, color) }
  filled(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < BOSS_W && y < BOSS_H && (this.solid.data[(y * BOSS_W + x) * 4 + 3] ?? 0) > 0
  }
  toneAt(x: number, y: number): string { return x >= 0 && y >= 0 && x < BOSS_W && y < BOSS_H ? (this.tone[y * BOSS_W + x] ?? '.') : '.' }
  /** Corpo sombreado: '+' luz, '#' base, '-' sombra. */
  body(rows: readonly string[], x0: number, y0: number): void {
    const ink = this.ink
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const t = row[i] as string
        if (t === '.') continue
        const x = x0 + i, y = y0 + j
        this.put(x, y, t === '+' ? ink.light : t === '-' ? ink.mid : ink.base)
        if (x >= 0 && y >= 0 && x < BOSS_W && y < BOSS_H) this.tone[y * BOSS_W + x] = t
      }
    })
  }
  stamp(rows: readonly string[], x: number, y: number, palette: Readonly<Record<string, string>>): void {
    this.solid.stamp(rows, x, y, palette)
  }
}

function line(put: (x: number, y: number) => void, x0: number, y0: number, x1: number, y1: number): void {
  let x = Math.round(x0), y = Math.round(y0)
  const ex = Math.round(x1), ey = Math.round(y1)
  const dx = Math.abs(ex - x), dy = -Math.abs(ey - y)
  const sx = x < ex ? 1 : -1, sy = y < ey ? 1 : -1
  let err = dx + dy
  for (;;) {
    put(x, y)
    if (x === ex && y === ey) return
    const e2 = 2 * err
    if (e2 >= dy) { err += dy; x += sx }
    if (e2 <= dx) { err += dx; y += sy }
  }
}

/** Pernas como as da mascote, com variações de espessura e forma por chefe. */
function legs(s: Sheet, style: LegStyle, ink: LogoInk, pose: BossPose, raise = false): void {
  LEGS.forEach((leg, i) => {
    for (const side of [-1, 1] as const) {
      const lift = pose === 'step' && (i % 2 === 0) === (side > 0) ? -1 : 0
      const hip = leg[0]
      let [, knee, foot] = leg
      if (style === 'long') { knee = [knee[0] + 2, knee[1] - 2]; foot = [foot[0] + 3, foot[1] + 2] }
      if (raise && i < 2) { knee = [knee[0] - 1, knee[1] - 4]; foot = [foot[0] - 3, foot[1] - 9] }
      const at = ([x, y]: Point, j: number): Point => [C + side * x, TOP + y + (j > 0 ? lift : 0)]
      const h = at(hip, 0), k = at(knee, 1), f = at(foot, 2)
      const put = (x: number, y: number) => {
        if (style === 'dotted' && (x + y) % 2 === 0 && y > k[1]) return
        s.put(x, y, ink.mid)
      }
      const offsets: readonly Point[] = style === 'thin' || style === 'dotted' ? [[0, 0]] : style === 'blocky' ? [[0, 0], [-side, 0]] : [[0, 0], [-side, 0], [0, 1]]
      for (const [dx, dy] of offsets) {
        if (style === 'blocky') {
          // Pedra: coxa reta até o joelho e canela a prumo, até um pé quadrado.
          line(put, h[0] + dx, h[1] + dy, k[0] + dx, k[1] + dy)
          line(put, k[0] + dx, k[1] + dy, k[0] + dx, f[1])
        } else {
          line(put, h[0] + dx, h[1] + dy, k[0] + dx, k[1] + dy)
          line(put, k[0] + dx, k[1] + dy, f[0] + (dy === 1 ? 0 : dx), f[1])
        }
      }
      s.put(k[0], k[1], ink.light)
      if (style !== 'thin' && style !== 'dotted') s.put(k[0] - side, k[1], ink.light)
      if (style === 'blocky') { s.put(k[0] + side, f[1], ink.mid); s.put(k[0] - side * 2, f[1], ink.mid); s.put(k[0] + side, f[1] - 1, ink.base) }
      if (style === 'armored') {
        // Placa no joelho e garra no pé.
        s.put(k[0], k[1] - 1, ink.light); s.put(k[0] - side, k[1] - 1, ink.base)
        s.put(f[0] + side, f[1], ink.mid); s.put(f[0] - side, f[1], ink.mid)
      }
    }
  })
}

/** Contorno de 1 px em volta de tudo que é sólido, como na mascote. */
function outline(s: Sheet): PixelGrid {
  const out = new PixelGrid(BOSS_W, BOSS_H)
  out.data.set(s.solid.data)
  for (let y = 0; y < BOSS_H; y++) {
    for (let x = 0; x < BOSS_W; x++) {
      if (s.filled(x, y)) continue
      if (s.filled(x + 1, y) || s.filled(x - 1, y) || s.filled(x, y + 1) || s.filled(x, y - 1)) out.set(x, y, OUTLINE)
    }
  }
  return out
}

interface EyeLook { readonly sclera?: string; readonly iris?: string; readonly closed: boolean; readonly fangs?: string; readonly brow?: boolean }
/** Os olhões da mascote: dois grandes, dois pequenos em cima e as presas. */
function bigEyes(g: PixelGrid, y: number, look: EyeLook): void {
  for (const side of [-1, 1]) {
    const x = side < 0 ? C - 6 : C + 2
    if (look.closed) g.rect(x, y + 3, 5, 1, OUTLINE)
    else {
      g.rect(x, y, 5, 5, OUTLINE)
      g.rect(x, y, 5, 4, look.sclera ?? WHITE)
      g.rect(side < 0 ? x + 2 : x + 1, y + 1, 2, 3, look.iris ?? OUTLINE)
      if (look.iris) g.set(side < 0 ? x + 2 : x + 2, y + 2, OUTLINE)
      g.set(x, y, OUTLINE)
      g.set(x + 4, y, OUTLINE)
      if (look.brow) {
        // Sobrancelha em diagonal, descendo para o meio: cara de bravo.
        for (let i = 0; i < 5; i++) g.set(x + i, y - 1 + (side < 0 ? (i >= 3 ? 1 : 0) : (i <= 1 ? 1 : 0)), OUTLINE)
        g.set(side < 0 ? x + 4 : x, y, OUTLINE)
      }
    }
    g.set(C + side * 2, y - 3, look.sclera ?? WHITE)
    if (look.fangs !== '') g.rect(C + side * 2, y + 6, 1, 2, look.fangs ?? WHITE)
  }
}

/** Pinta por cima do corpo só onde há corpo, sem invadir o contorno. */
function over(s: Sheet, g: PixelGrid, x: number, y: number, color: string): void {
  if (s.toneAt(x, y) !== '.') g.set(x, y, color)
}

const rounded = (u: number, v: number, x0: number, x1: number, y0: number, y1: number, r: number) => {
  if (u < x0 || u > x1 || v < y0 || v > y1) return false
  const dx = Math.max(x0 + r - u, 0, u - (x1 - r)), dy = Math.max(y0 + r - v, 0, v - (y1 - r))
  return dx * dx + dy * dy <= r * r
}

type Draw = (pose: BossPose) => PixelGrid

/* ---------- O Carcereiro: cadeado de ferro com visor âmbar ---------- */
const warden: Draw = (pose) => {
  const ink = logoInk('#a3a9b6', '#2f323c')
  const s = new Sheet(ink)
  // A alça: aberta no gesto, fecha com o tranco ao pousar.
  const open = pose === 'act' ? 4 : 0
  const cy = TOP + 8 - open
  for (let y = cy - 8; y <= cy + open; y++) {
    for (let x = C - 8; x <= C + 8; x++) {
      const d = Math.hypot(x - C, Math.min(0, y - cy))
      if (d > 7.6 || d < 4.4) continue
      const light = y < cy - 5 && x < C + 2
      s.put(x, y, light ? '#eef1f5' : x > C + 4 ? '#7b808c' : '#c4c8d0')
    }
  }
  legs(s, 'armored', ink, pose)
  s.body(shadeShape((u, v) => rounded(u, v, -0.9, 0.9, -0.28, 1, 0.34), 21), C - 10, TOP)
  const g = outline(s)
  // Rebites nos cantos.
  for (const [x, y] of [[C - 7, TOP + 9], [C + 7, TOP + 9], [C - 7, TOP + 19], [C + 7, TOP + 19]] as const) {
    g.set(x, y, '#eef1f5'); g.set(x + 1, y + 1, ink.deep)
  }
  // Visor com fendas âmbar.
  g.rect(C - 7, TOP + 10, 15, 3, OUTLINE)
  if (pose !== 'blink') {
    for (const x of [C - 5, C + 2]) { g.rect(x, TOP + 11, 4, 1, '#f0b43c'); g.set(x + 1, TOP + 11, '#ffe08a') }
  }
  // Buraco da fechadura.
  g.stamp(['.#.', '###', '.#.', '.#.', '###'], C - 1, TOP + 14, { '#': OUTLINE })
  g.set(C, TOP + 15, '#4a3a10')
  return g
}

/* ---------- O Reflexo: losango de vidro com reflexos ---------- */
const reflection: Draw = (pose) => {
  const ink = logoInk('#9fd6ee', '#2e5c7a')
  const s = new Sheet(ink)
  legs(s, 'thin', ink, pose)
  s.body(bigSuit('diamonds', 21), C - 10, TOP)
  const g = outline(s)
  const flash = pose === 'act'
  for (let y = TOP; y < TOP + 21; y++) {
    for (let x = C - 10; x <= C + 10; x++) {
      const t = s.toneAt(x, y)
      if (t === '.') continue
      const band = (((x - y) % 11) + 11) % 11
      if (flash) over(s, g, x, y, band < 2 ? WHITE : '#d8f2fb')
      else if (band === 0) over(s, g, x, y, WHITE)
      else if (band === 1 && t !== '-') over(s, g, x, y, ink.light)
    }
  }
  bigEyes(g, TOP + 8, { closed: pose === 'blink', iris: '#2e5c7a', fangs: '#d8f2fb' })
  if (flash) {
    // Estrela de brilho na ponta.
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0]] as const) g.set(C + 6 + dx, TOP + 2 + dy, WHITE)
  }
  return g
}

/* ---------- O Rei Amaldiçoado: copas roxa, coroa e maldição pingando ---------- */
const CROWN = [
  'l.....l.....l',
  'll...lll...ll',
  '##l.##r##.l##',
  '#############',
  '#d#r#d#w#r#d#',
  'ddddddddddddd',
]
const cursedKing: Draw = (pose) => {
  const ink = logoInk('#a65cc4', '#3a1648')
  const s = new Sheet(ink)
  legs(s, 'plain', ink, pose)
  s.body(bigSuit('hearts', 21), C - 10, TOP + 1)
  const act = pose === 'act'
  const crownPal = { l: GOLD.light, '#': GOLD.base, d: GOLD.mid, r: '#e0566b', w: WHITE }
  s.stamp(CROWN, C - 6 + (act ? 1 : 0), TOP - 4 - (act ? 2 : 0), crownPal)
  // A maldição pinga da ponta do coração.
  const drip = (x: number, from: number, len: number) => {
    for (let y = from; y < from + len; y++) s.put(x, y, '#c03a7a')
    s.put(x, from + len, '#c03a7a'); s.put(x + 1, from + len, '#8a1f55'); s.put(x, from + len + 1, '#8a1f55'); s.put(x + 1, from + len + 1, '#8a1f55')
  }
  drip(C, TOP + 21, act ? 5 : 2)
  if (act) drip(C - 5, TOP + 17, 3)
  const g = outline(s)
  // Veias da maldição no corpo.
  for (const [x, y] of [[C - 7, TOP + 4], [C - 6, TOP + 5], [C - 6, TOP + 6], [C + 6, TOP + 15], [C + 5, TOP + 16], [C + 7, TOP + 5]] as const) over(s, g, x, y, '#5e2477')
  bigEyes(g, TOP + 9, { closed: pose === 'blink', sclera: '#ff6f8e', iris: '#5a0f2a', brow: true, fangs: '#ffd0dc' })
  return g
}

/* ---------- A Tecelã: espadas dourada, maior, com a teia bordada ---------- */
const weaver: Draw = (pose) => {
  const ink = logoInk('#e2ad3e', '#5e420c')
  const s = new Sheet(ink)
  legs(s, 'long', ink, pose, pose === 'act')
  s.body(bigSuit('spades', 23), C - 11, TOP - 1)
  const g = outline(s)
  // Teia no abdômen: raios e dois anéis.
  const cx = C, cy = TOP + 15, thread = '#fff6dc'
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2
    line((x, y) => { if (y >= TOP + 11 && s.toneAt(x, y) !== '.' && s.toneAt(x, y) !== '-') g.set(x, y, thread) }, cx, cy, cx + Math.cos(ang) * 9, cy + Math.sin(ang) * 9)
  }
  for (const r of [3.5, 6.5]) {
    for (let a = 0; a < 8; a++) {
      const p = (k: number) => [cx + Math.cos((k / 8) * Math.PI * 2) * r, cy + Math.sin((k / 8) * Math.PI * 2) * r] as const
      const [x0, y0] = p(a), [x1, y1] = p(a + 1)
      line((x, y) => { if (y >= TOP + 11) over(s, g, x, y, thread) }, x0, y0, x1, y1)
    }
  }
  g.set(cx, cy, ink.deep)
  bigEyes(g, TOP + 6, { closed: pose === 'blink', iris: '#5e420c' })
  // Mais um par de olhos pequenos, de lado.
  if (pose !== 'blink') for (const x of [C - 9, C + 8]) { g.rect(x, TOP + 7, 2, 2, WHITE); g.set(x + (x < C ? 1 : 0), TOP + 8, OUTLINE) }
  return g
}

/* ---------- O Colecionador: paus marrom, monóculo e a carta roubada ---------- */
const CARD = [
  'ccccccccc',
  'chhcccccc',
  'chhhccccc',
  'cchcccccc',
  'ccccccccc',
  'ccccccccc',
  'ccccccccc',
  'ccccchhhc',
  'cccccchhc',
  'ccccccccc',
  'sssssssss',
]
const collector: Draw = (pose) => {
  const ink = logoInk('#a4855a', '#3a2c1a')
  const s = new Sheet(ink)
  const act = pose === 'act'
  const cardPal = { c: '#f2e9ce', h: '#c0392b', s: '#cbbf9e' }
  // A carta presa nas costas aparece atrás do lobo direito; no gesto, ele a ergue com as patas da frente.
  if (!act) s.stamp(CARD, C + 4, TOP - 3, cardPal)
  legs(s, 'plain', ink, pose)
  s.body(bigSuit('clubs', 21), C - 10, TOP)
  if (act) s.stamp(CARD, C - 4, TOP + 21, cardPal)
  const g = outline(s)
  bigEyes(g, TOP + 9, { closed: pose === 'blink', iris: '#2f8f5f' })
  // Monóculo dourado no olho direito, com corrente.
  g.frame(C + 1, TOP + 8, 7, 7, GOLD.base)
  g.set(C + 1, TOP + 8, GOLD.light); g.set(C + 2, TOP + 8, GOLD.light)
  for (const [x, y] of [[C + 8, TOP + 14], [C + 8, TOP + 15], [C + 9, TOP + 16], [C + 9, TOP + 17]] as const) g.set(x, y, GOLD.mid)
  return g
}

/* ---------- A Névoa: espadas pálida que se desfaz em pontilhado ---------- */
const fog: Draw = (pose) => {
  const ink = logoInk('#d3cfe8', '#5d5986')
  const s = new Sheet(ink)
  legs(s, 'dotted', { ...ink, mid: ink.light }, pose)
  s.body(bigSuit('spades', 21), C - 10, TOP)
  const g = outline(s)
  const fade = pose === 'act' ? TOP + 6 : TOP + 13
  for (let y = 0; y < BOSS_H; y++) {
    for (let x = 0; x < BOSS_W; x++) {
      if ((x + y) % 2 !== 0 || y < fade) continue
      // Da metade para baixo, pixel sim pixel não: a mesa aparece por trás.
      if (s.toneAt(x, y) !== '.' || y > fade + 4) g.set(x, y, null)
    }
  }
  // Olhos ocos.
  for (const x of [C - 6, C + 2]) {
    if (pose === 'blink') g.rect(x, TOP + 12, 5, 1, OUTLINE)
    else { g.rect(x, TOP + 9, 5, 4, OUTLINE); g.set(x + 1, TOP + 10, WHITE) }
  }
  return g
}

/* ---------- O Pedágio: moeda de bronze com o valor cunhado ---------- */
const tollkeeper: Draw = (pose) => {
  const ink = logoInk('#e7b740', '#6b4c0a')
  const s = new Sheet(ink)
  const act = pose === 'act'
  legs(s, 'plain', ink, pose)
  s.body(shadeShape((u, v) => u * u + v * v <= 0.98, 21), C - 10, TOP)
  // No gesto, uma moeda pequena cai das patas.
  if (act) s.stamp(['.ooo.', 'oollo', 'oolmo', 'oommo', '.ooo.'], C - 2, TOP + 26, { o: GOLD.base, l: GOLD.light, m: GOLD.mid })
  const g = outline(s)
  // Borda serrilhada e aro em relevo.
  for (let y = TOP; y < TOP + 21; y++) {
    for (let x = C - 10; x <= C + 10; x++) {
      const d = Math.hypot(x - C, y - (TOP + 10))
      if (d > 8 && d <= 9.2) over(s, g, x, y, (x + y) % 2 ? ink.mid : ink.deep)
      else if (d > 6.8 && d <= 8 && x - C + (y - TOP - 10) < 0) over(s, g, x, y, ink.light)
    }
  }
  // O 2 cunhado: o preço do primeiro uso de cada poder.
  g.stamp(['ddd', '..d', 'ddd', 'd..', 'ddd'], C - 1, TOP + 13, { d: ink.deep })
  g.stamp(['...l', '...l', '.l..', 'l...', '.lll'], C - 1, TOP + 14, { l: ink.light })
  bigEyes(g, TOP + 5, { closed: pose === 'blink', iris: act ? GOLD.base : OUTLINE, fangs: '' })
  if (act) {
    // Brilho passando na moeda.
    for (let i = 0; i < 6; i++) over(s, g, C + 3 + i, TOP + 16 - i, WHITE)
  }
  return g
}

/* ---------- O Monólito: laje de pedra rachada com uma runa ---------- */
const monolith: Draw = (pose) => {
  const ink = logoInk('#a3a0ad', '#3b3944')
  const s = new Sheet(ink)
  const act = pose === 'act'
  legs(s, 'blocky', ink, pose)
  s.body(shadeShape((u, v) => Math.abs(u) <= 0.72 && Math.abs(v) <= 1 && !(u > 0.42 && v < -0.78) && !(u < -0.5 && v > 0.82) && !(u < -0.6 && v < -0.9), 21), C - 10, TOP - 1)
  const g = outline(s)
  const crack = act ? '#e0566b' : OUTLINE
  line((x, y) => over(s, g, x, y, crack), C - 3, TOP, C - 1, TOP + 3)
  line((x, y) => over(s, g, x, y, crack), C - 1, TOP + 3, C - 2, TOP + 5)
  line((x, y) => over(s, g, x, y, crack), C + 6, TOP + 13, C + 4, TOP + 16)
  line((x, y) => over(s, g, x, y, crack), C + 4, TOP + 16, C + 5, TOP + 18)
  line((x, y) => over(s, g, x, y, crack), C - 6, TOP + 16, C - 4, TOP + 17)
  // Runa no centro: acende no gesto, quando a cascata ainda não vale.
  const rune = act ? '#ff9aa8' : '#e0566b'
  g.stamp(['.r.', 'rrr', '.r.', 'r.r', 'r.r'], C - 1, TOP + 10, { r: rune })
  if (act) for (const [x, y] of [[C - 2, TOP + 9], [C + 2, TOP + 9], [C - 2, TOP + 15], [C + 2, TOP + 15]] as const) over(s, g, x, y, '#e0566b')
  // Olhos de fenda vermelha.
  for (const x of [C - 6, C + 3]) {
    g.rect(x, TOP + 4, 4, 3, OUTLINE)
    if (pose !== 'blink') { g.rect(x + 1, TOP + 5, 2, 1, '#e0566b'); g.set(x + (x < C ? 2 : 1), TOP + 5, '#ffb3bf') }
  }
  return g
}

const DRAW: Record<BossId, Draw> = {
  warden, reflection, 'cursed-king': cursedKing, weaver, collector, fog, tollkeeper, monolith,
}

export function drawBossSpider(id: BossId, pose: BossPose = 'rest'): PixelGrid {
  return DRAW[id](pose)
}
