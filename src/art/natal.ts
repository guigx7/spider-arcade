import type { Rank, Suit } from '../game/types.ts'
import type { BackColors, DeckArt, Ink } from './deckArt.ts'
import { Figure, tone } from './figure.ts'
import { bigSuit, PIPS } from './glyphs.ts'
import { mix } from './logo.ts'
import type { PixelGrid } from './pixelGrid.ts'

/**
 * Baralho Natalino: papel de cartão de Natal antigo com borda de bengala doce,
 * naipes de vidro com neve no alto, uma corte de Noel, Rainha da Neve e
 * quebra-nozes, e o verso tricotado como um suéter de fim de ano.
 */
const FACE = '#f6ecd8'
const SHADE = '#c8b28a'
const OUT = '#2b1517'
const SNOW = '#ffffff'
const SNOW_SHADE = '#cfdcea'
const RED = '#c4243b'
const GREEN = '#1f6a42'
const GOLD = { light: '#fff0b0', base: '#e6b448', dark: '#9a6a18' }

const INK: Record<Suit, Ink> = {
  spades: { body: '#1d5a3a', light: '#4fa06c', dark: '#103624' },
  clubs: { body: '#23376a', light: '#5d7cc0', dark: '#131e40' },
  hearts: { body: '#c22038', light: '#ef6d77', dark: '#7a1020' },
  diamonds: { body: '#c47a12', light: '#f3c058', dark: '#7c4c08' },
}
/** Casaco das figuras: a cor de cada naipe, mais viva. */
const COAT: Record<Suit, string> = { spades: '#24804f', clubs: '#2f4f96', hearts: '#d0283e', diamonds: '#d9962a' }

const HOLLY = [
  '..o.....o..',
  '.oGo...oGo.',
  'oGggo.oggGo',
  'oggggoggggo',
  '.oggoRRoggo',
  '..oorrRro..',
  '.....oro...',
  '......o....',
]
const HOLLY_INK = { o: '#123a22', G: '#5bb07a', g: GREEN, R: '#ff6f7c', r: RED }

/**
 * Borda de bengala doce: listras diagonais vermelhas e brancas rente à beira,
 * com um filete por dentro. Nos índices a borda se abre, para o valor e o
 * naipe ficarem soltos no papel.
 */
function candyBorder(g: PixelGrid, compact: boolean): void {
  const { w, h } = g
  const line = mix(FACE, SHADE, 0.5)
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (x > 2 && y > 2 && x < w - 3 && y < h - 3) continue
    g.set(x, y, Math.floor((x + y) / 3) % 2 === 0 ? RED : '#fff6ee')
  }
  g.frame(3, 3, w - 6, h - 6, line)
  // Clareira dos índices: papel liso e um respiro de 1 px até o valor.
  const clear = (x: number, y: number, cw: number, ch: number) => {
    g.rect(x, y, cw, ch, FACE)
    g.rect(x, y, cw, 1, line)
    g.rect(x, y, 1, ch, line)
  }
  if (compact) { g.rect(1, 1, w - 2, 23, FACE); g.rect(1, 1, w - 2, 1, RED); g.rect(1, 24, w - 2, 1, line); return }
  clear(1, 1, 19, 15)
  g.rect(w - 20, h - 16, 19, 15, FACE)
  g.rect(w - 20, h - 2, 19, 1, line)
  g.rect(w - 2, h - 16, 1, 15, line)
}

/** Neve fina no papel: flocos de um pixel, espalhados sem padrão aparente. */
function flurry(g: PixelGrid, x0: number, y0: number, x1: number, y1: number, color: string): void {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if ((x * 7 + y * 13) % 29 === 0 && (x * 3 + y) % 5 === 1) g.set(x, y, color)
}

function under(g: PixelGrid, _suit: Suit, rank: Rank, compact: boolean): void {
  flurry(g, 5, 5, g.w - 5, g.h - 5, mix(FACE, '#9fb4c8', 0.35))
  candyBorder(g, compact)
  if (compact) { g.stamp(HOLLY, 36, 56, HOLLY_INK); return }
  // Azevinho nas quinas livres, fora do índice e longe dos símbolos.
  if (rank < 11) {
    g.stamp(HOLLY, 36, 5, HOLLY_INK)
    g.stamp(HOLLY, 4, 58, HOLLY_INK)
  }
}

/** Naipe de vidro com neve acumulada no alto, contorno escuro e brilho de enfeite. */
function snowySuit(g: PixelGrid, suit: Suit, size: number, x: number, y: number, ink: Ink): void {
  const rows = bigSuit(suit, size)
  const on = (i: number, j: number) => (rows[j]?.[i] ?? '.') !== '.'
  const tops = Array.from({ length: size }, (_, i) => { for (let j = 0; j < size; j++) if (on(i, j)) return j; return -1 })
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    if (!on(i, j)) continue
    const edge = !on(i - 1, j) || !on(i + 1, j) || !on(i, j - 1) || !on(i, j + 1)
    const top = tops[i] as number
    // A neve escorre em gotas: mais funda em colunas alternadas.
    const depth = Math.max(2, Math.round(size / 9)) + ((i * 5) % 7 < 2 ? 2 : (i * 3) % 4 === 0 ? 1 : 0)
    let color: string
    if (edge) color = OUT
    else if (j - top <= depth && top >= 0) color = j - top === depth ? SNOW_SHADE : SNOW
    else {
      const ch = rows[j]?.[i]
      color = ch === '+' ? ink.light : ch === '-' ? ink.dark : ink.body
    }
    g.set(x + i, y + j, color)
  }
  // Reflexo de vidro: um risco curto e um ponto, do lado da luz.
  const shine = Math.round(size * 0.28)
  for (let k = 0; k < Math.max(2, Math.round(size / 8)); k++) {
    const i = shine - k, j = Math.round(size * 0.42) + k
    if (on(i, j) && on(i - 1, j) && on(i + 1, j)) g.set(x + i, y + j, mix(ink.light, SNOW, 0.6))
  }
  if (size >= 25) {
    // Estrelinha dourada presa na neve.
    const sx = x + Math.round(size * 0.66), sy = y + Math.max(1, (tops[Math.round(size * 0.66)] ?? 0) + 1)
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) g.set(sx + dx, sy + dy, GOLD.base)
    g.set(sx, sy, GOLD.light)
  }
}

function pip(g: PixelGrid, suit: Suit, x: number, y: number, ink: Ink): void {
  const rows = PIPS[suit]
  g.stamp(rows, x + 1, y + 1, { '#': mix(FACE, SHADE, 0.55) })
  g.stamp(rows, x, y, { '#': ink.body })
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== '#') continue
      // Neve só na primeira linha; sombra na beira de baixo.
      if (j === 0) g.set(x + i, y + j, SNOW)
      else if ((rows[j + 1]?.[i] ?? '.') === '.') g.set(x + i, y + j, ink.dark)
    }
  })
}

/** Ás: guirlanda de azevinho com frutinhas e laço vermelho embaixo. */
function ace(g: PixelGrid): void {
  const cx = 25, cy = 35
  for (let y = cy - 22; y <= cy + 22; y++) for (let x = cx - 22; x <= cx + 22; x++) {
    const d = Math.hypot(x - cx, (y - cy) * 0.92)
    if (d < 16.5 || d > 21.5) continue
    const a = Math.atan2(y - cy, x - cx)
    const leaf = Math.sin(a * 22 + d * 1.3)
    let color = leaf > 0.45 ? '#3f9a62' : leaf < -0.5 ? '#123f26' : GREEN
    if (d > 21 || d < 17) color = '#123a22'
    g.set(x, y, color)
  }
  // Frutinhas em grupos de três.
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 - Math.PI / 2 + 0.3
    const bx = Math.round(cx + Math.cos(a) * 19), by = Math.round(cy + Math.sin(a) * 19 / 0.92)
    for (const [dx, dy] of [[0, 0], [1, 1], [-1, 1]] as const) { g.set(bx + dx, by + dy, RED); g.set(bx + dx, by + dy - 1, '#ff8a92') }
  }
  // Laço: duas alças e as fitas caindo.
  const bow = [
    '.oo.......oo.',
    'oRRoo...ooRRo',
    'oRrrRo.oRrrRo',
    'oRrrrrorrrrRo',
    'oRrrRo.oRrrRo',
    'oRRoorrroRRo.',
    '.oo.orrro.oo.',
    '...orro.orro.',
    '..orro...orro',
    '..ooo.....ooo',
  ]
  g.stamp(bow, cx - 6, cy + 17, { o: OUT, R: '#ff6b78', r: RED })
}

function courtBackground(g: PixelGrid, x: number, y: number, w: number, h: number, suit: Suit): void {
  const sky = mix('#1b2342', COAT[suit], 0.12)
  g.rect(x, y, w, h, sky)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if ((i * 7 + j * 11) % 19 === 0 && (i + j * 3) % 4 === 0) g.set(x + i, y + j, mix(sky, SNOW, 0.75))
    else if ((i * 5 + j * 3) % 37 === 0) g.set(x + i, y + j, mix(sky, SNOW, 0.35))
  }
  // Monte de neve ao pé da figura.
  for (let i = 0; i < w; i++) {
    const top = h - 4 - Math.round(1.5 + Math.sin(i * 0.5) * 1.2)
    for (let j = top; j < h; j++) g.set(x + i, y + j, j === top ? SNOW : SNOW_SHADE)
  }
}

const SKIN = tone('#f3c9a8', 0.3, 0.18, '#a0503a')
const FUR = { base: SNOW, light: SNOW, dark: SNOW_SHADE }
const BLACK = tone('#2a2128', 0.2, 0.4)
const GOLDEN = { base: GOLD.base, light: GOLD.light, dark: GOLD.dark }

/** Noel: gorro de pompom, barba farta, cinto de fivela dourada. */
function noel(suit: Suit): Figure {
  const coat = tone(COAT[suit], 0.3, 0.35)
  const f = new Figure(31, 41)
  f.ellipse(5, 31, 3.5, 7, coat).ellipse(25, 31, 3.5, 7, coat, true)
  f.ellipse(4, 38, 2.6, 2.2, tone('#3d6b3f')).ellipse(26, 38, 2.6, 2.2, tone('#3d6b3f'), true)
  f.poly([[5, 41], [25, 41], [22, 24], [8, 24]], coat)
  f.rect(14, 25, 3, 16, FUR)
  f.rect(5, 33, 21, 3, BLACK)
  f.rect(12, 32, 7, 5, GOLDEN)
  f.rect(14, 33, 3, 3, BLACK)
  f.ellipse(15, 18, 6.5, 6.5, SKIN)
  f.fill(FUR, (x, y) => y >= 19 && ((x - 15) / 8.5) ** 2 + ((y - 21) / 8) ** 2 <= 1)
  f.ellipse(15, 21, 4.6, 1.6, { base: SNOW, light: SNOW, dark: SNOW_SHADE })
  f.ellipse(15, 19.4, 1.4, 1.2, tone('#e57f76', 0.3, 0.2))
  f.poly([[7.5, 13], [22.5, 13], [17, 4.5], [15, 3.5], [13, 4.5]], coat)
  f.rect(7, 11, 17, 3, FUR)
  f.ellipse(15, 3, 2.6, 2.6, FUR)
  f.dot(12, 17, '#2a1c1e', true).dot(12, 16, mix('#f3c9a8', '#2a1c1e', 0.4), true)
  f.dot(10, 19, '#ec9a8e', true)
  f.dot(15, 23, '#b34a4a')
  return f
}

/** Rainha da Neve: coroa de gelo, gola alta de cristal e manto com barra de neve. */
function snowQueen(suit: Suit): Figure {
  const gown = tone(COAT[suit], 0.32, 0.35)
  const ice = tone('#bfe3f2', 0.4, 0.3, '#2a5a7a')
  const hair = tone('#9fbbdc', 0.45, 0.35, '#2c3f66')
  const f = new Figure(31, 41)
  f.poly([[5, 27], [25, 27], [28, 15], [22, 20], [15, 18], [8, 20], [2, 15]], ice)
  f.ellipse(15, 15, 7.5, 7.5, hair)
  f.rect(7, 15, 4, 13, hair, true).rect(20, 15, 4, 13, hair, true)
  f.poly([[3, 41], [27, 41], [21, 24], [9, 24]], gown)
  f.rect(3, 37, 25, 4, FUR)
  f.poly([[12, 24], [18, 24], [15, 28]], SKIN)
  f.ellipse(15, 17, 5, 5.5, SKIN)
  f.ellipse(15, 12, 5.6, 2.4, hair)
  f.poly([[9, 11], [21, 11], [22, 4], [19, 7], [17, 2], [15, 6], [13, 2], [11, 7], [8, 4]], ice)
  f.ellipse(15, 8, 1.6, 1.6, tone(COAT[suit], 0.5, 0.2))
  f.dot(13, 17, '#2a2a4a', true).dot(13, 16, '#5d7fb0', true)
  f.dot(11, 19, '#f2a6b0', true)
  f.dot(14, 21, '#b8394c').dot(15, 21, '#b8394c').dot(16, 21, '#b8394c')
  // Flocos bordados no manto.
  for (const [x, y] of [[9, 30], [21, 30], [15, 36], [11, 34], [19, 34]] as const) {
    f.dot(x, y, SNOW).dot(x - 1, y, mix(COAT[suit], SNOW, 0.5)).dot(x + 1, y, mix(COAT[suit], SNOW, 0.5)).dot(x, y - 1, mix(COAT[suit], SNOW, 0.5)).dot(x, y + 1, mix(COAT[suit], SNOW, 0.5))
  }
  return f
}

/** Quebra-nozes: barretina alta com pluma, queixo quadrado e casaca de botões dourados. */
function nutcracker(suit: Suit): Figure {
  const coat = tone(COAT[suit], 0.3, 0.35)
  const f = new Figure(31, 41)
  f.rect(10, 34, 11, 7, FUR)
  f.rect(9, 38, 5, 3, BLACK).rect(17, 38, 5, 3, BLACK, true)
  f.ellipse(6, 28, 3, 6.5, coat).ellipse(24, 28, 3, 6.5, coat, true)
  f.rect(7, 22, 17, 13, coat)
  f.ellipse(6, 23, 3, 1.8, GOLDEN).ellipse(24, 23, 3, 1.8, GOLDEN, true)
  f.ellipse(15, 15, 5.5, 5.5, SKIN)
  f.rect(10, 17, 11, 5, FUR)
  f.rect(12, 18, 7, 2, tone('#3a2026'))
  f.rect(10, 3, 11, 9, BLACK)
  f.rect(10, 9, 11, 2, GOLDEN)
  f.ellipse(15, 6, 2, 2, GOLDEN)
  f.ellipse(15, 1.5, 2.2, 2.2, tone(COAT[suit] === COAT.hearts ? '#f2f2f2' : '#d0283e', 0.3, 0.3))
  f.dot(13, 14, '#1f1418', true).dot(12, 16, '#e57f76', true)
  f.line(8, 22, 22, 34, SNOW).line(22, 22, 8, 34, SNOW)
  for (const y of [24, 27, 30, 33]) f.dot(15, y, GOLD.light)
  return f
}

function court(g: PixelGrid, suit: Suit, rank: Rank, x: number, y: number, w: number, h: number): void {
  courtBackground(g, x, y, w, h, suit)
  const figure = rank === 13 ? noel(suit) : rank === 12 ? snowQueen(suit) : nutcracker(suit)
  figure.draw(g, x, y, OUT)
}

/**
 * Verso tricotado: pontos em V nas cores do tema, faixa de pinheirinhos,
 * zigue-zague e um floco grande no centro, com barra canelada nas bordas.
 */
function back(colors: BackColors, base: (face: string, edge: string, shade: string) => PixelGrid): PixelGrid {
  const wool = mix(colors.base, RED, 0.35)
  const g = base(wool, colors.edge, colors.deep)
  const { w, h } = g
  const knit = (x: number, y: number, color: string) => {
    const v = (y % 3 === 0 && (x % 4 === 0 || x % 4 === 3)) || (y % 3 === 1 && (x % 4 === 1 || x % 4 === 2))
    g.set(x, y, y % 3 === 2 ? mix(color, '#000000', 0.18) : v ? mix(color, '#ffffff', 0.14) : color)
  }
  const motif: string[][] = Array.from({ length: h }, () => Array<string>(w).fill(''))
  const put = (x: number, y: number, c: string) => { if (x >= 0 && y >= 0 && x < w && y < h) (motif[y] as string[])[x] = c }
  // Faixas de pinheirinhos no alto e embaixo.
  for (const by of [8, 55]) {
    for (let x = 4; x < w - 4; x++) { put(x, by - 2, 'z'); put(x, by + 9, 'z') }
    for (let k = 0; k < 5; k++) {
      const tx = 8 + k * 9
      for (let j = 0; j < 7; j++) for (let i = -Math.floor(j / 2) - 1; i <= Math.floor(j / 2) + 1; i++) put(tx + i, by + j, 't')
      put(tx, by + 7, 'k')
    }
  }
  // Floco grande no centro, de seis braços com galhinhos.
  const cx = 25, cy = 35
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 - Math.PI / 2
    for (let r = 0; r <= 13; r++) {
      put(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 'f')
      if (r === 6 || r === 10) for (const s of [-1, 1]) for (let b = 1; b <= (r === 6 ? 4 : 3); b++) {
        const ba = a + s * 0.9
        put(Math.round(cx + Math.cos(a) * r + Math.cos(ba) * b), Math.round(cy + Math.sin(a) * r + Math.sin(ba) * b), 'f')
      }
    }
  }
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) + Math.abs(j) <= 2) put(cx + i, cy + j, 'c')
  // Pontinhos de neve no campo.
  for (const [x, y] of [[9, 22], [41, 22], [9, 48], [41, 48], [16, 26], [34, 26], [16, 44], [34, 44]] as const) put(x, y, 'f')
  const color: Record<string, string> = { z: colors.edge, t: mix(GREEN, colors.deep, 0.15), k: mix(colors.deep, '#3a2414', 0.5), f: '#fbf6ee', c: GOLD.base }
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const rib = x < 4 || x >= w - 4 || y < 4 || y >= h - 4
    if (rib) { g.set(x, y, (x + (y < 4 || y >= h - 4 ? 0 : 1)) % 2 === 0 ? colors.deep : mix(colors.deep, colors.line, 0.35)); continue }
    const m = (motif[y] as string[])[x] as string
    knit(x, y, m ? (color[m] as string) : wool)
  }
  return g
}

export const NATAL: DeckArt = {
  skin: { name: 'Natalino', face: FACE, edge: '#fffaf0', shade: SHADE, web: '#d8c6a0', panel: '#1b2342', dots: '#1b2342', ink: INK },
  under,
  suit: snowySuit,
  pip,
  court,
  ace: (g) => { ace(g) },
  back,
}
