import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, apiUrl } from '../../services/api'
import { passwordForce, type TicketReply, type User } from '../../services/protocol'
import { useAccount } from '../../store/accountStore'
import { useUi } from '../../store/uiStore'
import { DealerPortrait } from '../game/BossPortrait'
import { Button } from '../ui/Button'
import { LogoStill } from '../ui/Logo'
import { PixelIcon } from '../ui/PixelIcon'
import { useSend } from './hooks'
import { Field, Force, Tabs } from './parts'

/** Erro que não é de um campo: aparece logo acima do botão. */
export const FormError = ({ text }: { text: string | undefined }) => (text ? <p className="form-error" role="alert"><PixelIcon name="cross" />{text}</p> : null)
const submit = (go: () => void) => (e: FormEvent) => { e.preventDefault(); go() }

export function GoogleButton({ link = false, label = 'Continuar com o Google' }: { link?: boolean; label?: string }) {
  return (
    <a className="google-btn" href={apiUrl(`auth/google${link ? '?ligar=1' : ''}`)}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
        <path fill="#4285F4" d="M47 24.6c0-1.6-.1-3.1-.4-4.6H24v9.1h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z" />
        <path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.8 24c0-1.6.3-3.1.7-4.6l-7.9-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.2z" />
        <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z" />
      </svg>
      {label}
    </a>
  )
}

export function AuthScreen() {
  const { view, show } = useAccount()
  const navigate = useUi((s) => s.navigate)
  const [email, setEmail] = useState('')
  const [ticket, setTicket] = useState<TicketReply | null>(null)
  const back = () => { if (view === 'login' || view === 'signup') navigate('menu'); else show('login') }
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') navigate('menu') }
    addEventListener('keydown', key)
    return () => { removeEventListener('keydown', key) }
  }, [navigate])
  const done = (user: User) => { navigate('menu', () => { useAccount.getState().enter(user) }) }

  return (
    <main className="screen auth-screen">
      <Button className="auth-back" icon={<PixelIcon name="back" />} onClick={back}>{view === 'login' || view === 'signup' ? 'Menu' : 'Voltar'}</Button>
      <div className="auth-art" aria-hidden="true">
        <span className="auth-hang"><i className="thread" /><DealerPortrait scale={2} /></span>
        <LogoStill />
      </div>
      {view === 'code' && ticket ? <CodeForm ticket={ticket} onTicket={setTicket} path="auth/verify" onDone={(r) => { done(r.user) }} onBack={() => { show('signup') }} backLabel="Trocar o e-mail" />
        : view === 'forgot' ? <ForgotForm email={email} setEmail={setEmail} />
          : view === 'sent' ? <Sent email={email} />
            : view === 'reset' ? <ResetForm onDone={done} />
              : <EnterForm email={email} setEmail={setEmail} onDone={done} onTicket={(t) => { setTicket(t); show('code') }} />}
    </main>
  )
}

function EnterForm({ email, setEmail, onDone, onTicket }: { email: string; setEmail: (v: string) => void; onDone: (u: User) => void; onTicket: (t: TicketReply) => void }) {
  const { view, show, google } = useAccount()
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const { busy, run, at, error, clear } = useSend()
  const creating = view !== 'login'
  const go = () => run(async () => {
    if (creating) onTicket(await api<TicketReply>('auth/signup', { name, email, password }))
    else onDone((await api<{ user: User }>('auth/login', { email, password })).user)
  })
  return (
    <form className="panel auth" noValidate onSubmit={submit(() => { void go() })}>
      <h1 className="sr-only">{creating ? 'Criar conta' : 'Entrar'}</h1>
      <Tabs label="Entrar ou criar conta" options={[['login', 'Entrar'], ['signup', 'Criar conta']]} value={creating ? 'signup' : 'login'} onChange={(v) => { clear(); show(v) }} />
      {google && <><GoogleButton /><div className="or">ou com e-mail</div></>}
      {creating && <Field label="Nome no jogo" icon="spider" placeholder="Como você quer aparecer" autoComplete="nickname" maxLength={16} value={name} onText={setName} error={at('name')} />}
      <Field label="E-mail" icon="mail" type="email" inputMode="email" placeholder="voce@exemplo.com" autoComplete="email" value={email} onText={setEmail} error={at('email')} />
      <div>
        <Field label="Senha" icon="lock" type="password" placeholder="Sua senha" autoComplete={creating ? 'new-password' : 'current-password'} value={password} onText={setPassword} error={at('password')} />
        {creating && <Force value={passwordForce(password)} />}
      </div>
      <FormError text={error && !['name', 'email', 'password'].includes(error.field) ? error.text : undefined} />
      <Button type="submit" tone="primary" className="wide" disabled={busy}>{busy ? 'Um instante' : creating ? 'Criar conta' : 'Entrar'}</Button>
      {creating
        ? <p className="fine">Ao criar a conta, você concorda com a <a href="./privacidade.html" target="_blank" rel="noopener">política de privacidade</a>.</p>
        : <button type="button" className="link" onClick={() => { show('forgot') }}>Esqueci minha senha</button>}
    </form>
  )
}

/** Código de 6 números do e-mail. Serve para criar a conta, trocar o e-mail e excluir. */
export function CodeForm({ ticket, onTicket, path, onDone, onBack, backLabel, confirm = 'Confirmar', danger = false }: {
  ticket: TicketReply; onTicket: (t: TicketReply) => void; path: string; onDone: (reply: { user: User }) => void; onBack: () => void; backLabel: string; confirm?: string; danger?: boolean
}) {
  const [code, setCode] = useState('')
  const [until, setUntil] = useState(() => Date.now() + ticket.wait * 1000)
  const [now, setNow] = useState(() => Date.now())
  const { busy, run, error, clear } = useSend()
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    const timer = setInterval(() => { setNow(Date.now()) }, 500)
    return () => { clearInterval(timer) }
  }, [])
  const left = Math.max(0, Math.ceil((until - now) / 1000))
  const expired = error?.field === 'expired'
  const send = (value: string) => run(async () => { onDone(await api<{ user: User }>(path, { ticket: ticket.ticket, code: value })) })
  const resend = () => run(async () => {
    const next = await api<TicketReply>('auth/resend', { ticket: ticket.ticket })
    setCode('')
    setUntil(Date.now() + next.wait * 1000)
    onTicket(next)
    input.current?.focus()
  })
  return (
    <form className="panel auth code-form" onSubmit={submit(() => { if (code.length === 6) void send(code) })}>
      <h2>{expired ? 'Código vencido' : 'Confira seu e-mail'}</h2>
      <p>Mandamos um código para <b>{ticket.email}</b></p>
      <label className="code-boxes" data-bad={error?.field === 'code' || undefined}>
        <span className="sr-only">Código de 6 números</span>
        <input
          ref={input} value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={7} disabled={expired}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, '').slice(0, 6)
            setCode(next)
            clear()
            if (next.length === 6 && next !== code && !danger) void send(next)
          }}
        />
        {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} aria-hidden="true" data-on={i < code.length || undefined} data-cursor={i === code.length || undefined}>{code[i]}</span>)}
      </label>
      <FormError text={error?.text} />
      <p className="fine">
        O código vale por 15 minutos. {left > 0 ? `Dá para pedir outro em ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}.` : <button type="button" className="link" disabled={busy} onClick={() => { void resend() }}>Mandar outro código</button>}
      </p>
      <Button type="submit" tone={danger ? 'danger' : 'primary'} className="wide" disabled={busy || expired || code.length < 6}>{confirm}</Button>
      <Button className="wide" onClick={onBack}>{backLabel}</Button>
    </form>
  )
}

function ForgotForm({ email, setEmail }: { email: string; setEmail: (v: string) => void }) {
  const show = useAccount((s) => s.show)
  const { busy, run, error, at } = useSend()
  const go = () => run(async () => { await api('auth/forgot', { email }); show('sent') })
  return (
    <form className="panel auth" noValidate onSubmit={submit(() => { void go() })}>
      <h2>Pedir o link</h2>
      <p>Diga o e-mail da conta e mandamos um link para criar outra senha.</p>
      <Field label="E-mail" icon="mail" type="email" inputMode="email" placeholder="voce@exemplo.com" autoComplete="email" value={email} onText={setEmail} error={at('email')} />
      <FormError text={error?.field === 'email' ? undefined : error?.text} />
      <Button type="submit" tone="primary" className="wide" disabled={busy}>{busy ? 'Um instante' : 'Mandar o link'}</Button>
    </form>
  )
}

function Sent({ email }: { email: string }) {
  const show = useAccount((s) => s.show)
  return (
    <div className="panel auth">
      <h2>Confira seu e-mail</h2>
      <p>Se houver uma conta com <b>{email}</b>, o link já está a caminho. Ele vale por 30 minutos. Se não chegar, veja a caixa de spam.</p>
      <Button tone="primary" className="wide" onClick={() => { show('login') }}>Voltar para entrar</Button>
    </div>
  )
}

function ResetForm({ onDone }: { onDone: (u: User) => void }) {
  const { resetToken, show } = useAccount()
  const [password, setPassword] = useState('')
  const { busy, run, error, at } = useSend()
  if (error?.field === 'expired') {
    return (
      <div className="panel auth">
        <h2>Link vencido</h2>
        <p>{error.text}</p>
        <Button tone="primary" className="wide" onClick={() => { show('forgot') }}>Pedir outro link</Button>
      </div>
    )
  }
  const go = () => run(async () => { onDone((await api<{ user: User }>('auth/reset', { token: resetToken, password })).user) })
  return (
    <form className="panel auth" onSubmit={submit(() => { void go() })}>
      <h2>Criar a senha</h2>
      <div>
        <Field label="Senha nova" icon="lock" type="password" placeholder="8 caracteres ou mais" autoComplete="new-password" value={password} onText={setPassword} error={at('password')} />
        <Force value={passwordForce(password)} />
      </div>
      <FormError text={error?.field === 'password' ? undefined : error?.text} />
      <Button type="submit" tone="primary" className="wide" disabled={busy}>{busy ? 'Um instante' : 'Salvar e entrar'}</Button>
      <p className="fine">Os outros aparelhos saem da conta.</p>
    </form>
  )
}
