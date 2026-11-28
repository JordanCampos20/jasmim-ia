import { Check, Cpu, Sparkles, Target } from 'lucide-react'
import { useState } from 'react'
import type { BrainMode, ProviderId, TestResult } from '../../../../shared/types'
import type { PageProps } from '../App'

const CLOUD: { id: ProviderId; label: string; hint: string; url: string }[] = [
  { id: 'groq', label: 'Groq', hint: 'Muito rápida, tem uso grátis. Também faz a voz.', url: 'console.groq.com/keys' },
  { id: 'gemini', label: 'Gemini', hint: 'Google, tem uso grátis. Reserva no modo automático.', url: 'aistudio.google.com/apikey' },
  { id: 'openai', label: 'ChatGPT', hint: 'OpenAI, pago por uso.', url: 'platform.openai.com/api-keys' }
]

const MODES: { id: BrainMode; title: string; desc: string; icon: typeof Sparkles }[] = [
  { id: 'auto', title: 'Automático grátis', desc: 'Usa Groq e Gemini de graça e troca sozinho quando um bate o limite.', icon: Sparkles },
  { id: 'manual', title: 'Eu escolho a IA', desc: 'Claude, Groq, Gemini ou ChatGPT, no modelo que você quiser.', icon: Target },
  { id: 'local', title: 'No meu PC', desc: 'Roda offline com Ollama. Precisa de um PC forte.', icon: Cpu }
]

export function Brain({ state }: PageProps): JSX.Element {
  const s = state.settings
  const [test, setTest] = useState<TestResult | null>(null)
  const [testing, setTesting] = useState(false)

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

      {s.brainMode === 'local' && (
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
            <p className="muted small">A voz usa a chave Groq, ou a transcrição offline se o modelo de voz estiver baixado (Ajustes).</p>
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
                  {s.brainMode === 'auto' && state.claudeAvailable && ' No modo automático, entra quando não há nenhuma chave.'}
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
