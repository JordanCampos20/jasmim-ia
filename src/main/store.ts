import { app, safeStorage } from 'electron'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { ChatMsg, Memory, ProviderId, Reminder, Settings } from '../shared/types'

export const DEFAULT_SETTINGS: Settings = {
  userName: 'você',
  assistantName: 'Jasmim',
  brainMode: 'auto',
  provider: 'groq',
  models: {
    groq: 'openai/gpt-oss-120b',
    gemini: 'gemini-2.5-flash',
    openai: 'gpt-4.1-mini',
    ollama: 'qwen2.5:7b',
    claude: 'haiku'
  },
  ollamaUrl: 'http://localhost:11434',
  ollamaKeepAlive: '5m',
  hotkey: 'Control+Shift+Space',
  speak: true,
  city: 'São Paulo',
  showBar: true,
  dockMain: true,
  openAtLogin: false,
  wakeWord: false,
  companionEnabled: false,
  companionToken: '',
  companionPort: 0,
  voiceEngine: 'neural',
  voiceName: 'pt-BR-FranciscaNeural',
  kokoroVoice: 'pf_dora',
  voiceRate: 8,
  autoUpdate: true,
  conversationMode: 'perguntas',
  codeProjectsDir: '',
  codeProjectsDirWsl: '~/projetos',
  companionPowerTools: false,
  autoUseOllama: false,
  autoUseClaude: true,
  summaryProvider: 'chat',
  sttProvider: 'auto',
  whisperUrl: '',
  whisperModel: 'Systran/faster-whisper-small',
  whisperManaged: false,
  whisperManagedModel: '',
  contextIdleMinutes: 30,
  codeAllowedCommands: [
    'Bash(npm test:*)',
    'Bash(npm run:*)',
    'Bash(npx tsc:*)',
    'Bash(git status:*)',
    'Bash(git diff:*)',
    'Bash(git log:*)',
    'Bash(dotnet build:*)',
    'Bash(dotnet test:*)'
  ]
}

const MAX_HISTORY = 200

function file(name: string): string {
  return path.join(app.getPath('userData'), name)
}

function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file(name), 'utf8')) as T
  } catch {
    return fallback
  }
}

function writeJson(name: string, data: unknown): void {
  const f = file(name)
  fs.mkdirSync(path.dirname(f), { recursive: true })
  fs.writeFileSync(f + '.tmp', JSON.stringify(data, null, 2))
  fs.renameSync(f + '.tmp', f)
}

export const newToken = (): string => crypto.randomBytes(18).toString('base64url')

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

let settings: Settings = DEFAULT_SETTINGS
let keys: Partial<Record<ProviderId, string>> = {}
let memories: Memory[] = []
let history: ChatMsg[] = []
let reminders: Reminder[] = []
/** Começo do contexto atual da conversa (ms epoch): o cérebro só recebe mensagens a partir daqui. */
let contextStart = 0

export function loadStore(): void {
  const s = readJson<Partial<Settings>>('settings.json', {})
  settings = { ...DEFAULT_SETTINGS, ...s, models: { ...DEFAULT_SETTINGS.models, ...(s.models ?? {}) } }
  if (!settings.companionToken) updateSettings({ companionToken: newToken() })
  const enc = readJson<Partial<Record<ProviderId, string>>>('keys.json', {})
  keys = {}
  for (const [pid, v] of Object.entries(enc)) {
    if (!v) continue
    try {
      keys[pid as ProviderId] = v.startsWith('plain:')
        ? v.slice(6)
        : safeStorage.decryptString(Buffer.from(v, 'base64'))
    } catch {
      /* chave ilegível (outro usuário/máquina): ignora */
    }
  }
  memories = readJson<Memory[]>('memories.json', [])
  history = readJson<ChatMsg[]>('history.json', [])
  contextStart = readJson<{ start?: number }>('context.json', {}).start ?? 0
  reminders = readJson<Reminder[]>('reminders.json', [])
}

export const getSettings = (): Settings => settings
export function updateSettings(patch: Partial<Settings>): Settings {
  settings = { ...settings, ...patch, models: { ...settings.models, ...(patch.models ?? {}) } }
  writeJson('settings.json', settings)
  return settings
}

export const getKey = (pid: ProviderId): string | undefined => keys[pid]
export const hasKey = (pid: ProviderId): boolean => !!keys[pid]
export function setKey(pid: ProviderId, key: string): void {
  const k = key.trim()
  if (k) keys[pid] = k
  else delete keys[pid]
  const out: Partial<Record<ProviderId, string>> = {}
  for (const [p, v] of Object.entries(keys)) {
    if (!v) continue
    out[p as ProviderId] = safeStorage.isEncryptionAvailable()
      ? safeStorage.encryptString(v).toString('base64')
      : 'plain:' + v
  }
  writeJson('keys.json', out)
}

export const getMemories = (): Memory[] => memories
export function addMemory(text: string, category: Memory['category']): Memory {
  const m: Memory = { id: newId(), text: text.trim(), category, createdAt: Date.now() }
  memories = [...memories, m]
  writeJson('memories.json', memories)
  return m
}
export function deleteMemory(id: string): void {
  memories = memories.filter((m) => m.id !== id)
  writeJson('memories.json', memories)
}

export const getHistory = (): ChatMsg[] => history
export function pushHistory(...msgs: ChatMsg[]): void {
  if (msgs.length) rollContextIfIdle(msgs[0].at)
  history = [...history, ...msgs].slice(-MAX_HISTORY)
  writeJson('history.json', history)
}
export function clearHistory(): void {
  history = []
  writeJson('history.json', history)
  newContext(0)
}

export const getContextStart = (): number => contextStart
export function newContext(at = Date.now()): void {
  contextStart = at
  writeJson('context.json', { start: at })
}
/** Ficou muito tempo sem conversa: o que vier a partir de `now` começa um contexto novo. */
export function rollContextIfIdle(now = Date.now()): void {
  const idle = settings.contextIdleMinutes
  const last = history[history.length - 1]
  if (idle > 0 && last && last.at >= contextStart && now - last.at > idle * 60_000) newContext(now)
}
/** As mensagens do contexto atual (o que o cérebro pode ver). */
export function contextHistory(): ChatMsg[] {
  rollContextIfIdle()
  return history.filter((m) => m.at >= contextStart)
}

export const getReminders = (): Reminder[] => reminders
export function addReminder(text: string, at: number): Reminder {
  const r: Reminder = { id: newId(), text: text.trim(), at, done: false }
  reminders = [...reminders, r].sort((a, b) => a.at - b.at)
  writeJson('reminders.json', reminders)
  return r
}
export function markReminderDone(id: string): void {
  reminders = reminders.map((r) => (r.id === id ? { ...r, done: true } : r))
  writeJson('reminders.json', reminders)
}
export function deleteReminder(id: string): void {
  reminders = reminders.filter((r) => r.id !== id)
  writeJson('reminders.json', reminders)
}
