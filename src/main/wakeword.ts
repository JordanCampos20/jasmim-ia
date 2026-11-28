import { app, protocol } from 'electron'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type { WakeStatus } from '../shared/types'

/**
 * Modelo de voz offline (Vosk, português, ~32 MB) para ouvir "Ei, <nome>".
 * Baixado uma vez para a pasta do app e servido ao renderer por jasmim://models/vosk-pt.tar.gz.
 */

const MODEL_ZIP = 'https://alphacephei.com/vosk/models/vosk-model-small-pt-0.3.zip'
const MODEL_DIR = 'vosk-model-small-pt-0.3'
export const WAKE_MODEL_URL = 'jasmim://models/vosk-pt.tar.gz'

let status: WakeStatus = 'sem-modelo'
let error: string | undefined

const modelsDir = (): string => path.join(app.getPath('userData'), 'models')
const modelFile = (): string => path.join(modelsDir(), 'vosk-pt.tar.gz')

/** Precisa rodar antes do app ficar pronto. */
export function registerWakeScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'jasmim', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
  ])
}

export function initWake(): void {
  status = fs.existsSync(modelFile()) ? 'pronto' : 'sem-modelo'
  protocol.handle('jasmim', (req) => {
    const u = new URL(req.url)
    if (u.host === 'models' && u.pathname === '/vosk-pt.tar.gz' && fs.existsSync(modelFile())) {
      return new Response(fs.readFileSync(modelFile()), {
        headers: { 'content-type': 'application/gzip', 'access-control-allow-origin': '*' }
      })
    }
    return new Response('não encontrado', { status: 404, headers: { 'access-control-allow-origin': '*' } })
  })
}

export const wakeStatus = (): { status: WakeStatus; error?: string } => ({ status, error })

function tar(args: string[]): Promise<void> {
  // tar do sistema: no Windows 10+ é o bsdtar, que lê .zip e escreve .tar.gz.
  const bin = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar'
  return new Promise((res, rej) =>
    execFile(bin, args, { windowsHide: true, timeout: 120_000 }, (e, _o, err) => (e ? rej(new Error(err || e.message)) : res()))
  )
}

export async function downloadWakeModel(onChange: () => void): Promise<void> {
  if (status === 'baixando') return
  status = 'baixando'
  error = undefined
  onChange()
  const work = path.join(modelsDir(), 'tmp')
  try {
    fs.mkdirSync(work, { recursive: true })
    const res = await fetch(MODEL_ZIP)
    if (!res.ok) throw new Error(`download falhou (${res.status})`)
    const zip = path.join(work, 'model.zip')
    fs.writeFileSync(zip, Buffer.from(await res.arrayBuffer()))
    await tar(['-xf', zip, '-C', work])
    if (!fs.existsSync(path.join(work, MODEL_DIR))) throw new Error('arquivo do modelo inesperado')
    await tar(['-czf', modelFile(), '-C', work, MODEL_DIR])
    status = 'pronto'
  } catch (e) {
    status = 'erro'
    error = (e as Error).message
  } finally {
    fs.rmSync(work, { recursive: true, force: true })
    onChange()
  }
}
