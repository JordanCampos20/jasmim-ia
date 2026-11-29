import { AlertTriangle, FolderPlus } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  children: ReactNode
  confirmLabel: string
  cancelLabel?: string
  /** danger: ação destrutiva (botão vermelho). */
  tone?: 'danger' | 'default'
  icon?: 'alert' | 'folder'
  busy?: boolean
  onConfirm(): void
  onCancel(): void
}

/** Confirmação no visual do app (o confirm() do navegador é cinza e fora do tema). Esc cancela, Enter confirma. */
export function ConfirmDialog(p: Props): JSX.Element {
  const confirmRef = useRef<HTMLButtonElement>(null)
  const { busy, onCancel, onConfirm } = p

  useEffect(() => confirmRef.current?.focus(), [])
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (busy) return
      if (e.key === 'Escape') onCancel()
      if (e.key === 'Enter') {
        e.preventDefault()
        onConfirm()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [busy, onCancel, onConfirm])

  const Icon = p.icon === 'folder' ? FolderPlus : AlertTriangle
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onCancel()}>
      <div className={`modal modal-${p.tone ?? 'default'}`} role="alertdialog" aria-modal="true" aria-labelledby="modal-title">
        <span className="modal-icon">
          <Icon size={20} />
        </span>
        <div className="modal-body">
          <h3 id="modal-title">{p.title}</h3>
          <div className="muted">{p.children}</div>
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onCancel} disabled={busy}>
            {p.cancelLabel ?? 'Cancelar'}
          </button>
          <button
            ref={confirmRef}
            className={`btn ${p.tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Aguarde…' : p.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
