import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts'
import { getSettings } from './store'
import { MANAGED_URL } from './whisper-local'

/**
 * Voz neural (as mesmas do "Ler em voz alta" do Edge): natural, grátis e sem chave.
 * É um serviço não oficial da Microsoft; se falhar, a barra cai para a voz do sistema.
 * Reaproveitar a conexão derruba a latência de ~1,8 s para ~0,8 s por frase.
 */

export const NEURAL_VOICES = [
  { id: 'pt-BR-FranciscaNeural', label: 'Francisca (feminina)' },
  { id: 'pt-BR-ThalitaMultilingualNeural', label: 'Thalita (feminina, multilíngue)' },
  { id: 'pt-BR-AntonioNeural', label: 'Antonio (masculina)' }
]

let tts: MsEdgeTTS | null = null
let ttsVoice = ''
/** Último uso da conexão (o serviço derruba as ociosas). */
let lastUse = 0

async function client(voice: string): Promise<MsEdgeTTS> {
  if (tts && ttsVoice === voice) return tts
  tts?.close()
  tts = new MsEdgeTTS()
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3)
  ttsVoice = voice
  return tts
}

/** Escapa o texto para o SSML que a biblioteca monta. */
const ssmlSafe = (s: string): string =>
  s.replace(/&/g, 'e').replace(/</g, ' ').replace(/>/g, ' ').replace(/\s+/g, ' ').trim()

async function once(text: string, voice: string, rate: number): Promise<Buffer> {
  const c = await client(voice)
  const { audioStream } = c.toStream(ssmlSafe(text), { rate: `${rate >= 0 ? '+' : ''}${rate}%` })
  const chunks: Buffer[] = []
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('voz neural demorou demais')), 15_000)
    audioStream.on('data', (d: Buffer) => chunks.push(d))
    audioStream.on('end', () => {
      clearTimeout(timer)
      resolve()
    })
    audioStream.on('error', (e: Error) => {
      clearTimeout(timer)
      reject(e)
    })
  })
  const buf = Buffer.concat(chunks)
  if (buf.length < 500) throw new Error('voz neural não retornou áudio')
  lastUse = Date.now()
  return buf
}

// Uma conexão só: os pedidos entram em fila (a barra pede a frase seguinte enquanto a atual toca).
let queue: Promise<unknown> = Promise.resolve()
function serial<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job)
  queue = run.catch(() => undefined)
  return run
}

/** Gera MP3. Tenta de novo uma vez com conexão nova (o serviço derruba conexões ociosas). */
export function synthesize(text: string, voice: string, rate: number): Promise<Buffer> {
  return serial(async () => {
    try {
      return await once(text, voice, rate)
    } catch {
      tts?.close()
      tts = null
      return once(text, voice, rate)
    }
  })
}

/**
 * Abre a conexão antes da hora (enquanto a IA pensa): a primeira frase sai ~0,7 s mais cedo.
 * Conexão com mais de 60 s pode ter sido derrubada pelo serviço; renova.
 */
export function warmUp(voice: string): void {
  if (tts && ttsVoice === voice && Date.now() - lastUse < 60_000) return
  lastUse = Date.now()
  serial(async () => {
    tts?.close()
    tts = null
    await client(voice)
  }).catch(() => undefined)
}

/** Kokoro-82M no servidor de voz local (na CPU). Devolve WAV. */
async function kokoro(text: string, voice: string, rate: number): Promise<Buffer> {
  const res = await fetch(`${MANAGED_URL}/audio/speech`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'kokoro', input: text, voice, speed: 1 + rate / 100, response_format: 'wav' }),
    signal: AbortSignal.timeout(15_000)
  })
  if (!res.ok) throw new Error(`Kokoro: HTTP ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length < 500) throw new Error('Kokoro não retornou áudio')
  return buf
}

/**
 * Fala com o motor escolhido. Kokoro fora do ar (ainda carregando, por exemplo): usa a voz neural.
 * Erro aqui = a barra fala com a voz do sistema.
 */
export async function speakAudio(text: string): Promise<{ audio: Buffer; mime: string }> {
  const s = getSettings()
  if (s.voiceEngine === 'kokoro') {
    try {
      return { audio: await kokoro(text, s.kokoroVoice, s.voiceRate), mime: 'audio/wav' }
    } catch {
      /* cai para a voz neural */
    }
  }
  return { audio: await synthesize(text, s.voiceName, s.voiceRate), mime: 'audio/mpeg' }
}
