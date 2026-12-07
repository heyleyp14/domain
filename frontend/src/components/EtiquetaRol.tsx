import type { Role } from '@/api/auth'

export function EtiquetaRol({ rol }: { rol: Role }) {
  const colores = rol === 'ADMIN'
    ? 'bg-[var(--pill-info-bg)] text-[var(--pill-info-ink)]'
    : 'bg-[var(--pill-neutral-bg)] text-[var(--pill-neutral-ink)]'

  return (
    <span className={`inline-flex items-center rounded-[var(--radius-chip)] px-2 py-0.5 text-xs font-medium ${colores}`}>
      {rol}
    </span>
  )
}
