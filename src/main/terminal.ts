import { app, BrowserWindow } from 'electron'
import type { IPty } from '@lydell/node-pty'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

type PtyModule = typeof import('@lydell/node-pty')
let ptyMod: PtyModule | null = null

/**
 * Carrega o node-pty sob demanda. No app instalado, direto de app.asar.unpacked: o binário nativo
 * e a worker thread que lê a saída do ConPTY não funcionam lendo de dentro do app.asar.
 */
function pty(): PtyModule {
  if (ptyMod) return ptyMod
  const unpacked = path.join(process.resourcesPath ?? '', 'app.asar.unpacked', 'node_modules', '@lydell', 'node-pty')
  const req = createRequire(__filename)
  ptyMod = (app.isPackaged && fs.existsSync(unpacked) ? req(unpacked) : req('@lydell/node-pty')) as PtyModule
  return ptyMod
}
import type { NewTerminal, TerminalInfo } from '../shared/types'
import { newId } from './store'

/**
 * Terminais de verdade (PTY) dentro do app: PowerShell, WSL ou SSH.
 * A tela Terminal mostra e digita; a voz também digita ("digita no terminal ls e envia") e lê a saída.
 */

interface Term {
  info: TerminalInfo
  pty: IPty
  buf: string
}

const MAX_BUF = 256 * 1024
const terms = new Map<string, Term>()
/** O último terminal usado (criado, digitado pela voz ou pelo teclado): o alvo quando a voz não diz qual. */
let active: string | null = null

const broadcast = (channel: string, ...args: unknown[]): void => {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(channel, ...args)
}

export const listTerminals = (): TerminalInfo[] => [...terms.values()].map((t) => t.info).sort((a, b) => a.createdAt - b.createdAt)

const DISTRO_RE = /^[\w.-]+$/
// user@host, host ou alias do ~/.ssh/config; nunca começa com "-" (seria uma opção do ssh)
const HOST_RE = /^(?!-)([\w.-]+@)?[\w.-]+(:\d{1,5})?$/

function command(t: NewTerminal): { file: string; args: string[]; cwd: string; title: string; target?: string } {
  const home = app.getPath('home')
  if (t.kind === 'wsl') {
    if (process.platform !== 'win32') throw new Error('WSL só existe no Windows')
    if (!t.distro || !DISTRO_RE.test(t.distro)) throw new Error('distro do WSL inválida')
    const cwd = t.cwd?.trim() || '~'
    return { file: 'wsl.exe', args: ['-d', t.distro, '--cd', cwd], cwd: home, title: `WSL ${t.distro}`, target: t.distro }
  }
  if (t.kind === 'ssh') {
    const host = (t.host ?? '').trim()
    if (!HOST_RE.test(host)) throw new Error(`servidor inválido: "${host}"`)
    const [addr, port] = host.split(':')
    const sshArgs = ['-o', 'ServerAliveInterval=30', ...(port ? ['-p', port] : []), addr]
    if (t.distro) {
      // usa o ssh (e as chaves) de dentro do WSL
      if (!DISTRO_RE.test(t.distro)) throw new Error('distro do WSL inválida')
      return { file: 'wsl.exe', args: ['-d', t.distro, '--exec', 'ssh', ...sshArgs], cwd: home, title: `SSH ${addr}`, target: addr }
    }
    return { file: process.platform === 'win32' ? 'ssh.exe' : 'ssh', args: sshArgs, cwd: home, title: `SSH ${addr}`, target: addr }
  }
  const cwd = t.cwd?.trim() && fs.existsSync(t.cwd.trim()) ? t.cwd.trim() : home
  return process.platform === 'win32'
    ? { file: 'powershell.exe', args: ['-NoLogo'], cwd, title: 'PowerShell' }
    : { file: process.env.SHELL || '/bin/zsh', args: ['-l'], cwd, title: 'Terminal' }
}

export function createTerminal(t: NewTerminal): TerminalInfo {
  const c = command(t)
  const same = listTerminals().filter((x) => x.title.startsWith(c.title)).length
  const info: TerminalInfo = {
    id: newId(),
    title: t.title?.trim() || (same ? `${c.title} (${same + 1})` : c.title),
    kind: t.kind,
    target: c.target,
    alive: true,
    createdAt: Date.now()
  }
  const proc = pty().spawn(c.file, c.args, {
    name: 'xterm-256color',
    cols: 120,
    rows: 30,
    cwd: c.cwd,
    env: { ...process.env } as Record<string, string>
  })
  const term: Term = { info, pty: proc, buf: '' }
  terms.set(info.id, term)
  active = info.id
  proc.onData((data) => {
    term.buf += data
    if (term.buf.length > MAX_BUF) {
      // corta numa quebra de linha: cortar no meio de um código de cor deixa lixo no começo ao redesenhar
      const cut = term.buf.indexOf('\n', term.buf.length - MAX_BUF)
      term.buf = cut >= 0 ? term.buf.slice(cut + 1) : term.buf.slice(-MAX_BUF)
    }
    broadcast('term:data', info.id, data)
  })
  proc.onExit(({ exitCode }) => {
    info.alive = false
    const msg = `\r\n\x1b[90m[processo terminou com código ${exitCode}]\x1b[0m\r\n`
    term.buf += msg
    broadcast('term:data', info.id, msg)
    broadcast('term:change')
  })
  broadcast('term:change', info.id)
  return info
}

export const terminalBuffer = (id: string): string => terms.get(id)?.buf ?? ''

export function writeTerminal(id: string, data: string, fromUser = true): void {
  const t = terms.get(id)
  if (!t?.info.alive) return
  if (fromUser) active = id
  t.pty.write(data)
}

export function resizeTerminal(id: string, cols: number, rows: number): void {
  const t = terms.get(id)
  if (!t?.info.alive || !(cols > 1 && rows > 1)) return
  try {
    t.pty.resize(Math.floor(cols), Math.floor(rows))
  } catch {
    /* terminou no meio do caminho */
  }
}

export function closeTerminal(id: string): void {
  const t = terms.get(id)
  if (!t) return
  try {
    t.pty.kill()
  } catch {
    /* já tinha terminado */
  }
  terms.delete(id)
  if (active === id) active = listTerminals().at(-1)?.id ?? null
  broadcast('term:change')
}

export function closeAllTerminals(): void {
  for (const id of [...terms.keys()]) closeTerminal(id)
}

/** Para a voz: pelo nome ("o do servidor", "wsl", "powershell 2") ou o último usado. */
export function findTerminal(query?: string): TerminalInfo | undefined {
  const list = listTerminals()
  if (!query?.trim()) return (active && terms.get(active)?.info) || list.at(-1)
  const n = (x: string): string => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
  const q = n(query)
  return (
    list.find((t) => n(t.title) === q || n(t.target ?? '') === q) ??
    list.find((t) => n(t.title).includes(q) || (t.target && n(t.target).includes(q)))
  )
}

// ---------- voz ----------

const KEYS: Record<string, string> = {
  enter: '\r',
  'ctrl+c': '\x03',
  'ctrl+d': '\x04',
  'ctrl+z': '\x1a',
  'ctrl+l': '\x0c',
  tab: '\t',
  esc: '\x1b',
  seta_cima: '\x1b[A',
  seta_baixo: '\x1b[B',
  seta_esquerda: '\x1b[D',
  seta_direita: '\x1b[C',
  backspace: '\x7f',
  q: 'q',
  y: 'y',
  n: 'n'
}
export const TERMINAL_KEYS = Object.keys(KEYS)

/** Comandos que apagam, derrubam ou reescrevem coisas: a voz só digita depois de o usuário confirmar. */
const DANGER = [
  /\brm\s+(-\w*[rf]\w*\s+)+/i, /\bmkfs\b/i, /\bdd\s+if=/i, /\b(shutdown|reboot|poweroff|halt)\b/i, /:\(\)\s*\{/,
  /\bdrop\s+(database|table|schema)\b/i, /\btruncate\s+table\b/i, /\bdelete\s+from\b(?![^;]*\bwhere\b)/i,
  /\bgit\s+push\b.*(--force|-f\b)/i, /\bgit\s+(reset\s+--hard|clean\s+-\w*f)/i, /\bchmod\s+-R\s+777\s+\//i,
  /\b(remove-item|rmdir|rd|del)\b.*(-recurse|\/s)\b/i, /\bformat\s+[a-z]:/i, /\bkubectl\s+delete\b/i,
  /\bterraform\s+destroy\b/i, /\bdocker\s+(system|volume)\s+prune\b/i, /\bsudo\b/i, /\bcurl\b[^|]*\|\s*(sudo\s+)?(ba)?sh\b/i
]
export const isDangerous = (cmd: string): boolean => DANGER.some((r) => r.test(cmd))

export function typeInTerminal(
  id: string,
  opts: { texto?: string; enviar?: boolean; tecla?: string; confirmado?: boolean }
): { ok: boolean; erro?: string; precisa_confirmar?: boolean; comando?: string } {
  const t = terms.get(id)
  if (!t) return { ok: false, erro: 'terminal não encontrado' }
  if (!t.info.alive) return { ok: false, erro: `o terminal ${t.info.title} já terminou; abra outro` }
  const texto = opts.texto ?? ''
  if (texto && isDangerous(texto) && !opts.confirmado) {
    return { ok: false, precisa_confirmar: true, comando: texto, erro: 'comando perigoso: repita o comando para o usuário e pergunte se pode executar' }
  }
  active = id
  if (texto) t.pty.write(texto.replace(/\r?\n/g, '\r'))
  if (opts.tecla) {
    const k = KEYS[opts.tecla.toLowerCase()]
    if (!k) return { ok: false, erro: `tecla desconhecida: ${opts.tecla}` }
    t.pty.write(k)
  } else if (opts.enviar !== false && texto) {
    t.pty.write('\r')
  }
  return { ok: true }
}

const ANSI = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b[()][0-9A-Za-z]|\x1b[=>78]/g

/** As últimas linhas do terminal, sem cores, para a voz resumir. */
export function readTerminal(id: string, lines = 40): string {
  const t = terms.get(id)
  if (!t) return ''
  const plain = t.buf
    .replace(ANSI, '')
    .split('\n')
    // "\r" sem "\n" reescreve a linha (barras de progresso): fica o último trecho
    .map((l) => l.split('\r').filter(Boolean).pop() ?? '')
  while (plain.length && !plain[plain.length - 1].trim()) plain.pop()
  return plain.slice(-Math.min(200, Math.max(1, lines))).join('\n').slice(-6000)
}

/** Servidores do ~/.ssh/config (Windows), para "acessa o servidor X". */
export function sshHosts(): string[] {
  try {
    const cfg = fs.readFileSync(path.join(app.getPath('home'), '.ssh', 'config'), 'utf8')
    const hosts = new Set<string>()
    for (const m of cfg.matchAll(/^\s*Host\s+(.+)$/gim)) {
      for (const h of m[1].trim().split(/\s+/)) if (HOST_RE.test(h) && !/[*?!]/.test(h)) hosts.add(h)
    }
    return [...hosts]
  } catch {
    return []
  }
}
