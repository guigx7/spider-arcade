import { useSettings } from '../store/settingsStore.ts'

/**
 * Sintetizador próprio sobre Web Audio: nenhum arquivo de som. Cada efeito é um
 * punhado de osciladores e ruído filtrado com envelope curto.
 */
export type SoundId =
  | 'select' | 'move' | 'dealCard' | 'flip' | 'invalid' | 'run' | 'gain' | 'lose' | 'win' | 'defeat'
  | 'button' | 'hint' | 'undo' | 'power' | 'combo' | 'reward' | 'comboBreak' | 'milestone' | 'runCard' | 'runDone'

interface Tone {
  readonly at?: number
  readonly f: number
  readonly to?: number
  readonly d: number
  readonly v?: number
  readonly w?: OscillatorType
}

let ctx: AudioContext | null = null
let master: GainNode
let sfx: GainNode
let music: GainNode
let noiseBuffer: AudioBuffer

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12)

function applyVolumes(): void {
  if (!ctx) return
  const s = useSettings.getState()
  const t = ctx.currentTime
  // Curva quadrática: o controle soa linear ao ouvido.
  master.gain.setTargetAtTime(s.muted ? 0 : s.master ** 2, t, 0.03)
  sfx.gain.setTargetAtTime(s.sfx ** 2 * 0.9, t, 0.03)
  music.gain.setTargetAtTime(s.music ** 2 * 0.55, t, 0.2)
}

/** O navegador só libera áudio após um gesto; é chamado no primeiro toque ou tecla. */
export function unlockAudio(): void {
  if (ctx) {
    if (ctx.state === 'suspended' && !document.hidden) void ctx.resume()
    return
  }
  if (typeof AudioContext === 'undefined') return
  ctx = new AudioContext({ latencyHint: 'interactive' })
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -14
  limiter.ratio.value = 8
  master = ctx.createGain()
  sfx = ctx.createGain()
  music = ctx.createGain()
  master.gain.value = sfx.gain.value = music.gain.value = 0
  sfx.connect(master)
  music.connect(master)
  master.connect(limiter).connect(ctx.destination)

  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate)
  const data = noiseBuffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

  applyVolumes()
  useSettings.subscribe(applyVolumes)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void ctx?.suspend()
    else void ctx?.resume()
  })
  startMusic()
}

function tone(bus: GainNode, { at = 0, f, to, d, v = 0.2, w = 'square' }: Tone, base?: number): void {
  if (!ctx) return
  const t = (base ?? ctx.currentTime) + at
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = w
  osc.frequency.setValueAtTime(f, t)
  if (to !== undefined) osc.frequency.exponentialRampToValueAtTime(to, t + d)
  env.gain.setValueAtTime(0.0001, t)
  env.gain.exponentialRampToValueAtTime(v, t + 0.006)
  env.gain.exponentialRampToValueAtTime(0.0001, t + d)
  osc.connect(env).connect(bus)
  osc.start(t)
  osc.stop(t + d + 0.02)
}

/** Ruído filtrado: o atrito do papel. */
function swish(freq: number, d: number, v: number, at = 0, q = 1.2): void {
  if (!ctx) return
  const t = ctx.currentTime + at
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const env = ctx.createGain()
  src.buffer = noiseBuffer
  filter.type = 'bandpass'
  filter.Q.value = q
  filter.frequency.setValueAtTime(freq, t)
  filter.frequency.exponentialRampToValueAtTime(freq * 0.5, t + d)
  env.gain.setValueAtTime(v, t)
  env.gain.exponentialRampToValueAtTime(0.0001, t + d)
  src.connect(filter).connect(env).connect(sfx)
  src.start(t, Math.random() * 0.2, d + 0.02)
}

const seq = (notes: readonly number[], step: number, d: number, v: number, w: OscillatorType = 'square') => {
  notes.forEach((n, i) => { tone(sfx, { at: i * step, f: midi(n), d, v, w }) })
}

/** `level` sobe o tom (combo, posição da carta na distribuição). */
export function play(id: SoundId, level = 0): void {
  if (!ctx || ctx.state !== 'running') return
  const up = 2 ** (Math.min(level, 14) / 12)
  switch (id) {
    case 'select': tone(sfx, { f: 520, to: 780, d: 0.06, v: 0.12 }); swish(5200, 0.04, 0.12); break
    case 'move': swish(2600, 0.07, 0.4); tone(sfx, { f: 190, to: 90, d: 0.08, v: 0.32, w: 'triangle' }); break
    case 'dealCard': swish(3400 * up, 0.055, 0.28); tone(sfx, { f: 240 * up, to: 150 * up, d: 0.04, v: 0.1, w: 'triangle' }); break
    case 'flip': swish(4200, 0.06, 0.22); tone(sfx, { at: 0.03, f: 620, to: 930, d: 0.07, v: 0.1, w: 'triangle' }); break
    case 'invalid': tone(sfx, { f: 165, to: 120, d: 0.11, v: 0.16 }); tone(sfx, { at: 0.09, f: 125, to: 88, d: 0.13, v: 0.14 }); break
    case 'run': seq([72, 76, 79, 84, 88, 91], 0.055, 0.2, 0.13); tone(sfx, { f: 65, to: 130, d: 0.4, v: 0.3, w: 'triangle' }); seq([96, 100, 103], 0.07, 0.35, 0.04, 'sine'); break
    case 'gain': tone(sfx, { f: midi(84) * up, d: 0.06, v: 0.1 }); tone(sfx, { at: 0.055, f: midi(91) * up, d: 0.12, v: 0.1 }); break
    case 'lose': tone(sfx, { f: 310, to: 250, d: 0.045, v: 0.045, w: 'triangle' }); break
    case 'combo': tone(sfx, { f: midi(67) * up, d: 0.09, v: 0.11 }); tone(sfx, { at: 0.04, f: midi(74) * up, d: 0.1, v: 0.08 }); break
    case 'button': tone(sfx, { f: 330, to: 220, d: 0.05, v: 0.16 }); swish(1800, 0.03, 0.14); break
    case 'hint': seq([79, 86], 0.08, 0.16, 0.09, 'triangle'); break
    case 'undo': tone(sfx, { f: 560, to: 260, d: 0.1, v: 0.12, w: 'triangle' }); swish(2000, 0.07, 0.18); break
    case 'power': tone(sfx, { f: 140, to: 880, d: 0.28, v: 0.12, w: 'sawtooth' }); seq([76, 83, 88], 0.07, 0.18, 0.08); break
    case 'comboBreak':
      tone(sfx, { f: 440, to: 70, d: 0.34, v: 0.16, w: 'sawtooth' })
      tone(sfx, { at: 0.05, f: 300, to: 60, d: 0.3, v: 0.12 })
      swish(1400, 0.22, 0.32)
      break
    case 'milestone':
      seq([72, 76, 79, 84, 88, 91, 96].map((n) => n + Math.min(level, 12)), 0.04, 0.2, 0.11)
      tone(sfx, { f: midi(48), to: midi(60), d: 0.45, v: 0.22, w: 'triangle' })
      swish(6000, 0.25, 0.2, 0.05)
      break
    case 'runCard': {
      // Escala maior que sobe a cada carta que pousa na pilha.
      const scale = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21]
      const n = 72 + (scale[Math.min(level, 12)] ?? 21)
      tone(sfx, { f: midi(n), d: 0.07, v: 0.07, w: 'triangle' })
      tone(sfx, { at: 0.02, f: midi(n + 12), d: 0.05, v: 0.03, w: 'sine' })
      swish(5200, 0.03, 0.08)
      break
    }
    case 'runDone':
      seq([84, 88, 91, 96].map((n) => n + Math.min(level, 7)), 0.05, 0.3, 0.1)
      tone(sfx, { f: midi(48 + Math.min(level, 7)), to: midi(60 + Math.min(level, 7)), d: 0.4, v: 0.24, w: 'triangle' })
      swish(7000, 0.2, 0.16, 0.04)
      break
    case 'reward': seq([79, 83, 86, 91], 0.07, 0.22, 0.1, 'triangle'); break
    case 'win':
      seq([60, 64, 67, 72, 67, 72, 76, 79, 76, 79, 84, 88], 0.095, 0.24, 0.12)
      seq([48, 48, 55, 60], 0.285, 0.34, 0.26, 'triangle')
      ;[84, 88, 91, 96].forEach((n) => { tone(sfx, { at: 1.18, f: midi(n), d: 0.9, v: 0.07 }) })
      break
    case 'defeat': seq([67, 63, 60, 55, 51], 0.14, 0.28, 0.12); tone(sfx, { at: 0.5, f: 110, to: 45, d: 0.7, v: 0.24, w: 'triangle' }); break
  }
}

/* ---------- Trilha ---------- */

/** Ciclo de acordes em ré menor; a melodia é sorteada dentro do acorde. */
const CHORDS = [[50, 57, 60, 65], [46, 53, 58, 62], [53, 57, 60, 67], [48, 55, 58, 64]] as const
const STEP = 60 / 84 / 2
let nextStep = 0
let stepIndex = 0
/** Camadas pedidas pela partida (0 a 3) e as que já estão tocando. */
let targetLayer = 0
let activeLayer = 0

/**
 * Engrossa a trilha conforme a partida avança. Cumulativo:
 * 0 pad, baixo e melodia; 1 + chimbal; 2 + bumbo e caixa; 3 + arpejo e baixo em oitavas.
 * Subir entra no próximo início de compasso; descer corta na hora.
 */
export function setMusicLayer(level: number): void {
  targetLayer = Math.max(0, Math.min(3, Math.round(level) || 0))
  if (targetLayer < activeLayer) activeLayer = targetLayer
}

/** Ruído filtrado agendado em tempo absoluto do AudioContext, no bus da trilha. */
function noiseAt(t: number, type: BiquadFilterType, freq: number, d: number, v: number, q = 1): void {
  if (!ctx) return
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const env = ctx.createGain()
  src.buffer = noiseBuffer
  filter.type = type
  filter.Q.value = q
  filter.frequency.setValueAtTime(freq, t)
  env.gain.setValueAtTime(0.0001, t)
  env.gain.exponentialRampToValueAtTime(v, t + 0.002)
  env.gain.exponentialRampToValueAtTime(0.0001, t + d)
  src.connect(filter).connect(env).connect(music)
  src.start(t, Math.random() * 0.3, d + 0.02)
}

function startMusic(): void {
  nextStep = (ctx?.currentTime ?? 0) + 0.3
  setInterval(() => {
    if (!ctx || ctx.state !== 'running') return
    const s = useSettings.getState()
    const silent = s.muted || s.music === 0 || s.master === 0
    if (nextStep < ctx.currentTime) nextStep = ctx.currentTime + 0.05
    while (nextStep < ctx.currentTime + 0.35) {
      if (!silent) scheduleStep(stepIndex, nextStep)
      stepIndex++
      nextStep += STEP
    }
  }, 120)
}

function scheduleStep(i: number, t: number): void {
  const chord = CHORDS[Math.floor(i / 16) % CHORDS.length] as readonly number[]
  const beat = i % 16
  if (beat === 0) activeLayer = targetLayer
  const root = chord[0] as number
  if (beat === 0) {
    chord.forEach((n) => { tone(music, { f: midi(n + 12), d: STEP * 15, v: 0.05, w: 'triangle' }, t) })
  }
  if (activeLayer >= 3) {
    // Baixo andando em oitavas alternadas.
    if (beat % 2 === 0) tone(music, { f: midi(root - (beat % 4 === 0 ? 12 : 0)), d: STEP * 1.6, v: 0.26, w: 'triangle' }, t)
  } else if (beat % 8 === 0 || beat === 6) {
    tone(music, { f: midi(root - 12), d: STEP * 3, v: 0.3, w: 'triangle' }, t)
  }
  const note = chord[[0, 2, 1, 3, 2, 1, 3, 2][i % 8] as number] as number
  if (beat % 2 === 0 || Math.random() < 0.25) tone(music, { f: midi(note + 12), d: STEP * 0.9, v: 0.055 }, t)
  if (beat % 4 === 2 && Math.random() < 0.45) {
    tone(music, { f: midi((chord[Math.floor(Math.random() * 4)] as number) + 24), d: STEP * 2.5, v: 0.05, w: 'sine' }, t)
  }

  // Nível 1: chimbal nos contratempos.
  if (activeLayer >= 1 && beat % 2 === 1) noiseAt(t, 'highpass', 7500, 0.035, 0.05, 0.7)
  // Nível 2: bumbo nos tempos 0 e 8, caixa nos 4 e 12.
  if (activeLayer >= 2) {
    if (beat === 0 || beat === 8) tone(music, { f: 150, to: 45, d: 0.16, v: 0.22, w: 'sine' }, t)
    if (beat === 4 || beat === 12) {
      noiseAt(t, 'bandpass', 1900, 0.11, 0.08, 0.9)
      tone(music, { f: 220, to: 170, d: 0.06, v: 0.05, w: 'triangle' }, t)
    }
  }
  // Nível 3: arpejo uma oitava acima nos passos ímpares.
  if (activeLayer >= 3 && beat % 2 === 1) {
    const arp = chord[[0, 1, 2, 3, 2, 1, 3, 1][(beat >> 1) % 8] as number] as number
    tone(music, { f: midi(arp + 24), d: STEP * 0.8, v: 0.035, w: 'triangle' }, t)
  }
}
