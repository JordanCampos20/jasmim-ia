import { MessageSquarePlus, Mic, Send, Trash2 } from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { WeatherCard } from '../../components/WeatherCard'
import type { PageProps } from '../App'

export function Chat({ state }: PageProps): JSX.Element {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  /** Há mensagens no contexto atual (senão, "Nova conversa" não muda nada). */
  const hasCurrent = state.history.some((m) => m.at >= state.contextStart)

  useEffect(() => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end', inline: 'nearest' }), [state.history.length, sending])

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
    <div className="page chat">
      <div className="page-head">
        <h2>Conversa</h2>
        {state.history.length > 0 && (
          <div className="row">
            <button
              className="btn btn-ghost"
              disabled={!hasCurrent}
              onClick={() => window.jasmim.newConversation()}
              title={`A ${state.settings.assistantName} esquece o contexto atual; o histórico continua aqui. Também dá para dizer "nova conversa".`}
            >
              <MessageSquarePlus size={15} /> Nova conversa
            </button>
            <button className="btn btn-ghost" onClick={() => window.jasmim.clearHistory()}>
              <Trash2 size={15} /> Limpar
            </button>
          </div>
        )}
      </div>
      <div className="messages">
        {state.history.length === 0 && <p className="muted empty">Diga algo pela barra ou escreva aqui embaixo.</p>}
        {state.history.map((m, i) => {
          const old = m.at < state.contextStart
          const startsContext = !old && i > 0 && state.history[i - 1].at < state.contextStart
          return (
            <Fragment key={m.id}>
              {startsContext && <div className="ctx-divider">conversa nova</div>}
              <div className={`msg msg-${m.role}${old ? ' msg-old' : ''}`}>
                <div className="bubble">
                  {m.source === 'voz' && <Mic size={12} className="msg-mic" />}
                  {m.content}
                </div>
                {m.card?.type === 'weather' && <WeatherCard card={m.card} />}
              </div>
            </Fragment>
          )
        })}
        {!hasCurrent && state.history.length > 0 && <div className="ctx-divider">conversa nova</div>}
        {sending && (
          <div className="msg msg-assistant">
            <div className="bubble">
              <span className="dots">
                <i />
                <i />
                <i />
              </span>
            </div>
          </div>
        )}
        {error && <p className="error">{error}</p>}
        <div ref={endRef} />
      </div>
      <form className="composer" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva uma mensagem…" autoFocus />
        <button type="button" className="btn btn-icon" onClick={() => window.jasmim.listen()} title="Falar">
          <Mic size={17} />
        </button>
        <button type="submit" className="btn btn-primary btn-icon" disabled={!text.trim() || sending}>
          <Send size={17} />
        </button>
      </form>
    </div>
  )
}
