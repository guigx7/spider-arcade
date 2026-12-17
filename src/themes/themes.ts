import type { BackColors } from '../art/cardArt.ts'

export type ThemeId = 'petroleo' | 'rubi' | 'ametista' | 'fosforo' | 'vortice' | 'arcano'
/** Cada cena tem fundo animado, verso e desenho de mesa próprios. */
export type Scene = 'silk' | 'vortex' | 'astral'

export interface Theme {
  readonly name: string
  readonly scene: Scene
  readonly css: Readonly<Record<string, string>>
  readonly back: BackColors
  /** Quatro tons do fundo animado, do mais escuro ao mais vivo. */
  readonly backdrop: readonly [string, string, string, string]
}

/** As cores de função (seleção, recompensa, erro) têm o mesmo papel em todos os temas. */
export const THEMES: Record<ThemeId, Theme> = {
  petroleo: {
    name: 'Petróleo', scene: 'silk',
    css: {
      '--bg': '#151329', '--panel': '#211d37', '--panel-2': '#2d2849', '--line': '#564d7d',
      '--table': '#163338', '--table-2': '#0f272c', '--table-line': '#3b6b6c',
      '--primary': '#9cf5cd', '--primary-deep': '#4b9f7f', '--selected': '#ad8aff', '--selected-deep': '#6d4fc2',
      '--reward': '#f3c371', '--reward-deep': '#a9763a', '--danger': '#ff7289', '--danger-deep': '#a93c53',
    },
    back: { base: '#4a3a78', deep: '#37295e', line: '#9d86d6', edge: '#d9ccf5' },
    backdrop: ['#151329', '#2c1940', '#173338', '#1e5450'],
  },
  rubi: {
    name: 'Rubi', scene: 'silk',
    css: {
      '--bg': '#1d0f1f', '--panel': '#2e1830', '--panel-2': '#422343', '--line': '#7c4667',
      '--table': '#43182c', '--table-2': '#321122', '--table-line': '#8d4058',
      '--primary': '#ffd08a', '--primary-deep': '#b27a3c', '--selected': '#8fb8ff', '--selected-deep': '#4c70bd',
      '--reward': '#f3c371', '--reward-deep': '#a9763a', '--danger': '#ff8d7a', '--danger-deep': '#a94a3c',
    },
    back: { base: '#8c2b41', deep: '#6a1d33', line: '#e08a7e', edge: '#ffd9c2' },
    backdrop: ['#1d0f1f', '#3a1330', '#571b2d', '#8a3230'],
  },
  ametista: {
    name: 'Ametista', scene: 'silk',
    css: {
      '--bg': '#120f2b', '--panel': '#1f1a42', '--panel-2': '#2e2760', '--line': '#5e53a6',
      '--table': '#2a2058', '--table-2': '#1f1745', '--table-line': '#6653ab',
      '--primary': '#86e7ff', '--primary-deep': '#3c8cab', '--selected': '#ff9be0', '--selected-deep': '#b04f93',
      '--reward': '#ffd27a', '--reward-deep': '#a97e34', '--danger': '#ff7e80', '--danger-deep': '#a83f4b',
    },
    back: { base: '#1f5570', deep: '#163d56', line: '#6cc3d6', edge: '#cdf3fa' },
    backdrop: ['#120f2b', '#231a55', '#43267a', '#215a86'],
  },
  fosforo: {
    name: 'Fósforo', scene: 'silk',
    css: {
      '--bg': '#0a140e', '--panel': '#12231a', '--panel-2': '#1b3527', '--line': '#3d6d51',
      '--table': '#11301f', '--table-2': '#0b2316', '--table-line': '#357a50',
      '--primary': '#b6ff8f', '--primary-deep': '#5f9c46', '--selected': '#ffe07a', '--selected-deep': '#a98c30',
      '--reward': '#ffc65c', '--reward-deep': '#a3762a', '--danger': '#ff8a70', '--danger-deep': '#a64a38',
    },
    back: { base: '#1d5a38', deep: '#134228', line: '#74c98d', edge: '#d3f7cf' },
    backdrop: ['#0a140e', '#10291b', '#174a2b', '#3a7134'],
  },
  // Tinta vermelha e azul em redemoinho sobre ardósia.
  vortice: {
    name: 'Vórtice', scene: 'vortex',
    css: {
      '--bg': '#161d23', '--panel': '#222e36', '--panel-2': '#314049', '--line': '#5c7480',
      '--table': '#2a4a4b', '--table-2': '#1c3438', '--table-line': '#5d8f8b',
      '--primary': '#5cc1ff', '--primary-deep': '#1f72b3', '--selected': '#ffb13d', '--selected-deep': '#b0691a',
      '--reward': '#ffd45e', '--reward-deep': '#ab7c22', '--danger': '#ff6a5f', '--danger-deep': '#a8332f',
    },
    back: { base: '#c23b3f', deep: '#8f2530', line: '#f7d9c6', edge: '#fff4e6' },
    backdrop: ['#12181e', '#a5303a', '#1d6f9e', '#f0745c'],
  },
  // Céu da meia-noite com ouro de tarô.
  arcano: {
    name: 'Arcano', scene: 'astral',
    css: {
      '--bg': '#090c22', '--panel': '#121838', '--panel-2': '#1d2552', '--line': '#8a6f3c',
      '--table': '#141c4a', '--table-2': '#0c1132', '--table-line': '#a8874a',
      '--primary': '#ffdf94', '--primary-deep': '#a67c32', '--selected': '#9db2ff', '--selected-deep': '#4d60bd',
      '--reward': '#f0a860', '--reward-deep': '#99602a', '--danger': '#ff8291', '--danger-deep': '#a23f55',
    },
    back: { base: '#18205a', deep: '#0f1540', line: '#e0b65e', edge: '#f6dfa4' },
    backdrop: ['#080a1e', '#141d52', '#43317c', '#d9a94f'],
  },
}

export function applyTheme(id: ThemeId, root: HTMLElement = document.documentElement): void {
  for (const [name, value] of Object.entries(THEMES[id].css)) root.style.setProperty(name, value)
  root.dataset['scene'] = THEMES[id].scene
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES[id].css['--bg'] as string)
}
