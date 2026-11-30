import { Bell, Brain, Code as CodeIcon, Home, MessageCircle, Network, Pin, PinOff, Settings as Cog, Smartphone, SquareTerminal } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { AppState, Page } from '../../../shared/types'
import { Brain as BrainPage } from './pages/Brain'
import { Chat } from './pages/Chat'
import { Code } from './pages/Code'
import { Home as HomePage } from './pages/Home'
import { MemoryPage } from './pages/Memory'
import { Phone } from './pages/Phone'
import { Reminders } from './pages/Reminders'
import { SettingsPage } from './pages/Settings'
import { TerminalPage } from './pages/Terminal'

const NAV: { id: Page; label: string; icon: typeof Home }[] = [
  { id: 'inicio', label: 'Início', icon: Home },
  { id: 'conversa', label: 'Conversa', icon: MessageCircle },
  { id: 'codigo', label: 'Código', icon: CodeIcon },
  { id: 'terminal', label: 'Terminal', icon: SquareTerminal },
  { id: 'cerebro', label: 'Cérebro', icon: Brain },
  { id: 'memoria', label: 'Memória', icon: Network },
  { id: 'lembretes', label: 'Lembretes', icon: Bell },
  { id: 'celular', label: 'Celular', icon: Smartphone },
  { id: 'config', label: 'Ajustes', icon: Cog }
]

export interface PageProps {
  state: AppState
  go: (p: Page) => void
}

export function App(): JSX.Element {
  const [state, setState] = useState<AppState | null>(null)
  const [page, setPage] = useState<Page>('inicio')

  const refresh = useCallback(() => window.jasmim.getState().then(setState), [])
  useEffect(() => {
    refresh()
    const offData = window.jasmim.onDataChanged(refresh)
    const offNav = window.jasmim.onNavigate(setPage)
    return () => {
      offData()
      offNav()
    }
  }, [refresh])

  if (!state) return <div className="app" />
  const props = { state, go: setPage }

  return (
    <div className="app">
      <header className="titlebar">
        <span className="orb orb-sm" />
        <span className="titlebar-name">{state.settings.assistantName}</span>
        <span className={`chip ${state.brainReady ? 'chip-ok' : 'chip-warn'}`}>
          {state.brainReady ? 'pronta' : 'configurar cérebro'}
        </span>
        <button
          className="titlebar-dock"
          onClick={() => window.jasmim.saveSettings({ dockMain: !state.settings.dockMain })}
          title={state.settings.dockMain ? 'Soltar a janela' : 'Grudar no topo da tela'}
        >
          {state.settings.dockMain ? <PinOff size={14} /> : <Pin size={14} />}
          <span>{state.settings.dockMain ? 'Soltar' : 'Grudar no topo'}</span>
        </button>
      </header>
      <nav className="sidebar">
        {NAV.map(({ id, label, icon: Icon }) => (
          <button key={id} className={`nav ${page === id ? 'nav-on' : ''}`} onClick={() => setPage(id)}>
            <Icon size={19} strokeWidth={1.8} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <main className="content">
        {page === 'inicio' && <HomePage {...props} />}
        {page === 'conversa' && <Chat {...props} />}
        {page === 'codigo' && <Code {...props} />}
        {page === 'terminal' && <TerminalPage {...props} />}
        {page === 'cerebro' && <BrainPage {...props} />}
        {page === 'memoria' && <MemoryPage {...props} />}
        {page === 'lembretes' && <Reminders {...props} />}
        {page === 'celular' && <Phone {...props} />}
        {page === 'config' && <SettingsPage {...props} />}
      </main>
    </div>
  )
}
