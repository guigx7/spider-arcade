import { useCallback, useEffect, useState } from 'react'
import { api, apiUrl } from '../../services/api'
import { passwordForce, type DeviceInfo, type TicketReply, type User } from '../../services/protocol'
import { useAccount } from '../../store/accountStore'
import { useUi } from '../../store/uiStore'
import { formatAgo, plural } from '../../utils/format'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { PixelIcon } from '../ui/PixelIcon'
import { ScreenFrame } from '../ui/ScreenFrame'
import { CodeForm, FormError, GoogleButton } from './AuthScreen'
import { useSend } from './hooks'
import { Field, Force } from './parts'

export function SyncLine() {
  const { state, syncedAt, waiting } = useAccount()
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => { tick((n) => n + 1) }, 30_000)
    return () => { clearInterval(timer) }
  }, [])
  if (state === 'expired') return <p className="sync-line" data-tone="wait"><PixelIcon name="lock" />Entre de novo para salvar</p>
  if (state === 'offline') return <p className="sync-line" data-tone="wait"><PixelIcon name="clock" />{waiting > 0 ? `${plural(waiting, 'partida esperando', 'partidas esperando')} para enviar` : 'Sem conexão. Enviamos quando ela voltar'}</p>
  if (state === 'sending' || syncedAt === null) return <p className="sync-line"><PixelIcon name="clock" />Salvando</p>
  return <p className="sync-line"><PixelIcon name="check" />Tudo salvo {formatAgo(syncedAt)}</p>
}

/** Resumo no alto das Configurações, com a porta para a tela da conta. */
export function AccountPanel() {
  const { user, ready, show } = useAccount()
  const navigate = useUi((s) => s.navigate)
  if (!ready && !user) return null
  return (
    <section className="panel account-panel">
      <div><h2>Conta</h2>{user ? <><p>{user.email}</p><SyncLine /></> : <p>Com conta, seu progresso vai junto para outro aparelho.</p>}</div>
      {user ? <Button icon={<PixelIcon name="gear" />} onClick={() => { navigate('account') }}>Abrir a conta</Button>
        : <Button tone="primary" onClick={() => { show('login'); navigate('auth') }}>Entrar ou criar conta</Button>}
    </section>
  )
}

type Open = 'email' | 'password' | 'delete' | null

export function AccountScreen() {
  const { user, google } = useAccount()
  const { navigate, notify, ask } = useUi.getState()
  const [open, setOpen] = useState<Open>(null)
  const [devices, setDevices] = useState<readonly DeviceInfo[] | null>(null)
  const { run, busy, error } = useSend()
  const refresh = useCallback(() => {
    api<{ devices: DeviceInfo[] }>('account/devices').then((r) => { setDevices(r.devices) }, () => { setDevices([]) })
  }, [])
  useEffect(refresh, [refresh])
  if (!user) return <ScreenFrame title="Conta" back="settings"><p>Você saiu da conta.</p></ScreenFrame>

  const leave = () => {
    const { waiting, state } = useAccount.getState()
    const out = (force: boolean) => run(async () => {
      if (force) useAccount.getState().forget()
      else await useAccount.getState().exit()
      navigate('menu')
      notify('Você saiu da conta')
    })
    if (waiting === 0 && state !== 'offline') { void out(false); return }
    ask({ title: 'Sair sem enviar?', text: 'Há jogadas que ainda não chegaram à sua conta. Saindo agora, elas se perdem.', yes: 'Sair mesmo assim', onYes: () => { void out(true) } })
  }
  const askLink = () => run(async () => { await api('auth/forgot', { email: user.email }); notify('Mandamos um link para o seu e-mail', 'good') })
  const unlink = () => run(async () => { useAccount.getState().setUser((await api<{ user: User }>('account/google/unlink', {})).user); notify('Google desligado') })
  const drop = (id: string) => run(async () => { await api('account/devices/remove', { id }); refresh(); notify('Aparelho desconectado') })
  const since = user.passwordAt === null ? '' : new Date(user.passwordAt).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })

  return (
    <ScreenFrame title="Conta" back="settings">
      <div className="account-grid">
        <section className="panel">
          <h2>Acesso</h2>
          <div className="device-row"><PixelIcon name="mail" /><p><b>{user.email}</b><small>E-mail confirmado</small></p><Button size="sm" onClick={() => { setOpen('email') }}>Trocar</Button></div>
          <div className="device-row"><PixelIcon name="lock" /><p><b>Senha</b><small>{user.password ? `Criada em ${since}` : 'Você entra pelo Google'}</small></p>
            {user.password ? <Button size="sm" onClick={() => { setOpen('password') }}>Trocar</Button> : <Button size="sm" disabled={busy} onClick={() => { void askLink() }}>Criar</Button>}</div>
          {(google || user.google) && <div className="device-row"><PixelIcon name="key" /><p><b>Google</b><small>{user.google ? 'Ligado a esta conta' : 'Entre sem digitar senha'}</small></p>
            {user.google ? <Button size="sm" disabled={busy} onClick={() => { void unlink() }}>Desligar</Button> : <GoogleButton link label="Ligar" />}</div>}
          <FormError text={error?.text} />
        </section>
        <section className="panel">
          <h2>Aparelhos</h2>
          {devices?.length === 0 && <p className="note">Não deu para carregar a lista. Confira a internet.</p>}
          {devices?.map((d) => (
            <div key={d.id} className="device-row"><PixelIcon name={d.kind === 'pc' ? 'desktop' : 'phone'} /><p><b>{d.name}</b><small className={d.here ? 'good' : ''}>{d.here ? 'Este aparelho' : `Usado ${formatAgo(d.seenAt)}`}</small></p>
              {!d.here && <Button size="sm" disabled={busy} onClick={() => { void drop(d.id) }}>Sair</Button>}</div>
          ))}
          <SyncLine />
        </section>
        <section className="panel account-data">
          <h2>Seus dados</h2>
          <p>Excluir apaga perfil, recordes, conquistas e partidas. Antes, pedimos um código por e-mail.</p>
          <div className="actions">
            <Button icon={<PixelIcon name="download" />} onClick={() => { location.assign(apiUrl('account/export')) }}>Baixar meus dados</Button>
            <Button icon={<PixelIcon name="back" />} disabled={busy} onClick={leave}>Sair da conta</Button>
            <Button tone="danger" icon={<PixelIcon name="trash" />} onClick={() => { setOpen('delete') }}>Excluir conta</Button>
          </div>
        </section>
      </div>
      {open === 'email' && <EmailDialog onClose={() => { setOpen(null) }} />}
      {open === 'password' && <PasswordDialog onClose={() => { setOpen(null) }} />}
      {open === 'delete' && <DeleteDialog onClose={() => { setOpen(null) }} />}
    </ScreenFrame>
  )
}

function EmailDialog({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [ticket, setTicket] = useState<TicketReply | null>(null)
  const { busy, run, error, at } = useSend()
  if (ticket) {
    return (
      <Dialog title="Trocar o e-mail" onClose={onClose} className="form-dialog">
        <CodeForm ticket={ticket} onTicket={setTicket} path="account/email/confirm" onBack={() => { setTicket(null) }} backLabel="Usar outro e-mail"
          onDone={({ user }) => { useAccount.getState().setUser(user); useUi.getState().notify('E-mail trocado', 'good'); onClose() }} />
      </Dialog>
    )
  }
  return (
    <Dialog title="Trocar o e-mail" onClose={onClose} className="form-dialog">
      <form className="auth" noValidate onSubmit={(e) => { e.preventDefault(); void run(async () => { setTicket(await api<TicketReply>('account/email', { email, password })) }) }}>
        <Field label="E-mail novo" icon="mail" type="email" autoComplete="email" data-autofocus value={email} onText={setEmail} error={at('email')} />
        <Field label="Sua senha" icon="lock" type="password" autoComplete="current-password" value={password} onText={setPassword} error={at('password')} />
        <FormError text={error?.field ? undefined : error?.text} />
        <Button type="submit" tone="primary" className="wide" disabled={busy}>Mandar o código</Button>
        <Button className="wide" onClick={onClose}>Cancelar</Button>
      </form>
    </Dialog>
  )
}

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const { busy, run, error, at } = useSend()
  const go = () => run(async () => {
    useAccount.getState().setUser((await api<{ user: User }>('account/password', { current, password })).user)
    useUi.getState().notify('Senha trocada', 'good')
    onClose()
  })
  return (
    <Dialog title="Trocar a senha" onClose={onClose} className="form-dialog">
      <form className="auth" onSubmit={(e) => { e.preventDefault(); void go() }}>
        <Field label="Senha atual" icon="lock" type="password" autoComplete="current-password" data-autofocus value={current} onText={setCurrent} error={at('current')} />
        <div><Field label="Senha nova" icon="lock" type="password" autoComplete="new-password" value={password} onText={setPassword} error={at('password')} /><Force value={passwordForce(password)} /></div>
        <FormError text={error?.field ? undefined : error?.text} />
        <Button type="submit" tone="primary" className="wide" disabled={busy}>Trocar a senha</Button>
        <Button className="wide" onClick={onClose}>Cancelar</Button>
        <p className="fine">Os outros aparelhos saem da conta.</p>
      </form>
    </Dialog>
  )
}

function DeleteDialog({ onClose }: { onClose: () => void }) {
  const [ticket, setTicket] = useState<TicketReply | null>(null)
  const { busy, run, error } = useSend()
  return (
    <Dialog title="Excluir a conta?" tone="danger" onClose={onClose} className="form-dialog">
      {ticket ? (
        <CodeForm ticket={ticket} onTicket={setTicket} path="account/delete" danger confirm="Excluir para sempre" onBack={onClose} backLabel="Cancelar"
          onDone={() => { useAccount.getState().forget(); useUi.getState().navigate('menu'); useUi.getState().notify('Conta excluída') }} />
      ) : (
        <div className="auth">
          <p>Perfil, recordes, conquistas e partidas são apagados. Não dá para desfazer.</p>
          <FormError text={error?.text} />
          <Button tone="danger" className="wide" disabled={busy} onClick={() => { void run(async () => { setTicket(await api<TicketReply>('account/delete/start', {})) }) }}>Mandar o código</Button>
          <Button className="wide" data-autofocus onClick={onClose}>Cancelar</Button>
        </div>
      )}
    </Dialog>
  )
}
