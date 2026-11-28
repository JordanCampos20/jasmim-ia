/** Fala as respostas: voz neural (gerada no processo principal) ou, como reserva, a voz do sistema. */

let audio: HTMLAudioElement | null = null
let token = 0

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

export async function speak(text: string, engine: 'neural' | 'sistema', onEnd: () => void): Promise<void> {
  stopSpeaking()
  const my = token
  if (engine === 'neural') {
    const r = await window.jasmim.tts(text)
    if (my !== token) return // outra fala (ou o microfone) começou enquanto gerava
    if (r.audio) {
      const url = URL.createObjectURL(new Blob([r.audio], { type: 'audio/mpeg' }))
      const a = new Audio(url)
      audio = a
      const done = (): void => {
        URL.revokeObjectURL(url)
        if (audio === a) audio = null
        if (my === token) onEnd()
      }
      a.onended = done
      a.onerror = done
      try {
        await a.play()
        return
      } catch {
        URL.revokeObjectURL(url)
      }
    }
  }
  speakSystem(text, onEnd)
}
