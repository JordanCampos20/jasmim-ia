import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { AppState, Card, Page } from '../../../shared/types'
import { WeatherCard } from '../components/WeatherCard'
import { BarPanel } from './BarPanel'
import { startRecording, type RecorderHandle } from './recorder'
import { speak, stopSpeaking } from './speech'
import { feedWake, pauseWake, resumeWake, startWake, stopWake, transcribeLocal, wakeRunning } from './wake'

// Ganchos para o teste automatizado do wake word (alimenta áudio sem microfone real).
;(window as unknown as Record<string, unknown>).__jasmimWake = { feedWake, wakeRunning, transcribeLocal }

function ding(): void {
  try {
    const ctx = new AudioContext()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.setValueAtTime(880, ctx.currentTime)
    o.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.08)
    g.gain.setValueAtTime(0.0001, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 0.2)
    o.onended = () => ctx.close()
  } catch {
    /* sem áudio: segue sem o som */
  }
}

type Phase = 'idle' | 'panel' | 'listening' | 'transcribing' | 'thinking' | 'answer' | 'error'

/** A fala termina com uma pergunta? (aí, no modo conversa, ela já volta a ouvir) */
const isQuestion = (text: string): boolean => /\?\s*["”')\]]*\s*$/.test(text.trim())

const BARS = 9
const prettyKey = (k: string): string => k.replace('Control', 'Ctrl').replace('CommandOrControl', 'Ctrl').replace(/\+/g, ' + ')

export function Bar(): JSX.Element {
  const [app, setApp] = useState<AppState | null>(null)
  const settings = app?.settings ?? null
  const hoverTimer = useRef<number>()
  const panelBusy = useRef(false)
  const [wake, setWake] = useState<{ on: boolean; url: string }>({ on: false, url: '' })
  const [wakeError, setWakeError] = useState('')
  const voiceRef = useRef({ cloud: false, localUrl: '' })
  const [phase, setPhase] = useState<Phase>('idle')
  const [levels, setLevels] = useState<number[]>(Array(BARS).fill(0))
  const [transcript, setTranscript] = useState('')
  const [reply, setReply] = useState('')
  const [card, setCard] = useState<Card | undefined>()
  const recRef = useRef<RecorderHandle | null>(null)
  const phaseRef = useRef<Phase>('idle')
  const hideTimer = useRef<number>()
  const boxRef = useRef<HTMLDivElement>(null)
  // Modo conversa: escuta de novo sem "Ei, Jasmim" depois que ela fala.
  const startRef = useRef<(follow?: boolean) => void>(() => {})
  const [following, setFollowing] = useState(false)
  const followRef = useRef(false)
  /** Cada início de escuta ganha um número; cancelar durante o bipe só troca o número. */
  const startToken = useRef(0)
  // Avisos (ex.: "projeto X pronto") que chegam enquanto você fala ou ela responde: saem na vez deles.
  const queue = useRef<{ text: string; expectReply: boolean }[]>([])

  phaseRef.current = phase

  const refresh = useCallback(
    () =>
      window.jasmim.getState().then((s) => {
        setApp(s)
        voiceRef.current = { cloud: s.sttCloud, localUrl: s.wakeStatus === 'pronto' ? s.wakeModelUrl : '' }
        const on = s.settings.wakeWord && s.wakeStatus === 'pronto'
        setWake((w) => (w.on === on && w.url === s.wakeModelUrl ? w : { on, url: s.wakeModelUrl }))
      }),
    []
  )
  useEffect(() => {
    refresh()
    return window.jasmim.onDataChanged(refresh)
  }, [refresh])

  // A janela acompanha o tamanho do conteúdo.
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el || !settings) return
    const report = (): void => {
      const r = el.getBoundingClientRect()
      window.jasmim.setBarSize(Math.ceil(r.width) + 24, Math.ceil(r.height) + 20, settings.showBar || phase !== 'idle')
    }
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    return () => ro.disconnect()
  }, [phase, settings])

  const collapse = useCallback((delay: number) => {
    window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => {
      setPhase('idle')
      setTranscript('')
      setReply('')
      setCard(undefined)
    }, delay)
  }, [])

  /**
   * Mostra e fala a resposta. Com o modo conversa, quando ela termina de falar já começa a ouvir de novo
   * (só se a fala for uma pergunta, ou sempre, conforme o ajuste). Respostas a pedidos digitados não entram.
   */
  const showAnswer = useCallback(
    (text: string, c?: Card, opts: { voice?: boolean; expectReply?: boolean } = {}) => {
      setReply(text)
      setCard(c)
      setPhase('answer')
      window.clearTimeout(hideTimer.current)
      const mode = settings?.conversationMode ?? 'perguntas'
      // Avisos (projeto pronto, lembrete) só reabrem o microfone quando perguntam algo (expectReply).
      // Respostas a um pedido de voz: quando são pergunta, ou sempre, no modo "sempre".
      const follow =
        mode !== 'nunca' && !c && (opts.expectReply === true || (!!opts.voice && (mode === 'sempre' || isQuestion(text))))
      const after = (): void => {
        if (follow) startRef.current(true)
        else collapse(c ? 7000 : 2500)
      }
      if (settings?.speak) speak(text, settings.voiceEngine, after)
      else if (follow) hideTimer.current = window.setTimeout(after, Math.min(6000, 1500 + text.length * 30))
      else collapse(Math.min(14000, 3500 + text.length * 45) + (c ? 4000 : 0))
    },
    [settings, collapse]
  )

  const fail = useCallback(
    (msg: string) => {
      // Na escuta automática, silêncio ou barulho só encerra a conversa, sem mensagem de erro.
      if (followRef.current && (msg === 'Não ouvi nada.' || msg.startsWith('Não entendi'))) return collapse(0)
      setReply(msg)
      setPhase('error')
      collapse(6000)
    },
    [collapse]
  )

  const handleAudio = useCallback(
    async (blob: Blob) => {
      setPhase('transcribing')
      const v = voiceRef.current
      const offline = (): Promise<{ text: string; error?: string }> =>
        transcribeLocal(v.localUrl, blob)
          .then((text) => ({ text }))
          .catch((e) => ({ text: '', error: `Transcrição local falhou: ${e?.message ?? e}` }))
      let t: { text: string; error?: string }
      if (!v.cloud && v.localUrl) {
        // Sem serviço de transcrição (ou "só offline"): usa o modelo do wake word.
        t = await offline()
      } else {
        const r = await window.jasmim.transcribe(await blob.arrayBuffer(), blob.type)
        // Groq no limite, sem internet, Whisper local fora do ar: cai para o modelo offline.
        t = r.useOffline && v.localUrl ? await offline() : r
      }
      if (t.error) return fail(t.error)
      if (!t.text) return fail('Não entendi. Tenta de novo?')
      setTranscript(t.text)
      setPhase('thinking')
      if (settings?.speak && settings.voiceEngine === 'neural') window.jasmim.ttsWarm()
      const r = await window.jasmim.ask(t.text, 'voz')
      if (r.error) return fail(r.error)
      showAnswer(r.reply, r.card, { voice: true })
    },
    [fail, showAnswer, settings]
  )

  const start = useCallback(async (follow = false) => {
    window.clearTimeout(hideTimer.current)
    window.clearTimeout(hoverTimer.current)
    stopSpeaking()
    window.jasmim.setBarFocusable(false)
    followRef.current = follow
    setFollowing(follow)
    setTranscript('')
    if (!follow) setReply('') // na escuta automática a pergunta dela fica visível
    setCard(undefined)
    setPhase('listening')
    const my = ++startToken.current
    ding()
    await new Promise((r) => window.setTimeout(r, 260))
    // × ou atalho durante o bipe (ainda sem gravador), ou outro start por cima: não grava
    if (my !== startToken.current) return
    try {
      recRef.current = await startRecording({
        onLevel: (l) => setLevels((prev) => [...prev.slice(1), l]),
        onDone: (blob, reason) => {
          recRef.current = null
          setLevels(Array(BARS).fill(0))
          if (reason === 'cancelado') return collapse(0)
          if (!blob) return fail('Não ouvi nada.')
          handleAudio(blob)
        }
      })
    } catch {
      fail('Sem acesso ao microfone.')
    }
  }, [collapse, fail, handleAudio])
  startRef.current = start

  /** × da barra: cancela a gravação, ou o início dela se ainda estiver no bipe. */
  const cancelListen = useCallback(() => {
    if (recRef.current) return recRef.current.cancel()
    startToken.current++
    setLevels(Array(BARS).fill(0))
    collapse(0)
  }, [collapse])

  const toggle = useCallback(() => {
    const p = phaseRef.current
    if (p === 'listening') {
      if (recRef.current) recRef.current.stop()
      else cancelListen()
    } else if (p === 'idle' || p === 'panel' || p === 'answer' || p === 'error') start()
  }, [start, cancelListen])

  useEffect(() => window.jasmim.onBarToggle(toggle), [toggle])
  useEffect(
    () =>
      window.jasmim.onBarAnnounce((text, expectReply) => {
        const p = phaseRef.current
        if (p === 'idle' || p === 'panel' || p === 'error') showAnswer(text, undefined, { expectReply: !!expectReply })
        else queue.current.push({ text, expectReply: !!expectReply })
      }),
    [showAnswer]
  )
  // Ficou livre: fala o próximo aviso da fila.
  useEffect(() => {
    if (phase !== 'idle' && phase !== 'panel') return
    const next = queue.current.shift()
    if (next) showAnswer(next.text, undefined, { expectReply: next.expectReply })
  }, [phase, showAnswer])

  // Áudio do celular sem chave Groq: transcreve aqui com o modelo offline.
  useEffect(
    () =>
      window.jasmim.onTranscribeRequest(async (audio, mime) => {
        const url = voiceRef.current.localUrl
        if (!url) return { text: '', error: 'Modelo de voz offline não está baixado.' }
        try {
          return { text: await transcribeLocal(url, new Blob([audio], { type: mime })) }
        } catch (e) {
          return { text: '', error: `Transcrição offline falhou: ${(e as Error).message}` }
        }
      }),
    []
  )

  // Wake word: liga/desliga conforme o ajuste e o nome da assistente.
  const assistantName = settings?.assistantName ?? ''
  useEffect(() => {
    if (!wake.on || !assistantName) {
      stopWake()
      return
    }
    setWakeError('')
    startWake(wake.url, assistantName, () => {
      const p = phaseRef.current
      if (p === 'idle' || p === 'panel' || p === 'error') startRef.current()
    }).catch((e) => setWakeError(String(e?.message ?? e)))
    return () => stopWake()
  }, [wake, assistantName])

  // Não escuta o próprio nome enquanto grava ou fala a resposta.
  useEffect(() => {
    if (phase === 'idle' || phase === 'panel' || phase === 'error') resumeWake()
    else pauseWake()
  }, [phase])

  // Painel ao passar o mouse: abre com um pequeno atraso (para não abrir sem querer) e fecha ao sair.
  const openPanel = (): void => {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => {
      if (phaseRef.current === 'idle') setPhase('panel')
    }, 220)
  }
  const closePanel = useCallback(() => {
    window.clearTimeout(hoverTimer.current)
    panelBusy.current = false
    window.jasmim.setBarFocusable(false)
    setPhase((p) => (p === 'panel' ? 'idle' : p))
  }, [])
  const leavePanel = (): void => {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => {
      if (!panelBusy.current) closePanel()
    }, 450)
  }
  const onBusy = useCallback((busy: boolean) => {
    panelBusy.current = busy
  }, [])
  const openApp = (page: Page): void => {
    closePanel()
    window.jasmim.openApp(page)
  }
  // Esc fecha o painel; perder o foco com o painel vazio também.
  useEffect(() => {
    if (phase !== 'panel') return
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') closePanel()
    }
    const blur = (): void => {
      if (!panelBusy.current) closePanel()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('blur', blur)
    }
  }, [phase, closePanel])

  if (!settings || !app) return <div />
  const name = settings.assistantName

  return (
    <div className="bar-stage">
      <div
        ref={boxRef}
        className={`pill pill--${phase}`}
        onMouseEnter={() => window.jasmim.setBarMouse(true)}
        onMouseLeave={() => window.jasmim.setBarMouse(false)}
      >
        {phase === 'idle' && (
          <button
            className="pill-idle"
            onClick={() => start()}
            onMouseEnter={openPanel}
            onMouseLeave={() => window.clearTimeout(hoverTimer.current)}
            title={wakeError ? `Wake word com erro: ${wakeError}` : undefined}
          >
            <span className="orb" />
            <span className="pill-name">{name}</span>
            {wake.on && !wakeError && <span className="wake-dot" title={`Ouvindo “Ei, ${name}”`} />}
            <kbd>{prettyKey(settings.hotkey)}</kbd>
          </button>
        )}

        {phase === 'panel' && (
          <div onMouseEnter={() => window.clearTimeout(hoverTimer.current)} onMouseLeave={leavePanel}>
            <BarPanel state={app} wakeOn={wake.on && !wakeError} onMic={() => start()} onOpen={openApp} onBusy={onBusy} />
          </div>
        )}

        {phase === 'listening' && (
          <div className={following && reply ? 'pill-listen' : undefined}>
          {following && reply && <div className="pill-said">{reply}</div>}
          <div className="pill-row">
            <span className="orb orb-live" />
            <div className="wave">
              {levels.map((l, i) => (
                <span key={i} style={{ transform: `scaleY(${0.15 + l * 0.85})` }} />
              ))}
            </div>
            <span className="pill-label">{following ? 'Pode responder…' : 'Ouvindo…'}</span>
            <button className="pill-x" onClick={cancelListen} aria-label="Cancelar">
              ×
            </button>
          </div>
          </div>
        )}

        {(phase === 'transcribing' || phase === 'thinking') && (
          <div className="pill-row">
            <span className="orb orb-think" />
            <span className="pill-text">{transcript || 'Transcrevendo…'}</span>
            <span className="dots">
              <i />
              <i />
              <i />
            </span>
          </div>
        )}

        {(phase === 'answer' || phase === 'error') && (
          <div className="pill-answer" onClick={() => window.jasmim.openApp('conversa')}>
            {transcript && <div className="pill-said">“{transcript}”</div>}
            <div className="pill-row">
              <span className={`orb ${phase === 'error' ? 'orb-error' : ''}`} />
              <span className="pill-reply">{reply}</span>
            </div>
            {card?.type === 'weather' && <WeatherCard card={card} />}
          </div>
        )}
      </div>
    </div>
  )
}
