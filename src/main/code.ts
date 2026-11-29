import { app, shell } from 'electron'
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import type { CodeEnvInfo, CodeMsg, CodePermission, CodeSession, NewCodeSession } from '../shared/types'
import { findClaude } from './claude'
import { getSettings, newId } from './store'

/**
 * Conversas de programação com o Claude Code do usuário.
 * Cada conversa = uma sessão do Claude Code numa pasta de projeto, no Windows ou dentro do WSL.
 * Trocar de modelo no meio é só rodar a próxima mensagem com --resume <sessão> --model <novo>.
 */

const MAX_MSGS = 600
const MODEL_RE = /^[a-z0-9.\-[\]]+$/i
const SID_RE = /^[0-9a-f-]{36}$/i
const DIR_MISSING_EXIT = 86
const PERMISSIONS: CodePermission[] = ['plan', 'acceptEdits', 'bypassPermissions']

let sessions: CodeSession[] = []
const procs = new Map<string, ChildProcess>()
let notify: (id: string) => void = () => {}
let finished: (s: CodeSession, result: { text: string; error?: string }, origin: 'app' | 'voz') => void = () => {}
let envCache: CodeEnvInfo | null = null

const file = (): string => path.join(app.getPath('userData'), 'code-sessions.json')

export function loadCode(onUpdate: (id: string) => void, onFinished: typeof finished): void {
  notify = onUpdate
  finished = onFinished
  try {
    sessions = (JSON.parse(fs.readFileSync(file(), 'utf8')) as CodeSession[]).map((s) => ({ ...s, running: false }))
  } catch {
    sessions = []
  }
}

let saveTimer: NodeJS.Timeout | undefined
function save(): void {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(file() + '.tmp', JSON.stringify(sessions))
      fs.renameSync(file() + '.tmp', file())
    } catch (e) {
      // antivírus/OneDrive segurando o arquivo: salva na próxima mudança em vez de derrubar o app
      console.error('[código] não salvou as conversas:', (e as Error).message)
    }
  }, 300)
}

const touched = new Map<string, NodeJS.Timeout>()
function changed(id: string): void {
  save()
  if (touched.has(id)) return
  touched.set(
    id,
    setTimeout(() => {
      touched.delete(id)
      notify(id)
    }, 120)
  )
}

export const listCode = (): CodeSession[] => [...sessions].sort((a, b) => b.updatedAt - a.updatedAt)
const get = (id: string): CodeSession | undefined => sessions.find((s) => s.id === id)

function push(s: CodeSession, msg: Omit<CodeMsg, 'id' | 'at'>): void {
  s.messages.push({ id: newId(), at: Date.now(), ...msg })
  if (s.messages.length > MAX_MSGS) s.messages.splice(0, s.messages.length - MAX_MSGS)
  s.updatedAt = Date.now()
  changed(s.id)
}

/**
 * Caminho real e completo no Windows. Um caminho curto (C:\Users\FULANO~1\...) faz o Claude Code achar
 * que os arquivos estão fora do projeto e bloquear as edições.
 */
function realDir(dir: string): string {
  try {
    return fs.realpathSync.native(dir)
  } catch {
    return dir
  }
}

/** No WSL: D:\GitHub\app -> /mnt/d/GitHub/app. Caminhos Linux ficam iguais. */
export function toWslPath(dir: string): string {
  const m = dir.match(/^([a-z]):[\\/]*(.*)$/i)
  if (!m) return dir
  return `/mnt/${m[1].toLowerCase()}/${m[2].replace(/\\/g, '/')}`.replace(/\/+$/, '')
}

/** Roda um script curto no bash da distro. --exec passa os argumentos sem um shell no meio. */
export const wslBash = (distro: string, script: string, ...args: string[]): Promise<{ ok: boolean; out: string }> =>
  run('wsl.exe', ['-d', distro, '--exec', 'bash', '-c', script, 'jasmim', ...args])

function normalizeDir(input: Pick<NewCodeSession, 'env' | 'distro' | 'dir'>): string {
  const dir = input.dir.trim()
  if (input.env === 'windows') return dir
  if (!input.distro || !/^[\w.-]+$/.test(input.distro)) throw new Error('distro do WSL inválida')
  const linux = toWslPath(dir)
  if (!linux.startsWith('/')) throw new Error('Use um caminho completo, ex.: /home/voce/projetos/app')
  return linux
}

/** A pasta existe? Usado antes de criar a conversa, para oferecer criar a pasta. */
export async function codeDirExists(input: Pick<NewCodeSession, 'env' | 'distro' | 'dir'>): Promise<boolean> {
  const dir = normalizeDir(input)
  if (input.env === 'windows') return fs.existsSync(dir) && fs.statSync(dir).isDirectory()
  return (await wslBash(input.distro!, 'test -d "$1"', dir)).ok
}

export async function createCode(input: NewCodeSession, createDir = false): Promise<CodeSession> {
  if (!MODEL_RE.test(input.model)) throw new Error('modelo inválido')
  if (!PERMISSIONS.includes(input.permission)) throw new Error('permissão inválida')
  input = { ...input, dir: normalizeDir(input) }
  if (!(await codeDirExists(input))) {
    if (!createDir) throw new Error(`Pasta não encontrada: ${input.dir}`)
    if (input.env === 'windows') {
      fs.mkdirSync(input.dir, { recursive: true })
    } else if (!(await wslBash(input.distro!, 'mkdir -p -- "$1"', input.dir)).ok) {
      throw new Error(`Não consegui criar a pasta ${input.dir} no ${input.distro}.`)
    }
  }
  if (input.env === 'windows') input = { ...input, dir: realDir(input.dir) }
  const s: CodeSession = {
    ...input,
    title: input.title.trim() || path.basename(input.dir.replace(/[\\/]+$/, '')) || 'Projeto',
    messages: [],
    running: false,
    id: newId(),
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
  sessions.push(s)
  changed(s.id)
  return s
}

export function updateCode(id: string, patch: Partial<Pick<CodeSession, 'title' | 'model' | 'permission'>>): void {
  const s = get(id)
  if (!s) return
  if (patch.model && !MODEL_RE.test(patch.model)) throw new Error('modelo inválido')
  // o modo entra na linha de comando do bash no terminal do WSL: só valores conhecidos
  if (patch.permission && !PERMISSIONS.includes(patch.permission)) throw new Error('permissão inválida')
  if (patch.model && patch.model !== s.model) push(s, { role: 'result', text: `Modelo trocado para ${patch.model}` })
  Object.assign(s, patch)
  changed(id)
}

export function deleteCode(id: string): void {
  stopCode(id)
  sessions = sessions.filter((s) => s.id !== id)
  save()
  notify(id) // as telas abertas recarregam a lista
}

// ---------- ambientes ----------

export function run(cmd: string, args: string[], timeout = 20_000): Promise<{ ok: boolean; out: string }> {
  return new Promise((res) =>
    execFile(cmd, args, { timeout, windowsHide: true, encoding: 'buffer' }, (err, stdout) => {
      // wsl.exe -l escreve em UTF-16; o resto em UTF-8
      const buf = stdout as unknown as Buffer
      const out = buf.includes(0) ? buf.toString('utf16le') : buf.toString('utf8')
      res({ ok: !err, out })
    })
  )
}

export async function codeEnvs(refresh = false): Promise<CodeEnvInfo> {
  if (envCache && !refresh) return envCache
  // refresh também procura o Claude do Windows de novo (pode ter sido instalado com o app aberto)
  const info: CodeEnvInfo = { windowsClaude: !!(await findClaude(refresh)), distros: [], terminal: false }
  if (process.platform === 'win32') {
    info.terminal = (await run('where', ['wt.exe'])).ok
    const l = await run('wsl.exe', ['-l', '-q'])
    const names = l.ok
      ? l.out.split(/\r?\n/).map((n) => n.replace(/\0/g, '').trim()).filter((n) => n && !/^docker-desktop/i.test(n))
      : []
    for (const name of names) {
      const c = await run('wsl.exe', ['-d', name, '--', 'bash', '-lc', 'command -v claude'], 60_000)
      info.distros.push({ name, claude: c.ok && c.out.trim().length > 0 })
    }
  }
  envCache = info
  return info
}

// ---------- execução ----------

const rel = (s: CodeSession, p: unknown): string => {
  const str = String(p ?? '')
  const base = s.dir.replace(/[\\/]+$/, '')
  return str.startsWith(base) ? str.slice(base.length).replace(/^[\\/]/, '') || '.' : str
}

function describeTool(s: CodeSession, name: string, input: Record<string, unknown>): string {
  switch (name) {
    case 'Read': return `Lendo ${rel(s, input.file_path)}`
    case 'Write': return `Criando ${rel(s, input.file_path)}`
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit': return `Editando ${rel(s, input.file_path ?? input.notebook_path)}`
    case 'Bash':
    case 'PowerShell': return `Rodando \`${String(input.command ?? '').slice(0, 160)}\``
    case 'Glob': return `Procurando arquivos ${String(input.pattern ?? '')}`
    case 'Grep': return `Buscando “${String(input.pattern ?? '').slice(0, 60)}”`
    case 'WebFetch': return `Lendo ${String(input.url ?? 'página')}`
    case 'WebSearch': return `Pesquisando “${String(input.query ?? '')}”`
    case 'TodoWrite': return 'Atualizando a lista de tarefas'
    case 'Task':
    case 'Agent': return `Subagente: ${String(input.description ?? '')}`
    default: return name.startsWith('mcp__') ? `Ferramenta ${name.replace(/^mcp__/, '').replace(/__/g, ' → ')}` : name
  }
}

function claudeArgs(s: CodeSession): string[] {
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--model', s.model, '--permission-mode', s.permission]
  if (s.claudeSessionId && SID_RE.test(s.claudeSessionId)) args.push('--resume', s.claudeSessionId)
  if (s.permission === 'acceptEdits') {
    const allowed = getSettings().codeAllowedCommands.filter(Boolean)
    if (allowed.length) args.push('--allowedTools', ...allowed) // variádico: precisa ser o último
  }
  return args
}

export async function sendCode(id: string, prompt: string, origin: 'app' | 'voz' = 'app'): Promise<{ text: string; error?: string }> {
  const s = get(id)
  if (!s) return { text: '', error: 'conversa não encontrada' }
  if (s.running) return { text: '', error: 'O Claude ainda está trabalhando nessa conversa.' }
  const text = prompt.trim()
  if (!text) return { text: '', error: 'mensagem vazia' }

  let cmd: string
  let args: string[]
  let cwd: string | undefined
  if (s.env === 'wsl') {
    if (!s.distro) return { text: '', error: 'distro do WSL não definida' }
    cmd = 'wsl.exe'
    // --exec: com "--" o wsl.exe junta tudo numa linha para um shell e o "$@" chega vazio (o claude rodava sem flags).
    // bash -lc carrega o PATH do usuário (o instalador do Claude usa ~/.local/bin).
    // O cd é feito aqui porque o --cd, com pasta inexistente, só avisa e roda em "/".
    args = [
      '-d', s.distro, '--exec', 'bash', '-lc', `cd -- "$1" 2>/dev/null || exit ${DIR_MISSING_EXIT}; shift; exec claude "$@"`,
      'jasmim', toWslPath(s.dir), ...claudeArgs(s)
    ]
  } else {
    const exe = await findClaude()
    if (!exe) return { text: '', error: 'Claude Code não encontrado no Windows.' }
    if (!fs.existsSync(s.dir)) return { text: '', error: `Pasta não encontrada: ${s.dir}` }
    cmd = exe
    args = claudeArgs(s)
    cwd = realDir(s.dir)
  }

  push(s, { role: 'user', text, model: s.model })
  s.running = true
  changed(id)

  return new Promise((resolve) => {
    const p = spawn(cmd, args, { cwd, windowsHide: true })
    procs.set(id, p)
    let finalText = ''
    let error: string | undefined
    let stderr = ''
    let gotResult = false

    readline.createInterface({ input: p.stdout! }).on('line', (line) => {
      let ev: Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
      try {
        ev = JSON.parse(line)
      } catch {
        return
      }
      if (ev.type === 'system' && ev.subtype === 'init' && ev.session_id) {
        s.claudeSessionId = ev.session_id
        changed(id)
      } else if (ev.type === 'assistant') {
        for (const c of ev.message?.content ?? []) {
          if (c.type === 'text' && c.text?.trim()) push(s, { role: 'assistant', text: c.text.trim(), model: s.model })
          if (c.type === 'tool_use') push(s, { role: 'tool', text: describeTool(s, c.name, c.input ?? {}) })
        }
      } else if (ev.type === 'result') {
        gotResult = true
        if (ev.session_id) s.claudeSessionId = ev.session_id
        finalText = String(ev.result ?? '')
        if (ev.is_error) error = finalText || 'O Claude terminou com erro.'
        push(s, {
          role: ev.is_error ? 'error' : 'result',
          text: ev.is_error ? error! : 'Concluído',
          costUsd: ev.total_cost_usd,
          durationMs: ev.duration_ms,
          model: s.model
        })
      }
    })
    p.stderr?.on('data', (d) => (stderr += String(d)))
    p.on('error', (e) => (error = e.message))
    p.on('close', (code) => {
      procs.delete(id)
      s.running = false
      // Sem o evento "result" o pedido não terminou de verdade, mesmo com código 0:
      // vira erro no chat, senão a Jasmim anunciaria "feito" com uma resposta vazia.
      if (!gotResult) {
        const st = stderr.replace(/\0/g, '').trim()
        error ??=
          code === DIR_MISSING_EXIT && s.env === 'wsl'
            ? `Pasta não encontrada no ${s.distro}: ${s.dir}`
            : /command not found|claude: not found/i.test(st)
              ? 'O Claude não está instalado nesse WSL. Use o botão “Instalar no WSL”.'
              : st.slice(-400) ||
                (code === null ? 'Interrompido.' : code === 0 ? 'O Claude terminou sem devolver resposta.' : `O Claude saiu com código ${code}.`)
        push(s, { role: 'error', text: error })
      }
      changed(id)
      const result = { text: finalText, error }
      finished(s, result, origin)
      resolve(result)
    })
    p.stdin?.end(text)
  })
}

export function stopCode(id: string): void {
  const p = procs.get(id)
  if (!p?.pid) return
  // mata a árvore inteira (wsl.exe e o claude lá dentro)
  if (process.platform === 'win32') execFile('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true })
  else p.kill('SIGTERM')
}

export function stopAllCode(): void {
  for (const id of procs.keys()) stopCode(id)
}

/** Continua a mesma conversa no Windows Terminal, interativa. */
export async function openCodeTerminal(id: string): Promise<{ error?: string }> {
  const s = get(id)
  if (!s) return { error: 'conversa não encontrada' }
  if (!(await codeEnvs()).terminal) return { error: 'Windows Terminal não encontrado (instale pela Microsoft Store).' }
  const claudeFlags = ['--model', s.model, '--permission-mode', s.permission]
  if (s.claudeSessionId && SID_RE.test(s.claudeSessionId)) claudeFlags.unshift('--resume', s.claudeSessionId)
  let args: string[]
  if (s.env === 'wsl') {
    // valores já validados (uuid, modelo, modo), seguros dentro do comando do bash.
    // O wt.exe usa ";" para separar abas (mesmo entre aspas); "\;" passa um ";" literal.
    args = ['wsl.exe', '-d', s.distro!, '--cd', s.dir, '--', 'bash', '-lc', `claude ${claudeFlags.join(' ')}\\; exec bash`]
  } else {
    const exe = await findClaude()
    if (!exe) return { error: 'Claude Code não encontrado no Windows.' }
    args = ['-d', s.dir, exe, ...claudeFlags]
  }
  spawn('wt.exe', args, { detached: true, stdio: 'ignore', windowsHide: false }).unref()
  return {}
}

/** Abre um terminal no WSL que instala o Claude Code e já pede o login. */
export function installClaudeInWsl(distro: string): void {
  if (!/^[\w.-]+$/.test(distro)) return
  spawn(
    'wt.exe',
    ['wsl.exe', '-d', distro, '--', 'bash', '-lc', 'curl -fsSL https://claude.ai/install.sh | bash && ~/.local/bin/claude\\; exec bash'],
    { detached: true, stdio: 'ignore' }
  ).unref()
  envCache = null
}

/** Para a voz: acha a conversa pelo nome do projeto, ou a mais recente. */
export function findCodeSession(query?: string): CodeSession | undefined {
  const list = listCode()
  if (!query) return list[0]
  const n = (x: string): string => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const q = n(query)
  return list.find((s) => n(s.title).includes(q) || n(path.basename(s.dir)).includes(q))
}

// ---------- abrir arquivos do projeto ----------

/** Extensões que o Windows abre num visualizador (navegador, editor, imagem). O resto só aparece no Explorer. */
const VIEWABLE = new Set([
  'html', 'htm', 'md', 'txt', 'json', 'csv', 'log', 'xml', 'yml', 'yaml', 'css', 'pdf',
  'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico', 'mp4', 'webm', 'mp3', 'wav'
])
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'out', 'build', 'bin', 'obj', '.next', '.venv'])

const isInside = (base: string, p: string): boolean => {
  const r = path.relative(base, p)
  return r === '' || (!r.startsWith('..') && !path.isAbsolute(r))
}

/** Procura um arquivo pelo nome dentro do projeto (por nível, pulando pastas pesadas). */
function findByName(base: string, name: string): string | null {
  const want = name.toLowerCase()
  let level = [base]
  let seen = 0
  for (let depth = 0; depth < 6 && level.length; depth++) {
    const next: string[] = []
    for (const dir of level) {
      let entries: fs.Dirent[]
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true })
      } catch {
        continue
      }
      for (const e of entries) {
        if (e.name.toLowerCase() === want) return path.join(dir, e.name)
        if (e.isDirectory() && !SKIP_DIRS.has(e.name) && ++seen < 4000) next.push(path.join(dir, e.name))
      }
    }
    level = next
  }
  return null
}

// No WSL: acha o arquivo (caminho relativo, absoluto dentro do projeto ou só o nome) e devolve
// "file"/"dir" + o caminho que o Windows enxerga (\\wsl.localhost\Ubuntu\home\...).
const WSL_LOCATE = [
  'cd -- "$1" 2>/dev/null || exit 3',
  'f="$2"; [ -z "$f" ] && f=.',
  'case "$f" in /*) ;; *) f="./$f" ;; esac',
  'if [ ! -e "$f" ]; then',
  '  f=$(find . -maxdepth 6 \\( -name node_modules -o -name .git -o -name dist -o -name out -o -name build \\) -prune -o -iname "$(basename -- "$2")" -print -quit 2>/dev/null)',
  'fi',
  '[ -n "$f" ] && [ -e "$f" ] || exit 4',
  'p=$(realpath -- "$f"); root=$(realpath .)',
  'case "$p/" in "$root"/*) ;; *) exit 5 ;; esac',
  '[ -d "$p" ] && echo dir || echo file',
  'wslpath -w "$p"'
].join('\n')

async function locate(s: CodeSession, file: string): Promise<{ path: string; dir: boolean } | null> {
  const wanted = file.trim().replace(/^["']|["']$/g, '')
  if (s.env === 'wsl') {
    if (!s.distro) return null
    const r = await wslBash(s.distro, WSL_LOCATE, toWslPath(s.dir), wanted)
    const [kind, win] = r.out.trim().split(/\r?\n/)
    return r.ok && win ? { path: win.trim(), dir: kind === 'dir' } : null
  }
  const base = realDir(s.dir)
  if (!fs.existsSync(base)) return null
  let p: string | null = path.resolve(base, wanted || '.')
  if (!isInside(base, p) || !fs.existsSync(p)) p = wanted ? findByName(base, path.basename(wanted)) : null
  if (!p) return null
  return { path: p, dir: fs.statSync(p).isDirectory() }
}

/**
 * Abre um arquivo (ou a pasta) de um projeto de código: HTML no navegador, imagem no visualizador etc.
 * Scripts e executáveis nunca rodam: só aparecem selecionados no Explorer.
 */
export async function openProjectFile(
  s: CodeSession,
  file = ''
): Promise<{ ok: boolean; path?: string; how?: 'aberto' | 'mostrado no Explorer'; error?: string }> {
  const hit = await locate(s, file)
  if (!hit) {
    return { ok: false, error: file ? `não achei "${file}" na pasta do projeto ${s.title} (${s.dir})` : `pasta não encontrada: ${s.dir}` }
  }
  const ext = path.extname(hit.path).slice(1).toLowerCase()
  if (hit.dir || VIEWABLE.has(ext)) {
    const err = await shell.openPath(hit.path)
    return err ? { ok: false, path: hit.path, error: err } : { ok: true, path: hit.path, how: 'aberto' }
  }
  shell.showItemInFolder(hit.path)
  return { ok: true, path: hit.path, how: 'mostrado no Explorer' }
}

export async function openCodeFolder(id: string): Promise<{ error?: string }> {
  const s = get(id)
  if (!s) return { error: 'conversa não encontrada' }
  const r = await openProjectFile(s)
  return r.ok ? {} : { error: r.error }
}
