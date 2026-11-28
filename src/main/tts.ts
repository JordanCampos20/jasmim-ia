import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts'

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
  return buf
}

/** Gera MP3. Tenta de novo uma vez com conexão nova (o serviço derruba conexões ociosas). */
export async function synthesize(text: string, voice: string, rate: number): Promise<Buffer> {
  try {
    return await once(text, voice, rate)
  } catch {
    tts?.close()
    tts = null
    return once(text, voice, rate)
  }
}
