import { ACHIEVEMENTS, type AchievementId } from '../src/modes/achievements.ts'

/** Os e-mails do jogo, em tabelas e estilo na linha: é o que todo leitor de e-mail entende. */
export interface Mail { readonly to: string; readonly subject: string; readonly html: string; readonly text: string; readonly key: string }
export type Mailer = (mail: Mail) => Promise<void>

const UI = "font-family:'Space Grotesk',Helvetica,Arial,sans-serif"
const DISPLAY = "font-family:'Pixelify Sans','Courier New',monospace"
export const escape = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const p = (html: string) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:#e8e0cb">${html}</p>`
const button = (label: string, href: string) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0"><tbody><tr><td style="background:#1f7d5c;border:3px solid #9cf5cd;border-bottom:8px solid #4b9f7f;border-radius:6px;padding:13px 26px"><a href="${escape(href)}" style="color:#fffaf0;text-decoration:none;font-weight:700;font-size:17px;${UI}">${label}</a></td></tr></tbody></table>`

function page(site: string, title: string, preview: string, heading: string, body: string): string {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>${escape(title)}</title>
<style>@import url('https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@400..700&family=Space+Grotesk:wght@400;700&display=swap');@media (max-width:480px){.px{padding-left:20px!important;padding-right:20px!important}}</style></head>
<body style="margin:0;padding:0;background:#e9e7f0;${UI}"><div style="display:none;max-height:0;overflow:hidden">${escape(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9e7f0"><tbody><tr><td align="center" style="padding:28px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#151329;border-collapse:collapse;text-align:left"><tbody>
<tr><td class="px" style="padding:26px 36px 0"><img src="${site}/email/logo.png" width="260" height="35" alt="SpiderArcade" style="display:block;border:0;color:#9cf5cd;font-size:22px;image-rendering:pixelated"></td></tr>
<tr><td class="px" style="padding:24px 36px 14px;${UI}"><h1 style="margin:0 0 14px;${DISPLAY};font-weight:600;font-size:32px;line-height:1.12;color:#f3c371">${heading}</h1>${body}</td></tr>
<tr><td class="px" style="padding:18px 36px 24px;border-top:3px solid #332d57;font-size:13px;line-height:1.5;color:#b9b1d3;${UI}">Você recebeu este e-mail porque ele foi usado numa conta do SpiderArcade.</td></tr>
</tbody></table></td></tr></tbody></table></body></html>`
}

const codeBox = (code: string) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0"><tbody><tr><td style="background:#0f0c1f;border:3px solid #9cf5cd;border-radius:8px;padding:14px 26px;${DISPLAY};font-size:42px;line-height:1;letter-spacing:9px;color:#9cf5cd">${code}</td></tr></tbody></table>`

const WHEN = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'long', year: 'numeric' })
const HOUR = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
const when = (d: Date) => `${WHEN.format(d)}, às ${HOUR.format(d)}`

type Draft = Omit<Mail, 'key'>

export function codeMail(site: string, to: string, name: string, code: string, purpose: 'signup' | 'email' | 'delete'): Draft {
  const pretty = `${code.slice(0, 3)} ${code.slice(3)}`
  const { heading, ask, wrong } = {
    signup: { heading: 'Falta só confirmar', ask: 'Digite este código no jogo para confirmar seu e-mail.', wrong: 'Se não foi você que criou a conta, ignore este e-mail e nada acontece.' },
    email: { heading: 'Confirme o e-mail novo', ask: 'Digite este código no jogo para passar a usar este e-mail na sua conta.', wrong: 'Se não foi você que pediu, ignore este e-mail e nada muda.' },
    delete: { heading: 'Excluir a conta?', ask: 'Digite este código no jogo para apagar sua conta, com recordes, conquistas e partidas. Não dá para desfazer.', wrong: 'Se não foi você que pediu, não use o código e troque sua senha.' },
  }[purpose]
  return {
    to, subject: `${pretty} é seu código do SpiderArcade`,
    html: page(site, heading, 'Vale por 15 minutos.', heading, p(`Oi, ${escape(name)}! ${ask}`) + codeBox(pretty) + p(`Ele vale por 15 minutos. ${wrong}`)),
    text: `Oi, ${name}! ${ask}\n\n${pretty}\n\nEle vale por 15 minutos. ${wrong}`,
  }
}

export function welcomeMail(site: string, to: string, name: string): Draft {
  const first: readonly [AchievementId, string][] = [['first-win', 'Vença uma partida'], ['daily-three', 'Vença o desafio 3 dias seguidos'], ['boss-first', 'Derrote um chefe no Arcade']]
  const rows = first.map(([id, text]) => `<tr><td style="width:88px;padding:5px 0"><img src="${site}/email/${id}.png" width="72" height="72" alt="" style="display:block;border:0;image-rendering:pixelated"></td><td style="padding:5px 0;color:#f2e9ce;line-height:1.35;${UI}"><b style="${DISPLAY};font-size:20px;font-weight:600">${ACHIEVEMENTS[id].name}</b><br><span style="font-size:15px;color:#c9c2de">${text}</span></td></tr>`).join('')
  const lead = 'sua conta está pronta. Recordes, conquistas e partidas agora vão com você para qualquer aparelho.'
  return {
    to, subject: 'Sua teia começa aqui',
    html: page(site, 'Sua teia começa aqui', 'Sua conta está pronta.', 'Sua teia começa aqui',
      p(`${escape(name)}, ${lead}`) + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 6px"><tbody>${rows}</tbody></table>` + button('Jogar agora', site)),
    text: `${name}, ${lead}\n\n${first.map(([id, t]) => `${ACHIEVEMENTS[id].name}: ${t}`).join('\n')}\n\nJogar agora: ${site}`,
  }
}

export function resetMail(site: string, to: string, token: string): Draft {
  // O token vai depois do #: não passa por servidor nem fica em registro de acesso.
  const href = `${site}/?conta=senha#${token}`
  return {
    to, subject: 'Crie outra senha',
    html: page(site, 'Crie outra senha', 'O link vale por 30 minutos.', 'Crie outra senha',
      p('Recebemos um pedido para trocar a senha da sua conta.') + button('Criar outra senha', href) + p('O link vale por 30 minutos e só funciona uma vez. Se não foi você, ignore: sua senha continua a mesma.')),
    text: `Recebemos um pedido para trocar a senha da sua conta. Crie outra senha aqui:\n\n${href}\n\nO link vale por 30 minutos e só funciona uma vez. Se não foi você, ignore: sua senha continua a mesma.`,
  }
}

const recover = (site: string) => `${site}/?conta=recuperar`

export function changedMail(site: string, to: string, device: string, at: Date): Draft {
  const what = `A senha da sua conta foi trocada em ${when(at)}, no ${device.replace(' no ', ' para ')}. Os outros aparelhos saíram da conta.`
  return {
    to, subject: 'Sua senha foi trocada',
    html: page(site, 'Senha trocada', 'Se não foi você, recupere a conta.', 'Senha trocada', p(escape(what)) + p('Se foi você, está tudo certo. Se não foi, recupere a conta agora.') + button('Recuperar a conta', recover(site))),
    text: `${what}\n\nSe foi você, está tudo certo. Se não foi, recupere a conta agora: ${recover(site)}`,
  }
}

export function movedMail(site: string, to: string, next: string): Draft {
  const [user = '', host = ''] = next.split('@')
  const hint = `${user.slice(0, 2)}…@${host}`
  const what = `Sua conta do SpiderArcade agora usa outro e-mail: ${hint}. Este endereço não entra mais nela.`
  return {
    to, subject: 'O e-mail da sua conta mudou',
    html: page(site, 'E-mail trocado', 'Sua conta agora usa outro endereço.', 'E-mail trocado', p(escape(what)) + p('Se foi você, está tudo certo.')),
    text: `${what}\n\nSe foi você, está tudo certo.`,
  }
}

export function deviceMail(site: string, to: string, device: string, at: Date): Draft {
  const row = (a: string, b: string) => `<tr><td style="padding:7px 0;color:#b9b1d3;width:110px;${UI}">${a}</td><td style="padding:7px 0;${UI}">${escape(b)}</td></tr>`
  const note = 'Foi você? Não precisa fazer nada. Se não foi, troque a senha: isso tira todos os aparelhos da conta.'
  return {
    to, subject: 'Entraram na sua conta em outro aparelho',
    html: page(site, 'Aparelho novo na sua conta', `${device}, ${when(at)}.`, 'Aparelho novo na sua conta',
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;font-size:16px;color:#f2e9ce"><tbody>${row('Aparelho', device)}${row('Quando', when(at))}</tbody></table>` + p(note) + button('Não fui eu', recover(site))),
    text: `Aparelho: ${device}\nQuando: ${when(at)}\n\n${note}\n\nNão fui eu: ${recover(site)}`,
  }
}

/** Envio pelo Resend. A chave repetida impede que uma nova tentativa mande o e-mail duas vezes. */
export function resendMailer(apiKey: string, from: string): Mailer {
  return async ({ to, subject, html, text, key }) => {
    for (let attempt = 1; ; attempt++) {
      const reply = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', 'idempotency-key': key },
        body: JSON.stringify({ from, to: [to], subject, html, text }),
        signal: AbortSignal.timeout(8000),
      }).catch(() => null)
      if (reply?.ok) return
      const again = !reply || reply.status === 429 || reply.status >= 500
      // Só o motivo vai para o registro: nem o endereço, nem o conteúdo.
      const why = reply ? `${reply.status} ${((await reply.json().catch(() => ({}))) as { name?: string }).name ?? ''}` : 'sem resposta'
      if (!again || attempt === 3) throw new Error(`Resend: ${why}`)
      await new Promise((r) => setTimeout(r, 400 * attempt))
    }
  }
}
