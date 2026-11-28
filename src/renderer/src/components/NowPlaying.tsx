import { Music2, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { NowPlaying as NP } from '../../../shared/types'

const fmt = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function useNowPlaying(): NP | null {
  const [media, setMedia] = useState<NP | null>(null)
  useEffect(() => {
    window.jasmim.getMedia().then(setMedia)
    return window.jasmim.onMedia(setMedia)
  }, [])
  return media
}

export function NowPlaying(): JSX.Element {
  const m = useNowPlaying()
  const [, tick] = useState(0)

  useEffect(() => {
    if (!m?.playing || !m.duration) return
    const id = window.setInterval(() => tick((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [m?.playing, m?.duration])

  if (!m) {
    return (
      <div className="np np-empty">
        <div className="np-art">
          <Music2 size={22} />
        </div>
        <div className="np-meta">
          <span className="np-app">Tocando agora</span>
          <strong className="muted">Nada tocando</strong>
          <span className="muted small">Dê play em qualquer player (Spotify, SimpMusic, YouTube…)</span>
        </div>
      </div>
    )
  }

  const rawPos = m.position + (m.playing ? (Date.now() - m.positionAt) / 1000 : 0)
  // Alguns players não atualizam a posição depois de um seek; se a conta estourar, esconde a barra.
  const showProgress = m.duration > 0 && rawPos <= m.duration + 2
  const pos = Math.min(m.duration, rawPos)

  return (
    <div className="np">
      <div className="np-art" style={m.art ? { backgroundImage: `url("${m.art}")` } : undefined}>
        {!m.art && <Music2 size={22} />}
      </div>
      <div className="np-meta">
        <span className="np-app">
          {m.playing ? 'Tocando agora' : 'Pausado'} · {m.app}
        </span>
        <strong className="np-title">{m.title}</strong>
        <span className="muted np-artist">{m.artist}</span>
        {showProgress && (
          <div className="np-progress">
            <span>{fmt(pos)}</span>
            <div className="np-bar">
              <i style={{ width: `${(pos / m.duration) * 100}%` }} />
            </div>
            <span>{fmt(m.duration)}</span>
          </div>
        )}
      </div>
      <div className="np-controls">
        <button className="btn btn-ghost btn-icon" onClick={() => window.jasmim.mediaControl('prev')} aria-label="Anterior">
          <SkipBack size={18} />
        </button>
        <button className="btn btn-primary np-play" onClick={() => window.jasmim.mediaControl('toggle')} aria-label={m.playing ? 'Pausar' : 'Tocar'}>
          {m.playing ? <Pause size={20} /> : <Play size={20} />}
        </button>
        <button className="btn btn-ghost btn-icon" onClick={() => window.jasmim.mediaControl('next')} aria-label="Próxima">
          <SkipForward size={18} />
        </button>
      </div>
    </div>
  )
}
