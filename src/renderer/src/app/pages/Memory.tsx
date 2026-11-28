import { Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Memory, MemoryCategory } from '../../../../shared/types'
import type { PageProps } from '../App'

const CATS: { id: MemoryCategory; label: string; color: string }[] = [
  { id: 'pessoal', label: 'Pessoal', color: 'var(--accent)' },
  { id: 'trabalho', label: 'Trabalho', color: 'var(--sky)' },
  { id: 'saude', label: 'Saúde', color: 'var(--leaf)' },
  { id: 'gostos', label: 'Gostos', color: 'var(--rose)' },
  { id: 'rotina', label: 'Rotina', color: 'var(--violet)' },
  { id: 'outros', label: 'Outras coisas', color: 'var(--muted)' }
]

const short = (t: string, n = 26): string => (t.length > n ? t.slice(0, n - 1) + '…' : t)

function Graph({ memories, userName }: { memories: Memory[]; userName: string }): JSX.Element {
  const layout = useMemo(() => {
    const present = CATS.filter((c) => memories.some((m) => m.category === c.id))
    return present.map((c, i) => {
      const a = (i / present.length) * Math.PI * 2 - Math.PI / 2
      const cx = Math.cos(a) * 140
      const cy = Math.sin(a) * 120
      const items = memories.filter((m) => m.category === c.id)
      const spread = Math.min(Math.PI * 0.9, 0.42 * items.length)
      const leaves = items.map((m, j) => {
        const la = a + (items.length === 1 ? 0 : -spread / 2 + (spread * j) / (items.length - 1))
        return { m, x: cx + Math.cos(la) * 82, y: cy + Math.sin(la) * 70 }
      })
      return { c, cx, cy, leaves }
    })
  }, [memories])

  return (
    <svg className="graph" viewBox="-340 -215 680 430">
      {layout.map(({ c, cx, cy, leaves }) => (
        <g key={c.id}>
          <line x1={0} y1={0} x2={cx} y2={cy} className="edge" />
          {leaves.map(({ m, x, y }) => (
            <line key={m.id} x1={cx} y1={cy} x2={x} y2={y} className="edge edge-thin" />
          ))}
        </g>
      ))}
      {layout.map(({ c, cx, cy, leaves }) => (
        <g key={c.id}>
          {leaves.map(({ m, x, y }) => (
            <g key={m.id} className="leaf">
              <title>{m.text}</title>
              <circle cx={x} cy={y} r={4} fill={c.color} />
              {x > cx + 12 ? (
                <text x={x + 8} y={y + 4} textAnchor="start">{short(m.text)}</text>
              ) : x < cx - 12 ? (
                <text x={x - 8} y={y + 4} textAnchor="end">{short(m.text)}</text>
              ) : (
                <text x={x} y={y > cy ? y + 16 : y - 9} textAnchor="middle">{short(m.text)}</text>
              )}
            </g>
          ))}
          <circle cx={cx} cy={cy} r={7} fill={c.color} className="cat-node" />
          <text x={cx} y={cy - 13} textAnchor="middle" className="cat-label">
            {c.label}
          </text>
        </g>
      ))}
      <circle r={22} className="core-glow" />
      <circle r={10} className="core" />
      <text y={36} textAnchor="middle" className="cat-label">
        {userName}
      </text>
    </svg>
  )
}

export function MemoryPage({ state }: PageProps): JSX.Element {
  const [text, setText] = useState('')
  const [cat, setCat] = useState<MemoryCategory>('pessoal')

  async function add(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    if (!text.trim()) return
    await window.jasmim.addMemory(text, cat)
    setText('')
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>Memória</h2>
          <p className="muted">Tudo que a {state.settings.assistantName} sabe sobre você. Ela aprende sozinha conversando.</p>
        </div>
        <span className="chip">{state.memories.length} lembranças</span>
      </div>

      <div className="panel graph-panel">
        {state.memories.length ? (
          <Graph memories={state.memories} userName={state.settings.userName} />
        ) : (
          <p className="muted empty">Ainda vazia. Conte algo sobre você ou adicione abaixo.</p>
        )}
      </div>

      <form className="composer" onSubmit={add}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Guardar algo importante (ex.: minha namorada se chama Ana)" />
        <select value={cat} onChange={(e) => setCat(e.target.value as MemoryCategory)}>
          {CATS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <button className="btn btn-primary btn-icon" disabled={!text.trim()}>
          <Plus size={17} />
        </button>
      </form>

      <div className="list">
        {[...state.memories].reverse().map((m) => (
          <div key={m.id} className="list-item">
            <span className="dot" style={{ background: CATS.find((c) => c.id === m.category)?.color }} />
            <span className="grow">{m.text}</span>
            <span className="muted small">{CATS.find((c) => c.id === m.category)?.label}</span>
            <button className="btn btn-ghost btn-icon" onClick={() => window.jasmim.deleteMemory(m.id)} aria-label="Apagar">
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
