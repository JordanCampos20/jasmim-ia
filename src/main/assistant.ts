import type { AskResult, Card, ChatMsg, ProviderId, Settings, TestResult } from '../shared/types'
import { getHistory, getKey, getMemories, getSettings, hasKey, newId, pushHistory } from './store'
import { claudeAvailableSync, runClaude } from './claude'
import { askClaude } from './claude-brain'
import { listCode } from './code'
import { TOOL_DEFS, runTool } from './tools'

export const PROVIDERS: Record<ProviderId, { label: string; base: (s: Settings) => string }> = {
  groq: { label: 'Groq', base: () => 'https://api.groq.com/openai/v1' },
  gemini: { label: 'Gemini', base: () => 'https://generativelanguage.googleapis.com/v1beta/openai' },
  openai: { label: 'ChatGPT', base: () => 'https://api.openai.com/v1' },
  ollama: { label: 'Ollama (no PC)', base: (s) => `${s.ollamaUrl.replace(/\/$/, '')}/v1` },
  claude: { label: 'Claude (no PC)', base: () => '' }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Msg = Record<string, any>

export function brainChain(): ProviderId[] {
  const s = getSettings()
  if (s.brainMode === 'local') return ['ollama']
  if (s.brainMode === 'manual') {
    if (s.provider === 'claude') return claudeAvailableSync() ? ['claude'] : []
    return hasKey(s.provider) ? [s.provider] : []
  }
  const cloud = (['groq', 'gemini', 'openai'] as ProviderId[]).filter(hasKey)
  // Sem nenhuma chave, mas com o Claude Code instalado: usa ele.
  return cloud.length ? cloud : claudeAvailableSync() ? ['claude'] : []
}

export const voiceReady = (): boolean => hasKey('groq') || hasKey('openai')

async function chatOnce(pid: ProviderId, messages: Msg[], withTools: boolean): Promise<Msg> {
  const s = getSettings()
  const key = pid === 'ollama' ? 'ollama' : getKey(pid)
  if (!key) throw new Error(`${PROVIDERS[pid].label}: sem chave`)
  const res = await fetch(`${PROVIDERS[pid].base(s)}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: s.models[pid],
      messages,
      temperature: 0.4,
      ...(withTools ? { tools: TOOL_DEFS, tool_choice: 'auto' } : {})
    }),
    signal: AbortSignal.timeout(30_000)
  })
  if (!res.ok) throw new Error(`${PROVIDERS[pid].label} ${res.status}: ${(await res.text()).slice(0, 180)}`)
  const json = await res.json()
  return json.choices[0].message
}

/** Tenta cada cérebro da cadeia; no modo automático pula para o próximo quando um falha ou bate o limite. */
async function callBrain(messages: Msg[], withTools = true): Promise<{ msg: Msg; provider: ProviderId }> {
  const chain = brainChain()
  if (!chain.length) throw new Error('Nenhum cérebro configurado. Abra a tela Cérebro e cole uma chave (a da Groq é grátis).')
  let last: Error | undefined
  for (const pid of chain) {
    try {
      return { msg: await chatOnce(pid, messages, withTools), provider: pid }
    } catch (e) {
      last = e as Error
    }
  }
  throw last
}

function systemPrompt(): string {
  const s = getSettings()
  const now = new Date().toLocaleString('pt-BR', { dateStyle: 'full', timeStyle: 'short' })
  const mem = getMemories()
    .slice(-60)
    .map((m) => `- (${m.category}) ${m.text}`)
    .join('\n')
  return [
    `Você é ${s.assistantName}, assistente pessoal de voz de ${s.userName}, rodando no computador dele(a).`,
    'Responda sempre em português do Brasil, de forma curta e natural (1 a 2 frases), porque a resposta será falada em voz alta. Não use markdown, listas nem emojis.',
    'Use as ferramentas sempre que ajudarem. Quando o usuário contar algo pessoal duradouro (nomes, preferências, rotina, saúde, trabalho), salve com a ferramenta "lembrar" sem pedir permissão.',
    'Depois de usar uma ferramenta, confirme em poucas palavras o que fez. Para clima, comente só o essencial (o card visual mostra o resto).',
    `Agora: ${now}. Cidade padrão: ${s.city}.`,
    codeProjects(),
    mem ? `O que você sabe sobre o usuário:\n${mem}` : 'Você ainda não sabe nada sobre o usuário.'
  ].join('\n\n')
}

/** Projetos de código conhecidos: a assistente sabe do que o usuário fala ("o index.html da tela de login"). */
function codeProjects(): string {
  const list = listCode().slice(0, 8)
  if (!list.length) return 'O usuário ainda não tem projetos de código (conversas na tela Código).'
  const lines = list.map((c) => `- "${c.title}" (${c.env === 'wsl' ? `WSL ${c.distro}` : 'Windows'}, pasta ${c.dir})`)
  return [
    'Projetos de código do usuário (o mais recente primeiro):',
    ...lines,
    'Para abrir um arquivo ou a pasta de um projeto (ex.: "abre o index.html da tela de login"), use abrir_arquivo_projeto com o nome do arquivo e do projeto; nunca invente nem peça o caminho completo.'
  ].join('\n')
}

/** Alguns modelos às vezes repetem a resposta inteira ("Feito.Feito."). */
function dedupe(text: string): string {
  const t = text.trim()
  const half = t.length / 2
  if (t.length % 2 === 0 && t.slice(0, half) === t.slice(half)) return t.slice(0, half)
  const m = t.match(/^(.{8,}?[.!?])\s*\1$/s)
  return m ? m[1] : t
}

export async function ask(text: string, source: 'voz' | 'texto'): Promise<AskResult> {
  if (brainChain()[0] === 'claude') return askClaude(text, source, systemPrompt())
  const userMsg: ChatMsg = { id: newId(), role: 'user', content: text, at: Date.now(), source }
  const messages: Msg[] = [
    { role: 'system', content: systemPrompt() },
    ...getHistory()
      .slice(-12)
      .map((h) => ({ role: h.role, content: h.content })),
    { role: 'user', content: text }
  ]
  let card: Card | undefined
  let provider: ProviderId | undefined
  let reply = ''
  try {
    for (let i = 0; i < 5; i++) {
      const r = await callBrain(messages)
      provider = r.provider
      const calls = r.msg.tool_calls as Msg[] | undefined
      if (calls?.length) {
        messages.push({ role: 'assistant', content: r.msg.content ?? null, tool_calls: calls })
        for (const tc of calls) {
          let args: Record<string, unknown> = {}
          try {
            args = JSON.parse(tc.function.arguments || '{}')
          } catch {
            /* argumentos inválidos: segue com vazio */
          }
          const result = await runTool(tc.function.name, args)
          if (result.card) card = result.card
          messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result.data) })
        }
        continue
      }
      reply = String(r.msg.content ?? '').trim()
      break
    }
    if (!reply) reply = card ? 'Aqui está.' : 'Feito.'
    reply = dedupe(reply)
  } catch (e) {
    return { reply: '', error: (e as Error).message }
  }
  pushHistory(userMsg, { id: newId(), role: 'assistant', content: reply, at: Date.now(), card })
  return { reply, card, provider: provider && PROVIDERS[provider].label }
}

/** Uma frase falada sobre o que o Claude fez (usa o cérebro rápido; sem ele, corta a primeira frase). */
export async function summarizeForSpeech(text: string, project: string): Promise<string> {
  const fallback = (): string => {
    const first = text.replace(/[`*#>_]/g, '').split(/(?<=[.!?])\s/)[0] ?? ''
    return `${project}: ${first.slice(0, 220)}`
  }
  if (!text.trim()) return `Terminei no ${project}.`
  if (brainChain()[0] === 'claude') return fallback()
  try {
    const r = await callBrain(
      [
        {
          role: 'system',
          content: 'Você resume, em UMA frase curta em português do Brasil para ser falada em voz alta, o que um programador (o Claude) acabou de fazer. Sem markdown, sem código, sem nomes de arquivo longos.'
        },
        { role: 'user', content: `Projeto: ${project}\n\nRelato do Claude:\n${text.slice(0, 6000)}` }
      ],
      false
    )
    return String(r.msg.content ?? '').trim() || fallback()
  } catch {
    return fallback()
  }
}

export async function testBrain(): Promise<TestResult> {
  const t = Date.now()
  try {
    if (brainChain()[0] === 'claude') {
      const reply = await runClaude('Responda curto.', 'Responda apenas: tudo certo!', getSettings().models.claude)
      return { ok: true, provider: PROVIDERS.claude.label, ms: Date.now() - t, reply }
    }
    const r = await callBrain([{ role: 'user', content: 'Responda apenas: tudo certo!' }], false)
    return { ok: true, provider: PROVIDERS[r.provider].label, ms: Date.now() - t, reply: String(r.msg.content ?? '') }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}

// Frases que o Whisper inventa quando o áudio é quase silêncio.
const HALLUCINATIONS = [/legendas? pela comunidade/i, /amara\.org/i, /^obrigad[oa]\.?$/i, /inscreva-se/i, /^\.+$/]

export async function transcribe(audio: ArrayBuffer, mime: string): Promise<{ text: string; error?: string }> {
  const pid: ProviderId | null = hasKey('groq') ? 'groq' : hasKey('openai') ? 'openai' : null
  if (!pid) return { text: '', error: 'Para usar a voz, cole uma chave da Groq (grátis) na tela Cérebro.' }
  const s = getSettings()
  const form = new FormData()
  // O Whisper decide o formato pela extensão: o iPhone grava em mp4/aac, o Android em webm/opus.
  const ext = mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac') ? 'm4a'
    : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : mime.includes('mpeg') ? 'mp3' : 'webm'
  form.append('file', new Blob([audio], { type: mime }), `audio.${ext}`)
  form.append('model', pid === 'groq' ? 'whisper-large-v3-turbo' : 'whisper-1')
  form.append('language', 'pt')
  form.append('prompt', `Ei, ${s.assistantName}.`)
  try {
    const res = await fetch(`${PROVIDERS[pid].base(s)}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${getKey(pid)}` },
      body: form,
      signal: AbortSignal.timeout(30_000)
    })
    if (!res.ok) throw new Error(`Transcrição ${res.status}: ${(await res.text()).slice(0, 160)}`)
    const text = String((await res.json()).text ?? '').trim()
    if (HALLUCINATIONS.some((r) => r.test(text))) return { text: '' }
    return { text }
  } catch (e) {
    return { text: '', error: (e as Error).message }
  }
}
