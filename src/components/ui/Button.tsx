import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { play, unlockAudio } from '../../services/audio'

export type ButtonTone = 'primary' | 'select' | 'reward' | 'danger' | 'quiet'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly tone?: ButtonTone
  readonly icon?: ReactNode
  readonly size?: 'md' | 'lg' | 'sm'
  readonly ref?: Ref<HTMLButtonElement>
  /** Nas placas grandes com ícone: já acesa, para a ação principal da tela. */
  readonly hero?: boolean
  /** Ações com som próprio (dica, desfazer) dispensam o clique genérico. */
  readonly silent?: boolean
}

export function Button({ tone = 'quiet', icon, size = 'md', silent = false, hero = false, className = '', children, onClick, ...rest }: Props) {
  return (
    <button
      type="button"
      {...rest}
      className={`btn ${className}`}
      data-tone={tone}
      data-size={size}
      data-plate={(size === 'lg' && icon !== undefined) || undefined}
      data-hero={hero || undefined}
      data-icon-only={(icon !== undefined && children === undefined) || undefined}
      onClick={(e) => {
        unlockAudio()
        if (!silent) play('button')
        onClick?.(e)
      }}
    >
      {icon !== undefined && <span className="btn-icon">{icon}</span>}
      {children !== undefined && <span className="btn-label">{children}</span>}
    </button>
  )
}
