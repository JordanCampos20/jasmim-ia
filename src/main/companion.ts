import crypto from 'node:crypto'
import fs from 'node:fs'
import type http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import QRCode from 'qrcode'
import icon from '../../resources/icon.png?asset'
import type { AskResult, CompanionInfo, MediaAction, NowPlaying } from '../shared/types'
import { getCertificate } from './cert'
import { companionPage } from './companion-page'
import { synthesize } from './tts'
import { addReminder, getHistory, getReminders, getSettings, updateSettings } from './store'

/**
 * App companion: o PC serve uma página (PWA) na rede local. O celular escaneia o QR Code,
 * que leva um token secreto; toda chamada à API exige esse token.
 */

// Algumas faixas de porta ficam reservadas pelo Windows (Hyper-V/WSL) sem aparecer no netstat;
// por isso tentamos várias e guardamos a que funcionou, para o link do celular não mudar.
const PORTS = [38765, 38766, 38767, 18765, 8787]
let port = 0

interface Deps {
  ask(text: string): Promise<AskResult>
  transcribe(audio: ArrayBuffer, mime: string): Promise<{ text: string; error?: string }>
  mediaControl(a: MediaAction): void
  getMedia(): NowPlaying | null
  onDataChanged(): void
}

let server: https.Server | null = null
let info: CompanionInfo | null = null
let lastError: string | undefined
const clients = new Set<http.ServerResponse>()
let deps: Deps

export const companionInfo = (): { info: CompanionInfo | null; error?: string } => ({ info, error: lastError })

export function lanAddresses(): string[] {
  const all: string[] = []
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) all.push(a.address)
  }
  const rank = (ip: string): number =>
    ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : ip.startsWith('100.') ? 3 : 4
  return all.sort((a, b) => rank(a) - rank(b))
}

function tokenOk(given: string | null | undefined): boolean {
  const want = Buffer.from(getSettings().companionToken)
  const got = Buffer.from(given ?? '')
  return got.length === want.length && crypto.timingSafeEqual(got, want)
}

function json(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > 64 * 1024) {
        reject(new Error('corpo grande demais'))
        req.destroy()
      } else chunks.push(c)
    })
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {})
      } catch {
        reject(new Error('JSON inválido'))
      }
    })
  })
}

function readRaw(req: http.IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > limit) {
        reject(new Error('áudio grande demais'))
        req.destroy()
      } else chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function snapshot(): unknown {
  const s = getSettings()
  return {
    assistantName: s.assistantName,
    userName: s.userName,
    history: getHistory().slice(-40),
    reminders: getReminders().filter((r) => !r.done),
    media: deps.getMedia()
  }
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://x')
  const p = url.pathname

  if (req.method === 'GET' && p === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    return void res.end(companionPage())
  }
  if (req.method === 'GET' && p === '/icon.png') {
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'max-age=86400' })
    return void res.end(fs.readFileSync(icon))
  }
  if (req.method === 'GET' && p === '/manifest.webmanifest') {
    res.writeHead(200, { 'content-type': 'application/manifest+json' })
    return void res.end(
      JSON.stringify({
        name: getSettings().assistantName,
        short_name: getSettings().assistantName,
        start_url: '/',
        display: 'standalone',
        background_color: '#0d0f0e',
        theme_color: '#0d0f0e',
        icons: [{ src: '/icon.png', sizes: '256x256', type: 'image/png' }]
      })
    )
  }

  if (!p.startsWith('/api/')) return json(res, 404, { error: 'não encontrado' })
  if (!tokenOk(req.headers['x-token'] as string | undefined ?? url.searchParams.get('t'))) {
    return json(res, 401, { error: 'Token inválido. Escaneie o QR Code de novo no PC.' })
  }

  try {
    if (req.method === 'GET' && p === '/api/state') return json(res, 200, snapshot())
    if (req.method === 'GET' && p === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' })
      res.write('retry: 3000\n\n')
      clients.add(res)
      const ping = setInterval(() => res.write(': ping\n\n'), 25_000)
      req.on('close', () => {
        clearInterval(ping)
        clients.delete(res)
      })
      return
    }
    if (req.method === 'POST' && p === '/api/ask') {
      const { text } = await readBody(req)
      const t = String(text ?? '').trim().slice(0, 2000)
      if (!t) return json(res, 400, { error: 'mensagem vazia' })
      return json(res, 200, await deps.ask(t))
    }
    if (req.method === 'POST' && p === '/api/voice') {
      const mime = String(req.headers['content-type'] ?? 'audio/webm').split(';')[0]
      if (!mime.startsWith('audio/')) return json(res, 400, { error: 'formato de áudio inválido' })
      const buf = await readRaw(req, 8 * 1024 * 1024)
      if (buf.length < 1000) return json(res, 400, { error: 'Não ouvi nada.' })
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
      const t = await deps.transcribe(ab, mime)
      if (t.error) return json(res, 200, { error: t.error })
      if (!t.text) return json(res, 200, { error: 'Não entendi. Tenta de novo?' })
      const r = await deps.ask(t.text)
      return json(res, 200, { transcript: t.text, ...r })
    }
    if (req.method === 'POST' && p === '/api/tts') {
      const { text } = await readBody(req)
      const t = String(text ?? '').trim().slice(0, 1500)
      const s = getSettings()
      if (!t || s.voiceEngine !== 'neural') return json(res, 204, {})
      try {
        const mp3 = await synthesize(t, s.voiceName, s.voiceRate)
        res.writeHead(200, { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' })
        return void res.end(mp3)
      } catch {
        return json(res, 204, {})
      }
    }
    if (req.method === 'POST' && p === '/api/media') {
      const { action } = await readBody(req)
      if (!['toggle', 'next', 'prev', 'play', 'pause'].includes(String(action))) return json(res, 400, { error: 'ação inválida' })
      deps.mediaControl(action as MediaAction)
      return json(res, 200, { ok: true })
    }
    if (req.method === 'POST' && p === '/api/reminder') {
      const { text, minutes } = await readBody(req)
      const t = String(text ?? '').trim().slice(0, 300)
      if (!t) return json(res, 400, { error: 'lembrete vazio' })
      addReminder(t, Date.now() + Math.max(1, Number(minutes) || 15) * 60_000)
      deps.onDataChanged()
      return json(res, 200, { ok: true })
    }
    return json(res, 404, { error: 'não encontrado' })
  } catch (e) {
    return json(res, 400, { error: (e as Error).message })
  }
}

/** Avisa os celulares conectados. */
export function notifyCompanion(event: 'changed' | 'media', data?: unknown): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data ?? {})}\n\n`
  for (const c of clients) c.write(payload)
}

export async function startCompanion(d: Deps): Promise<void> {
  deps = d
  if (server) return
  lastError = undefined
  const saved = getSettings().companionPort
  const candidates = [...new Set([saved, ...PORTS].filter((p): p is number => !!p))]
  let tls: { key: string; cert: string }
  try {
    tls = getCertificate(lanAddresses())
  } catch (e) {
    lastError = `Não consegui criar o certificado HTTPS: ${(e as Error).message}`
    return
  }
  for (const p of candidates) {
    const srv = https.createServer({ key: tls.key, cert: tls.cert }, (req, res) => {
      handle(req, res).catch(() => json(res, 500, { error: 'erro interno' }))
    })
    const ok = await new Promise<boolean>((resolve) => {
      srv.once('error', (e: NodeJS.ErrnoException) => {
        console.error(`[celular] porta ${p} indisponível:`, e.code)
        resolve(false)
      })
      srv.listen(p, '0.0.0.0', () => resolve(true))
    })
    if (ok) {
      server = srv
      port = p
      if (saved !== p) updateSettings({ companionPort: p })
      break
    }
  }
  if (!server) lastError = `Nenhuma porta livre (${candidates.join(', ')}).`
  await refreshCompanionInfo()
}

export async function refreshCompanionInfo(): Promise<void> {
  if (!server) {
    info = null
    return
  }
  const addresses = lanAddresses()
  if (!addresses.length) {
    info = null
    lastError = 'Nenhuma rede local encontrada. Conecte o PC ao Wi-Fi.'
    return
  }
  const url = `https://${addresses[0]}:${port}/?t=${encodeURIComponent(getSettings().companionToken)}`
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 320, color: { dark: '#0d0f0e', light: '#f6ecd0' } })
  info = { url, qr, addresses }
}

export function stopCompanion(): void {
  for (const c of clients) c.end()
  clients.clear()
  server?.close()
  server = null
  info = null
}
