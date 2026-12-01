/// <reference types="electron-vite/node" />
import {
  app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, nativeImage, Notification, screen, session, shell, Tray
} from 'electron'
import path from 'node:path'
import icon from '../../resources/icon.png?asset'
import type {
  AppState, CodeSession, MediaAction, MemoryCategory, NewCodeSession, NewTerminal, Page, ProviderId, Settings, TranscribeResult
} from '../shared/types'
import { clearCooldown, cooldownList, limitHooks } from './limits'
import { applyOllamaKeepAlive, ask, brainChain, humanRule, quickPending, summarizeForSpeech, testBrain, transcribe, voiceReady } from './assistant'
import {
  closeAllTerminals, closeTerminal, createTerminal, listTerminals, resizeTerminal, sshHosts, terminalBuffer, writeTerminal
} from './terminal'
import { toolHooks } from './tools'
import { claudeAvailableSync, findClaude } from './claude'
import {
  codeDirExists, codeEnvs, createCode, deleteCode, installClaudeInWsl, listCode, loadCode, openCodeFolder, openCodeTerminal, sendCode,
  setCodePending, stopAllCode, stopCode, updateCode
} from './code'
import { syncClaudeToWsl } from './claude-sync'
import { companionInfo, notifyCompanion, refreshCompanionInfo, startCompanion, stopCompanion } from './companion'
import { getMedia, mediaControl, onMediaChange, startMedia, stopMedia } from './media'
import { unpacked } from './paths'
import { speakAudio, warmUp } from './tts'
import { stopWhisper, syncWhisper, whisperHooks, whisperState } from './whisper-local'
import * as store from './store'
import { checkForUpdates, initUpdater, installUpdate, scheduleUpdates, updateInfo } from './updater'
import { WAKE_MODEL_URL, downloadWakeModel, initWake, registerWakeScheme, wakeStatus } from './wakeword'

registerWakeScheme()

let bar: BrowserWindow | null = null
let win: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let hotkeyOk = false

const preload = path.join(__dirname, '../preload/index.js')

function loadPage(w: BrowserWindow, page: 'index' | 'bar'): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) w.loadURL(`${devUrl}/${page}.html`)
  else w.loadFile(path.join(__dirname, `../renderer/${page}.html`))
}

function buildState(): AppState {
  const ids: ProviderId[] = ['groq', 'gemini', 'openai', 'ollama', 'claude']
  const wake = wakeStatus()
  const comp = companionInfo()
  return {
    claudeAvailable: claudeAvailableSync(),
    wakeStatus: wake.status,
    wakeError: wake.error,
    wakeModelUrl: WAKE_MODEL_URL,
    companion: comp.info,
    companionError: comp.error,
    media: getMedia(),
    update: updateInfo(),
    settings: store.getSettings(),
    keysSet: Object.fromEntries(ids.map((id) => [id, store.hasKey(id)])) as Record<ProviderId, boolean>,
    memories: store.getMemories(),
    history: store.getHistory(),
    reminders: store.getReminders(),
    hotkeyOk,
    brainReady: brainChain().length > 0,
    voiceReady: voiceReady() || wake.status === 'pronto',
    sttCloud: voiceReady(),
    contextStart: store.getContextStart(),
    cooldowns: cooldownList(),
    whisper: whisperState(),
    platform: process.platform
  }
}

function broadcast(): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('data:changed')
  notifyCompanion('changed')
}

/** Transcrição para o celular: os serviços configurados; se nenhum der, o modelo offline que roda na barra. */
const pendingLocal = new Map<string, (r: TranscribeResult) => void>()
async function transcribeForPhone(audio: ArrayBuffer, mime: string): Promise<TranscribeResult> {
  const cloud = voiceReady() ? await transcribe(audio, mime) : undefined
  if (cloud && !cloud.useOffline) return cloud
  if (wakeStatus().status !== 'pronto' || !bar) {
    return {
      text: '',
      error: cloud?.error ?? 'Para usar a voz, cole uma chave Groq (grátis) ou baixe o modelo de voz offline em Ajustes.'
    }
  }
  const id = store.newId()
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingLocal.delete(id)
      resolve({ text: '', error: 'A transcrição offline demorou demais.' })
    }, 30_000)
    pendingLocal.set(id, (r) => {
      clearTimeout(timer)
      resolve(r)
    })
    bar!.webContents.send('bar:transcribe-request', id, audio, mime)
  })
}

async function syncCompanion(): Promise<void> {
  if (store.getSettings().companionEnabled) {
    await startCompanion({
      transcribe: transcribeForPhone,
      ask: async (text) => {
        const r = await ask(text, 'texto', 'celular')
        broadcast()
        return r
      },
      mediaControl,
      getMedia,
      onDataChanged: broadcast
    })
  } else stopCompanion()
  broadcast()
}

// ---------- barra superior ----------
function createBar(): void {
  bar = new BrowserWindow({
    width: 220,
    height: 52,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    show: false,
    webPreferences: { preload, sandbox: false, backgroundThrottling: false }
  })
  bar.setAlwaysOnTop(true, 'screen-saver')
  bar.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  // A janela é maior que a pílula (sombra e respiro): a parte transparente não pode roubar cliques
  // do que está embaixo (ex.: os favoritos do navegador). forward: true mantém o mouseenter da pílula.
  bar.setIgnoreMouseEvents(true, { forward: true })
  loadPage(bar, 'bar')
}

function placeBar(width: number, height: number, visible: boolean): void {
  if (!bar) return
  const d = screen.getPrimaryDisplay()
  const x = Math.round(d.bounds.x + (d.bounds.width - width) / 2)
  bar.setBounds({ x, y: d.bounds.y + 4, width: Math.round(width), height: Math.round(height) })
  if (visible && !bar.isVisible()) bar.showInactive()
  if (!visible && bar.isVisible()) {
    bar.hide()
    bar.setIgnoreMouseEvents(true, { forward: true }) // escondida, o mouseleave pode não chegar
  }
}

function toggleListen(): void {
  bar?.webContents.send('bar:toggle')
}

// ---------- janela principal ----------
// Grudada: presa no topo da tela, logo abaixo da barra, sem arrastar. Solta: janela normal.
function mainBounds(docked: boolean): Electron.Rectangle {
  const d = screen.getPrimaryDisplay()
  const wa = d.workArea
  const top = docked ? Math.max(wa.y, d.bounds.y + 60) : wa.y
  const width = Math.min(1120, wa.width - 32)
  const height = Math.min(docked ? 720 : 740, wa.y + wa.height - top - (docked ? 12 : 0))
  const x = Math.round(wa.x + (wa.width - width) / 2)
  const y = docked ? top : Math.round(wa.y + (wa.height - height) / 2)
  return { x, y, width, height }
}

function applyDock(docked: boolean): void {
  if (!win) return
  if (win.isMaximized()) win.unmaximize()
  win.setMovable(!docked)
  win.setResizable(!docked)
  win.setMaximizable(!docked)
  win.setBounds(mainBounds(docked))
}

function showMain(page?: Page): void {
  const docked = store.getSettings().dockMain
  if (!win) {
    win = new BrowserWindow({
      ...mainBounds(docked),
      minWidth: 880,
      minHeight: 560,
      show: false,
      backgroundColor: '#0d0f0e',
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#0d0f0e', symbolColor: '#ece8dd', height: 40 },
      icon,
      webPreferences: { preload, sandbox: false }
    })
    win.on('close', (e) => {
      if (!quitting) {
        e.preventDefault()
        win?.hide()
      }
    })
    win.once('ready-to-show', () => {
      applyDock(docked)
      win?.show()
      if (page) win?.webContents.send('app:navigate', page)
    })
    loadPage(win, 'index')
    return
  }
  if (docked) applyDock(true) // a tela pode ter mudado desde a última vez
  win.show()
  win.focus()
  if (page) win.webContents.send('app:navigate', page)
}

/**
 * A barra fala um aviso (projeto pronto/pendente, navegador, tarefa travada) e ele entra no histórico,
 * para o cérebro entender a resposta curta do usuário. Termina em "?": ela já volta a ouvir.
 */
function announceInBar(text: string, expectReply = /\?\s*$/.test(text)): void {
  store.pushHistory({ id: store.newId(), role: 'assistant', content: text, at: Date.now() })
  bar?.webContents.send('bar:announce', text, expectReply)
}

function registerHotkey(): void {
  globalShortcut.unregisterAll()
  try {
    hotkeyOk = globalShortcut.register(store.getSettings().hotkey, toggleListen)
  } catch {
    hotkeyOk = false
  }
}

function createTray(): void {
  tray = new Tray(nativeImage.createFromPath(icon).resize({ width: 16, height: 16 }))
  tray.setToolTip('Jasmim')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir Jasmim', click: () => showMain() },
      { label: 'Falar agora', click: toggleListen },
      { type: 'separator' },
      { label: 'Sair', click: () => { quitting = true; app.quit() } }
    ])
  )
  tray.on('click', () => showMain())
}

function startReminderLoop(): void {
  setInterval(() => {
    const now = Date.now()
    for (const r of store.getReminders()) {
      if (r.done || r.at > now) continue
      store.markReminderDone(r.id)
      new Notification({ title: 'Lembrete', body: r.text, icon: unpacked(icon) }).show()
      bar?.webContents.send('bar:announce', `Lembrete: ${r.text}`)
      broadcast()
    }
  }, 10_000)
}

function registerIpc(): void {
  ipcMain.handle('state:get', () => buildState())
  ipcMain.handle('settings:save', async (_e, patch: Partial<Settings>) => {
    const before = store.getSettings()
    const s = store.updateSettings(patch)
    // endereço ou modelo novo: tenta de novo na hora em vez de esperar a pausa
    const changed = (p: ProviderId): boolean => before.models[p] !== s.models[p]
    if (before.ollamaUrl !== s.ollamaUrl || changed('ollama') || (patch.autoUseOllama && !before.autoUseOllama)) clearCooldown('ollama')
    for (const p of ['groq', 'gemini', 'openai'] as ProviderId[]) if (changed(p)) clearCooldown(p)
    if (patch.whisperUrl !== undefined || patch.whisperModel !== undefined || patch.whisperManaged !== undefined) clearCooldown('stt:whisper-local')
    if (
      before.whisperManaged !== s.whisperManaged ||
      before.sttProvider !== s.sttProvider ||
      before.whisperManagedModel !== s.whisperManagedModel ||
      before.voiceEngine !== s.voiceEngine
    )
      syncWhisper()
    if (
      before.ollamaKeepAlive !== s.ollamaKeepAlive ||
      (s.ollamaKeepAlive === '-1' && (before.models.ollama !== s.models.ollama || before.brainMode !== s.brainMode || before.provider !== s.provider || before.autoUseOllama !== s.autoUseOllama))
    )
      applyOllamaKeepAlive()
    if (patch.hotkey && patch.hotkey !== before.hotkey) registerHotkey()
    if (patch.openAtLogin !== undefined) app.setLoginItemSettings({ openAtLogin: s.openAtLogin })
    if (patch.companionEnabled !== undefined && patch.companionEnabled !== before.companionEnabled) await syncCompanion()
    if (patch.autoUpdate !== undefined && patch.autoUpdate !== before.autoUpdate) scheduleUpdates(s.autoUpdate)
    if (patch.dockMain !== undefined && patch.dockMain !== before.dockMain) applyDock(s.dockMain)
    broadcast()
    return buildState()
  })
  ipcMain.handle('companion:regen', async () => {
    store.updateSettings({ companionToken: store.newToken() })
    await refreshCompanionInfo()
    broadcast()
    return buildState()
  })
  ipcMain.handle('wake:download', () => downloadWakeModel(broadcast))
  ipcMain.handle('update:check', () => checkForUpdates())
  ipcMain.on('update:install', () =>
    installUpdate(() => {
      quitting = true
      stopAllCode()
      closeAllTerminals()
    })
  )
  ipcMain.on('tts:warm', () => {
    const s = store.getSettings()
    if (s.speak && s.voiceEngine === 'neural') warmUp(s.voiceName)
  })
  ipcMain.handle('tts:speak', async (_e, text: string) => {
    try {
      const { audio: buf, mime } = await speakAudio(text)
      return { audio: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), mime }
    } catch (e) {
      return { error: (e as Error).message }
    }
  })
  // terminais
  ipcMain.handle('term:list', () => listTerminals())
  ipcMain.handle('term:create', (_e, t: NewTerminal) => createTerminal(t))
  ipcMain.handle('term:buffer', (_e, id: string) => terminalBuffer(id))
  ipcMain.on('term:write', (_e, id: string, data: string) => writeTerminal(String(id), String(data)))
  ipcMain.on('term:resize', (_e, id: string, cols: number, rows: number) => resizeTerminal(String(id), Number(cols), Number(rows)))
  ipcMain.on('term:close', (_e, id: string) => closeTerminal(String(id)))
  ipcMain.handle('ssh:hosts', () => sshHosts())
  // código
  ipcMain.handle('code:list', () => listCode())
  ipcMain.handle('code:envs', (_e, refresh?: boolean) => codeEnvs(!!refresh))
  ipcMain.handle('code:dir-exists', (_e, s: NewCodeSession) => codeDirExists(s))
  ipcMain.handle('code:create', (_e, s: NewCodeSession, createDir?: boolean) => createCode(s, !!createDir))
  ipcMain.handle('code:update', (_e, id: string, patch: Partial<Pick<CodeSession, 'title' | 'model' | 'permission'>>) =>
    updateCode(id, patch)
  )
  ipcMain.handle('code:delete', (_e, id: string) => deleteCode(id))
  ipcMain.handle('code:send', async (_e, id: string, prompt: string) => {
    sendCode(id, prompt, 'app') // não espera: o progresso chega por code:update
  })
  ipcMain.on('code:stop', (_e, id: string) => stopCode(id))
  ipcMain.handle('code:terminal', (_e, id: string) => openCodeTerminal(id))
  ipcMain.on('code:install-wsl', (_e, distro: string) => installClaudeInWsl(distro))
  ipcMain.handle('code:open-folder', (_e, id: string) => openCodeFolder(id))
  ipcMain.handle('claude:sync-wsl', (_e, distro: string) => syncClaudeToWsl(distro))
  ipcMain.handle('dialog:folder', async () => {
    const r = await dialog.showOpenDialog(win ?? undefined!, { properties: ['openDirectory'], title: 'Pasta do projeto' })
    return r.canceled ? null : r.filePaths[0]
  })
  ipcMain.on('bar:focusable', (_e, focusable: boolean) => {
    if (!bar) return
    bar.setFocusable(focusable)
    if (focusable) bar.focus()
  })
  ipcMain.on('bar:transcribe-result', (_e, id: string, r: TranscribeResult) => {
    pendingLocal.get(id)?.(r)
    pendingLocal.delete(id)
  })
  ipcMain.handle('media:get', () => getMedia())
  ipcMain.on('media:control', (_e, action: MediaAction) => mediaControl(action))
  ipcMain.handle('key:set', (_e, pid: ProviderId, key: string) => {
    store.setKey(pid, key)
    // chave nova: a pausa por chave inválida ou limite da antiga não vale mais
    clearCooldown(pid)
    clearCooldown(`stt:${pid}`)
    broadcast()
    return buildState()
  })
  ipcMain.handle('memory:add', (_e, text: string, cat: MemoryCategory) => {
    if (text.trim()) store.addMemory(text, cat)
    broadcast()
  })
  ipcMain.handle('memory:delete', (_e, id: string) => {
    store.deleteMemory(id)
    broadcast()
  })
  ipcMain.handle('history:clear', () => {
    store.clearHistory()
    broadcast()
  })
  ipcMain.handle('conversation:new', () => {
    store.newContext()
    broadcast()
  })
  ipcMain.handle('reminder:add', (_e, text: string, minutes: number) => {
    if (text.trim()) store.addReminder(text, Date.now() + Math.max(1, minutes) * 60_000)
    broadcast()
  })
  ipcMain.handle('reminder:delete', (_e, id: string) => {
    store.deleteReminder(id)
    broadcast()
  })
  ipcMain.handle('voice:transcribe', (_e, audio: ArrayBuffer, mime: string) => transcribe(audio, mime))
  ipcMain.handle('assistant:ask', async (_e, text: string, source: 'voz' | 'texto') => {
    const r = await ask(text, source)
    broadcast()
    return r
  })
  ipcMain.handle('brain:test', () => testBrain())
  ipcMain.on('bar:listen', toggleListen)
  ipcMain.on('bar:size', (_e, w: number, h: number, visible: boolean) => placeBar(w, h, visible))
  ipcMain.on('bar:mouse', (_e, inside: boolean) => bar?.setIgnoreMouseEvents(!inside, { forward: true }))
  ipcMain.on('app:open', (_e, page?: Page) => showMain(page))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => showMain())
  app.whenReady().then(() => {
    app.setAppUserModelId('ia.jasmim.app')
    store.loadStore()
    session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'media'))
    session.defaultSession.setPermissionCheckHandler((_wc, perm) => perm === 'media')
    // As janelas só mostram o próprio app: link clicado abre no navegador, nunca dentro do Electron.
    app.on('web-contents-created', (_e, wc) => {
      wc.setWindowOpenHandler(({ url }) => {
        if (/^https?:\/\//i.test(url)) shell.openExternal(url)
        return { action: 'deny' }
      })
      wc.on('will-navigate', (ev, url) => {
        const dev = process.env['ELECTRON_RENDERER_URL']
        if (url.startsWith('file:') || (dev && url.startsWith(dev))) return
        ev.preventDefault()
        if (/^https?:\/\//i.test(url)) shell.openExternal(url)
      })
    })
    initWake()
    loadCode(
      (id) => {
        for (const w of BrowserWindow.getAllWindows()) w.webContents.send('code:update', id)
      },
      async (s, result, origin) => {
        // Pedido feito por voz: anuncia o resumo na barra (e, se o Claude parou com uma pergunta, já ouve a resposta).
        // Sempre: notifica se o app não está em foco.
        const notifyDesktop = !win?.isFocused()
        // O que ficou em aberto além do que o Claude escreveu: bloqueio de permissão ou plano esperando aprovação.
        const blocked = s.blocked?.length ? s.blocked.map(humanRule).join(', ') : ''
        const danger = s.blockedDanger?.length ? s.blockedDanger.join(', ') : ''
        // perigoso (sudo, rm -rf…) não vira pergunta: a voz não libera, só à mão nos Ajustes
        const dangerNote = danger ? ` Ele também tentou rodar ${danger}, que é perigoso; isso eu não libero por voz, só nos Ajustes.` : ''
        const extra = result.error
          ? undefined
          : blocked
            ? `Ele foi bloqueado ao tentar rodar ${blocked}.${dangerNote} Quer que eu libere ${blocked}?`
            : danger
              ? undefined
              : s.permission === 'plan'
                ? 'Quer que ele implemente o plano?'
                : undefined
        if (origin !== 'voz' && !notifyDesktop) {
          // ninguém vai ouvir agora: marca a pendência sem gastar uma chamada do cérebro
          setCodePending(s.id, extra ?? (result.error ? undefined : quickPending(result.text)))
          return
        }
        let sum = result.error
          ? { fala: `${s.title}: deu erro. ${result.error.slice(0, 160)}`, pergunta: undefined as string | undefined }
          : await summarizeForSpeech(result.text, s.title)
        if (extra && !sum.pergunta) sum = { fala: `${sum.fala.replace(/\s*$/, '')} ${extra}`, pergunta: extra }
        else if (danger && !blocked) sum = { ...sum, fala: `${sum.fala.replace(/\s*$/, '')}${dangerNote}` }
        const msg = sum.fala
        setCodePending(s.id, sum.pergunta)
        // entra no histórico: quando o usuário responder "ah, é tal coisa", o cérebro sabe do que se trata
        if (origin === 'voz') announceInBar(msg, !!sum.pergunta)
        if (notifyDesktop) {
          const n = new Notification({ title: `Claude · ${s.title}`, body: msg.slice(0, 240), icon: unpacked(icon) })
          n.on('click', () => showMain('codigo'))
          n.show()
        }
      },
      (text) => announceInBar(text),
      (id) => {
        // conversa criada/aberta por voz: mostra na tela Código
        showMain('codigo')
        win?.webContents.send('code:select', id)
      }
    )
    // terminal aberto por voz: mostra na tela Terminal
    toolHooks.showTerminal = (id) => {
      showMain('terminal')
      win?.webContents.send('term:change', id)
    }
    toolHooks.announce = (text) => announceInBar(text)
    limitHooks.changed = broadcast
    registerIpc()
    registerHotkey()
    onMediaChange((m) => {
      for (const w of BrowserWindow.getAllWindows()) w.webContents.send('media:update', m)
      notifyCompanion('media', m)
    })
    startMedia()
    findClaude().then(broadcast)
    syncCompanion()
    whisperHooks.changed = broadcast
    syncWhisper()
    if (store.getSettings().ollamaKeepAlive === '-1') applyOllamaKeepAlive()
    createBar()
    createTray()
    startReminderLoop()
    initUpdater({
      onChange: broadcast,
      onReady: (version) => {
        const n = new Notification({
          title: `Jasmim ${version} pronta`,
          body: 'A atualização já foi baixada. Clique para reiniciar e atualizar agora, ou ela entra quando você fechar o app.',
          icon: unpacked(icon)
        })
        n.on('click', () => showMain('config'))
        n.show()
      }
    })
    scheduleUpdates(store.getSettings().autoUpdate)
    screen.on('display-metrics-changed', () => {
      if (bar) {
        const b = bar.getBounds()
        placeBar(b.width, b.height, bar.isVisible())
      }
    })
    showMain()
  })
  app.on('before-quit', () => { quitting = true })
  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
    stopMedia()
    stopCompanion()
    stopWhisper()
    stopAllCode()
    closeAllTerminals()
  })
  app.on('window-all-closed', () => { /* continua rodando na bandeja */ })
}
