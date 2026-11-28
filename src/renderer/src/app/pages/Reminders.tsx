import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { PageProps } from '../App'

const when = (at: number): string =>
  new Date(at).toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })

export function Reminders({ state }: PageProps): JSX.Element {
  const [text, setText] = useState('')
  const [minutes, setMinutes] = useState(15)
  const pending = state.reminders.filter((r) => !r.done)
  const done = state.reminders.filter((r) => r.done).slice(-10).reverse()

  async function add(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    if (!text.trim()) return
    await window.jasmim.addReminder(text, minutes)
    setText('')
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>Lembretes</h2>
          <p className="muted">Peça por voz (“me lembra de… daqui 20 minutos”) ou crie aqui.</p>
        </div>
      </div>

      <form className="composer" onSubmit={add}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Do que lembrar?" />
        <label className="inline">
          em
          <input type="number" min={1} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="num" />
          min
        </label>
        <button className="btn btn-primary btn-icon" disabled={!text.trim()}>
          <Plus size={17} />
        </button>
      </form>

      <h4 className="section-label">Pendentes</h4>
      <div className="list">
        {pending.length === 0 && <p className="muted">Nenhum lembrete pendente.</p>}
        {pending.map((r) => (
          <div key={r.id} className="list-item">
            <span className="dot" style={{ background: 'var(--accent)' }} />
            <span className="grow">{r.text}</span>
            <span className="muted small">{when(r.at)}</span>
            <button className="btn btn-ghost btn-icon" onClick={() => window.jasmim.deleteReminder(r.id)} aria-label="Apagar">
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>

      {done.length > 0 && (
        <>
          <h4 className="section-label">Já avisados</h4>
          <div className="list faded">
            {done.map((r) => (
              <div key={r.id} className="list-item">
                <span className="grow">{r.text}</span>
                <span className="muted small">{when(r.at)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
