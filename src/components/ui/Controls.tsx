import { useId, type ReactNode } from 'react'
import { play, unlockAudio } from '../../services/audio'

/** Controles de ajuste: deslizante, chave e escolha segmentada. */

export function Slider({ label, value, onChange, disabled }: { label: string; value: number; onChange: (v: number) => void; disabled?: boolean }) {
  const id = useId()
  const percent = Math.round(value * 100)
  return (
    <div className="setting" data-disabled={disabled || undefined}>
      <label htmlFor={id}>{label}</label>
      <div className="slider">
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={5}
          value={percent}
          disabled={disabled}
          aria-valuetext={`${percent}%`}
          style={{ '--fill': `${percent}%` } as React.CSSProperties}
          onChange={(e) => { onChange(Number(e.target.value) / 100) }}
          onPointerUp={() => { unlockAudio(); play('select') }}
        />
        <output htmlFor={id}>{percent === 0 ? 'Não' : `${percent}%`}</output>
      </div>
    </div>
  )
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId()
  return (
    <div className="setting">
      <label htmlFor={id}>{label}{hint && <small>{hint}</small>}</label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className="toggle"
        onClick={() => { unlockAudio(); play('button'); onChange(!checked) }}
      >
        <span />
      </button>
    </div>
  )
}

export function Segmented<T extends string | number>({ label, options, value, onChange }: {
  label: string
  options: readonly { readonly value: T; readonly label: string; readonly extra?: ReactNode }[]
  value: T
  onChange: (v: T) => void
}) {
  const name = useId()
  return (
    <fieldset className="setting setting-stack">
      <legend>{label}</legend>
      <div className="segmented">
        {options.map((o) => (
          <label key={o.value}>
            <input
              type="radio"
              name={name}
              checked={o.value === value}
              onChange={() => { unlockAudio(); play('button'); onChange(o.value) }}
            />
            <span>{o.extra}{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
