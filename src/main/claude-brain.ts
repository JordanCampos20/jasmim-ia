import type { AskResult, Card } from '../shared/types'
import { runClaude } from './claude'
import { contextHistory, getSettings, newId, pushHistory } from './store'
import { runTool, toolsFor, type ToolOrigin } from './tools'

/**
 * O Claude Code em modo -p não chama as ferramentas do app diretamente,
 * então pedimos um JSON {fala, acoes}, executamos as ações e, se a resposta
 * depende do resultado (clima, música), fazemos uma segunda passada.
 */

const NEEDS_RESULT = new Set(['previsao_tempo', 'o_que_esta_tocando'])

interface Parsed {
  fala: string
  acoes: { ferramenta: string; args?: Record<string, unknown> }[]
}

function toolProtocol(origin: ToolOrigin): string {
  const list = toolsFor(origin).map(
    (t) => `- ${t.function.name}: ${t.function.description} Parâmetros: ${JSON.stringify(t.function.parameters.properties)}`
  ).join('\n')
  return [
    'FERRAMENTAS disponíveis (o app executa as ações que você pedir):',
    list,
    'FORMATO OBRIGATÓRIO: responda SOMENTE com um objeto JSON, sem texto antes ou depois e sem cercas de código:',
    '{"fala": "o que dizer ao usuário", "acoes": [{"ferramenta": "nome", "args": {}}]}',
    'Use "acoes": [] quando não precisar de ferramenta. Se a resposta depende do resultado de uma ferramenta (clima, música tocando), deixe "fala" vazia: você receberá os resultados e responderá em seguida.'
  ].join('\n')
}

export function parseReply(raw: string): Parsed | null {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const j = JSON.parse(raw.slice(start, end + 1))
    return { fala: String(j.fala ?? ''), acoes: Array.isArray(j.acoes) ? j.acoes : [] }
  } catch {
    return null
  }
}

export async function askClaude(text: string, source: 'voz' | 'texto', systemPrompt: string, origin: ToolOrigin = 'local'): Promise<AskResult> {
  const s = getSettings()
  const sys = systemPrompt + '\n\n' + toolProtocol(origin)
  const convo = [
    ...contextHistory()
      .slice(-10)
      .map((h) => `${h.role === 'user' ? 'Usuário' : s.assistantName}: ${h.content}`),
    `Usuário: ${text}`
  ].join('\n')
  let card: Card | undefined
  let reply = ''
  try {
    const raw = await runClaude(sys, convo, s.models.claude)
    const first = parseReply(raw)
    if (!first) {
      reply = raw.trim()
    } else {
      reply = first.fala.trim()
      const results: { ferramenta: string; resultado: unknown }[] = []
      for (const a of first.acoes.slice(0, 4)) {
        const r = await runTool(String(a.ferramenta), a.args ?? {}, origin)
        if (r.card) card = r.card
        results.push({ ferramenta: String(a.ferramenta), resultado: r.data })
      }
      const failed = results.some((r) => (r.resultado as { ok?: boolean } | null)?.ok === false)
      if (results.length && (!reply || failed || results.some((r) => NEEDS_RESULT.has(r.ferramenta)))) {
        const raw2 = await runClaude(
          sys,
          `${convo}\n\n[Resultados das ações executadas: ${JSON.stringify(results)}]\n` +
            'Agora responda ao usuário usando esses resultados, no formato {"fala": "...", "acoes": []}.',
          s.models.claude
        )
        reply = (parseReply(raw2)?.fala ?? raw2).trim()
      }
    }
    if (!reply) reply = card ? 'Aqui está.' : 'Feito.'
  } catch (e) {
    return { reply: '', error: (e as Error).message }
  }
  pushHistory(
    { id: newId(), role: 'user', content: text, at: Date.now(), source },
    { id: newId(), role: 'assistant', content: reply, at: Date.now(), card }
  )
  return { reply, card, provider: 'Claude (no PC)' }
}
