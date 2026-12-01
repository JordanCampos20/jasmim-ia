import { execFile, spawn, type ChildProcess } from 'node:child_process'
import scriptAsset from '../../resources/voice-server.py?asset'
import type { WhisperStatus } from '../shared/types'
import { clearCooldown } from './limits'
import { unpacked } from './paths'
import { getSettings } from './store'

/**
 * Voz local gerenciada: o Jasmim sobe resources/voice-server.py com o uv (que baixa o Python, as
 * bibliotecas e os modelos na primeira vez) e derruba junto ao sair.
 * - Whisper (ouvidos): quando a transcrição usa o Whisper no PC. GPU NVIDIA se houver, senão CPU.
 * - Kokoro (voz): quando a voz escolhida é a Kokoro. Na CPU, para a GPU ficar livre para o Ollama.
 */

export const MANAGED_PORT = 8765
export const MANAGED_URL = `http://127.0.0.1:${MANAGED_PORT}/v1`
const script = unpacked(scriptAsset)

let proc: ChildProcess | null = null
/** Argumentos com que o processo atual foi aberto (mudou o ajuste: reinicia). */
let procKey = ''
let status: WhisperStatus = 'off'
let detail = ''
export const whisperHooks = { changed: (): void => {} }

export const whisperState = (): { status: WhisperStatus; detail: string } => ({ status, detail })

function set(s: WhisperStatus, d = ''): void {
  if (s === status && d === detail) return
  status = s
  detail = d
  whisperHooks.changed()
}

async function alive(): Promise<string | null> {
  try {
    const r = await fetch(`http://127.0.0.1:${MANAGED_PORT}/health`, { signal: AbortSignal.timeout(1500) })
    if (!r.ok) return null
    const j = (await r.json()) as { model?: string; device?: string; tts?: boolean }
    const parts = j.model ? [`${j.model} (${j.device === 'cuda' ? 'GPU' : 'CPU'})`] : []
    if (j.tts) parts.push('Kokoro (CPU)')
    return parts.join(' + ') || 'pronto'
  } catch {
    return null
  }
}

/** O que o servidor precisa carregar agora. null = nada (desliga). */
function wantedArgs(): string[] | null {
  const s = getSettings()
  const stt = s.whisperManaged && (s.sttProvider === 'whisper-local' || s.sttProvider === 'auto')
  const tts = s.voiceEngine === 'kokoro'
  if (!stt && !tts) return null
  const args: string[] = []
  if (stt && s.whisperManagedModel.trim()) args.push('--model', s.whisperManagedModel.trim())
  if (!stt) args.push('--no-stt')
  if (tts) args.push('--tts')
  return args
}

let syncing: Promise<void> = Promise.resolve()
/** Liga, desliga ou reinicia conforme os ajustes. Chamar no início e quando transcrição ou voz mudarem. */
export function syncWhisper(): Promise<void> {
  // Em fila: dois ajustes seguidos não podem abrir dois servidores.
  syncing = syncing.then(sync, sync)
  return syncing
}

async function sync(): Promise<void> {
  const want = wantedArgs()
  if (!want) return stopWhisper()
  const key = want.join(' ')
  if (proc && procKey === key) return
  if (proc) {
    // Ajuste novo (modelo, Kokoro ligado/desligado): derruba o atual e espera a porta liberar.
    await stopWhisper()
    for (let i = 0; i < 20 && (await alive()); i++) await new Promise((r) => setTimeout(r, 250))
  }
  const running = await alive()
  if (running) {
    // Já estava no ar (aberto num terminal, ou sobrou de outra execução): só usa.
    clearCooldown('stt:whisper-local')
    return set('pronto', running)
  }
  set('iniciando', 'Preparando o Python e os modelos (a primeira vez baixa alguns GB)…')
  const args = ['run', '--script', script, '--port', String(MANAGED_PORT), ...want]
  procKey = key
  const child = spawn('uv', args, {
    windowsHide: true,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' }
  })
  proc = child
  let lastLine = ''
  const read = (buf: Buffer): void => {
    for (const raw of buf.toString('utf8').split(/[\r\n]+/)) {
      const line = raw.trim()
      if (!line) continue
      lastLine = line.replace(/^\[voz\]\s*/, '')
      if (line.startsWith('[voz] ouvindo em')) {
        clearCooldown('stt:whisper-local')
        alive().then((info) => set('pronto', info ?? 'pronto'))
      } else if (status === 'iniciando') set('iniciando', lastLine.slice(0, 140))
    }
  }
  child.stdout?.on('data', read)
  child.stderr?.on('data', read)
  child.on('error', (e: NodeJS.ErrnoException) => {
    if (proc !== child) return
    proc = null
    set('erro', e.code === 'ENOENT' ? 'O uv não está instalado. No terminal: winget install astral-sh.uv' : e.message)
  })
  child.on('exit', (code) => {
    if (proc !== child) return
    proc = null
    set('erro', `A voz local parou (código ${code}). ${lastLine}`.slice(0, 220))
  })
}

/** O uv abre o Python como filho: no Windows, matar só o uv deixaria o servidor no ar. */
function killTree(p: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (!p.pid) return resolve()
    if (process.platform === 'win32') execFile('taskkill', ['/pid', String(p.pid), '/T', '/F'], () => resolve())
    else {
      p.kill()
      resolve()
    }
  })
}

export async function stopWhisper(): Promise<void> {
  set('off')
  if (!proc) return
  const p = proc
  proc = null
  await killTree(p)
}
