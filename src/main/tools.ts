import { shell } from 'electron'
import { execFile, spawn } from 'node:child_process'
import type { Card, MemoryCategory, WeatherCard } from '../shared/types'
import { findCodeSession, listCode, openProjectFile, sendCode } from './code'
import { getMedia, mediaControl } from './media'
import { addMemory, addReminder, getSettings } from './store'

export interface ToolResult {
  data: unknown
  card?: Card
}

const CATEGORIES: MemoryCategory[] = ['pessoal', 'trabalho', 'saude', 'gostos', 'rotina', 'outros']

export const TOOL_DEFS = [
  fn('tocar_musica', 'Abre o Spotify buscando uma música, artista, álbum ou playlist.', {
    consulta: { type: 'string', description: 'O que tocar, ex: "AC/DC Highway to Hell"' }
  }, ['consulta']),
  fn('controle_midia', 'Controla a mídia e o volume do PC.', {
    acao: { type: 'string', enum: ['play_pause', 'proxima', 'anterior', 'volume_mais', 'volume_menos', 'mudo'] }
  }, ['acao']),
  fn('o_que_esta_tocando', 'Diz qual música está tocando agora no PC (qualquer player: Spotify, SimpMusic, YouTube…).', {}),
  fn('programar', 'Repassa um pedido de programação (criar, alterar, revisar, testar código) para o Claude Code numa conversa de código do usuário. Use sempre que o usuário pedir algo para o Claude ou sobre um projeto de código. Você não escreve código: só repassa o pedido com clareza.', {
    pedido: { type: 'string', description: 'O pedido completo para o Claude, reescrito de forma clara' },
    projeto: { type: 'string', description: 'Nome do projeto/conversa de código, se o usuário citou. Omita para usar a mais recente.' }
  }, ['pedido']),
  fn('status_programacao', 'Diz o que o Claude está fazendo nas conversas de código e o resultado da última tarefa.', {}),
  fn('abrir_arquivo_projeto', 'Abre um arquivo de um projeto de código do usuário (ex.: o index.html no navegador) ou a pasta do projeto no Explorer. O app acha o caminho sozinho: passe só o nome ou o caminho relativo que o Claude citou. Nunca invente caminhos completos.', {
    arquivo: { type: 'string', description: 'Nome ou caminho relativo do arquivo, ex.: "index.html" ou "src/app.css". Omita para abrir a pasta do projeto.' },
    projeto: { type: 'string', description: 'Nome do projeto/conversa de código. Omita para usar a mais recente.' }
  }),
  fn('previsao_tempo', 'Busca o clima atual e a previsão das próximas horas.', {
    cidade: { type: 'string', description: 'Cidade. Se omitida, usa a cidade padrão do usuário.' }
  }),
  fn('abrir', 'Abre um app conhecido (spotify, chrome, bloco de notas, calculadora, explorador, configurações, whatsapp, youtube, gmail) ou um site.', {
    alvo: { type: 'string', description: 'Nome do app ou endereço do site' }
  }, ['alvo']),
  fn('pesquisar_web', 'Abre uma pesquisa no Google no navegador.', {
    consulta: { type: 'string' }
  }, ['consulta']),
  fn('lembrar', 'Salva um fato importante sobre o usuário na memória de longo prazo.', {
    fato: { type: 'string', description: 'Frase curta e autossuficiente, ex: "A namorada do usuário se chama Ana"' },
    categoria: { type: 'string', enum: CATEGORIES }
  }, ['fato', 'categoria']),
  fn('criar_lembrete', 'Agenda um lembrete que vai aparecer como notificação.', {
    texto: { type: 'string' },
    em_minutos: { type: 'number', description: 'Daqui a quantos minutos' }
  }, ['texto', 'em_minutos'])
]

function fn(name: string, description: string, properties: Record<string, unknown>, required: string[] = []) {
  return { type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } }
}

const norm = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

// Apenas alvos fixos: o modelo nunca injeta texto livre num comando do sistema.
const APPS: Record<string, { url?: string; exe?: string }> = {
  spotify: { url: 'spotify:' },
  chrome: { exe: 'chrome' },
  navegador: { url: 'https://www.google.com' },
  'bloco de notas': { exe: 'notepad' },
  notepad: { exe: 'notepad' },
  calculadora: { exe: 'calc' },
  explorador: { exe: 'explorer' },
  arquivos: { exe: 'explorer' },
  configuracoes: { url: 'ms-settings:' },
  whatsapp: { url: 'whatsapp:' },
  youtube: { url: 'https://www.youtube.com' },
  gmail: { url: 'https://mail.google.com' },
  github: { url: 'https://github.com' }
}

const MEDIA_KEYS: Record<string, number> = {
  play_pause: 179, proxima: 176, anterior: 177, volume_mais: 175, volume_menos: 174, mudo: 173
}

export async function runTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
  try {
    switch (name) {
      case 'tocar_musica': {
        const q = String(args.consulta ?? '')
        await shell.openExternal(`spotify:search:${encodeURIComponent(q)}`)
        return { data: { ok: true, info: `Spotify aberto na busca "${q}"` } }
      }
      case 'programar': {
        const s = findCodeSession(args.projeto ? String(args.projeto) : undefined)
        if (!s) {
          return { data: { ok: false, erro: args.projeto ? `não achei a conversa de código "${args.projeto}"` : 'não há conversas de código; crie uma na tela Código' } }
        }
        if (s.running) return { data: { ok: false, erro: `o Claude ainda está trabalhando em "${s.title}"` } }
        // roda em segundo plano: a resposta falada sai já, e o resultado é anunciado quando terminar
        sendCode(s.id, String(args.pedido ?? ''), 'voz')
        return { data: { ok: true, conversa: s.title, modelo: s.model, info: 'o Claude começou; aviso quando terminar' } }
      }
      case 'status_programacao': {
        const list = listCode().slice(0, 5)
        return {
          data: list.map((s) => {
            const last = [...s.messages].reverse()
            return {
              conversa: s.title,
              ambiente: s.env === 'wsl' ? `WSL ${s.distro}` : 'Windows',
              pasta: s.dir,
              trabalhando: s.running,
              ultimo_passo: s.running ? last.find((m) => m.role === 'tool')?.text : undefined,
              ultima_resposta: last.find((m) => m.role === 'assistant')?.text.slice(0, 300)
            }
          })
        }
      }
      case 'abrir_arquivo_projeto': {
        const s = findCodeSession(args.projeto ? String(args.projeto) : undefined)
        if (!s) {
          return { data: { ok: false, erro: args.projeto ? `não achei o projeto "${args.projeto}"` : 'não há projetos de código; crie uma conversa na tela Código' } }
        }
        const r = await openProjectFile(s, String(args.arquivo ?? ''))
        return { data: r.ok ? { ok: true, projeto: s.title, arquivo: r.path, como: r.how } : { ok: false, projeto: s.title, erro: r.error } }
      }
      case 'o_que_esta_tocando': {
        const m = getMedia()
        if (!m) return { data: { tocando: false } }
        return { data: { tocando: m.playing, titulo: m.title, artista: m.artist, album: m.album, app: m.app } }
      }
      case 'controle_midia': {
        const acao = String(args.acao)
        const direct = { play_pause: 'toggle', proxima: 'next', anterior: 'prev' } as const
        if (acao in direct && (process.platform === 'win32' || getMedia())) {
          mediaControl(direct[acao as keyof typeof direct])
          return { data: { ok: true } }
        }
        const code = MEDIA_KEYS[acao]
        if (!code) return { data: { ok: false, erro: 'ação desconhecida' } }
        if (process.platform !== 'win32') return { data: { ok: false, erro: 'só disponível no Windows por enquanto' } }
        const reps = String(args.acao).startsWith('volume') ? 5 : 1
        const cmd = `$w=New-Object -ComObject WScript.Shell; 1..${reps} | % { $w.SendKeys([char]${code}) }`
        execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true })
        return { data: { ok: true } }
      }
      case 'previsao_tempo': {
        const card = await weather(String(args.cidade || getSettings().city))
        return { data: card, card }
      }
      case 'abrir': {
        const raw = String(args.alvo ?? '').trim()
        const alvo = norm(raw)
        const app = APPS[alvo]
        if (app?.url) {
          await shell.openExternal(app.url)
          return { data: { ok: true } }
        }
        if (app?.exe) {
          if (process.platform === 'win32') {
            spawn('cmd', ['/c', 'start', '', app.exe], { detached: true, windowsHide: true }).unref()
          } else {
            spawn('open', ['-a', app.exe], { detached: true }).unref()
          }
          return { data: { ok: true } }
        }
        // Só endereços de site de verdade (dominio.tld/...). Caminhos de arquivo viravam "https://file/..." no navegador.
        if (/^[a-z]:[\\/]|^file:|^[\\/]/i.test(raw)) {
          return { data: { ok: false, erro: 'isso é um arquivo; use abrir_arquivo_projeto com o nome do arquivo' } }
        }
        const site = /^https?:\/\//i.test(raw) ? raw : /^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/.test(raw) ? `https://${raw}` : null
        if (site) {
          const u = new URL(site)
          if (u.protocol === 'https:' || u.protocol === 'http:') {
            await shell.openExternal(u.toString())
            return { data: { ok: true } }
          }
        }
        return { data: { ok: false, erro: `não conheço o app "${args.alvo}"` } }
      }
      case 'pesquisar_web': {
        await shell.openExternal(`https://www.google.com/search?q=${encodeURIComponent(String(args.consulta ?? ''))}`)
        return { data: { ok: true } }
      }
      case 'lembrar': {
        const cat = CATEGORIES.includes(args.categoria as MemoryCategory) ? (args.categoria as MemoryCategory) : 'outros'
        addMemory(String(args.fato ?? ''), cat)
        return { data: { ok: true } }
      }
      case 'criar_lembrete': {
        const min = Math.max(0.5, Number(args.em_minutos) || 1)
        const r = addReminder(String(args.texto ?? ''), Date.now() + min * 60_000)
        return { data: { ok: true, horario: new Date(r.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) } }
      }
      default:
        return { data: { ok: false, erro: 'ferramenta desconhecida' } }
    }
  } catch (e) {
    return { data: { ok: false, erro: (e as Error).message } }
  }
}

const WMO: Record<number, [string, string]> = {
  0: ['Céu limpo', '☀️'], 1: ['Poucas nuvens', '🌤️'], 2: ['Parcialmente nublado', '⛅'], 3: ['Nublado', '☁️'],
  45: ['Neblina', '🌫️'], 48: ['Neblina', '🌫️'], 51: ['Garoa', '🌦️'], 53: ['Garoa', '🌦️'], 55: ['Garoa forte', '🌧️'],
  61: ['Chuva fraca', '🌦️'], 63: ['Chuva', '🌧️'], 65: ['Chuva forte', '🌧️'], 80: ['Pancadas de chuva', '🌦️'],
  81: ['Pancadas de chuva', '🌧️'], 82: ['Temporal', '⛈️'], 95: ['Trovoadas', '⛈️'], 96: ['Trovoadas', '⛈️'], 99: ['Trovoadas', '⛈️']
}
const wmo = (c: number): [string, string] => WMO[c] ?? ['—', '🌡️']

async function weather(city: string): Promise<WeatherCard> {
  const g = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=pt`
  ).then((r) => r.json())
  const place = g.results?.[0]
  if (!place) throw new Error(`cidade "${city}" não encontrada`)
  const f = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
      `&current=temperature_2m,apparent_temperature,weather_code` +
      `&hourly=temperature_2m,weather_code,precipitation_probability` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=2`
  ).then((r) => r.json())
  const nowHour = String(f.current.time).slice(0, 13)
  const start = Math.max(0, (f.hourly.time as string[]).findIndex((t) => t.slice(0, 13) === nowHour))
  const hours = (f.hourly.time as string[]).slice(start, start + 5).map((t, i) => ({
    label: `${Number(t.slice(11, 13))}h`,
    temp: Math.round(f.hourly.temperature_2m[start + i]),
    icon: wmo(f.hourly.weather_code[start + i])[1],
    rain: f.hourly.precipitation_probability[start + i] ?? 0
  }))
  const [desc, icon] = wmo(f.current.weather_code)
  return {
    type: 'weather',
    city: place.name,
    temp: Math.round(f.current.temperature_2m),
    feels: Math.round(f.current.apparent_temperature),
    desc,
    icon,
    max: Math.round(f.daily.temperature_2m_max[0]),
    min: Math.round(f.daily.temperature_2m_min[0]),
    rain: f.daily.precipitation_probability_max[0] ?? 0,
    hours
  }
}
