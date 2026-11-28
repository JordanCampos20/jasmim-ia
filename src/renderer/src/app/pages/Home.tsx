import { Bell, Brain, Mic, Network } from 'lucide-react'
import { NowPlaying } from '../../components/NowPlaying'
import type { PageProps } from '../App'

const prettyKey = (k: string): string => k.replace('Control', 'Ctrl').replace(/\+/g, ' + ')

function greeting(): string {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

export function Home({ state, go }: PageProps): JSX.Element {
  const { settings: s } = state
  const pending = state.reminders.filter((r) => !r.done)
  const steps = [
    { done: state.brainReady, label: 'Conectar um cérebro', page: 'cerebro' as const },
    { done: state.voiceReady, label: 'Ativar a voz (chave Groq)', page: 'cerebro' as const },
    { done: s.userName !== 'você', label: 'Dizer seu nome', page: 'config' as const },
    { done: state.memories.length > 0, label: 'Ensinar algo sobre você', page: 'memoria' as const }
  ]
  const pct = Math.round((steps.filter((x) => x.done).length / steps.length) * 100)
  const last = state.history.filter((m) => m.role === 'assistant').at(-1)

  return (
    <div className="page">
      <section className="hero">
        <div>
          <h1>
            {greeting()}, {s.userName}!
          </h1>
          <p className="muted">
            Fale com a {s.assistantName} apertando <kbd>{prettyKey(s.hotkey)}</kbd>
            {!state.hotkeyOk && <span className="warn"> (atalho indisponível, troque em Ajustes)</span>}
          </p>
          <div className="row">
            <button className="btn btn-primary" onClick={() => window.jasmim.listen()}>
              <Mic size={16} /> Falar agora
            </button>
            <button className="btn" onClick={() => go('conversa')}>
              Conversar
            </button>
          </div>
        </div>
        <div className="ring" style={{ ['--p' as string]: pct }}>
          <span>{pct}%</span>
          <small>configurado</small>
        </div>
      </section>

      <NowPlaying />

      {pct < 100 && (
        <section className="panel">
          <h3>Falta pouco</h3>
          {steps
            .filter((x) => !x.done)
            .map((x) => (
              <button key={x.label} className="todo" onClick={() => go(x.page)}>
                <span className="todo-dot" /> {x.label} <span className="muted">→</span>
              </button>
            ))}
        </section>
      )}

      <section className="grid4">
        <button className="tile" onClick={() => go('cerebro')}>
          <Brain size={20} />
          <strong>Cérebro</strong>
          <span className="muted">{state.brainReady ? modeLabel(s.brainMode) : 'não conectado'}</span>
        </button>
        <button className="tile" onClick={() => go('config')}>
          <Mic size={20} />
          <strong>Voz</strong>
          <span className="muted">{state.voiceReady ? `atalho ${prettyKey(s.hotkey)}` : 'precisa da chave Groq'}</span>
        </button>
        <button className="tile" onClick={() => go('memoria')}>
          <Network size={20} />
          <strong>Memória</strong>
          <span className="muted">{state.memories.length} lembranças</span>
        </button>
        <button className="tile" onClick={() => go('lembretes')}>
          <Bell size={20} />
          <strong>Lembretes</strong>
          <span className="muted">{pending.length} pendentes</span>
        </button>
      </section>

      <section className="split">
        <div className="panel">
          <h3>Experimente dizer</h3>
          <ul className="examples">
            <li>“Toca AC/DC no Spotify”</li>
            <li>“Qual a previsão do tempo pra hoje?”</li>
            <li>“Me lembra de beber água daqui 30 minutos”</li>
            <li>“Minha namorada se chama Ana”</li>
            <li>“Abaixa o volume”</li>
          </ul>
        </div>
        <div className="panel">
          <h3>Última resposta</h3>
          {last ? <p>{last.content}</p> : <p className="muted">Nada ainda. Aperte o atalho e diga oi.</p>}
        </div>
      </section>
    </div>
  )
}

export const modeLabel = (m: string): string =>
  m === 'auto' ? 'Automático grátis' : m === 'local' ? 'No meu PC' : 'Eu escolho'
