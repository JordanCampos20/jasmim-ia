import { contextBridge, ipcRenderer } from 'electron'
import type { JasmimApi, NowPlaying, Page } from '../shared/types'

function on<T extends unknown[]>(channel: string, cb: (...args: T) => void): () => void {
  const listener = (_e: Electron.IpcRendererEvent, ...args: unknown[]): void => cb(...(args as T))
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: JasmimApi = {
  getState: () => ipcRenderer.invoke('state:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  setKey: (provider, key) => ipcRenderer.invoke('key:set', provider, key),
  addMemory: (text, category) => ipcRenderer.invoke('memory:add', text, category),
  deleteMemory: (id) => ipcRenderer.invoke('memory:delete', id),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  newConversation: () => ipcRenderer.invoke('conversation:new'),
  addReminder: (text, minutes) => ipcRenderer.invoke('reminder:add', text, minutes),
  deleteReminder: (id) => ipcRenderer.invoke('reminder:delete', id),
  ask: (text, source) => ipcRenderer.invoke('assistant:ask', text, source),
  transcribe: (audio, mime) => ipcRenderer.invoke('voice:transcribe', audio, mime),
  testBrain: () => ipcRenderer.invoke('brain:test'),
  downloadWakeModel: () => ipcRenderer.invoke('wake:download'),
  regenerateCompanionToken: () => ipcRenderer.invoke('companion:regen'),
  getMedia: () => ipcRenderer.invoke('media:get'),
  mediaControl: (action) => ipcRenderer.send('media:control', action),
  onMedia: (cb) => on<[NowPlaying | null]>('media:update', cb),
  tts: (text) => ipcRenderer.invoke('tts:speak', text),
  ttsWarm: () => ipcRenderer.send('tts:warm'),
  setBarFocusable: (focusable) => ipcRenderer.send('bar:focusable', focusable),
  checkUpdates: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.send('update:install'),
  codeList: () => ipcRenderer.invoke('code:list'),
  codeEnvs: (refresh) => ipcRenderer.invoke('code:envs', refresh),
  codeDirExists: (s) => ipcRenderer.invoke('code:dir-exists', s),
  codeCreate: (s, createDir) => ipcRenderer.invoke('code:create', s, !!createDir),
  codeUpdate: (id, patch) => ipcRenderer.invoke('code:update', id, patch),
  codeDelete: (id) => ipcRenderer.invoke('code:delete', id),
  codeSend: (id, prompt) => ipcRenderer.invoke('code:send', id, prompt),
  codeStop: (id) => ipcRenderer.send('code:stop', id),
  codeOpenTerminal: (id) => ipcRenderer.invoke('code:terminal', id),
  codeInstallWsl: (distro) => ipcRenderer.send('code:install-wsl', distro),
  codeOpenFolder: (id) => ipcRenderer.invoke('code:open-folder', id),
  claudeSyncWsl: (distro) => ipcRenderer.invoke('claude:sync-wsl', distro),
  pickFolder: () => ipcRenderer.invoke('dialog:folder'),
  onCodeUpdate: (cb) => on<[string]>('code:update', cb),
  onCodeSelect: (cb) => on<[string]>('code:select', cb),
  termList: () => ipcRenderer.invoke('term:list'),
  termCreate: (t) => ipcRenderer.invoke('term:create', t),
  termBuffer: (id) => ipcRenderer.invoke('term:buffer', id),
  termWrite: (id, data) => ipcRenderer.send('term:write', id, data),
  termResize: (id, cols, rows) => ipcRenderer.send('term:resize', id, cols, rows),
  termClose: (id) => ipcRenderer.send('term:close', id),
  sshHosts: () => ipcRenderer.invoke('ssh:hosts'),
  onTermData: (cb) => on<[string, string]>('term:data', cb),
  onTermChange: (cb) => on<[string | undefined]>('term:change', cb),
  listen: () => ipcRenderer.send('bar:listen'),
  openApp: (page?: Page) => ipcRenderer.send('app:open', page),
  setBarSize: (w, h, visible) => ipcRenderer.send('bar:size', w, h, visible),
  setBarMouse: (inside) => ipcRenderer.send('bar:mouse', inside),
  onDataChanged: (cb) => on('data:changed', cb),
  onNavigate: (cb) => on<[Page]>('app:navigate', cb),
  onBarToggle: (cb) => on('bar:toggle', cb),
  onBarAnnounce: (cb) => on<[string, boolean | undefined]>('bar:announce', cb),
  onTranscribeRequest: (cb) =>
    on<[string, ArrayBuffer, string]>('bar:transcribe-request', async (id, audio, mime) => {
      const r = await cb(audio, mime)
      ipcRenderer.send('bar:transcribe-result', id, r)
    })
}

contextBridge.exposeInMainWorld('jasmim', api)
