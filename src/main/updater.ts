import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateInfo } from '../shared/types'

/**
 * Atualização automática pelo GitHub Releases (electron-updater).
 * O app lê o latest.yml da última release, baixa só o que mudou (blockmap) em segundo plano
 * e instala em modo silencioso ao reiniciar: o usuário não passa pelo instalador de novo.
 * O repositório vem do bloco `publish` do electron-builder.yml (gravado em app-update.yml no build).
 */

const FIRST_CHECK_MS = 15_000
const CHECK_EVERY_MS = 6 * 60 * 60_000

let info: UpdateInfo = { status: app.isPackaged ? 'idle' : 'dev', current: app.getVersion() }
let onChange: (u: UpdateInfo) => void = () => {}
let onReady: (version: string) => void = () => {}
let timer: NodeJS.Timeout | undefined
let started = false

export const updateInfo = (): UpdateInfo => info

function set(patch: Partial<UpdateInfo>): void {
  info = { ...info, ...patch }
  onChange(info)
}

export function initUpdater(cb: { onChange(u: UpdateInfo): void; onReady(version: string): void }): void {
  onChange = cb.onChange
  onReady = cb.onReady
  if (!app.isPackaged || started) return
  started = true

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.allowPrerelease = false
  autoUpdater.logger = null

  autoUpdater.on('checking-for-update', () => set({ status: 'checking', error: undefined }))
  autoUpdater.on('update-not-available', () => set({ status: 'latest', checkedAt: Date.now() }))
  autoUpdater.on('update-available', (u) => set({ status: 'downloading', version: u.version, percent: 0, checkedAt: Date.now() }))
  autoUpdater.on('download-progress', (p) => set({ status: 'downloading', percent: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (u) => {
    set({ status: 'ready', version: u.version, percent: 100 })
    onReady(u.version)
  })
  autoUpdater.on('error', (e) => set({ status: 'error', error: friendly(e) }))
}

/** Liga ou desliga a checagem periódica conforme o ajuste do usuário. */
export function scheduleUpdates(enabled: boolean): void {
  clearTimeout(timer)
  clearInterval(timer)
  timer = undefined
  if (!enabled || !app.isPackaged) return
  timer = setTimeout(() => {
    checkForUpdates()
    timer = setInterval(checkForUpdates, CHECK_EVERY_MS)
  }, FIRST_CHECK_MS)
}

export async function checkForUpdates(): Promise<UpdateInfo> {
  if (!app.isPackaged) return info
  // Já baixada ou baixando: não começa de novo.
  if (info.status === 'ready' || info.status === 'downloading' || info.status === 'checking') return info
  try {
    await autoUpdater.checkForUpdates()
  } catch (e) {
    set({ status: 'error', error: friendly(e as Error) })
  }
  return info
}

/** Fecha o app, instala em silêncio e abre de novo. */
export function installUpdate(beforeQuit: () => void): void {
  if (info.status !== 'ready') return
  beforeQuit()
  // isSilent=true: sem telas do instalador. isForceRunAfter=true: reabre o app depois.
  setImmediate(() => autoUpdater.quitAndInstall(true, true))
}

function friendly(e: Error): string {
  const m = e.message || String(e)
  if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|net::/i.test(m)) return 'Sem conexão com o GitHub.'
  if (/404|latest\.yml|Cannot find/i.test(m)) return 'Nenhuma release publicada ainda.'
  if (/rate limit|403/i.test(m)) return 'Limite de consultas do GitHub atingido. Tente mais tarde.'
  return m.split('\n')[0].slice(0, 200)
}
