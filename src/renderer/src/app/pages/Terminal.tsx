import { FitAddon } from '@xterm/addon-fit'
import { Terminal as XTerm } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { Plus, Server, SquareTerminal, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CodeEnvInfo, NewTerminal, TerminalInfo } from '../../../../shared/types'
import type { PageProps } from '../App'

/**
 * Terminais de verdade dentro do app. A voz abre e digita neles ("ei Jasmim, digita ls e envia");
 * aqui você vê e também digita pelo teclado.
 */
export function TerminalPage({ state }: PageProps): JSX.Element {
  const [list, setList] = useState<TerminalInfo[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [envs, setEnvs] = useState<CodeEnvInfo | null>(null)
  const [hosts, setHosts] = useState<string[]>([])
  const [sshHost, setSshHost] = useState('')
  const [error, setError] = useState('')

  const refresh = useCallback(
    (focus?: string) =>
      window.jasmim.termList().then((l) => {
        setList(l)
        setSelected((cur) => (focus && l.some((t) => t.id === focus) ? focus : cur && l.some((t) => t.id === cur) ? cur : l.at(-1)?.id ?? null))
      }),
    []
  )
  useEffect(() => {
    refresh()
    window.jasmim.codeEnvs().then(setEnvs)
    window.jasmim.sshHosts().then(setHosts)
    return window.jasmim.onTermChange((focus) => refresh(focus))
  }, [refresh])

  const open = async (t: NewTerminal): Promise<void> => {
    setError('')
    try {
      const info = await window.jasmim.termCreate(t)
      await refresh(info.id)
    } catch (e) {
      setError(String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
    }
  }

  const current = list.find((t) => t.id === selected) ?? null
  const name = state.settings.assistantName

  return (
    <div className="code term-page">
      <aside className="code-list">
        {state.platform === 'win32' && (
          <button className="btn btn-primary code-new" onClick={() => open({ kind: 'windows' })}>
            <Plus size={15} /> PowerShell
          </button>
        )}
        {envs?.distros.map((d) => (
          <button key={d.name} className="btn code-new" onClick={() => open({ kind: 'wsl', distro: d.name })}>
            <SquareTerminal size={15} /> WSL {d.name}
          </button>
        ))}
        <form
          className="term-ssh"
          onSubmit={(e) => {
            e.preventDefault()
            if (sshHost.trim()) open({ kind: 'ssh', host: sshHost.trim() })
          }}
        >
          <input list="ssh-hosts" placeholder="SSH: usuario@host" value={sshHost} onChange={(e) => setSshHost(e.target.value)} />
          <datalist id="ssh-hosts">
            {hosts.map((h) => (
              <option key={h} value={h} />
            ))}
          </datalist>
          <button className="btn" type="submit" title="Conectar" disabled={!sshHost.trim()}>
            <Server size={15} />
          </button>
        </form>
        {error && <p className="error small">{error}</p>}

        <div className="term-sep" />
        {list.map((t) => (
          <div key={t.id} className={`code-item ${t.id === selected ? 'code-item-on' : ''}`} onClick={() => setSelected(t.id)}>
            <span className={`code-dot ${t.alive ? 'code-dot-run' : ''}`} />
            <span className="code-item-main">
              <strong>{t.title}</strong>
              <span>{t.alive ? 'aberto' : 'terminou'}</span>
            </span>
            <button
              className="term-close"
              title="Fechar"
              onClick={(e) => {
                e.stopPropagation()
                window.jasmim.termClose(t.id)
              }}
            >
              <X size={13} />
            </button>
          </div>
        ))}
        {!list.length && (
          <p className="muted small">
            Nenhum terminal. Abra aqui ou fale “Ei, {name}, abre um terminal”, depois “digita git status e envia”.
          </p>
        )}
      </aside>
      <section className="code-main">{current ? <TermView key={current.id} term={current} /> : <TermEmpty name={name} />}</section>
    </div>
  )
}

function TermEmpty({ name }: { name: string }): JSX.Element {
  return (
    <div className="page">
      <h2>Terminal por voz</h2>
      <p className="muted">Exemplos:</p>
      <ul className="term-examples muted">
        <li>“Ei, {name}, abre um terminal no WSL”</li>
        <li>“Digita npm install e envia”</li>
        <li>“Aperta control C”</li>
        <li>“Acessa o servidor produção” (usa o seu ~/.ssh/config)</li>
        <li>“O que apareceu no terminal?”</li>
      </ul>
      <p className="muted small">
        Comandos que apagam ou derrubam coisas (rm -rf, sudo, git push --force…) ela só digita depois de você confirmar. Para SSH,
        prefira chaves: senha falada passa pela transcrição.
      </p>
    </div>
  )
}

function TermView({ term }: { term: TerminalInfo }): JSX.Element {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const css = getComputedStyle(document.documentElement)
    const xterm = new XTerm({
      fontFamily: 'Cascadia Mono, Consolas, ui-monospace, monospace',
      fontSize: 13,
      cursorBlink: true,
      scrollback: 5000,
      theme: {
        background: '#0a0c0b',
        foreground: css.getPropertyValue('--text').trim() || '#ece8dd',
        cursor: css.getPropertyValue('--accent').trim() || '#f2d98d',
        selectionBackground: 'rgba(242, 217, 141, 0.25)'
      }
    })
    const fit = new FitAddon()
    xterm.loadAddon(fit)
    xterm.open(el)
    let disposed = false
    const doFit = (): void => {
      if (disposed || !el.clientWidth) return
      try {
        fit.fit()
        window.jasmim.termResize(term.id, xterm.cols, xterm.rows)
      } catch {
        /* ainda sem tamanho */
      }
    }
    // redesenha o que já saiu e depois acompanha ao vivo
    window.jasmim.termBuffer(term.id).then((buf) => {
      if (disposed) return
      xterm.write(buf)
      doFit()
      xterm.focus()
    })
    const offData = window.jasmim.onTermData((id, data) => id === term.id && xterm.write(data))
    const input = xterm.onData((d) => window.jasmim.termWrite(term.id, d))
    const ro = new ResizeObserver(doFit)
    ro.observe(el)
    return () => {
      disposed = true
      ro.disconnect()
      offData()
      input.dispose()
      xterm.dispose()
    }
  }, [term.id])

  return (
    <div className="term-wrap">
      <div className="code-head">
        <div className="grow">
          <strong>{term.title}</strong>
          <span className="muted small">{term.alive ? 'Digite aqui ou dite pela voz' : 'O processo terminou'}</span>
        </div>
      </div>
      <div className="term-box" ref={box} />
    </div>
  )
}
