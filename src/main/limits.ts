/**
 * Pausa por provedor: quando um serviço devolve 429 (limite), cai ou não responde, ele fica de fora
 * pelo tempo que ele mesmo pediu (retry-after) em vez de ser chamado de novo a cada fala.
 * As chaves são livres: 'groq' para o cérebro, 'stt:groq' para a transcrição (limites separados).
 */

const until = new Map<string, { at: number; label: string }>()

/** O processo principal liga isso para atualizar as telas quando algo entra ou sai da pausa. */
export const limitHooks = { changed: (): void => {} }

export const cooldownLeft = (key: string): number => Math.max(0, (until.get(key)?.at ?? 0) - Date.now())
export const coolingDown = (key: string): boolean => cooldownLeft(key) > 0

export function coolDown(key: string, label: string, ms: number): void {
  until.set(key, { at: Date.now() + ms, label })
  limitHooks.changed()
  setTimeout(() => {
    if (!coolingDown(key)) limitHooks.changed()
  }, ms + 50).unref?.()
}

export function clearCooldown(key: string): void {
  if (until.delete(key)) limitHooks.changed()
}

export function cooldownList(): { label: string; until: number }[] {
  const now = Date.now()
  return [...until.values()].filter((v) => v.at > now).map((v) => ({ label: v.label, until: v.at }))
}

/** "7.5s", "1m2.5s", "450ms", "2h" -> ms. */
export function parseDuration(s: string): number | undefined {
  let total = 0
  let matched = false
  for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*(ms|h|m|s)/g)) {
    matched = true
    const n = Number(m[1])
    total += m[2] === 'ms' ? n : m[2] === 's' ? n * 1000 : m[2] === 'm' ? n * 60_000 : n * 3_600_000
  }
  return matched ? total : undefined
}

const clamp = (ms: number): number => Math.min(10 * 60_000, Math.max(1000, Math.ceil(ms)))

/** Quanto esperar depois de um 429: cabeçalho retry-after, cabeçalhos x-ratelimit-reset-*, ou o "try again in 7.5s" do corpo. */
export function retryAfterMs(headers: Headers, body: string): number {
  const ra = headers.get('retry-after')
  if (ra) {
    const n = Number(ra)
    if (Number.isFinite(n)) return clamp(n * 1000)
    const date = Date.parse(ra)
    if (Number.isFinite(date)) return clamp(date - Date.now())
  }
  const inBody = body.match(/try again in\s+([\d.hms\s]+)/i)?.[1]
  const fromBody = inBody ? parseDuration(inBody) : undefined
  if (fromBody !== undefined) return clamp(fromBody)
  const resets = ['x-ratelimit-reset-tokens', 'x-ratelimit-reset-requests', 'x-ratelimit-reset-audio-seconds']
    .map((h) => headers.get(h))
    .map((v) => (v ? parseDuration(v) : undefined))
    .filter((v): v is number => v !== undefined)
  if (resets.length) return clamp(Math.max(...resets))
  return 30_000
}

/** Erro de um provedor, com o status HTTP (quando houve resposta) e a espera pedida no 429. */
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly retryMs?: number
  ) {
    super(message)
  }
}

/** Erro HTTP de um provedor, já com a espera calculada quando for 429. */
export async function httpError(label: string, res: Response): Promise<ProviderError> {
  const body = await res.text().catch(() => '')
  const retry = res.status === 429 ? retryAfterMs(res.headers, body) : undefined
  return new ProviderError(`${label} ${res.status}: ${body.slice(0, 180)}`, res.status, retry)
}

/**
 * Depois de uma falha, quanto tempo deixar o provedor de fora.
 * Pedido ruim (400, 413 pedido grande demais) é culpa do pedido, não do serviço: não pausa.
 */
export function pauseFor(e: unknown, local = false): number | undefined {
  if (e instanceof ProviderError && e.status !== undefined) {
    if (e.status === 429) return e.retryMs ?? 30_000
    if (e.status === 401 || e.status === 403) return 2 * 60_000
    if (e.status >= 500) return 20_000
    return undefined
  }
  // sem resposta: rede, tempo esgotado ou (no Ollama) o programa não está aberto
  return local ? 60_000 : 30_000
}

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export const secs = (ms: number): number => Math.max(1, Math.round(ms / 1000))
