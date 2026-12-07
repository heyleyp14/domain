import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

interface ModalProps {
  /** Texto del encabezado; también es el nombre accesible del diálogo (`aria-labelledby`). */
  titulo: string
  /** Línea corta sobre el título, por ejemplo el tipo de operación. */
  eyebrow?: string
  /** Icono opcional dentro de un disco de advertencia. */
  icono?: ReactNode
  children: ReactNode
  onCerrar: () => void
  /** Mientras está ocupado, Escape y el clic en el fondo se ignoran para no perder el trabajo en curso. */
  ocupado?: boolean
  className?: string
}

const SELECTOR_ENFOCABLE = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/**
 * Diálogo modal accesible y reutilizable: portal al `body`, panel centrado, foco atrapado, Escape y
 * clic en el fondo para cerrar (salvo `ocupado`), bloqueo del scroll y restauración del foco.
 */
export function Modal({ titulo, eyebrow, icono, children, onCerrar, ocupado = false, className }: ModalProps) {
  const idTitulo = useId()
  const panelRef = useRef<HTMLDivElement>(null)

  // On mount: focus the first control, lock the page scroll and remember what had focus before.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const panel = panelRef.current
    const primero = panel?.querySelector<HTMLElement>(SELECTOR_ENFOCABLE)
    ;(primero ?? panel)?.focus()

    return () => {
      document.body.style.overflow = overflow
      anterior?.focus?.()
    }
  }, [])

  // Escape closes (unless busy) and Tab cycles inside the panel.
  useEffect(() => {
    const alPresionar = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        if (!ocupado) {
          evento.preventDefault()
          onCerrar()
        }
        return
      }
      if (evento.key !== 'Tab') return

      const panel = panelRef.current
      if (!panel) return
      const enfocables = Array.from(panel.querySelectorAll<HTMLElement>(SELECTOR_ENFOCABLE))
        .filter(el => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true')
      if (enfocables.length === 0) {
        evento.preventDefault()
        panel.focus()
        return
      }

      const primero = enfocables[0]
      const ultimo = enfocables[enfocables.length - 1]
      const activo = document.activeElement

      if (evento.shiftKey) {
        if (activo === primero || activo === panel) {
          evento.preventDefault()
          ultimo.focus()
        }
      } else if (activo === ultimo) {
        evento.preventDefault()
        primero.focus()
      }
    }

    document.addEventListener('keydown', alPresionar)
    return () => document.removeEventListener('keydown', alPresionar)
  }, [ocupado, onCerrar])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      className="modal-overlay"
      onMouseDown={evento => {
        if (evento.target === evento.currentTarget && !ocupado) onCerrar()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        className={cn(
          'modal-panel flex w-full max-w-lg flex-col gap-4 rounded-lg border border-[var(--control)] bg-card p-5 text-card-foreground shadow-xl outline-none',
          className,
        )}
      >
        <header className="flex items-start gap-3">
          {icono && (
            <span aria-hidden="true"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--pill-warning-line)] bg-[var(--pill-warning-bg)] text-[var(--pill-warning-ink)]">
              {icono}
            </span>
          )}
          <div className="min-w-0">
            {eyebrow && (
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--pill-warning-ink)]">
                {eyebrow}
              </p>
            )}
            <h2 id={idTitulo} className="text-lg font-semibold tracking-tight">{titulo}</h2>
          </div>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  )
}
