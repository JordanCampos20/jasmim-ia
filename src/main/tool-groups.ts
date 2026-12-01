import { toolsFor, type ToolOrigin } from './tools'

/**
 * Mandar as 23 ferramentas em todo pedido custa ~3,5 mil tokens: com o prompt e o histórico, um turno
 * com ferramenta passa do limite por minuto do plano grátis da Groq. Aqui escolhemos só os grupos que
 * o pedido parece precisar; se faltar algo, o modelo chama "mais_ferramentas" e recebe todas.
 */

export type ToolGroup = 'basico' | 'codigo' | 'terminal' | 'navegador'

const GROUP_OF: Record<string, ToolGroup> = {
  tocar_musica: 'basico',
  controle_midia: 'basico',
  o_que_esta_tocando: 'basico',
  previsao_tempo: 'basico',
  abrir: 'basico',
  pesquisar_web: 'basico',
  lembrar: 'basico',
  criar_lembrete: 'basico',
  programar: 'codigo',
  parar_programacao: 'codigo',
  ajustar_projeto: 'codigo',
  liberar_bloqueios: 'codigo',
  ler_resposta: 'codigo',
  continuar_no_terminal: 'codigo',
  abrir_projeto_codigo: 'codigo',
  status_programacao: 'codigo',
  abrir_arquivo_projeto: 'codigo',
  abrir_terminal: 'terminal',
  digitar_terminal: 'terminal',
  ler_terminal: 'terminal',
  fechar_terminal: 'terminal',
  listar_servidores_ssh: 'terminal',
  automatizar_navegador: 'navegador'
}

export const groupOf = (tool: string): ToolGroup => GROUP_OF[tool] ?? 'basico'

// Texto já sem acento e minúsculo.
const TRIGGERS: Record<Exclude<ToolGroup, 'basico'>, RegExp> = {
  codigo:
    /\b(claude|projeto|codig|cod(a|ar|ando)\b|program|commit|push|pull request|pr\b|branch|merge|repo|reposit|clon|arquivo|pasta|tela|componente|bug|test|deploy|build|compil|implement|plano|planej|refator|opus|sonnet|haiku|fila|pendente|liber|bloque|terminou|quando terminar|respondeu|cancela|^para\b|para (tudo|ele)\b|status|index\.|frontend|backend)/,
  terminal: /\b(terminal|terminais|ssh|servidor|wsl|powershell|bash|shell|comando|digit\w*|ctrl|control|enter|tecla|aperta|sai disso)\b/,
  navegador: /\b(navegador|site|sites|pagina web|login|loga|formulario|baix|download|edge|playwright|entra no|acessa o|confere (no|na) (site|web)|web)\b/
}

const META = 'mais_ferramentas'
export const META_TOOL = {
  type: 'function',
  function: {
    name: META,
    description:
      'Libera as outras ferramentas (projetos de código e Claude, terminais e SSH, navegador). Chame só se o pedido precisar de algo que não está nesta lista.',
    parameters: { type: 'object', properties: {}, required: [] as string[] }
  }
}
export const isMetaTool = (name: string): boolean => name === META

const norm = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

// Respostas curtas ("sim", "pode", "usa SQLite") continuam o assunto anterior.
let sticky: { groups: ToolGroup[]; at: number; turnsLeft: number } | null = null
const STICKY_MS = 5 * 60_000

/** O turno usou estas ferramentas: os grupos delas valem também para as próximas 2 falas. */
export function rememberGroups(tools: string[]): void {
  const groups = [...new Set(tools.map(groupOf))].filter((g) => g !== 'basico')
  if (groups.length) sticky = { groups, at: Date.now(), turnsLeft: 2 }
}

export interface Picked {
  groups: ToolGroup[]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tools: any[]
  /** true = todas as ferramentas (não precisa do mais_ferramentas). */
  all: boolean
}

/**
 * Grupos para este pedido. `extra` = grupos que o estado do app pede (ex.: um projeto pendente
 * esperando resposta torna "codigo" obrigatório). `all` força todas.
 */
export function pickTools(text: string, origin: ToolOrigin, extra: ToolGroup[] = [], all = false): Picked {
  const available = toolsFor(origin)
  if (all) return { groups: ['basico', 'codigo', 'terminal', 'navegador'], tools: available, all: true }
  const t = norm(text)
  const groups = new Set<ToolGroup>(['basico', ...extra])
  for (const [g, re] of Object.entries(TRIGGERS)) if (re.test(t)) groups.add(g as ToolGroup)
  if (sticky && Date.now() - sticky.at < STICKY_MS && sticky.turnsLeft > 0) {
    sticky.groups.forEach((g) => groups.add(g))
    sticky.turnsLeft--
  }
  const tools = available.filter((d) => groups.has(groupOf(d.function.name)))
  const everything = tools.length === available.length
  return { groups: [...groups], tools: everything ? tools : [...tools, META_TOOL], all: everything }
}
