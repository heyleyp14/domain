import { useEffect, useRef, useState } from 'react'
import { ChevronRight, Search, SearchX } from 'lucide-react'
import { buscarProductos } from '@/api/catalogo'
import type { BusquedaProductosResponse, EstadoStock, ProductoResponse } from '@/api/domain'
import { CampoSelect } from '@/components/Campo'
import { MensajeError } from '@/components/FormFields'
import { MiniaturaProducto } from '@/components/MiniaturaProducto'
import { Paginador } from '@/components/Paginador'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useDebounce } from '@/hooks/useDebounce'
import { usePaginaUrl } from '@/hooks/usePaginaUrl'
import { paginaValida } from '@/lib/paginacion'
import { cn } from '@/lib/utils'

const TAMANO_CATALOGO = 8

type Props = {
  onElegir: (producto: ProductoResponse) => void
  codigoSeleccionado?: string
}

/**
 * Riel de productos para elegir uno sin conocer su nombre.
 * Comparte la URL de /comparar: `q`, `activo`, `estadoStock` y `paginaCatalogo`.
 */
export function ExploradorProductos({ onElegir, codigoSeleccionado }: Props) {
  const { params, pagina, actualizar, irAPagina } = usePaginaUrl('paginaCatalogo')
  const qUrl = params.get('q') ?? ''
  const activo = params.get('activo') ?? ''
  const estadoStock = params.get('estadoStock') ?? ''

  const [texto, setTexto] = useState(qUrl)
  const q = useDebounce(texto.trim(), 300)
  const ultimoQ = useRef(qUrl)
  const [respuesta, setRespuesta] = useState<{ clave: string; r?: BusquedaProductosResponse; error?: string } | null>(null)

  const clave = JSON.stringify([q, activo, estadoStock, pagina])

  useEffect(() => {
    setTexto(qUrl)
  }, [qUrl])

  useEffect(() => {
    if (q === ultimoQ.current) return
    ultimoQ.current = q
    actualizar({ q: q || null, paginaCatalogo: null }, true)
  }, [q, actualizar])

  useEffect(() => {
    let vigente = true
    buscarProductos({
      q: q || undefined,
      activo: activo === 'ACTIVO' || activo === 'INACTIVO' ? activo : undefined,
      estadoStock: estadoStock ? (estadoStock as EstadoStock) : undefined,
      pagina,
      tamano: TAMANO_CATALOGO,
    })
      .then(r => vigente && setRespuesta({ clave, r }))
      .catch(e => vigente && setRespuesta({ clave, error: e instanceof Error ? e.message : 'No se pudieron cargar los productos' }))
    return () => {
      vigente = false
    }
  }, [clave, q, activo, estadoStock, pagina])

  const actual = respuesta?.clave === clave ? respuesta : null
  const resultado = actual?.r
  const productos = resultado?.productos ?? []
  const cargando = !actual

  useEffect(() => {
    if (!resultado || resultado.totalPaginas === 0) return
    const valida = paginaValida(pagina, resultado.totalPaginas)
    if (valida !== pagina) irAPagina(valida, true)
  }, [resultado, pagina, irAPagina])

  const limpiar = () => {
    setTexto('')
    actualizar({ q: null, activo: null, estadoStock: null, paginaCatalogo: null }, true)
  }

  return (
    <Card className="flex flex-col gap-4 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Productos</h2>
        {resultado && (
          <span className="text-xs tabular-nums text-muted-foreground">
            {resultado.total} {resultado.total === 1 ? 'referencia' : 'referencias'}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <div className="relative">
          <label htmlFor="buscar-catalogo-comparar" className="sr-only">Buscar en el catálogo</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            id="buscar-catalogo-comparar"
            type="search"
            value={texto}
            onChange={e => setTexto(e.target.value)}
            placeholder="Buscar nombre o código…"
            autoFocus
            className="h-11 pl-9"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <CampoSelect
            id="catalogo-estado"
            label="Estado"
            ocultarEtiqueta
            controlClassName="h-11"
            value={activo}
            onChange={e => actualizar({ activo: e.target.value || null, paginaCatalogo: null }, true)}
          >
            <option value="">Todos los estados</option>
            <option value="ACTIVO">Activos</option>
            <option value="INACTIVO">Inactivos</option>
          </CampoSelect>
          <CampoSelect
            id="catalogo-stock"
            label="Stock"
            ocultarEtiqueta
            controlClassName="h-11"
            value={estadoStock}
            onChange={e => actualizar({ estadoStock: e.target.value || null, paginaCatalogo: null }, true)}
          >
            <option value="">Todo el stock</option>
            <option value="DISPONIBLE">Disponible</option>
            <option value="BAJO">Stock bajo</option>
            <option value="AGOTADO">Agotado</option>
          </CampoSelect>
        </div>
      </div>

      {cargando && <div className="skeleton h-64 w-full" aria-hidden="true" />}
      <MensajeError mensaje={actual?.error ?? null} />

      {!cargando && !actual?.error && resultado && resultado.total === 0 && (
        <div className="flex flex-col items-center gap-2 px-2 py-8 text-center">
          <SearchX className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium">No se encontraron productos</p>
          <p className="text-sm text-muted-foreground">
            Prueba con otro nombre o código, o limpia los filtros para ver el catálogo completo.
          </p>
          <Button type="button" variant="brandSecondary" className="h-11 px-3" onClick={limpiar}>
            Limpiar búsqueda y filtros
          </Button>
        </div>
      )}

      {!cargando && !actual?.error && resultado && resultado.total > 0 && (
        <>
          <ul aria-label="Catálogo de productos" className="divide-y divide-border overflow-hidden rounded-md border border-border">
            {productos.map(p => {
              const seleccionado = p.codigo === codigoSeleccionado
              return (
                <li key={p.codigo}>
                  <button
                    type="button"
                    onClick={() => onElegir(p)}
                    aria-label={`Comparar ${p.codigo}: ${p.nombre}`}
                    aria-current={seleccionado ? 'true' : undefined}
                    className={cn(
                      'flex min-h-11 w-full cursor-pointer items-center gap-3 border-l-2 border-transparent px-3 py-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                      seleccionado && 'border-[var(--hue)] bg-[var(--pill-info-bg)]',
                      !p.activo && !seleccionado && 'bg-muted/40',
                    )}
                  >
                    <MiniaturaProducto producto={p} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.nombre}</span>
                      <span className="mt-0.5 block truncate text-xs tabular-nums text-muted-foreground">
                        {p.codigo} · {p.stock <= 0 ? (
                          <span className="text-destructive">Sin stock</span>
                        ) : p.stockBajo ? (
                          <span className="text-[var(--pill-warning-ink)]">Stock bajo · {p.stock}</span>
                        ) : (
                          `${p.stock} en stock`
                        )}
                      </span>
                    </span>
                    <ChevronRight
                      className={cn(
                        'h-4 w-4 shrink-0',
                        seleccionado ? 'text-[var(--hue)]' : 'text-muted-foreground',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                </li>
              )
            })}
          </ul>

          <Paginador
            variante="numerada"
            tamano={TAMANO_CATALOGO}
            pagina={resultado.pagina}
            totalPaginas={resultado.totalPaginas}
            total={resultado.total}
            etiqueta={resultado.total === 1 ? 'producto' : 'productos'}
            onCambiar={irAPagina}
          />
        </>
      )}
    </Card>
  )
}
