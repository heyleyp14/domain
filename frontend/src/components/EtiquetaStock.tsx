interface EtiquetaStockProps {
  stock: number
  stockBajo: boolean
}

export function EtiquetaStock({ stock, stockBajo }: EtiquetaStockProps) {
  if (stock <= 0) {
    return (
      <span className="inline-flex items-center rounded-full border border-destructive/20 bg-destructive/10 px-1.5 py-0.5 text-xs font-medium text-destructive">
        Sin stock
      </span>
    )
  }

  if (!stockBajo) return null

  return (
    <span className="inline-flex items-center rounded-full border border-[var(--pill-warning-line)] bg-[var(--pill-warning-bg)] px-1.5 py-0.5 text-xs font-medium text-[var(--pill-warning-ink)]">
      Stock bajo
    </span>
  )
}
