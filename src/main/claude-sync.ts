import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ClaudeSyncReport } from '../shared/types'
import { run, toWslPath, wslBash } from './code'

/**
 * Leva o Claude Code do Windows para dentro do WSL: instruções globais (CLAUDE.md), skills, agentes,
 * comandos, memórias dos projetos e os mesmos plugins. Login e histórico não são copiados.
 *
 * Memória do Claude Code é por pasta de projeto: D:\GitHub\app vira "D--GitHub-app". No WSL o mesmo
 * projeto é /mnt/d/GitHub/app ("-mnt-d-GitHub-app"), então as memórias são copiadas já com esse nome.
 */

// Ajustes do settings.json do Windows que fazem sentido no Linux (hooks e statusline costumam ser comandos do Windows).
const SETTINGS_KEYS = ['model', 'modelSettings', 'attribution', 'enabledPlugins', 'includeCoAuthoredBy', 'alwaysThinkingEnabled', 'outputStyle', 'language']

const MEMORY_NOTE = [
  '<!-- jasmim: memorias do windows -->',
  '## Memórias trazidas do Claude do Windows',
  'As memórias dos projetos do Windows ficam em ~/.claude/projects/-mnt-*/memory/ (cada pasta tem um MEMORY.md com o índice).',
  'Projetos abertos em /mnt/<disco>/... já as carregam sozinhos. Em outros projetos, consulte essas pastas quando o assunto',
  'for um projeto ou um fato pessoal que você ainda não conhece.'
].join('\n')

// $1 = ~/.claude do Windows visto do WSL (/mnt/c/Users/...). Uma linha por item copiado; "ERRO ..." quando falha.
// Sem "${...}" nos scripts: dentro de template string do TS isso viraria interpolação.
const COPY_SCRIPT = String.raw`
set -u
src="$1"; dst="$HOME/.claude"; note="$2"
mkdir -p "$dst/projects"
if [ -f "$src/CLAUDE.md" ]; then
  tmp=$(mktemp)
  { cat "$src/CLAUDE.md"; printf '\n\n%s\n' "$note"; } > "$tmp"
  if [ -f "$dst/CLAUDE.md" ] && ! cmp -s "$tmp" "$dst/CLAUDE.md"; then cp "$dst/CLAUDE.md" "$dst/CLAUDE.md.bak"; fi
  mv "$tmp" "$dst/CLAUDE.md" && echo "OK instruções globais (CLAUDE.md)"
fi
for kind in skills agents commands; do
  [ -d "$src/$kind" ] || continue
  mkdir -p "$dst/$kind"
  for item in "$src/$kind"/*; do
    [ -e "$item" ] || continue
    name=$(basename -- "$item")
    [ "$name" = synced ] && continue
    rm -rf -- "$dst/$kind/$name"
    if cp -rL -- "$item" "$dst/$kind/$name" 2>/dev/null; then echo "OK $kind/$name"; else echo "ERRO $kind/$name"; fi
  done
done
for m in "$src"/projects/*/memory; do
  [ -d "$m" ] || continue
  ls "$m"/*.md >/dev/null 2>&1 || continue
  key=$(basename -- "$(dirname -- "$m")")
  case "$key" in *AppData-Local-Temp*) continue ;; esac
  case "$key" in [A-Za-z]--*) ;; *) continue ;; esac
  drive=$(printf '%s' "$key" | cut -c1 | tr 'A-Z' 'a-z')
  new="-mnt-$drive-$(printf '%s' "$key" | cut -c4-)"
  mkdir -p "$dst/projects/$new/memory"
  if cp -r -- "$m"/. "$dst/projects/$new/memory/"; then echo "OK memória $key"; else echo "ERRO memória $key"; fi
done
`

// Argumentos "M:<fonte>" (marketplace) e "P:<plugin@marketplace>". Precisa do bash de login (claude em ~/.local/bin).
const PLUGIN_SCRIPT = String.raw`
command -v claude >/dev/null || { echo "ERRO o Claude Code não está instalado neste WSL"; exit 0; }
for a in "$@"; do
  kind=$(printf '%s' "$a" | cut -d: -f1); val=$(printf '%s' "$a" | cut -d: -f2-)
  if [ "$kind" = M ]; then
    out=$(claude plugin marketplace add "$val" 2>&1 </dev/null); code=$?; what="marketplace $val"
  else
    out=$(claude plugin install "$val" --scope user --yes 2>&1 </dev/null); code=$?; what="plugin $val"
  fi
  last=$(printf '%s' "$out" | tr -d '\r' | grep -v '^\s*$' | tail -n 1)
  if [ $code -eq 0 ]; then echo "OK $what"
  elif printf '%s' "$out" | grep -qi 'already'; then echo "OK $what (já estava)"
  else echo "ERRO $what: $last"; fi
done
`

interface MarketSource {
  source: string
  repo?: string
  url?: string
  path?: string
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T
  } catch {
    return null
  }
}

/** Fonte do marketplace como o `claude plugin marketplace add` do Linux entende. */
function sourceArg(s: MarketSource | undefined): string | null {
  if (!s) return null
  if (s.source === 'github' && s.repo) return s.repo
  if ((s.source === 'git' || s.source === 'url') && s.url) return s.url
  if ((s.source === 'directory' || s.source === 'file') && s.path) return toWslPath(s.path)
  return null
}

export async function syncClaudeToWsl(distro: string): Promise<ClaudeSyncReport> {
  if (process.platform !== 'win32') return { ok: false, lines: [], error: 'Só existe no Windows.' }
  if (!/^[\w.-]+$/.test(distro)) return { ok: false, lines: [], error: 'distro do WSL inválida' }
  const home = path.join(os.homedir(), '.claude')
  if (!fs.existsSync(home)) return { ok: false, lines: [], error: `Não achei o Claude do Windows em ${home}.` }

  const lines: string[] = []
  const take = (out: string): void => {
    for (const l of out.split(/\r?\n/)) if (l.trim()) lines.push(l.trim())
  }

  // 1. arquivos
  const copy = await run('wsl.exe', ['-d', distro, '--exec', 'bash', '-c', COPY_SCRIPT, 'jasmim', toWslPath(home), MEMORY_NOTE], 5 * 60_000)
  take(copy.out)
  if (!copy.ok && !copy.out.trim()) return { ok: false, lines, error: `Não consegui acessar o ${distro}.` }

  // 2. plugins habilitados no Windows, com os marketplaces de onde vieram
  const settings = readJson<Record<string, unknown>>(path.join(home, 'settings.json')) ?? {}
  const known = readJson<Record<string, { source: MarketSource }>>(path.join(home, 'plugins', 'known_marketplaces.json')) ?? {}
  const extra = (settings.extraKnownMarketplaces ?? {}) as Record<string, { source: MarketSource }>
  const enabled = Object.entries((settings.enabledPlugins ?? {}) as Record<string, boolean>)
    // "@builtin" já vem dentro do Claude Code: não se instala, só se liga (vai junto no enabledPlugins abaixo)
    .filter(([id, on]) => on && /^[\w.-]+@[\w.-]+$/.test(id) && !id.endsWith('@builtin'))
    .map(([id]) => id)
  const markets = [...new Set(enabled.map((id) => id.split('@')[1]))]
    .map((name) => sourceArg(extra[name]?.source ?? known[name]?.source))
    .filter((s): s is string => !!s)
  if (enabled.length) {
    const args = [...markets.map((m) => `M:${m}`), ...enabled.map((p) => `P:${p}`)]
    const r = await run('wsl.exe', ['-d', distro, '--exec', 'bash', '-lc', PLUGIN_SCRIPT, 'jasmim', ...args], 10 * 60_000)
    take(r.out)
    if (!r.ok && !r.out.trim()) lines.push('ERRO a instalação dos plugins demorou demais ou falhou')
  }

  // 3. ajustes do settings.json (por último: a instalação dos plugins também mexe nele)
  const picked = Object.fromEntries(SETTINGS_KEYS.filter((k) => k in settings).map((k) => [k, settings[k]]))
  if (Object.keys(picked).length) {
    const cur = await wslBash(distro, 'cat "$HOME/.claude/settings.json" 2>/dev/null')
    let current: Record<string, unknown> = {}
    try {
      current = cur.out.trim() ? JSON.parse(cur.out) : {}
    } catch {
      lines.push('ERRO settings.json do WSL ilegível; ajustes não copiados')
      current = { __skip: true }
    }
    if (!current.__skip) {
      const merged = { ...current, ...picked, enabledPlugins: { ...((current.enabledPlugins as object) ?? {}), ...((picked.enabledPlugins as object) ?? {}) } }
      const w = await wslBash(
        distro,
        'f="$HOME/.claude/settings.json"; [ -f "$f" ] && cp "$f" "$f.bak"; printf "%s\\n" "$1" > "$f"',
        JSON.stringify(merged, null, 2)
      )
      lines.push(w.ok ? `OK ajustes (${Object.keys(picked).join(', ')})` : 'ERRO não consegui gravar o settings.json')
    }
  }

  const failed = lines.filter((l) => l.startsWith('ERRO')).length
  return { ok: failed === 0, lines, error: failed ? `${failed} item(ns) com erro.` : undefined }
}
