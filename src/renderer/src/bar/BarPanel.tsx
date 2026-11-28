import { Bell, Brain, Maximize2, Mic, Music2, Network, Pause, Play, Send, SkipBack, SkipForward, Smartphone } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { AppState, Page } from '../../../shared/types'
import { useNowPlaying } from '../components/NowPlaying'

interface Props {
  state: AppState
  wakeOn: boolean
  onMic(): void
  onOpen(page: Page): void
  /** Avisa a barra se o painel deve continuar aberto (digitando / enviando). */
  onBusy(busy: boolean): void
}

const hhmm = (): string => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export function BarPanel({ state, wakeOn, onMic, onOpen, onBusy }: Props): JSX.Element {
  const s = state.settings
  const media = useNowPlaying()
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [clock, setClock] = useState(hhmm())
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const recent = state.history.slice(-6)
  const pending = state.reminders.filter((r) => !r.done).length

  useEffect(() => {
    const id = window.setInterval(() => setClock(hhmm()), 15_000)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [recent.length, sending])
  useEffect(() => onBusy(sending || text.length > 0), [sending, text, onBusy])

  // A barra não rouba o foco de quem está trabalhando: só vira "focável" quando você clica para digitar.
  const grabFocus = (): void => {
    window.jasmim.setBarFocusable(true)
    window.setTimeout(() => inputRef.current?.focus(), 60)
  }

  async function send(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    const t = text.trim()
    if (!t || sending) return
    setText('')
    setError('')
    setSending(true)
    const r = await window.jasmim.ask(t, 'texto')
    setSending(false)
    if (r.error) setError(r.error)
  }

  return (
    <div className="panel-bar">
      <div className="pb-head">
        <span className="orb" />
        <div className="pb-title">
          <strong>{s.assistantName}</strong>
          <span>{wakeOn ? `Diga “Ei, ${s.assistantName}”` : 'Escreva ou aperte o microfone'}</span>
        </div>
        <span className="pb-clock">{clock}</span>
        <button className="pb-icon" onClick={() => onOpen('inicio')} title="Abrir o app (grudado no topo)">
          <Maximize2 size={15} />
        </button>
        <button className="pb-icon pb-mic" onClick={onMic} title="Falar">
          <Mic size={16} />
        </button>
      </div>

      <div className="pb-body">
        <div className="pb-chat" ref={listRef}>
          {recent.length === 0 && !sending && <p className="pb-empty">Nenhuma conversa ainda. Diga oi!</p>}
          {recent.map((m) => (
            <div key={m.id} className={`pb-msg pb-${m.role}`}>
              {m.content}
            </div>
          ))}
          {sending && (
            <div className="pb-msg pb-assistant">
              <span className="dots">
                <i />
                <i />
                <i />
              </span>
            </div>
          )}
          {error && <div className="pb-error">{error}</div>}
        </div>

        <div className="pb-media">
          <div className="pb-art" style={media?.art ? { backgroundImage: `url("${media.art}")` } : undefined}>
            {!media?.art && <Music2 size={20} />}
          </div>
          <div className="pb-media-meta">
            <strong>{media?.title ?? 'Nada tocando'}</strong>
            <span>{media ? `${media.artist}${media.app ? ' · ' + media.app : ''}` : 'Dê play em algum player'}</span>
          </div>
          {media && (
            <div className="pb-controls">
              <button onClick={() => window.jasmim.mediaControl('prev')} aria-label="Anterior">
                <SkipBack size={16} />
              </button>
              <button className="pb-play" onClick={() => window.jasmim.mediaControl('toggle')} aria-label="Tocar ou pausar">
                {media.playing ? <Pause size={18} /> : <Play size={18} />}
              </button>
              <button onClick={() => window.jasmim.mediaControl('next')} aria-label="Próxima">
                <SkipForward size={16} />
              </button>
            </div>
          )}
        </div>
      </div>

      <form className="pb-input" onSubmit={send}>
        <input
          ref={inputRef}
          value={text}
          onMouseDown={grabFocus}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setText('')}
          placeholder={`Escreva ou fale com ${s.assistantName}…`}
        />
        <button className="pb-send" disabled={!text.trim() || sending} aria-label="Enviar">
          <Send size={15} />
        </button>
      </form>

      <div className="pb-tiles">
        <button onClick={() => onOpen('lembretes')}>
          <Bell size={15} />
          <strong>{pending}</strong>
          <span>lembretes</span>
        </button>
        <button onClick={() => onOpen('memoria')}>
          <Network size={15} />
          <strong>{state.memories.length}</strong>
          <span>memórias</span>
        </button>
        <button onClick={() => onOpen('cerebro')}>
          <Brain size={15} />
          <strong>{state.brainReady ? 'ok' : '—'}</strong>
          <span>cérebro</span>
        </button>
        <button onClick={() => onOpen('celular')}>
          <Smartphone size={15} />
          <strong>{s.companionEnabled ? 'on' : 'off'}</strong>
          <span>celular</span>
        </button>
      </div>
    </div>
  )
}
