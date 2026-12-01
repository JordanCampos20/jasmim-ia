import { Check, Cpu, Sparkles, Target } from 'lucide-react'
import { useState } from 'react'
import type { BrainMode, ProviderId, Settings, SttProvider, TestResult, WhisperStatus } from '../../../../shared/types'
import type { PageProps } from '../App'

const CLOUD: { id: ProviderId; label: string; hint: string; url: string }[] = [
  {
    id: 'groq',
    label: 'Groq',
    hint: 'Muito rápida, tem uso grátis. Também faz a voz. Cada modelo tem um limite por minuto (veja em console.groq.com/settings/limits); se bater muito, troque o modelo.',
    url: 'console.groq.com/keys'
  },
  { id: 'gemini', label: 'Gemini', hint: 'Google, tem uso grátis. Reserva no modo automático.', url: 'aistudio.google.com/apikey' },
  { id: 'openai', label: 'ChatGPT', hint: 'OpenAI, pago por uso.', url: 'platform.openai.com/api-keys' }
]

const MODES: { id: BrainMode; title: string; desc: string; icon: typeof Sparkles }[] = [
  { id: 'auto', title: 'Automático grátis', desc: 'Usa Groq e Gemini de graça e troca sozinho quando um bate o limite.', icon: Sparkles },
  { id: 'manual', title: 'Eu escolho a IA', desc: 'Claude, Groq, Gemini ou ChatGPT, no modelo que você quiser.', icon: Target },
  { id: 'local', title: 'No meu PC', desc: 'Roda offline com Ollama. Precisa de um PC forte.', icon: Cpu }
]

const KEEP_ALIVE = [
  { v: '5m', label: '5 minutos depois de usar (padrão do Ollama)' },
  { v: '30m', label: '30 minutos' },
  { v: '2h', label: '2 horas' },
  { v: '-1', label: 'Sempre (enquanto o Ollama estiver aberto)' }
]

export function Brain({ state }: PageProps): JSX.Element {
  const s = state.settings
  const [test, setTest] = useState<TestResult | null>(null)
  const [testing, setTesting] = useState(false)

  const paused = state.cooldowns.filter((c) => c.until > Date.now())
  const showOllama = s.brainMode === 'local' || (s.brainMode === 'auto' && s.autoUseOllama) || s.summaryProvider === 'ollama'

  async function runTest(): Promise<void> {
    setTesting(true)
    setTest(await window.jasmim.testBrain())
    setTesting(false)
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>Cérebro</h2>
          <p className="muted">A inteligência que a {s.assistantName} usa para entender e responder.</p>
        </div>
      </div>

      <div className={`status ${state.brainReady ? 'status-ok' : 'status-warn'}`}>
        {state.brainReady ? <Check size={18} /> : '!'}
        <div>
          <strong>{state.brainReady ? 'Funcionando' : 'Nenhum cérebro conectado'}</strong>
          <span>
            {state.brainReady
              ? `Modo ${MODES.find((m) => m.id === s.brainMode)?.title.toLowerCase()}`
              : 'Cole uma chave grátis da Groq abaixo para começar.'}
          </span>
          {paused.length > 0 && (
            <span className="cooldown-note">
              Pausados por limite ou falha: {paused.map((c) => `${c.label} (até ${new Date(c.until).toLocaleTimeString('pt-BR')})`).join(', ')}
            </span>
          )}
        </div>
      </div>

      <h4 className="section-label">Como ela pensa</h4>
      <div className="modes">
        {MODES.map(({ id, title, desc, icon: Icon }) => (
          <button
            key={id}
            className={`mode ${s.brainMode === id ? 'mode-on' : ''}`}
            onClick={() => window.jasmim.saveSettings({ brainMode: id })}
          >
            <Icon size={18} />
            <strong>
              {title} {id === 'auto' && <em className="badge">recomendado</em>}
            </strong>
            <span>{desc}</span>
          </button>
        ))}
      </div>

      {s.brainMode !== 'local' && (
        <>
          <h4 className="section-label">Conexões</h4>
          {CLOUD.map((p) => (
            <ProviderRow
              key={p.id}
              {...p}
              connected={state.keysSet[p.id]}
              model={s.models[p.id]}
              selected={s.brainMode === 'manual' && s.provider === p.id}
              selectable={s.brainMode === 'manual'}
            />
          ))}
        </>
      )}

      {s.brainMode === 'auto' && (
        <>
          <h4 className="section-label">Reservas</h4>
          <div className="panel">
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={s.autoUseOllama}
                onChange={(e) => window.jasmim.saveSettings({ autoUseOllama: e.target.checked })}
              />
              <span>
                <strong>Usar o Ollama do PC como reserva</strong>
                <div className="muted small">
                  Quando a Groq ou o Gemini batem o limite, responde pelo Ollama. Se o Ollama estiver fechado, ele é pulado.
                </div>
              </span>
            </label>
            <label className="toggle-row" style={{ marginTop: 12 }}>
              <input
                type="checkbox"
                checked={s.autoUseClaude}
                disabled={!state.claudeAvailable}
                onChange={(e) => window.jasmim.saveSettings({ autoUseClaude: e.target.checked })}
              />
              <span>
                <strong>Usar o Claude Code como última reserva</strong>
                <div className="muted small">
                  {state.claudeAvailable
                    ? 'Se nenhum outro responder, usa a sua assinatura do Claude (mais lento, ~2–4 s).'
                    : 'Claude Code não encontrado neste PC.'}
                </div>
              </span>
            </label>
          </div>
        </>
      )}

      {showOllama && (
        <>
          <h4 className="section-label">Ollama</h4>
          <div className="panel form-grid">
            <label>
              Endereço
              <input defaultValue={s.ollamaUrl} onBlur={(e) => window.jasmim.saveSettings({ ollamaUrl: e.target.value })} />
            </label>
            <label>
              Modelo
              <input
                defaultValue={s.models.ollama}
                onBlur={(e) => window.jasmim.saveSettings({ models: { ...s.models, ollama: e.target.value } })}
              />
            </label>
            <label>
              Manter o modelo carregado na GPU
              <select value={s.ollamaKeepAlive} onChange={(e) => window.jasmim.saveSettings({ ollamaKeepAlive: e.target.value })}>
                {KEEP_ALIVE.map((o) => (
                  <option key={o.v} value={o.v}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <p className="muted small">
              Descarregado, a primeira fala espera o modelo voltar para a GPU (alguns segundos). "Sempre" deixa ele pronto, mas ocupa a memória
              da placa (~5 GB o qwen2.5:7b) o tempo todo.
            </p>
            <p className="muted small">
              O Ollama não transcreve áudio: a voz segue a escolha em "Quem faz cada coisa". Para ferramentas, prefira modelos que suportam
              tool calling (ex.: qwen2.5, llama3.1).
            </p>
          </div>
        </>
      )}

      {s.brainMode !== 'local' && (
        <>
          <h4 className="section-label">Instalado no PC</h4>
          <div className={`provider ${s.brainMode === 'manual' && s.provider === 'claude' ? 'provider-on' : ''}`}>
            <div className="provider-head">
              {s.brainMode === 'manual' && (
                <input
                  type="radio"
                  checked={s.provider === 'claude'}
                  disabled={!state.claudeAvailable}
                  onChange={() => window.jasmim.saveSettings({ provider: 'claude' })}
                />
              )}
              <div className="grow">
                <strong>Claude</strong>{' '}
                {state.claudeAvailable ? (
                  <em className="badge badge-ok">Claude Code encontrado</em>
                ) : (
                  <em className="badge">não encontrado</em>
                )}
                <div className="muted small">
                  {state.claudeAvailable
                    ? 'Usa o Claude Code da sua máquina e a sua assinatura, sem chave de API. Responde em ~2–4 s.'
                    : 'Instale o Claude Code (claude.com/claude-code), faça login e reabra o app.'}
                </div>
              </div>
              <select
                value={s.models.claude}
                disabled={!state.claudeAvailable}
                onChange={(e) => window.jasmim.saveSettings({ models: { ...s.models, claude: e.target.value } })}
                title="Modelo"
              >
                <option value="haiku">Haiku (rápido)</option>
                <option value="sonnet">Sonnet</option>
                <option value="opus">Opus (mais esperto, mais lento)</option>
              </select>
            </div>
          </div>
        </>
      )}

      <Roles state={state} />

      <div className="row test-row">
        <button className="btn" onClick={runTest} disabled={testing}>
          {testing ? 'Testando…' : 'Testar cérebro'}
        </button>
        {test && (
          <span className={test.ok ? 'ok' : 'error'}>
            {test.ok ? `${test.provider} respondeu em ${test.ms} ms: “${test.reply}”` : test.error}
          </span>
        )}
      </div>
    </div>
  )
}

function ProviderRow(p: {
  id: ProviderId
  label: string
  hint: string
  url: string
  connected: boolean
  model: string
  selected: boolean
  selectable: boolean
}): JSX.Element {
  const [key, setKey] = useState('')
  return (
    <div className={`provider ${p.selected ? 'provider-on' : ''}`}>
      <div className="provider-head">
        {p.selectable && (
          <input
            type="radio"
            checked={p.selected}
            disabled={!p.connected}
            onChange={() => window.jasmim.saveSettings({ provider: p.id })}
          />
        )}
        <div>
          <strong>{p.label}</strong> {p.connected && <em className="badge badge-ok">conectada</em>}
          <div className="muted small">{p.hint}</div>
        </div>
      </div>
      <div className="provider-fields">
        <input
          type="password"
          placeholder={p.connected ? '•••••••• (cole outra para trocar)' : `Chave em ${p.url}`}
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
        <button
          className="btn"
          disabled={!key.trim()}
          onClick={async () => {
            await window.jasmim.setKey(p.id, key)
            setKey('')
          }}
        >
          Salvar
        </button>
        {p.connected && (
          <button className="btn btn-ghost" onClick={() => window.jasmim.setKey(p.id, '')}>
            Remover
          </button>
        )}
        <input
          className="model-input"
          defaultValue={p.model}
          title="Modelo"
          onBlur={async (e) => {
            const st = await window.jasmim.getState()
            window.jasmim.saveSettings({ models: { ...st.settings.models, [p.id]: e.target.value.trim() } })
          }}
        />
      </div>
    </div>
  )
}

const WHISPER_LABEL: Record<WhisperStatus, string> = {
  off: 'Desligado',
  iniciando: 'Iniciando…',
  pronto: 'Pronto',
  erro: 'Com erro'
}

const STT_OPTIONS: { id: SttProvider; label: string }[] = [
  { id: 'auto', label: 'Automático (Groq → OpenAI → Whisper local → offline)' },
  { id: 'groq', label: 'Groq (Whisper na nuvem, grátis)' },
  { id: 'openai', label: 'OpenAI (Whisper, pago)' },
  { id: 'whisper-local', label: 'Whisper no meu PC' },
  { id: 'offline', label: 'Só o modelo offline da barra (Vosk)' }
]

const IDLE_OPTIONS = [
  { v: 15, label: '15 minutos' },
  { v: 30, label: '30 minutos' },
  { v: 60, label: '1 hora' },
  { v: 180, label: '3 horas' },
  { v: 0, label: 'Nunca (só com "nova conversa")' }
]

/** Quem transcreve, quem resume os relatos do Claude e quando a conversa recomeça. */
function Roles({ state }: Pick<PageProps, 'state'>): JSX.Element {
  const s = state.settings
  const summaryOptions: { id: Settings['summaryProvider']; label: string; ok: boolean }[] = [
    { id: 'chat', label: 'O mesmo cérebro da conversa', ok: true },
    { id: 'groq', label: 'Groq', ok: state.keysSet.groq },
    { id: 'gemini', label: 'Gemini', ok: state.keysSet.gemini },
    { id: 'openai', label: 'ChatGPT', ok: state.keysSet.openai },
    { id: 'ollama', label: 'Ollama (no PC)', ok: true }
  ]
  return (
    <>
      <h4 className="section-label">Quem faz cada coisa</h4>
      <div className="panel form-grid">
        <label>
          Transcrição (sua voz → texto)
          <select value={s.sttProvider} onChange={(e) => window.jasmim.saveSettings({ sttProvider: e.target.value as SttProvider })}>
            {STT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Resumos falados dos projetos de código
          <select
            value={s.summaryProvider}
            onChange={(e) => window.jasmim.saveSettings({ summaryProvider: e.target.value as Settings['summaryProvider'] })}
          >
            {summaryOptions.map((o) => (
              <option key={o.id} value={o.id} disabled={!o.ok}>
                {o.label}
                {o.ok ? '' : ' (sem chave)'}
              </option>
            ))}
          </select>
        </label>
        {(s.sttProvider === 'whisper-local' || s.sttProvider === 'auto') && (
          <label className="toggle-row" style={{ gridColumn: '1 / -1' }}>
            <input
              type="checkbox"
              checked={s.whisperManaged}
              onChange={(e) => window.jasmim.saveSettings({ whisperManaged: e.target.checked })}
            />
            <span>
              <strong>Rodar o Whisper no meu PC</strong>
              <div className="muted small">
                O Jasmim abre e fecha o Whisper sozinho (Python pelo uv; GPU NVIDIA se houver, senão CPU). A primeira vez baixa ~3 GB.
                Precisa do uv: <code>winget install astral-sh.uv</code>
              </div>
              {s.whisperManaged && (
                <div className={`small ${state.whisper.status === 'erro' ? 'cooldown-note' : 'muted'}`} style={{ marginTop: 4 }}>
                  {WHISPER_LABEL[state.whisper.status]}
                  {state.whisper.detail ? ` · ${state.whisper.detail}` : ''}
                </div>
              )}
            </span>
          </label>
        )}
        {(s.sttProvider === 'whisper-local' || s.sttProvider === 'auto') && s.whisperManaged && (
          <label style={{ gridColumn: '1 / -1' }}>
            Modelo do Whisper no PC
            <input
              defaultValue={s.whisperManagedModel}
              placeholder="dropbox-dash/faster-whisper-large-v3-turbo (padrão na GPU; small na CPU)"
              onBlur={(e) => {
                const v = e.target.value.trim()
                if (v !== s.whisperManagedModel) window.jasmim.saveSettings({ whisperManagedModel: v })
              }}
            />
            <span className="muted small">
              Vazio = o large-v3-turbo (o mesmo da Groq) na GPU. Aceita nomes do faster-whisper (small, large-v3) ou um repositório do Hugging
              Face. Trocar reinicia o Whisper e baixa o modelo novo.
            </span>
          </label>
        )}
        {(s.sttProvider === 'whisper-local' || s.sttProvider === 'auto') && !s.whisperManaged && (
          <>
            <label>
              Whisper local: endereço {s.sttProvider === 'auto' && '(opcional)'}
              <input
                defaultValue={s.whisperUrl}
                placeholder="http://localhost:8000/v1"
                onBlur={(e) => window.jasmim.saveSettings({ whisperUrl: e.target.value.trim() })}
              />
            </label>
            <label>
              Whisper local: modelo
              <input defaultValue={s.whisperModel} onBlur={(e) => window.jasmim.saveSettings({ whisperModel: e.target.value.trim() })} />
            </label>
          </>
        )}
        <p className="muted small">
          Qualquer servidor com a API de transcrição da OpenAI serve (ex.: speaches / faster-whisper-server). Se tudo falhar e o modelo
          offline estiver baixado (Ajustes), a barra usa ele. A fala dela usa a voz neural, sem chave.
        </p>
        <p className="muted small">
          Os resumos rodam a cada tarefa do Claude Code que termina. Mandar para o Ollama ou outro provedor poupa o limite do cérebro principal.
        </p>
      </div>

      <h4 className="section-label">Memória da conversa</h4>
      <div className="panel form-grid">
        <label>
          Começar um contexto novo depois de
          <select
            value={s.contextIdleMinutes}
            onChange={(e) => window.jasmim.saveSettings({ contextIdleMinutes: Number(e.target.value) })}
          >
            {IDLE_OPTIONS.map((o) => (
              <option key={o.v} value={o.v}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <p className="muted small">
          Sem conversa por esse tempo, a {s.assistantName} esquece o assunto anterior (o histórico continua na tela Conversa). Diga
          "nova conversa" ou "muda de assunto" para recomeçar na hora. Os projetos de código têm a própria memória no Claude Code.
        </p>
      </div>
    </>
  )
}
