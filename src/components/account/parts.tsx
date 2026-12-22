import { useEffect, useId, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react'
import type { IconName } from '../../art/icons'
import { avatarUrl, medalUrl } from '../../art/sprites'
import { achievement, TIER_NAME, TIER_XP, type AchievementId } from '../../modes/achievements'
import type { AvatarId, FrameId } from '../../modes/prizes'
import { levelOf } from '../../modes/progress'
import { play, unlockAudio } from '../../services/audio'
import { formatNumber } from '../../utils/format'
import { PixelIcon } from '../ui/PixelIcon'

/** Rosto da aranha com a moldura do nível. `off` mostra só a silhueta. */
export function Avatar({ id, frame, size = 'md', off = false }: { id: AvatarId; frame: FrameId; size?: 'sm' | 'md' | 'big'; off?: boolean }) {
  const [art, setArt] = useState<{ id: AvatarId; url: string } | null>(null)
  useEffect(() => {
    let live = true
    void avatarUrl(id).then((url) => { if (live) setArt({ id, url }) })
    return () => { live = false }
  }, [id])
  return (
    <span className="avatar" data-frame={frame} data-size={size} data-off={off || undefined} aria-hidden="true">
      <i>{art?.id === id && art.url && <img src={art.url} alt="" draggable={false} />}</i>
    </span>
  )
}

export function Medal({ id, locked = false }: { id: AchievementId; locked?: boolean }) {
  return <img className="medal" src={medalUrl(id, locked)} alt="" draggable={false} />
}

/** Barra em blocos, de 0 a 1. */
export function Bar({ value, tone, thin, label }: { value: number; tone?: 'gold'; thin?: boolean; label?: string }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100)
  return (
    <div className="xbar" data-tone={tone} data-thin={thin || undefined} role={label ? 'progressbar' : undefined} aria-label={label} aria-valuenow={label ? percent : undefined} aria-valuemin={label ? 0 : undefined} aria-valuemax={label ? 100 : undefined}>
      <i style={{ width: `${percent}%` }} />
    </div>
  )
}

export function LevelBar({ xp }: { xp: number }) {
  const { level, into, need } = levelOf(xp)
  return (
    <div className="level-bar">
      <div><span className="lvl">Nível {level}</span><small>{formatNumber(into)} de {formatNumber(need)} XP</small></div>
      <Bar value={into / need} label={`Nível ${level}`} />
    </div>
  )
}

export function TierTag({ id, won }: { id: AchievementId; won: boolean }) {
  const { tier } = achievement(id)
  return <small><span className="tier" data-tier={tier}>{TIER_NAME[tier]}</span> <span className={won ? 'good' : 'muted'}>+{formatNumber(TIER_XP[tier])} XP</span></small>
}

/** Linhas de rótulo e valor com pontilhado: contas, totais e tabelas pequenas. */
export function Tally({ rows, className = '' }: { rows: readonly (readonly [string, ReactNode])[]; className?: string }) {
  return <dl className={`tally-list ${className}`}>{rows.map(([label, value], i) => <div key={label} style={{ '--i': i } as CSSProperties}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  readonly label: string
  readonly icon: IconName
  readonly value: string
  readonly onText: (value: string) => void
  readonly error?: string | undefined
  readonly hint?: string
}
export function Field({ label, icon, value, onText, error, hint, type = 'text', ...rest }: FieldProps) {
  const id = useId()
  const [shown, setShown] = useState(false)
  const secret = type === 'password'
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-box" data-bad={error ? true : undefined}>
        <PixelIcon name={icon} />
        <input
          {...rest} id={id} type={secret && shown ? 'text' : type} value={value} aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-nota` : undefined} onChange={(e) => { onText(e.target.value) }}
        />
        {secret && <button type="button" className="see" aria-label={shown ? 'Esconder a senha' : 'Mostrar a senha'} onClick={() => { setShown(!shown) }}>{shown ? 'Esconder' : 'Mostrar'}</button>}
      </div>
      {error ? <small id={`${id}-nota`} className="field-error" role="alert"><PixelIcon name="cross" />{error}</small> : hint && <small id={`${id}-nota`}>{hint}</small>}
    </div>
  )
}

export function Tabs<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => { unlockAudio(); play('button'); onChange(id) }}>{text}</button>
      ))}
    </div>
  )
}

const FORCE = ['', 'Senha fraca.', 'Senha razoável.', 'Senha boa.', 'Senha forte.'] as const
export function Force({ value }: { value: number }) {
  return (
    <div className="force-line">
      <div className="force" aria-hidden="true">{[1, 2, 3, 4].map((n) => <i key={n} data-on={n <= value || undefined} />)}</div>
      <small role="status">{FORCE[value] ?? ''} Use 8 caracteres ou mais.</small>
    </div>
  )
}
