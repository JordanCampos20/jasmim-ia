export type ProviderId = 'groq' | 'gemini' | 'openai' | 'ollama' | 'claude'
export type BrainMode = 'auto' | 'manual' | 'local'
export type MemoryCategory = 'pessoal' | 'trabalho' | 'saude' | 'gostos' | 'rotina' | 'outros'
export type Page = 'inicio' | 'conversa' | 'codigo' | 'terminal' | 'cerebro' | 'memoria' | 'lembretes' | 'celular' | 'config'
export type MediaAction = 'toggle' | 'next' | 'prev' | 'play' | 'pause'
/** Quem transcreve a voz. auto = Groq, depois OpenAI, depois o Whisper local; offline = só o modelo Vosk da barra. */
export type SttProvider = 'auto' | 'groq' | 'openai' | 'whisper-local' | 'offline'

export interface Settings {
  userName: string
  assistantName: string
  brainMode: BrainMode
  provider: ProviderId
  models: Record<ProviderId, string>
  ollamaUrl: string
  /** Quanto tempo o Ollama mantém o modelo na GPU depois de usar ('5m', '30m', '2h' ou '-1' = sempre). */
  ollamaKeepAlive: string
  hotkey: string
  speak: boolean
  city: string
  showBar: boolean
  /** Janela principal grudada no topo da tela (embaixo da barra) em vez de solta. */
  dockMain: boolean
  openAtLogin: boolean
  wakeWord: boolean
  companionEnabled: boolean
  companionToken: string
  companionPort: number
  /** neural = Edge (internet); kokoro = Kokoro-82M no PC (CPU); sistema = voz do Windows. */
  voiceEngine: 'neural' | 'kokoro' | 'sistema'
  /** Voz do Kokoro (pf_dora, pm_alex, pm_santa). */
  kokoroVoice: string
  voiceName: string
  /** velocidade da fala em %, ex.: 8 = 8% mais rápida */
  voiceRate: number
  /** Comandos liberados no modo "Editar arquivos" (formato --allowedTools do Claude Code). */
  codeAllowedCommands: string[]
  /** Procura e baixa atualizações do GitHub sozinho. */
  autoUpdate: boolean
  /**
   * Modo conversa: depois de responder por voz, volta a ouvir sozinha (sem precisar do "Ei, Jasmim").
   * perguntas = só quando ela pergunta algo; sempre = depois de toda resposta falada.
   */
  conversationMode: 'nunca' | 'perguntas' | 'sempre'
  /** Onde a voz cria projetos novos no Windows (vazio = <pasta do usuário>\Projetos). */
  codeProjectsDir: string
  /** Onde a voz cria projetos novos no WSL (aceita ~). */
  codeProjectsDirWsl: string
  /** Pelo celular também: terminal, SSH, navegador e mudança de permissões (desligado por padrão). */
  companionPowerTools: boolean
  /** Modo automático: usa o Ollama do PC como reserva quando as nuvens batem o limite ou falham. */
  autoUseOllama: boolean
  /** Modo automático: o Claude Code do PC como última reserva. */
  autoUseClaude: boolean
  /** Quem resume em voz os relatos do Claude Code. chat = o mesmo cérebro da conversa. */
  summaryProvider: 'chat' | Exclude<ProviderId, 'claude'>
  sttProvider: SttProvider
  /** Servidor Whisper local compatível com a API da OpenAI (ex.: http://localhost:8000/v1). Vazio = desligado. */
  whisperUrl: string
  whisperModel: string
  /** O Jasmim sobe e derruba o próprio Whisper (Python via uv, GPU se houver) em 127.0.0.1:8765. */
  whisperManaged: boolean
  /** Modelo do Whisper gerenciado (nome do faster-whisper ou repositório do Hugging Face). Vazio = padrão. */
  whisperManagedModel: string
  /** Minutos sem conversa para começar um contexto novo (0 = nunca). O histórico continua visível. */
  contextIdleMinutes: number
}

export type UpdateStatus = 'dev' | 'idle' | 'checking' | 'latest' | 'downloading' | 'ready' | 'error'

export interface UpdateInfo {
  status: UpdateStatus
  /** versão instalada */
  current: string
  /** versão nova encontrada/baixada */
  version?: string
  percent?: number
  checkedAt?: number
  error?: string
}

export interface Memory {
  id: string
  text: string
  category: MemoryCategory
  createdAt: number
}

export interface WeatherCard {
  type: 'weather'
  city: string
  temp: number
  desc: string
  icon: string
  max: number
  min: number
  feels: number
  rain: number
  hours: { label: string; temp: number; icon: string; rain: number }[]
}

export type Card = WeatherCard

export interface ChatMsg {
  id: string
  role: 'user' | 'assistant'
  content: string
  at: number
  source?: 'voz' | 'texto'
  card?: Card
}

export interface Reminder {
  id: string
  text: string
  at: number
  done: boolean
}

export interface NowPlaying {
  app: string
  title: string
  artist: string
  album: string
  playing: boolean
  /** segundos; 0 quando o player não informa */
  position: number
  duration: number
  /** quando position foi medida (ms epoch) */
  positionAt: number
  art?: string
}

// ---------- Código (conversas com o Claude Code) ----------
export type CodeEnv = 'windows' | 'wsl'
/** Mesmos modos do Claude Code. */
export type CodePermission = 'plan' | 'acceptEdits' | 'bypassPermissions'

export interface CodeMsg {
  id: string
  role: 'user' | 'assistant' | 'tool' | 'result' | 'error'
  text: string
  at: number
  model?: string
  /** só em role=result */
  costUsd?: number
  durationMs?: number
}

export interface CodeSession {
  id: string
  title: string
  env: CodeEnv
  distro?: string
  /** Pasta do projeto: caminho Windows (env=windows) ou Linux (env=wsl). */
  dir: string
  model: string
  permission: CodePermission
  claudeSessionId?: string
  messages: CodeMsg[]
  running: boolean
  /** O Claude terminou esperando uma resposta do usuário: a pergunta resumida. Some no próximo pedido. */
  pending?: string
  /** Pedidos que esperam o atual terminar ("quando terminar, roda os testes"), com quem pediu. */
  queue?: { prompt: string; origin: 'app' | 'voz' }[]
  /** Ferramentas/comandos negados na última tarefa (modo "Editar arquivos" não pode perguntar). */
  blocked?: string[]
  /** Negados e perigosos (sudo, rm -rf…): a voz não libera, só à mão nos Ajustes. */
  blockedDanger?: string[]
  /** Liberados só nesta conversa (formato --allowedTools), ex.: depois de "pode liberar". */
  extraAllowed?: string[]
  /** browser = automações no navegador (Claude + Playwright). */
  kind?: 'code' | 'browser'
  createdAt: number
  updatedAt: number
}

// ---------- Terminais (controlados por voz) ----------
export type TerminalKind = 'windows' | 'wsl' | 'ssh'

export interface TerminalInfo {
  id: string
  title: string
  kind: TerminalKind
  /** distro (wsl) ou host (ssh) */
  target?: string
  alive: boolean
  createdAt: number
}

export interface NewTerminal {
  kind: TerminalKind
  distro?: string
  host?: string
  cwd?: string
  title?: string
}

export interface CodeEnvInfo {
  windowsClaude: boolean
  distros: { name: string; claude: boolean }[]
  terminal: boolean
}

export type NewCodeSession = Pick<CodeSession, 'title' | 'env' | 'distro' | 'dir' | 'model' | 'permission'>

/** Resultado de levar o Claude do Windows (memória, skills, plugins) para o WSL. */
export interface ClaudeSyncReport {
  ok: boolean
  /** uma linha por item: "OK ..." ou "ERRO ..." */
  lines: string[]
  error?: string
}

export interface CompanionInfo {
  url: string
  qr: string
  addresses: string[]
}

export type WakeStatus = 'sem-modelo' | 'baixando' | 'pronto' | 'erro'

export interface AppState {
  settings: Settings
  keysSet: Record<ProviderId, boolean>
  memories: Memory[]
  history: ChatMsg[]
  reminders: Reminder[]
  hotkeyOk: boolean
  brainReady: boolean
  voiceReady: boolean
  platform: string
  claudeAvailable: boolean
  wakeStatus: WakeStatus
  wakeError?: string
  wakeModelUrl: string
  companion: CompanionInfo | null
  companionError?: string
  media: NowPlaying | null
  update: UpdateInfo
  /** Dá para transcrever pela nuvem ou pelo Whisper local (sem contar o modelo offline da barra). */
  sttCloud: boolean
  /** Mensagens do histórico com at >= contextStart são o contexto atual da conversa. */
  contextStart: number
  /** Provedores pausados depois de bater o limite ou falhar, com o horário em que voltam (ms epoch). */
  cooldowns: { label: string; until: number }[]
  /** Whisper local gerenciado pelo Jasmim. */
  whisper: { status: WhisperStatus; detail: string }
}

export type WhisperStatus = 'off' | 'iniciando' | 'pronto' | 'erro'

export interface TranscribeResult {
  text: string
  error?: string
  /** Nenhum serviço conseguiu: a barra tenta o modelo offline, se estiver baixado. */
  useOffline?: boolean
}

export interface AskResult {
  reply: string
  card?: Card
  provider?: string
  error?: string
}

export interface TestResult {
  ok: boolean
  provider?: string
  ms?: number
  reply?: string
  error?: string
}

export interface JasmimApi {
  getState(): Promise<AppState>
  saveSettings(patch: Partial<Settings>): Promise<AppState>
  setKey(provider: ProviderId, key: string): Promise<AppState>
  addMemory(text: string, category: MemoryCategory): Promise<void>
  deleteMemory(id: string): Promise<void>
  clearHistory(): Promise<void>
  /** Começa um contexto novo: o histórico continua visível, mas o cérebro deixa de recebê-lo. */
  newConversation(): Promise<void>
  addReminder(text: string, minutes: number): Promise<void>
  deleteReminder(id: string): Promise<void>
  ask(text: string, source: 'voz' | 'texto'): Promise<AskResult>
  transcribe(audio: ArrayBuffer, mime: string): Promise<TranscribeResult>
  testBrain(): Promise<TestResult>
  downloadWakeModel(): Promise<void>
  regenerateCompanionToken(): Promise<AppState>
  getMedia(): Promise<NowPlaying | null>
  mediaControl(action: MediaAction): void
  onMedia(cb: (m: NowPlaying | null) => void): () => void
  /** MP3 da voz neural; erro quando indisponível (a barra cai para a voz do sistema). */
  tts(text: string): Promise<{ audio?: ArrayBuffer; mime?: string; error?: string }>
  /** Abre a conexão da voz neural antes da resposta chegar. */
  ttsWarm(): void
  setBarFocusable(focusable: boolean): void
  // atualizações
  checkUpdates(): Promise<UpdateInfo>
  installUpdate(): void
  // código
  codeList(): Promise<CodeSession[]>
  codeEnvs(refresh?: boolean): Promise<CodeEnvInfo>
  /** A pasta do projeto existe (no Windows ou dentro do WSL)? */
  codeDirExists(s: Pick<NewCodeSession, 'env' | 'distro' | 'dir'>): Promise<boolean>
  /** createDir: cria a pasta (mkdir -p) se ela ainda não existir. */
  codeCreate(s: NewCodeSession, createDir?: boolean): Promise<CodeSession>
  codeUpdate(id: string, patch: Partial<Pick<CodeSession, 'title' | 'model' | 'permission'>>): Promise<void>
  codeDelete(id: string): Promise<void>
  codeSend(id: string, prompt: string): Promise<void>
  codeStop(id: string): void
  codeOpenTerminal(id: string): Promise<{ error?: string }>
  codeInstallWsl(distro: string): void
  /** Abre a pasta do projeto no Explorer (no WSL, pelo \\wsl.localhost). */
  codeOpenFolder(id: string): Promise<{ error?: string }>
  /** Copia CLAUDE.md, skills, memórias e plugins do Claude do Windows para o Claude dentro do WSL. */
  claudeSyncWsl(distro: string): Promise<ClaudeSyncReport>
  pickFolder(): Promise<string | null>
  onCodeUpdate(cb: (id: string) => void): () => void
  // terminais
  termList(): Promise<TerminalInfo[]>
  termCreate(t: NewTerminal): Promise<TerminalInfo>
  /** Texto já digitado até agora (para redesenhar ao abrir a tela). */
  termBuffer(id: string): Promise<string>
  termWrite(id: string, data: string): void
  termResize(id: string, cols: number, rows: number): void
  termClose(id: string): void
  sshHosts(): Promise<string[]>
  onTermData(cb: (id: string, data: string) => void): () => void
  /** Lista mudou (terminal aberto, fechado ou terminou). id = terminal para focar, se houver. */
  onTermChange(cb: (focusId?: string) => void): () => void
  listen(): void
  openApp(page?: Page): void
  setBarSize(width: number, height: number, visible: boolean): void
  /** O mouse está sobre a pílula? Fora dela, a janela transparente deixa o clique passar. */
  setBarMouse(inside: boolean): void
  onDataChanged(cb: () => void): () => void
  onNavigate(cb: (page: Page) => void): () => void
  onBarToggle(cb: () => void): () => void
  onBarAnnounce(cb: (text: string, expectReply?: boolean) => void): () => void
  /** O processo principal pede para a tela Código mostrar uma conversa (ex.: criada por voz). */
  onCodeSelect(cb: (id: string) => void): () => void
  /** Barra: o PC pede para transcrever offline um áudio vindo do celular. */
  onTranscribeRequest(cb: (audio: ArrayBuffer, mime: string) => Promise<{ text: string; error?: string }>): () => void
}
