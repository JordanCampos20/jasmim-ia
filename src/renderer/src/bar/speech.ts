/**
 * Fala as respostas: voz neural (gerada no processo principal) ou, como reserva, a voz do sistema.
 *
 * A voz neural gera o áudio inteiro antes de tocar, então uma resposta longa demorava segundos para
 * começar. Agora a resposta é dividida em frases: a primeira (curta) toca assim que fica pronta e as
 * seguintes são geradas enquanto ela toca. Se a primeira frase demorar, fala com a voz do sistema.
 */

let audio: HTMLAudioElement | null = null
let token = 0

/** Quanto esperar pela primeira frase da voz neural antes de usar a voz do sistema. */
const FIRST_CHUNK_MS = 2500

function speakSystem(text: string, onEnd: () => void): void {
  const synth = window.speechSynthesis
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'pt-BR'
  const voice =
    synth.getVoices().find((v) => v.lang === 'pt-BR' && /natural|online/i.test(v.name)) ??
    synth.getVoices().find((v) => v.lang.startsWith('pt'))
  if (voice) u.voice = voice
  u.rate = 1.05
  u.onend = onEnd
  u.onerror = onEnd
  synth.speak(u)
}

export function stopSpeaking(): void {
  token++
  window.speechSynthesis.cancel()
  if (audio) {
    audio.pause()
    audio = null
  }
}

/**
 * Divide em frases. A primeira fica curta (até a primeira vírgula, se a frase for longa) para começar
 * a tocar rápido; as demais são agrupadas até ~220 caracteres para não picotar a entonação.
 */
export function splitSpeech(text: string): string[] {
  const sentences = text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?…:;])\s+(?=\S)/)
    .filter(Boolean)
  if (!sentences.length) return []
  const out: string[] = []
  let first = sentences.shift() as string
  if (first.length > 140) {
    const cut = first.indexOf(', ', 40)
    if (cut > 0 && cut < 140) {
      sentences.unshift(first.slice(cut + 2))
      first = first.slice(0, cut + 1)
    }
  }
  out.push(first)
  let cur = ''
  for (const s of sentences) {
    if (cur && cur.length + s.length > 220) {
      out.push(cur)
      cur = s
    } else cur = cur ? `${cur} ${s}` : s
  }
  if (cur) out.push(cur)
  return out
}

const timeout = <T,>(p: Promise<T>, ms: number): Promise<T | 'timeout'> =>
  Promise.race([p, new Promise<'timeout'>((r) => window.setTimeout(() => r('timeout'), ms))])

/** Toca o áudio (MP3 da Edge ou WAV do Kokoro); resolve quando acaba (ou falha). false = não conseguiu tocar. */
function play(buf: ArrayBuffer, mime: string, my: number): Promise<boolean> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([buf], { type: mime }))
    const a = new Audio(url)
    audio = a
    const done = (ok: boolean): void => {
      URL.revokeObjectURL(url)
      if (audio === a) audio = null
      resolve(ok)
    }
    a.onended = () => done(true)
    a.onerror = () => done(false)
    a.onpause = () => {
      if (my !== token) done(true) // stopSpeaking() pausou
    }
    a.play().catch(() => done(false))
  })
}

export async function speak(text: string, engine: 'neural' | 'kokoro' | 'sistema', onEnd: () => void): Promise<void> {
  stopSpeaking()
  const my = token
  const parts = engine !== 'sistema' ? splitSpeech(text) : []
  if (!parts.length) return speakSystem(text, onEnd)

  // Pede todas de uma vez: o processo principal gera em fila, na ordem, enquanto as anteriores tocam.
  const jobs = parts.map((p) => window.jasmim.tts(p))
  for (let i = 0; i < parts.length; i++) {
    const r = i === 0 ? await timeout(jobs[0], FIRST_CHUNK_MS) : await jobs[i]
    if (my !== token) return // outra fala (ou o microfone) começou
    if (r === 'timeout' || !r.audio) {
      // Voz lenta ou fora do ar: o resto vai na voz do sistema.
      return speakSystem(parts.slice(i).join(' '), () => my === token && onEnd())
    }
    const ok = await play(r.audio, r.mime ?? 'audio/mpeg', my)
    if (my !== token) return
    if (!ok) return speakSystem(parts.slice(i).join(' '), () => my === token && onEnd())
  }
  onEnd()
}
