import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import readline from 'node:readline'
import mediaScriptAsset from '../../resources/media-win.ps1?asset'
import type { MediaAction, NowPlaying } from '../shared/types'
import { unpacked } from './paths'

const mediaScript = unpacked(mediaScriptAsset)

/**
 * "Tocando agora" de qualquer player do sistema.
 * Windows: processo PowerShell persistente lendo o GSMTC (o mesmo do painel de mídia do Windows).
 * macOS: AppleScript para Spotify e Música (o MediaRemote geral é fechado no macOS 15.4+).
 */

let current: NowPlaying | null = null
let listener: (m: NowPlaying | null) => void = () => {}
let proc: ChildProcessWithoutNullStreams | null = null
let stopped = false
const artCache = new Map<string, string>()

export const getMedia = (): NowPlaying | null => current
export function onMediaChange(cb: (m: NowPlaying | null) => void): void {
  listener = cb
}

function publish(next: NowPlaying | null): void {
  current = next
  listener(next)
}

const KNOWN_APPS: [RegExp, string][] = [
  [/spotify/i, 'Spotify'], [/simpmusic/i, 'SimpMusic'], [/brave/i, 'Brave'], [/msedge|edge/i, 'Edge'],
  [/chrome/i, 'Chrome'], [/firefox/i, 'Firefox'], [/opera/i, 'Opera'], [/zunemusic|music\.ui/i, 'Media Player'],
  [/vlc/i, 'VLC'], [/deezer/i, 'Deezer'], [/tidal/i, 'Tidal'], [/youtube/i, 'YouTube Music']
]

export function friendlyApp(aumid: string): string {
  const known = KNOWN_APPS.find(([re]) => re.test(aumid))
  if (known) return known[1]
  let name = aumid.split('!').pop() ?? aumid
  name = name.split('\\').pop() ?? name
  name = name.replace(/\.exe$/i, '').split('.')[0].split('_')[0]
  if (/^[0-9A-F]{12,}$/i.test(name)) return 'Navegador'
  return name.charAt(0).toUpperCase() + name.slice(1)
}

const norm = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

/** Capa via busca pública do iTunes; só aceita quando o artista bate, para não mostrar capa errada. */
async function lookupArt(artist: string, title: string): Promise<string | undefined> {
  const key = `${artist}|${title}`
  if (artCache.has(key)) return artCache.get(key) || undefined
  let art = ''
  try {
    const term = encodeURIComponent(`${artist} ${title}`)
    const j = await fetch(`https://itunes.apple.com/search?term=${term}&entity=song&limit=5&country=BR`, {
      signal: AbortSignal.timeout(6000)
    }).then((r) => r.json())
    const a = norm(artist)
    const hit = (j.results as { artistName: string; artworkUrl100: string }[]).find((r) => {
      const ra = norm(r.artistName)
      return ra && a && (ra.includes(a) || a.includes(ra))
    })
    if (hit) art = hit.artworkUrl100.replace('100x100bb', '600x600bb')
  } catch {
    /* sem internet ou API fora: fica sem capa */
  }
  artCache.set(key, art)
  return art || undefined
}

async function handleRaw(raw: Record<string, unknown>): Promise<void> {
  if (raw.error) return
  if (raw.none || !raw.title) return publish(null)
  const prevKey = current ? `${current.artist}|${current.title}` : ''
  const artist = String(raw.artist ?? '')
  const title = String(raw.title ?? '')
  const lastUpdated = Number(raw.lastUpdated)
  const next: NowPlaying = {
    app: friendlyApp(String(raw.app ?? '')),
    title,
    artist,
    album: String(raw.album ?? ''),
    playing: raw.status === 'Playing' || raw.status === 'playing',
    position: Number(raw.position) || 0,
    duration: Number(raw.duration) || 0,
    positionAt: lastUpdated > 0 ? lastUpdated : Date.now(),
    art: prevKey === `${artist}|${title}` ? current?.art : (raw.art as string) || undefined
  }
  publish(next)
  if (!next.art && artist && prevKey !== `${artist}|${title}`) {
    const art = await lookupArt(artist, title)
    if (art && current && current.title === title && current.artist === artist) publish({ ...current, art })
  }
}

function startWindows(): void {
  proc = spawn('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', mediaScript], {
    windowsHide: true
  })
  readline.createInterface({ input: proc.stdout }).on('line', (line) => {
    try {
      const raw = JSON.parse(line)
      if (raw.error) console.error('[mídia]', raw.error)
      handleRaw(raw)
    } catch {
      console.error('[mídia] linha inesperada:', line.slice(0, 200))
    }
  })
  proc.stderr.on('data', (d) => console.error('[mídia]', String(d).trim().slice(0, 300)))
  proc.on('exit', () => {
    proc = null
    if (!stopped) setTimeout(startWindows, 3000) // se o PowerShell cair, sobe de novo
  })
}

// ---------- macOS ----------
const MAC_SCRIPT = (app: string): string => `
if application "${app}" is running then
  tell application "${app}"
    if player state is stopped then return "none"
    set t to current track
    set out to (name of t) & "\\n" & (artist of t) & "\\n" & (album of t) & "\\n" & (player state as string) & "\\n" & (player position as string) & "\\n" & (duration of t as string)
    ${app === 'Spotify' ? 'set out to out & "\\n" & (artwork url of t)' : ''}
    return out
  end tell
end if
return "none"`

function osa(script: string): Promise<string> {
  return new Promise((res) => execFile('osascript', ['-e', script], { timeout: 4000 }, (_e, out) => res(String(out ?? '').trim())))
}

let macApp: 'Spotify' | 'Music' | null = null
async function pollMac(): Promise<void> {
  for (const app of ['Spotify', 'Music'] as const) {
    const out = await osa(MAC_SCRIPT(app))
    if (!out || out === 'none') continue
    const [title, artist, album, state, pos, dur, art] = out.split('\n')
    macApp = app
    // Spotify informa a duração em ms; Música em segundos.
    const duration = app === 'Spotify' ? Number(dur) / 1000 : Number(dur)
    await handleRaw({
      app: app === 'Music' ? 'Música' : app, title, artist, album,
      status: state, position: Number(pos), duration, lastUpdated: Date.now(), art
    })
    return
  }
  macApp = null
  if (current) publish(null)
}

export function startMedia(): void {
  if (process.platform === 'win32') startWindows()
  else if (process.platform === 'darwin') {
    pollMac()
    setInterval(pollMac, 2000)
  }
}

export function stopMedia(): void {
  stopped = true
  proc?.kill()
}

export function mediaControl(action: MediaAction): void {
  if (proc) {
    proc.stdin.write(action + '\n')
    return
  }
  if (process.platform === 'darwin' && macApp) {
    const cmd = { toggle: 'playpause', next: 'next track', prev: 'previous track', play: 'play', pause: 'pause' }[action]
    osa(`tell application "${macApp}" to ${cmd}`).then(pollMac)
  }
}
