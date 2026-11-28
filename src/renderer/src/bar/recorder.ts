export interface RecorderHandle {
  stop(): void
  cancel(): void
}

interface Options {
  onLevel(level: number): void
  onDone(audio: Blob | null, reason: 'fala' | 'silencio' | 'manual' | 'cancelado' | 'limite'): void
}

const SPEECH_RMS = 0.035 // acima disso conta como voz
const END_SILENCE_MS = 1300 // silêncio depois de falar => terminou
const NO_SPEECH_MS = 6000 // ninguém falou => desiste
const MAX_MS = 20000

/** Grava do microfone e para sozinho quando a pessoa termina de falar. */
export async function startRecording(opts: Options): Promise<RecorderHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  })
  const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm'
  const rec = new MediaRecorder(stream, { mimeType: mime })
  const chunks: Blob[] = []
  const ctx = new AudioContext()
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024
  ctx.createMediaStreamSource(stream).connect(analyser)
  const buf = new Float32Array(analyser.fftSize)

  const started = performance.now()
  let spoke = false
  let lastLoud = started
  let reason: Parameters<Options['onDone']>[1] = 'manual'
  let timer = 0
  let finished = false

  const finish = (r: typeof reason): void => {
    if (finished) return
    finished = true
    reason = r
    window.clearInterval(timer)
    if (rec.state !== 'inactive') rec.stop()
  }

  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  rec.onstop = () => {
    stream.getTracks().forEach((t) => t.stop())
    ctx.close()
    const keep = reason === 'fala' || reason === 'manual' || reason === 'limite'
    opts.onDone(keep && chunks.length ? new Blob(chunks, { type: mime }) : null, reason)
  }

  const tick = (): void => {
    analyser.getFloatTimeDomainData(buf)
    let sum = 0
    for (const v of buf) sum += v * v
    const rms = Math.sqrt(sum / buf.length)
    opts.onLevel(Math.min(1, rms * 9))
    const now = performance.now()
    if (rms > SPEECH_RMS) {
      spoke = true
      lastLoud = now
    }
    if (spoke && now - lastLoud > END_SILENCE_MS) return finish('fala')
    if (!spoke && now - started > NO_SPEECH_MS) return finish('silencio')
    if (now - started > MAX_MS) return finish('limite')
  }

  rec.start(250)
  // setInterval em vez de requestAnimationFrame: rAF pausa quando o Chromium acha que a janela está oculta.
  timer = window.setInterval(tick, 40)
  return { stop: () => finish(spoke ? 'manual' : 'silencio'), cancel: () => finish('cancelado') }
}
