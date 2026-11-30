import { FolderOpen, Plus, RefreshCw, Send, Square, SquareTerminal, Trash2, Wrench } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CodeEnvInfo, CodeMsg, CodePermission, CodeSession, NewCodeSession } from '../../../../shared/types'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import type { PageProps } from '../App'

const MODELS = [
  { id: 'haiku', label: 'Haiku · rápido' },
  { id: 'sonnet', label: 'Sonnet · equilibrado' },
  { id: 'opus', label: 'Opus · mais capaz' }
]

const PERMS: { id: CodePermission; label: string; hint: string }[] = [
  { id: 'plan', label: 'Só planejar', hint: 'Lê o código e propõe, sem alterar nada.' },
  { id: 'acceptEdits', label: 'Editar arquivos', hint: 'Altera o código; comandos só os liberados em Ajustes.' },
  { id: 'bypassPermissions', label: 'Tudo liberado', hint: 'Roda qualquer comando sem perguntar. Ideal dentro do WSL.' }
]

export function Code(_props: PageProps): JSX.Element {
  const [list, setList] = useState<CodeSession[]>([])
  const [envs, setEnvs] = useState<CodeEnvInfo | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const refresh = useCallback(() => window.jasmim.codeList().then(setList), [])
  useEffect(() => {
    refresh()
    window.jasmim.codeEnvs().then(setEnvs)
    return window.jasmim.onCodeUpdate(refresh)
  }, [refresh])
  useEffect(
    () =>
      window.jasmim.onCodeSelect((id) => {
        setCreating(false)
        setSelected(id)
        refresh()
      }),
    [refresh]
  )
  useEffect(() => {
    if (!selected && list.length && !creating) setSelected(list[0].id)
  }, [list, selected, creating])

  const current = list.find((s) => s.id === selected) ?? null

  return (
    <div className="code">
      <aside className="code-list">
        <button
          className="btn btn-primary code-new"
          onClick={() => {
            setCreating(true)
            setSelected(null)
          }}
        >
          <Plus size={15} /> Nova conversa
        </button>
        {list.map((s) => (
          <button
            key={s.id}
            className={`code-item ${s.id === selected ? 'code-item-on' : ''}`}
            onClick={() => {
              setCreating(false)
              setSelected(s.id)
            }}
          >
            <span
              className={`code-dot ${s.running ? 'code-dot-run' : s.pending ? 'code-dot-pending' : ''}`}
              title={s.running ? 'Trabalhando' : s.pending ? `Pendente: ${s.pending}` : undefined}
            />
            <span className="code-item-main">
              <strong>{s.title}</strong>
              <span>
                {s.kind === 'browser' ? 'Automações no navegador' : s.env === 'wsl' ? `WSL · ${s.distro}` : 'Windows'} · {s.model}
              </span>
            </span>
          </button>
        ))}
        {!list.length && !creating && <p className="muted small">Nenhuma conversa de código ainda.</p>}
      </aside>

      <section className="code-main">
        {creating || !current ? (
          <NewSession
            envs={envs}
            onRefreshEnvs={() => {
              setEnvs(null)
              window.jasmim.codeEnvs(true).then(setEnvs)
            }}
            onCreated={(s) => {
              setCreating(false)
              setSelected(s.id)
              refresh()
            }}
            onCancel={list.length ? () => setCreating(false) : undefined}
          />
        ) : (
          <SessionView
            key={current.id}
            s={current}
            onDeleted={() => {
              // tira da lista na hora; se não, a seleção automática escolhia de novo a conversa apagada
              setList((l) => l.filter((x) => x.id !== current.id))
              setSelected(null)
              refresh()
            }}
          />
        )}
      </section>
    </div>
  )
}

// ---------- nova conversa ----------

function NewSession(p: {
  envs: CodeEnvInfo | null
  onRefreshEnvs(): void
  onCreated(s: CodeSession): void
  onCancel?: () => void
}): JSX.Element {
  const [form, setForm] = useState<NewCodeSession>({ title: '', env: 'wsl', distro: '', dir: '', model: 'sonnet', permission: 'bypassPermissions' })
  const [error, setError] = useState('')
  const [missingDir, setMissingDir] = useState(false)
  const [busy, setBusy] = useState(false)
  const envs = p.envs

  // Escolhe o ambiente padrão quando a detecção termina: WSL (tudo liberado) se existir, senão Windows.
  useEffect(() => {
    if (!envs) return
    setForm((f) => {
      if (f.distro || f.env === 'windows') return f
      const d = envs.distros.find((x) => x.claude) ?? envs.distros[0]
      return d ? { ...f, env: 'wsl', distro: d.name, permission: 'bypassPermissions' } : { ...f, env: 'windows', permission: 'acceptEdits' }
    })
  }, [envs])

  const set = (patch: Partial<NewCodeSession>): void => {
    setForm((f) => ({ ...f, ...patch }))
    setMissingDir(false)
  }
  const distro = envs?.distros.find((d) => d.name === form.distro)
  const envMissing = form.env === 'windows' ? envs && !envs.windowsClaude : distro && !distro.claude

  async function pick(): Promise<void> {
    const dir = await window.jasmim.pickFolder()
    if (!dir) return
    // \\wsl.localhost\Ubuntu\home\eu\app  ->  /home/eu/app (mais rápido que /mnt/c dentro do WSL)
    const m = dir.match(/^\\\\wsl(?:\.localhost|\$)\\([^\\]+)(\\.*)?$/i)
    if (m) set({ env: 'wsl', distro: m[1], dir: (m[2] ?? '/').replace(/\\/g, '/'), permission: 'bypassPermissions' })
    else set({ dir })
  }

  async function create(createDir = false): Promise<void> {
    setError('')
    if (!form.dir.trim()) return setError('Escolha a pasta do projeto.')
    if (form.env === 'wsl' && !form.distro) return setError('Escolha a distro do WSL.')
    const input = { ...form, dir: form.dir.trim() }
    setBusy(true)
    try {
      // Pasta que ainda não existe: pergunta antes de criar, em vez de rodar o Claude no lugar errado.
      if (!createDir && !(await window.jasmim.codeDirExists(input))) return setMissingDir(true)
      p.onCreated(await window.jasmim.codeCreate(input, createDir))
    } catch (e) {
      setMissingDir(false) // fecha o popup para o erro aparecer no formulário
      setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page code-form">
      <div className="page-head">
        <div>
          <h2>Nova conversa de código</h2>
          <p className="muted">O Claude Code da sua máquina trabalha numa pasta de projeto. Você escolhe onde ele roda e o quanto pode fazer.</p>
        </div>
      </div>

      <h4 className="section-label">Onde o Claude roda</h4>
      {!envs ? (
        <p className="muted">Detectando Windows e WSL…</p>
      ) : (
        <div className="modes">
          {envs.distros.map((d) => (
            <button
              key={d.name}
              className={`mode ${form.env === 'wsl' && form.distro === d.name ? 'mode-on' : ''}`}
              onClick={() => set({ env: 'wsl', distro: d.name, permission: 'bypassPermissions' })}
            >
              <strong>
                WSL · {d.name} {d.claude ? <em className="badge badge-ok">Claude ok</em> : <em className="badge">sem Claude</em>}
              </strong>
              <span>Ambiente isolado de desenvolvimento. Bom para deixar tudo liberado.</span>
            </button>
          ))}
          <button
            className={`mode ${form.env === 'windows' ? 'mode-on' : ''}`}
            onClick={() => set({ env: 'windows', permission: 'acceptEdits' })}
          >
            <strong>
              Windows {envs.windowsClaude ? <em className="badge badge-ok">Claude ok</em> : <em className="badge">sem Claude</em>}
            </strong>
            <span>Direto no seu PC. Melhor liberar só o necessário.</span>
          </button>
        </div>
      )}

      {envMissing && (
        <div className="status status-warn">
          !
          <div>
            <strong>O Claude Code não está instalado {form.env === 'wsl' ? `no ${form.distro}` : 'no Windows'}</strong>
            <span>
              {form.env === 'wsl'
                ? 'Clique em instalar: abre um terminal no WSL que instala e pede o login. Depois volte e clique em verificar.'
                : 'Instale em claude.com/claude-code, faça login e clique em verificar.'}
            </span>
          </div>
          <div className="row" style={{ marginLeft: 'auto' }}>
            {form.env === 'wsl' && (
              <button className="btn" onClick={() => window.jasmim.codeInstallWsl(form.distro!)}>
                Instalar no WSL
              </button>
            )}
            <button className="btn btn-ghost" onClick={p.onRefreshEnvs}>
              <RefreshCw size={14} /> Verificar
            </button>
          </div>
        </div>
      )}

      <div className="panel form-grid">
        <label style={{ gridColumn: '1 / -1' }}>
          Pasta do projeto
          <div className="row">
            <input
              className="grow"
              value={form.dir}
              onChange={(e) => set({ dir: e.target.value })}
              placeholder={form.env === 'wsl' ? '/home/voce/projetos/app  ou  D:\\GitHub\\app' : 'D:\\GitHub\\meu-app'}
            />
            <button className="btn" onClick={pick}>
              <FolderOpen size={15} /> Escolher
            </button>
          </div>
          {form.env === 'wsl' && (
            <span className="muted small">
              Dica: projetos dentro do Linux (/home/…) são bem mais rápidos no WSL que os do Windows (/mnt/d/…).
            </span>
          )}
        </label>
        <label>
          Nome da conversa
          <input value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="ex.: loja – tela de login" />
        </label>
        <label>
          Modelo (dá para trocar a qualquer momento)
          <select value={form.model} onChange={(e) => set({ model: e.target.value })}>
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label style={{ gridColumn: '1 / -1' }}>
          Permissões
          <select value={form.permission} onChange={(e) => set({ permission: e.target.value as CodePermission })}>
            {PERMS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label} — {x.hint}
              </option>
            ))}
          </select>
          {form.env === 'windows' && form.permission === 'bypassPermissions' && (
            <span className="error small">Atenção: no Windows, “tudo liberado” deixa o Claude rodar qualquer comando no seu PC.</span>
          )}
        </label>
      </div>

      {error && <p className="error">{error}</p>}
      {missingDir && (
        <ConfirmDialog
          title="Criar a pasta do projeto?"
          icon="folder"
          confirmLabel="Criar pasta"
          cancelLabel="Agora não"
          busy={busy}
          onConfirm={() => create(true)}
          onCancel={() => setMissingDir(false)}
        >
          <p>
            A pasta <code className="code-inline">{form.dir.trim()}</code> ainda não existe{' '}
            {form.env === 'wsl' ? `no ${form.distro}` : 'no Windows'}.
          </p>
          <p>Quer que eu crie e já abra a conversa nela?</p>
        </ConfirmDialog>
      )}
      <div className="row">
        <button className="btn btn-primary" disabled={busy || missingDir} onClick={() => create()}>
          {busy ? 'Verificando…' : 'Criar conversa'}
        </button>
        {p.onCancel && (
          <button className="btn btn-ghost" onClick={p.onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </div>
  )
}

// ---------- conversa ----------

/** **negrito** e `código` dentro do texto; o resto fica como veio. */
function inline(text: string): (string | JSX.Element)[] {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/).map((t, i) => {
    if (t.startsWith('**') && t.endsWith('**') && t.length > 4) return <strong key={i}>{t.slice(2, -2)}</strong>
    if (t.startsWith('`') && t.endsWith('`') && t.length > 2) return <code key={i} className="code-inline">{t.slice(1, -1)}</code>
    return t
  })
}

function renderText(text: string): JSX.Element[] {
  // blocos ``` viram <pre>; o resto, texto com negrito e código inline
  return text.split(/```/).map((part, i) =>
    i % 2 ? (
      <pre key={i} className="code-block">
        {part.replace(/^[\w+-]*\n/, '')}
      </pre>
    ) : (
      <span key={i} className="code-text">
        {inline(part.replace(/^#{1,6} /gm, ''))}
      </span>
    )
  )
}

function Msg({ m }: { m: CodeMsg }): JSX.Element {
  if (m.role === 'user') return <div className="cmsg cmsg-user">{m.text}</div>
  if (m.role === 'tool')
    return (
      <div className="cmsg-tool">
        <Wrench size={12} /> {m.text}
      </div>
    )
  if (m.role === 'result') {
    const extra = [
      m.durationMs ? `${Math.round(m.durationMs / 1000)}s` : '',
      m.costUsd ? `US$ ${m.costUsd.toFixed(3)}` : '',
      m.model ?? ''
    ].filter(Boolean)
    return (
      <div className="cmsg-result">
        ✓ {m.text}
        {extra.length > 0 && ` · ${extra.join(' · ')}`}
      </div>
    )
  }
  if (m.role === 'error') return <div className="cmsg-error">{m.text}</div>
  return <div className="cmsg cmsg-assistant">{renderText(m.text)}</div>
}

function SessionView({ s, onDeleted }: { s: CodeSession; onDeleted(): void }): JSX.Element {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const lastTool = useMemo(() => (s.running ? [...s.messages].reverse().find((m) => m.role === 'tool')?.text : undefined), [s])

  // Rola só a lista de mensagens: scrollIntoView também rolava a janela inteira para o lado e escondia o menu.
  useEffect(() => {
    const el = listRef.current
    el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [s.messages.length, s.running])

  async function send(): Promise<void> {
    const t = text.trim()
    if (!t || s.running) return
    setText('')
    setError('')
    await window.jasmim.codeSend(s.id, t)
  }

  return (
    <div className="code-session">
      <header className="code-head">
        <div className="grow">
          <strong>{s.title}</strong>
          <span className="muted small code-path">
            {s.env === 'wsl' ? `WSL ${s.distro} · ` : ''}
            {s.dir}
          </span>
        </div>
        <select value={s.model} onChange={(e) => window.jasmim.codeUpdate(s.id, { model: e.target.value })} title="Modelo">
          {MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <select
          value={s.permission}
          onChange={(e) => window.jasmim.codeUpdate(s.id, { permission: e.target.value as CodePermission })}
          title="Permissões"
        >
          {PERMS.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        <button
          className="btn"
          title="Abrir a pasta do projeto no Explorer"
          onClick={async () => {
            const r = await window.jasmim.codeOpenFolder(s.id)
            setError(r.error ?? '')
          }}
        >
          <FolderOpen size={15} /> Pasta
        </button>
        <button
          className="btn"
          title="Continuar esta conversa no Windows Terminal"
          onClick={async () => {
            const r = await window.jasmim.codeOpenTerminal(s.id)
            setError(r.error ?? '')
          }}
        >
          <SquareTerminal size={15} /> Terminal
        </button>
        <button
          className="btn btn-ghost btn-icon"
          title="Apagar conversa (não apaga arquivos)"
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2 size={15} />
        </button>
      </header>

      {confirmDelete && (
        <ConfirmDialog
          title="Apagar esta conversa?"
          tone="danger"
          confirmLabel="Apagar conversa"
          busy={deleting}
          onConfirm={async () => {
            setDeleting(true)
            await window.jasmim.codeDelete(s.id)
            onDeleted()
          }}
          onCancel={() => setConfirmDelete(false)}
        >
          <p>
            A conversa <strong>{s.title}</strong> e o histórico dela somem do app
            {s.running ? ', e o que o Claude está fazendo agora é interrompido' : ''}.
          </p>
          <p>Os arquivos do projeto não são tocados.</p>
        </ConfirmDialog>
      )}

      <div className="code-msgs" ref={listRef}>
        {s.messages.length === 0 && (
          <div className="empty muted">
            <p>Peça algo para o Claude neste projeto.</p>
            <p className="small">
              Por voz também funciona: “Ei, Jasmim, pede pro Claude {s.title ? `no ${s.title} ` : ''}criar os testes do login”.
            </p>
          </div>
        )}
        {s.messages.map((m) => (
          <Msg key={m.id} m={m} />
        ))}
        {s.running && (
          <div className="cmsg-working">
            <span className="dots">
              <i />
              <i />
              <i />
            </span>
            {lastTool ?? 'Claude pensando…'}
          </div>
        )}
      </div>

      {error && <p className="error small">{error}</p>}
      <div className="code-composer">
        <textarea
          value={text}
          rows={3}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
          placeholder={s.running ? 'O Claude está trabalhando…' : `Mensagem para o Claude (${s.model}). Enter envia, Shift+Enter quebra linha.`}
          disabled={s.running}
        />
        {s.running ? (
          <button className="btn code-stop" onClick={() => window.jasmim.codeStop(s.id)}>
            <Square size={14} /> Parar
          </button>
        ) : (
          <button className="btn btn-primary" onClick={send} disabled={!text.trim()}>
            <Send size={15} /> Enviar
          </button>
        )}
      </div>
    </div>
  )
}
