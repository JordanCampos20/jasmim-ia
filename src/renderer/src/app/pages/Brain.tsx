import { Brain as BrainIcon, ChevronRight, Cpu, Ear, FileText, MessagesSquare, Sparkles, Target, Volume2 } from 'lucide-react'
import { useState } from 'react'
import type { AppState, BrainMode, ProviderId, Settings, SttProvider, TestResult, WhisperStatus } from '../../../../shared/types'
import type { PageProps } from '../App'

/**
 * Tela Cérebro, organizada pelo papel de cada peça: Cérebro (entende), Ouvidos (transcreve), Voz (fala),
 * Resumos e Memória. No topo, um resumo do que está em uso em cada papel, com aviso quando algo está mal
 * configurado (ex.: Whisper escolhido sem nada rodando).
 */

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
const LABEL: Record<ProviderId, string> = { groq: 'Groq', gemini: 'Gemini', openai: 'ChatGPT', ollama: 'Ollama', claude: 'Claude' }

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

const WHISPER_LABEL: Record<WhisperStatus, string> = {
  off: 'Desligado',
  iniciando: 'Iniciando…',
  pronto: 'Pronto',
  erro: 'Com erro'
}

const STT_OPTIONS: { id: SttProvider; label: string }[] = [
  { id: 'whisper-local', label: 'Whisper no meu PC (offline, sem limite)' },
  { id: 'groq', label: 'Groq (Whisper na nuvem, grátis)' },
  { id: 'openai', label: 'OpenAI (Whisper, pago)' },
  { id: 'auto', label: 'Automático (Groq → OpenAI → Whisper no PC → offline)' },
  { id: 'offline', label: 'Só o modelo offline da barra (Vosk, menos preciso)' }
]

const IDLE_OPTIONS = [
  { v: 15, label: '15 minutos' },
  { v: 30, label: '30 minutos' },
  { v: 60, label: '1 hora' },
  { v: 180, label: '3 horas' },
  { v: 0, label: 'Nunca (só com "nova conversa")' }
]

const EDGE_VOICES: Record<string, string> = {
  'pt-BR-FranciscaNeural': 'Francisca',
  'pt-BR-ThalitaMultilingualNeural': 'Thalita',
  'pt-BR-AntonioNeural': 'Antonio'
}
const KOKORO_VOICES: Record<string, string> = { pf_dora: 'Dora', pm_alex: 'Alex', pm_santa: 'Santa' }

// ---------- o que está em uso em cada papel ----------

type Line = { text: string; ok: boolean; note?: string }

function brainLine(st: AppState): Line {
  const s = st.settings
  if (!st.brainReady) return { text: 'Nenhum conectado', ok: false, note: 'Cole uma chave grátis da Groq ou escolha o Claude/Ollama.' }
  if (s.brainMode === 'local') return { text: `Ollama · ${s.models.ollama} (no PC)`, ok: true }
  if (s.brainMode === 'manual') {
    if (s.provider === 'claude') return { text: `Claude ${s.models.claude} (Claude Code no PC)`, ok: true }
    return { text: `${LABEL[s.provider]} · ${s.models[s.provider]}`, ok: true }
  }
  const chain = (['groq', 'gemini', 'openai'] as ProviderId[]).filter((p) => st.keysSet[p]).map((p) => LABEL[p])
  if (s.autoUseOllama) chain.push('Ollama')
  if (st.claudeAvailable && (s.autoUseClaude || !chain.length)) chain.push('Claude')
  return { text: `Automático: ${chain.join(' → ')}`, ok: true }
}

const localWhisper = (st: AppState): string | null => {
  const s = st.settings
  if (s.whisperManaged) return `Whisper no PC (${WHISPER_LABEL[st.whisper.status].toLowerCase()})`
  if (s.whisperUrl.trim()) return 'servidor Whisper'
  return null
}

/** O servidor de voz também pode estar com o Kokoro: nos Ouvidos, só a parte do Whisper. */
const sttDetail = (d: string): string => d.replace(/\s*\+\s*Kokoro \(CPU\)/, '') || d

function earsLine(st: AppState): Line {
  const s = st.settings
  const w = st.whisper
  switch (s.sttProvider) {
    case 'whisper-local':
      if (s.whisperManaged) {
        if (w.status === 'erro') return { text: 'Whisper no PC', ok: false, note: w.detail }
        return { text: `Whisper no PC · ${w.status === 'pronto' ? sttDetail(w.detail) : WHISPER_LABEL[w.status]}`, ok: w.status !== 'off' }
      }
      if (s.whisperUrl.trim()) return { text: `Servidor Whisper em ${s.whisperUrl}`, ok: true }
      return { text: 'Whisper no PC, mas nada rodando', ok: false, note: 'Está caindo no Vosk offline. Em Ouvidos, escolha "O Jasmim roda o Whisper".' }
    case 'groq':
      return st.keysSet.groq ? { text: 'Groq (nuvem)', ok: true } : { text: 'Groq, mas sem chave', ok: false, note: 'Cole a chave da Groq em Cérebro.' }
    case 'openai':
      return st.keysSet.openai ? { text: 'OpenAI (nuvem)', ok: true } : { text: 'OpenAI, mas sem chave', ok: false }
    case 'offline':
      return { text: 'Vosk offline (menos preciso)', ok: true }
    default: {
      const chain = [st.keysSet.groq && 'Groq', st.keysSet.openai && 'OpenAI', localWhisper(st)].filter(Boolean) as string[]
      return chain.length ? { text: `Automático: ${chain.join(' → ')}`, ok: true } : { text: 'Automático, mas só o Vosk offline', ok: false }
    }
  }
}

function voiceLine(st: AppState): Line {
  const s = st.settings
  if (!s.speak) return { text: 'Desligada (ela só escreve)', ok: true }
  if (s.voiceEngine === 'sistema') return { text: 'Voz do Windows', ok: true }
  if (s.voiceEngine === 'kokoro') {
    const v = KOKORO_VOICES[s.kokoroVoice] ?? s.kokoroVoice
    if (st.whisper.status === 'erro') return { text: `Kokoro · ${v}`, ok: false, note: `${st.whisper.detail.replace(/\.?\s*$/, '.')} Enquanto isso, usa a voz natural.` }
    return { text: `Kokoro · ${v} (no PC${st.whisper.status === 'pronto' ? '' : ', carregando'})`, ok: true }
  }
  return { text: `Voz natural da Edge · ${EDGE_VOICES[s.voiceName] ?? s.voiceName} (internet)`, ok: true }
}

function summaryLine(st: AppState): Line {
  const s = st.settings
  if (s.summaryProvider === 'chat') return { text: 'O mesmo cérebro da conversa', ok: st.brainReady }
  if (s.summaryProvider === 'ollama') return { text: `Ollama · ${s.models.ollama} (no PC)`, ok: true }
  return st.keysSet[s.summaryProvider]
    ? { text: LABEL[s.summaryProvider], ok: true }
    : { text: `${LABEL[s.summaryProvider]}, mas sem chave`, ok: false }
}

const jump = (id: string) => (): void => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

function Overview({ state, go }: PageProps): JSX.Element {
  const rows: { icon: typeof Ear; role: string; what: string; line: Line; action: () => void; where: string }[] = [
    { icon: BrainIcon, role: 'Cérebro', what: 'entende e responde', line: brainLine(state), action: jump('sec-cerebro'), where: 'Alterar' },
    { icon: Ear, role: 'Ouvidos', what: 'sua voz → texto', line: earsLine(state), action: jump('sec-ouvidos'), where: 'Alterar' },
    { icon: Volume2, role: 'Voz', what: 'texto → fala', line: voiceLine(state), action: () => go('config'), where: 'Em Ajustes' },
    { icon: FileText, role: 'Resumos', what: 'relatos do Claude Code', line: summaryLine(state), action: jump('sec-resumos'), where: 'Alterar' }
  ]
  return (
    <div className="roles">
      {rows.map(({ icon: Icon, role, what, line, action, where }) => (
        <button key={role} className={`role ${line.ok ? '' : 'role-warn'}`} onClick={action}>
          <Icon size={17} className="role-icon" />
          <span className="role-name">
            <strong>{role}</strong>
            <span className="muted small">{what}</span>
          </span>
          <span className="role-what">
            <span>
              <i className={`dot ${line.ok ? 'dot-ok' : 'dot-warn'}`} />
              {line.text}
            </span>
            {line.note && <span className="small role-note">{line.note}</span>}
          </span>
          <span className="role-go small">
            {where} <ChevronRight size={13} />
          </span>
        </button>
      ))}
    </div>
  )
}

function Section({ id, icon: Icon, title, sub }: { id: string; icon: typeof Ear; title: string; sub: string }): JSX.Element {
  return (
    <div className="sec-head" id={id}>
      <Icon size={17} />
      <div>
        <h3>{title}</h3>
        <span className="muted small">{sub}</span>
      </div>
    </div>
  )
}

export function Brain({ state, go }: PageProps): JSX.Element {
  const s = state.settings
  const [test, setTest] = useState<TestResult | null>(null)
  const [testing, setTesting] = useState(false)

  const paused = state.cooldowns.filter((c) => c.until > Date.now())
  const brainUsesOllama = s.brainMode === 'local' || (s.brainMode === 'manual' && s.provider === 'ollama') || (s.brainMode === 'auto' && s.autoUseOllama)
  const ollamaUsers = [brainUsesOllama && 'o cérebro', s.summaryProvider === 'ollama' && 'os resumos'].filter(Boolean) as string[]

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
          <p className="muted">Quem entende, quem ouve e quem fala pela {s.assistantName}. Clique numa linha para ir direto ao ajuste.</p>
        </div>
      </div>

      <Overview state={state} go={go} />
      {paused.length > 0 && (
        <p className="small cooldown-note">
          Pausados por limite ou falha: {paused.map((c) => `${c.label} (até ${new Date(c.until).toLocaleTimeString('pt-BR')})`).join(', ')}
        </p>
      )}

      {/* ---------------- Cérebro ---------------- */}
      <Section id="sec-cerebro" icon={BrainIcon} title="Cérebro" sub="A IA que entende o pedido, decide o que fazer e responde." />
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
          <h4 className="section-label">Na nuvem (chave de API)</h4>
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
          {s.brainMode === 'manual' && (
            <div className={`provider ${s.provider === 'ollama' ? 'provider-on' : ''}`}>
              <div className="provider-head">
                <input type="radio" checked={s.provider === 'ollama'} onChange={() => window.jasmim.saveSettings({ provider: 'ollama' })} />
                <div className="grow">
                  <strong>Ollama</strong>
                  <div className="muted small">Modelo rodando na sua placa de vídeo. Ajustes logo abaixo.</div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {s.brainMode === 'auto' && (
        <>
          <h4 className="section-label">Reservas</h4>
          <div className="panel stack">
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
            <label className="toggle-row">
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

      {ollamaUsers.length > 0 && (
        <>
          <h4 className="section-label">Ollama · usado por {ollamaUsers.join(' e ')}</h4>
          <div className="panel form-grid">
            <label>
              Modelo do Ollama (o cérebro local)
              <input
                defaultValue={s.models.ollama}
                placeholder="qwen2.5:7b"
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v && v !== s.models.ollama) window.jasmim.saveSettings({ models: { ...s.models, ollama: v } })
                }}
              />
              <span className="muted small">
                Precisa estar baixado: <code>ollama pull {s.models.ollama || 'qwen2.5:7b'}</code>. Prefira modelos com tool calling
                (qwen2.5, llama3.1).
              </span>
            </label>
            <label>
              Manter carregado na placa de vídeo
              <select value={s.ollamaKeepAlive} onChange={(e) => window.jasmim.saveSettings({ ollamaKeepAlive: e.target.value })}>
                {KEEP_ALIVE.map((o) => (
                  <option key={o.v} value={o.v}>
                    {o.label}
                  </option>
                ))}
              </select>
              <span className="muted small">
                Descarregado, a primeira fala espera alguns segundos. "Sempre" deixa pronto, mas ocupa a memória da placa (~5 GB o qwen2.5:7b).
              </span>
            </label>
            <label>
              Endereço do Ollama
              <input defaultValue={s.ollamaUrl} onBlur={(e) => window.jasmim.saveSettings({ ollamaUrl: e.target.value.trim() })} />
              <span className="muted small">Só mude se o Ollama roda em outra máquina.</span>
            </label>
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

      <Ears state={state} />

      {/* ---------------- Voz ---------------- */}
      <Section id="sec-voz" icon={Volume2} title="Voz" sub="Como ela fala as respostas. Fica em Ajustes, junto com a amostra." />
      <div className="panel row-between">
        <span>
          <i className={`dot ${voiceLine(state).ok ? 'dot-ok' : 'dot-warn'}`} />
          {voiceLine(state).text}
        </span>
        <button className="btn" onClick={() => go('config')}>
          Trocar a voz em Ajustes <ChevronRight size={14} />
        </button>
      </div>

      <Summaries state={state} />
      <Memory state={state} />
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

type LocalMode = 'jasmim' | 'servidor' | 'nenhum'

/** Ouvidos: quem transcreve. O Whisper no PC vira uma escolha explícita, não uma caixinha escondida. */
function Ears({ state }: Pick<PageProps, 'state'>): JSX.Element {
  const s = state.settings
  const w = state.whisper
  const derived: LocalMode = s.whisperManaged ? 'jasmim' : s.whisperUrl.trim() ? 'servidor' : 'nenhum'
  // "Outro servidor" com o endereço ainda vazio continua marcado enquanto você digita.
  const [picked, setPicked] = useState<LocalMode | null>(null)
  const mode = picked === 'servidor' && derived === 'nenhum' ? 'servidor' : derived
  const usesLocal = s.sttProvider === 'whisper-local' || s.sttProvider === 'auto'
  const ears = earsLine(state)

  const choose = (m: LocalMode): void => {
    setPicked(m)
    if (m === 'jasmim') window.jasmim.saveSettings({ whisperManaged: true })
    else if (m === 'servidor') window.jasmim.saveSettings({ whisperManaged: false })
    else window.jasmim.saveSettings({ whisperManaged: false, whisperUrl: '' })
  }

  const options: { id: LocalMode; title: string; desc: string }[] = [
    {
      id: 'jasmim',
      title: 'O Jasmim roda o Whisper neste PC',
      desc: 'Recomendado. Abre e fecha sozinho (Python pelo uv; GPU NVIDIA se houver). A primeira vez baixa ~3 GB.'
    },
    { id: 'servidor', title: 'Já tenho um servidor Whisper', desc: 'speaches, faster-whisper-server ou outro com a API da OpenAI.' }
  ]
  if (s.sttProvider === 'auto') options.push({ id: 'nenhum', title: 'Não usar Whisper no PC', desc: 'Só a nuvem e, por último, o Vosk offline.' })

  return (
    <>
      <Section id="sec-ouvidos" icon={Ear} title="Ouvidos" sub="Transformam a sua voz em texto. O Ollama não faz isso: é sempre um Whisper (ou o Vosk)." />
      <div className="panel stack">
        <label className="field">
          Quem transcreve
          <select value={s.sttProvider} onChange={(e) => window.jasmim.saveSettings({ sttProvider: e.target.value as SttProvider })}>
            {STT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>

        {usesLocal && (
          <div className="choice-list">
            {options.map((o) => (
              <label key={o.id} className={`choice ${mode === o.id ? 'choice-on' : ''}`}>
                <input type="radio" name="whisper-local" checked={mode === o.id} onChange={() => choose(o.id)} />
                <span>
                  <strong>{o.title}</strong>
                  <span className="muted small">{o.desc}</span>
                </span>
              </label>
            ))}
          </div>
        )}

        {usesLocal && mode === 'jasmim' && (
          <div className="form-grid">
            <div className="field">
              Situação
              <span className={w.status === 'erro' ? 'cooldown-note' : w.status === 'pronto' ? 'ok' : 'muted'}>
                <i className={`dot ${w.status === 'erro' || w.status === 'off' ? 'dot-warn' : 'dot-ok'}`} />
                {WHISPER_LABEL[w.status]}
                {w.detail ? ` · ${w.status === 'pronto' ? sttDetail(w.detail) : w.detail}` : ''}
              </span>
              {w.status === 'erro' && /uv/.test(w.detail) && (
                <span className="muted small">
                  Instale o uv: <code>winget install astral-sh.uv</code> e reabra o Jasmim.
                </span>
              )}
            </div>
            <label className="field">
              Modelo de transcrição (Whisper, não é o do Ollama)
              <input
                defaultValue={s.whisperManagedModel}
                placeholder="padrão: large-v3-turbo, o mesmo da Groq"
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v !== s.whisperManagedModel) window.jasmim.saveSettings({ whisperManagedModel: v })
                }}
              />
              <span className="muted small">Deixe vazio. Para trocar: small, large-v3 ou um repositório faster-whisper do Hugging Face.</span>
            </label>
          </div>
        )}

        {usesLocal && mode === 'servidor' && (
          <div className="form-grid">
            <label className="field">
              Endereço do servidor Whisper
              <input
                defaultValue={s.whisperUrl}
                placeholder="http://localhost:8000/v1"
                onBlur={(e) => window.jasmim.saveSettings({ whisperUrl: e.target.value.trim() })}
              />
            </label>
            <label className="field">
              Modelo de transcrição do servidor (não é o do Ollama)
              <input
                defaultValue={s.whisperModel}
                placeholder="Systran/faster-whisper-small"
                onBlur={(e) => window.jasmim.saveSettings({ whisperModel: e.target.value.trim() })}
              />
            </label>
          </div>
        )}

        {!ears.ok && (
          <p className="small cooldown-note">
            <i className="dot dot-warn" />
            {ears.text}. {ears.note}
          </p>
        )}
        <p className="muted small">Se tudo falhar e o modelo offline estiver baixado (Ajustes), a barra usa o Vosk.</p>
      </div>
    </>
  )
}

function Summaries({ state }: Pick<PageProps, 'state'>): JSX.Element {
  const s = state.settings
  const options: { id: Settings['summaryProvider']; label: string; ok: boolean }[] = [
    { id: 'chat', label: 'O mesmo cérebro da conversa', ok: true },
    { id: 'ollama', label: `Ollama (${s.models.ollama}, no PC)`, ok: true },
    { id: 'groq', label: 'Groq', ok: state.keysSet.groq },
    { id: 'gemini', label: 'Gemini', ok: state.keysSet.gemini },
    { id: 'openai', label: 'ChatGPT', ok: state.keysSet.openai }
  ]
  return (
    <>
      <Section
        id="sec-resumos"
        icon={FileText}
        title="Resumos falados"
        sub="Quando uma tarefa do Claude Code termina, alguém resume o relato para ela falar."
      />
      <div className="panel form-grid">
        <label className="field">
          Quem resume
          <select
            value={s.summaryProvider}
            onChange={(e) => window.jasmim.saveSettings({ summaryProvider: e.target.value as Settings['summaryProvider'] })}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id} disabled={!o.ok}>
                {o.label}
                {o.ok ? '' : ' (sem chave)'}
              </option>
            ))}
          </select>
        </label>
        <p className="muted small">Mandar para o Ollama ou outro provedor poupa o limite do cérebro principal.</p>
      </div>
    </>
  )
}

function Memory({ state }: Pick<PageProps, 'state'>): JSX.Element {
  const s = state.settings
  return (
    <>
      <Section id="sec-memoria" icon={MessagesSquare} title="Memória da conversa" sub="Quando ela esquece o assunto anterior." />
      <div className="panel form-grid">
        <label className="field">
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
