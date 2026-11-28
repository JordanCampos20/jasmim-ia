import { createModel, type KaldiRecognizer, type Model } from 'vosk-browser'

/**
 * Escuta contínua e offline do nome da assistente (Vosk, modo livre).
 * Testado: no modo com gramática restrita o Vosk confundia "jardim" com "jasmim";
 * no modo livre ele transcreve a frase e só disparamos se a palavra exata aparecer.
 */

let model: Model | null = null
let modelUrl = ''
let rec: KaldiRecognizer | null = null
let ctx: AudioContext | null = null
let stream: MediaStream | null = null
let node: ScriptProcessorNode | null = null
let paused = false
let target = ''
let handler: () => void = () => {}
let lastFire = 0

const norm = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').trim()

function check(text: string): void {
  if (paused || !text) return
  if (!norm(text).split(/\s+/).includes(target)) return
  const now = Date.now()
  if (now - lastFire < 2500) return
  lastFire = now
  handler()
}

function newRecognizer(): void {
  if (!model || !ctx) return
  rec?.remove()
  rec = new model.KaldiRecognizer(ctx.sampleRate)
  rec.on('result', (m) => 'result' in m && check((m.result as { text: string }).text))
  rec.on('partialresult', (m) => 'result' in m && check((m.result as { partial: string }).partial))
}

export async function startWake(url: string, word: string, onWake: () => void): Promise<void> {
  stopWake()
  target = norm(word).split(/\s+/).pop() ?? ''
  handler = onWake
  await ensureModel(url)
  stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }
  })
  ctx = new AudioContext()
  newRecognizer()
  const src = ctx.createMediaStreamSource(stream)
  node = ctx.createScriptProcessor(4096, 1, 1)
  node.onaudioprocess = (e) => {
    if (!paused) rec?.acceptWaveform(e.inputBuffer)
  }
  src.connect(node)
  node.connect(ctx.destination) // necessário para o processador rodar; a saída fica em silêncio
}

export function pauseWake(): void {
  paused = true
}

/** Recria o reconhecedor ao voltar, para não disparar com o texto parcial antigo. */
export function resumeWake(): void {
  if (!paused) return
  paused = false
  newRecognizer()
}

export function stopWake(): void {
  node?.disconnect()
  stream?.getTracks().forEach((t) => t.stop())
  ctx?.close()
  rec?.remove()
  node = null
  stream = null
  ctx = null
  rec = null
}

async function ensureModel(url: string): Promise<Model> {
  if (!model || modelUrl !== url) {
    model?.terminate()
    model = await createModel(url, -1)
    modelUrl = url
  }
  return model
}

/** Transcrição 100% local (sem chave): decodifica a gravação e passa pelo Vosk. Pior que o Whisper, mas offline. */
export async function transcribeLocal(url: string, audio: Blob): Promise<string> {
  const m = await ensureModel(url)
  const decodeCtx = new AudioContext()
  const buf = await decodeCtx.decodeAudioData(await audio.arrayBuffer())
  decodeCtx.close()
  const r = new m.KaldiRecognizer(buf.sampleRate)
  const parts: string[] = []
  return new Promise((resolve) => {
    let timer = 0
    const done = (): void => {
      r.remove()
      resolve(parts.join(' ').trim())
    }
    r.on('result', (msg) => {
      const t = 'result' in msg ? (msg.result as { text: string }).text : ''
      if (t) parts.push(t)
      window.clearTimeout(timer)
      timer = window.setTimeout(done, 400)
    })
    r.acceptWaveformFloat(buf.getChannelData(0), buf.sampleRate)
    r.retrieveFinalResult()
    timer = window.setTimeout(done, 8000)
  })
}

/** Usado só no teste automatizado: alimenta áudio direto no reconhecedor. */
export function feedWake(samples: Float32Array, sampleRate: number): void {
  rec?.acceptWaveformFloat(samples, sampleRate)
}

export const wakeRunning = (): boolean => !!rec
