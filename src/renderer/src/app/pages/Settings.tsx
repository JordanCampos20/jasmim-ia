import { Volume2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ClaudeSyncReport, CodeEnvInfo, Settings } from '../../../../shared/types'
import type { PageProps } from '../App'

const VOICES = [
  { id: 'pt-BR-FranciscaNeural', label: 'Francisca (feminina)' },
  { id: 'pt-BR-ThalitaMultilingualNeural', label: 'Thalita (feminina, mais expressiva)' },
  { id: 'pt-BR-AntonioNeural', label: 'Antonio (masculina)' }
]

const KOKORO_VOICES = [
  { id: 'pf_dora', label: 'Dora (feminina)' },
  { id: 'pm_alex', label: 'Alex (masculina)' },
  { id: 'pm_santa', label: 'Santa (masculina)' }
]

let sample: HTMLAudioElement | null = null
async function preview(userName: string, engine: Settings['voiceEngine']): Promise<void> {
  const text = `Oi${userName && userName !== 'você' ? ', ' + userName : ''}! É assim que eu vou falar com você. Em que posso ajudar?`
  sample?.pause()
  if (engine !== 'sistema') {
    const r = await window.jasmim.tts(text)
    if (r.audio) {
      sample = new Audio(URL.createObjectURL(new Blob([r.audio], { type: r.mime ?? 'audio/mpeg' })))
      sample.play()
      return
    }
  }
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'pt-BR'
  speechSynthesis.cancel()
  speechSynthesis.speak(u)
}

export function SettingsPage({ state }: PageProps): JSX.Element {
  const s = state.settings
  const save = (patch: Partial<Settings>): void => {
    window.jasmim.saveSettings(patch)
  }

  return (
    <div className="page">
      <div className="page-head">
        <h2>Ajustes</h2>
      </div>

      <div className="panel form-grid">
        <label>
          Seu nome
          <input defaultValue={s.userName} onBlur={(e) => save({ userName: e.target.value.trim() || 'você' })} />
        </label>
        <label>
          Nome da assistente
          <input defaultValue={s.assistantName} onBlur={(e) => save({ assistantName: e.target.value.trim() || 'Jasmim' })} />
        </label>
        <label>
          Atalho para falar
          <input defaultValue={s.hotkey} onBlur={(e) => save({ hotkey: e.target.value.trim() })} />
          <span className={state.hotkeyOk ? 'muted small' : 'error small'}>
            {state.hotkeyOk
              ? 'Formato Electron, ex.: Control+Shift+Space, Alt+J, F9'
              : 'Esse atalho não pôde ser registrado (já está em uso ou é inválido).'}
          </span>
        </label>
        <label>
          Cidade padrão (clima)
          <input defaultValue={s.city} onBlur={(e) => save({ city: e.target.value.trim() })} />
        </label>
      </div>

      <div className="panel toggles">
        <Toggle label="Falar as respostas em voz alta" on={s.speak} set={(v) => save({ speak: v })} />
        <Toggle label="Mostrar a barra no topo o tempo todo" on={s.showBar} set={(v) => save({ showBar: v })} />
        <Toggle label="Abrir junto com o computador" on={s.openAtLogin} set={(v) => save({ openAtLogin: v })} />
      </div>

      <h4 className="section-label">Voz</h4>
      <div className="panel form-grid">
        <label>
          Tipo de voz
          <select value={s.voiceEngine} onChange={(e) => save({ voiceEngine: e.target.value as Settings['voiceEngine'] })}>
            <option value="neural">Natural (neural, precisa de internet)</option>
            <option value="kokoro">Kokoro (no PC, offline)</option>
            <option value="sistema">Do Windows (robótica, offline)</option>
          </select>
        </label>
        <label>
          Voz
          <select
            value={s.voiceEngine === 'kokoro' ? s.kokoroVoice : s.voiceName}
            disabled={s.voiceEngine === 'sistema'}
            onChange={(e) => save(s.voiceEngine === 'kokoro' ? { kokoroVoice: e.target.value } : { voiceName: e.target.value })}
          >
            {(s.voiceEngine === 'kokoro' ? KOKORO_VOICES : VOICES).map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Velocidade ({s.voiceRate > 0 ? '+' : ''}
          {s.voiceRate}%)
          <input
            type="range"
            min={-20}
            max={40}
            step={2}
            value={s.voiceRate}
            disabled={s.voiceEngine === 'sistema'}
            onChange={(e) => save({ voiceRate: Number(e.target.value) })}
          />
        </label>
        {s.voiceEngine === 'kokoro' && (
          <p className="muted small" style={{ gridColumn: '1 / -1' }}>
            Kokoro-82M roda na CPU do seu PC (o Jasmim abre o servidor de voz pelo uv; a primeira vez baixa ~340 MB). Status:{' '}
            {state.whisper.status === 'pronto' ? state.whisper.detail : state.whisper.status === 'erro' ? state.whisper.detail : 'iniciando…'}
            . Enquanto não fica pronta, ela usa a voz natural.
          </p>
        )}
        <div className="voice-test">
          <button className="btn" onClick={() => preview(s.userName, s.voiceEngine)}>
            <Volume2 size={15} /> Ouvir amostra
          </button>
        </div>
      </div>

      <h4 className="section-label">Projetos novos por voz</h4>
      <div className="panel form-grid">
        <label>
          Pasta de projetos no WSL
          <input
            defaultValue={s.codeProjectsDirWsl ?? '~/projetos'}
            placeholder="~/projetos"
            onBlur={(e) => save({ codeProjectsDirWsl: e.target.value.trim() })}
          />
          <span className="muted small">“Cria uma pasta loja no WSL” vira ~/projetos/loja.</span>
        </label>
        <label>
          Pasta de projetos no Windows
          <input
            defaultValue={s.codeProjectsDir ?? ''}
            placeholder="Projetos, na sua pasta de usuário"
            onBlur={(e) => save({ codeProjectsDir: e.target.value.trim() })}
          />
          <span className="muted small">Vazio usa a pasta Projetos dentro da sua pasta de usuário.</span>
        </label>
      </div>

      <h4 className="section-label">Programação (fora do WSL)</h4>
      <div className="panel">
        <p className="muted small" style={{ marginBottom: 8 }}>
          Comandos que o Claude pode rodar sem perguntar no modo <strong>Editar arquivos</strong>. Um por linha, no formato do
          Claude Code, ex.: <code>Bash(npm test:*)</code>. No modo “Tudo liberado” (recomendado só dentro do WSL) esta lista
          não se aplica.
        </p>
        <textarea
          className="allowed"
          defaultValue={s.codeAllowedCommands.join('\n')}
          onBlur={(e) =>
            save({
              codeAllowedCommands: e.target.value
                .split('\n')
                .map((x) => x.trim())
                .filter(Boolean)
            })
          }
        />
      </div>

      {state.platform === 'win32' && (
        <>
          <h4 className="section-label">Claude no WSL</h4>
          <ClaudeSyncPanel />
        </>
      )}

      <h4 className="section-label">Atualizações</h4>
      <UpdatePanel state={state} save={save} />

      <h4 className="section-label">Chamar pelo nome</h4>
      <div className="panel wake-panel">
        <div className="grow">
          <strong>“Ei, {s.assistantName}”</strong>
          <p className="muted small">
            Escuta o microfone o tempo todo, mas 100% offline: nada sai do PC até ela ouvir o nome. Usa um modelo de voz
            em português (~32 MB), que também serve de transcrição offline quando não há chave Groq.
          </p>
          {state.wakeStatus === 'erro' && <p className="error small">Falhou: {state.wakeError}</p>}
          {s.wakeWord && state.wakeStatus === 'pronto' && (
            <p className="ok small">Ativo. O ponto verde na barra indica que ela está ouvindo.</p>
          )}
        </div>
        {state.wakeStatus === 'pronto' ? (
          <label className="toggle">
            <input type="checkbox" checked={s.wakeWord} onChange={(e) => save({ wakeWord: e.target.checked })} />
            <span className="switch" />
          </label>
        ) : (
          <button
            className="btn btn-primary"
            disabled={state.wakeStatus === 'baixando'}
            onClick={async () => {
              await window.jasmim.downloadWakeModel()
              save({ wakeWord: true })
            }}
          >
            {state.wakeStatus === 'baixando' ? 'Baixando modelo…' : 'Baixar e ativar'}
          </button>
        )}
      </div>

      <h4 className="section-label">Modo conversa</h4>
      <div className="panel form-grid">
        <label>
          Depois de responder por voz
          <select
            value={s.conversationMode ?? 'perguntas'}
            onChange={(e) => save({ conversationMode: e.target.value as Settings['conversationMode'] })}
          >
            <option value="perguntas">Ouvir de novo quando ela fizer uma pergunta</option>
            <option value="sempre">Ouvir de novo sempre (conversa contínua)</option>
            <option value="nunca">Não ouvir (precisa chamar de novo)</option>
          </select>
          <span className="muted small">
            Ela volta a ouvir sozinha, sem o “Ei, {s.assistantName}”. Vale também para os avisos dos projetos de código: se o
            Claude parar com uma dúvida, ela pergunta e você só responde. Se ficar em silêncio, a conversa encerra.
          </span>
        </label>
      </div>
    </div>
  )
}

function UpdatePanel({ state, save }: { state: PageProps['state']; save: (p: Partial<Settings>) => void }): JSX.Element {
  const u = state.update
  const busy = u.status === 'checking' || u.status === 'downloading'
  const when = u.checkedAt ? new Date(u.checkedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : null
  const line: Record<typeof u.status, JSX.Element> = {
    dev: <p className="muted small">Em modo desenvolvimento as atualizações ficam desligadas.</p>,
    idle: <p className="muted small">Ainda não procurou atualizações.</p>,
    checking: <p className="muted small">Procurando atualizações…</p>,
    latest: <p className="ok small">Você está na versão mais recente{when ? ` (checado em ${when})` : ''}.</p>,
    downloading: (
      <p className="muted small">
        Baixando a versão {u.version}… {u.percent ?? 0}%
      </p>
    ),
    ready: <p className="ok small">Versão {u.version} baixada. Reinicie para atualizar (leva poucos segundos).</p>,
    error: <p className="error small">Não deu para atualizar: {u.error}</p>
  }

  return (
    <div className="panel">
      <div className="wake-panel">
        <div className="grow">
          <strong>Versão {u.current}</strong>
          {line[u.status]}
          {u.status === 'downloading' && (
            <progress max={100} value={u.percent ?? 0} style={{ width: '100%', marginTop: 6 }} />
          )}
        </div>
        {u.status === 'ready' ? (
          <button className="btn btn-primary" onClick={() => window.jasmim.installUpdate()}>
            Reiniciar e atualizar
          </button>
        ) : (
          <button className="btn" disabled={busy || u.status === 'dev'} onClick={() => window.jasmim.checkUpdates()}>
            {busy ? 'Aguarde…' : 'Procurar agora'}
          </button>
        )}
      </div>
      <div className="toggles" style={{ marginTop: 10 }}>
        <Toggle
          label="Procurar e baixar atualizações sozinha"
          on={state.settings.autoUpdate}
          set={(v) => save({ autoUpdate: v })}
        />
      </div>
    </div>
  )
}

function ClaudeSyncPanel(): JSX.Element {
  const [envs, setEnvs] = useState<CodeEnvInfo | null>(null)
  const [distro, setDistro] = useState('')
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState<ClaudeSyncReport | null>(null)

  useEffect(() => {
    window.jasmim.codeEnvs().then((e) => {
      setEnvs(e)
      setDistro((e.distros.find((d) => d.claude) ?? e.distros[0])?.name ?? '')
    })
  }, [])

  async function sync(): Promise<void> {
    setBusy(true)
    setReport(null)
    try {
      setReport(await window.jasmim.claudeSyncWsl(distro))
    } catch (e) {
      setReport({ ok: false, lines: [], error: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const target = envs?.distros.find((d) => d.name === distro)
  return (
    <div className="panel">
      <div className="wake-panel">
        <div className="grow">
          <strong>Levar meu Claude do Windows para o WSL</strong>
          <p className="muted small">
            Copia as instruções globais (CLAUDE.md), skills, agentes, comandos e as memórias dos projetos, e instala os mesmos
            plugins no Claude do WSL. Login, histórico e hooks não são copiados. Pode rodar de novo sempre que mudar algo no
            Windows.
          </p>
          {target && !target.claude && <p className="warn small">O Claude Code ainda não está instalado no {distro} (tela Código → Instalar no WSL).</p>}
        </div>
        {envs && envs.distros.length > 1 && (
          <select value={distro} onChange={(e) => setDistro(e.target.value)} disabled={busy}>
            {envs.distros.map((d) => (
              <option key={d.name} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
        )}
        <button className="btn btn-primary" disabled={busy || !distro} onClick={sync}>
          {busy ? 'Copiando… (pode levar alguns minutos)' : !envs ? 'Procurando o WSL…' : envs.distros.length ? `Copiar para ${distro}` : 'Nenhum WSL encontrado'}
        </button>
      </div>
      {report && (
        <>
          <p className={`small ${report.ok ? 'ok' : 'error'}`} style={{ marginTop: 10 }}>
            {report.ok ? `Pronto: ${report.lines.length} itens copiados. Abra uma conversa nova no WSL para carregar tudo.` : `Terminou com problemas. ${report.error ?? ''}`}
          </p>
          {report.lines.length > 0 && (
            <ul className="sync-log">
              {report.lines.map((l, i) => (
                <li key={i} className={l.startsWith('ERRO') ? 'error' : 'muted'}>
                  {l}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }): JSX.Element {
  return (
    <label className="toggle">
      <span>{label}</span>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
      <span className="switch" />
    </label>
  )
}
