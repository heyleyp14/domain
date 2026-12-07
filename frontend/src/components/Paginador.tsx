import { Button } from './ui/button'

interface Props {
  pagina: number
  totalPaginas: number
  total: number
  onCambiar: (pagina: number) => void
  etiqueta?: string
  /** "numerada" muestra el rango visible y botones con números de página. */
  variante?: 'simple' | 'numerada'
  tamano?: number
}

function paginasVisibles(pagina: number, totalPaginas: number): Array<number | '...'> {
  if (totalPaginas <= 7) return Array.from({ length: totalPaginas }, (_, i) => i + 1)
  const paginas: Array<number | '...'> = [1]
  if (pagina > 3) paginas.push('...')
  for (let p = Math.max(2, pagina - 1); p <= Math.min(totalPaginas - 1, pagina + 1); p++) paginas.push(p)
  if (pagina < totalPaginas - 2) paginas.push('...')
  paginas.push(totalPaginas)
  return paginas
}

/** Pie de tabla con el total y los controles de página. */
export function Paginador({ pagina, totalPaginas, total, onCambiar, etiqueta = 'resultados', variante = 'simple', tamano }: Props) {
  if (total === 0) return null

  if (variante === 'numerada') {
    const porPagina = tamano && tamano > 0 ? tamano : total
    const inicio = (pagina - 1) * porPagina + 1
    const fin = Math.min(pagina * porPagina, total)
    return (
      <nav aria-label="Paginación" className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground tabular-nums">
          Mostrando {inicio}–{fin} de {total} {etiqueta}
        </span>
        {totalPaginas > 1 && (
          <div className="flex items-center gap-1">
            {paginasVisibles(pagina, totalPaginas).map((p, i) =>
              p === '...' ? (
                <span key={`puntos-${i}`} className="px-1 text-muted-foreground">
                  …
                </span>
              ) : (
                <Button
                  key={p}
                  type="button"
                  variant={p === pagina ? 'outline' : 'ghost'}
                  size="sm"
                  className={
                    p === pagina
                      ? 'h-9 w-9 border-[var(--hue)] p-0 tabular-nums text-[var(--hue)]!'
                      : 'h-9 w-9 p-0 tabular-nums'
                  }
                  aria-current={p === pagina ? 'page' : undefined}
                  onClick={() => onCambiar(p)}
                >
                  {p}
                </Button>
              ),
            )}
          </div>
        )}
      </nav>
    )
  }

  return (
    <nav aria-label="Paginación" className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className="text-muted-foreground tabular-nums">
        {total} {etiqueta}
      </span>
      {totalPaginas > 1 && (
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" className="h-11" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)}>
            Anterior
          </Button>
          <span aria-current="page" className="tabular-nums text-muted-foreground">
            Página {pagina} de {totalPaginas}
          </span>
          <Button type="button" variant="outline" size="sm" className="h-11" disabled={pagina >= totalPaginas} onClick={() => onCambiar(pagina + 1)}>
            Siguiente
          </Button>
        </div>
      )}
    </nav>
  )
}
