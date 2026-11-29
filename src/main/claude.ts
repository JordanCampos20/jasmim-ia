import { app } from 'electron'
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * Cérebro via Claude Code instalado na máquina (`claude -p`), usando a assinatura do próprio usuário.
 * Sem hooks, plugins, MCP nem ferramentas internas: só texto entra e sai (inicia em ~2s em vez de ~11s).
 */

let bin: string | null | undefined

function candidates(): string[] {
  const exe = process.platform === 'win32' ? 'claude.exe' : 'claude'
  const dirs = [
    ...(process.env.PATH ?? '').split(path.delimiter),
    path.join(os.homedir(), '.local', 'bin'),
    path.join(os.homedir(), '.claude', 'local'),
    '/opt/homebrew/bin',
    '/usr/local/bin'
  ]
  return dirs.filter(Boolean).map((d) => path.join(d, exe))
}

/** refresh: procura de novo (o "não encontrado" fica em cache até alguém pedir para verificar). */
export async function findClaude(refresh = false): Promise<string | null> {
  if (refresh && !bin) bin = undefined
  if (bin !== undefined) return bin
  for (const c of candidates()) {
    if (!fs.existsSync(c)) continue
    const ok = await new Promise<boolean>((res) =>
      execFile(c, ['--version'], { timeout: 15000, windowsHide: true }, (err) => res(!err))
    )
    if (ok) return (bin = c)
  }
  return (bin = null)
}

export const claudeAvailableSync = (): boolean => !!bin

export async function runClaude(systemPrompt: string, prompt: string, model: string): Promise<string> {
  const exe = await findClaude()
  if (!exe) throw new Error('Claude Code não encontrado. Instale em claude.com/claude-code e faça login.')
  const cwd = path.join(app.getPath('userData'), 'claude-cwd')
  fs.mkdirSync(cwd, { recursive: true })
  const args = [
    '-p',
    '--output-format', 'json',
    '--model', model || 'haiku',
    '--no-session-persistence',
    '--strict-mcp-config',
    '--setting-sources', 'project',
    '--settings', '{"disableAllHooks":true}',
    '--tools', '',
    '--system-prompt', systemPrompt
  ]
  return new Promise((resolve, reject) => {
    const p = spawn(exe, args, { cwd, windowsHide: true })
    let out = ''
    let err = ''
    const timer = setTimeout(() => {
      p.kill()
      reject(new Error('Claude demorou demais para responder.'))
    }, 60_000)
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (err += d))
    p.on('error', (e) => {
      clearTimeout(timer)
      reject(e)
    })
    p.on('close', () => {
      clearTimeout(timer)
      try {
        const j = JSON.parse(out)
        if (j.is_error) return reject(new Error(`Claude: ${String(j.result ?? 'erro').slice(0, 200)}`))
        resolve(String(j.result ?? ''))
      } catch {
        reject(new Error(`Claude: ${(err || out).trim().slice(0, 200) || 'resposta inválida'}`))
      }
    })
    p.stdin.end(prompt)
  })
}
