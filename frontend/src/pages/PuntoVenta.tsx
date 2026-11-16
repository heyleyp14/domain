import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PackageSearch, ShoppingCart } from 'lucide-react'
import { buscarProductos } from '@/api/catalogo'
import type { BusquedaProductosResponse } from '@/api/domain'
import { MensajeError } from '@/components/FormFields'
import { Paginador } from '@/components/Paginador'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { usePaginaUrl } from '@/hooks/usePaginaUrl'
import { cantidadDe, unidadesDe } from '@/lib/carrito'
import { formatearPesos } from '@/lib/formato'
import { TAMANO_PAGINA, paginaValida } from '@/lib/paginacion'
import { useCarritoStore } from '@/stores/useCarritoStore'

/**
 * Point of sale (HU-9, RF-10 to RF-15): the whole active catalog, paginated, with one action per row:
 * add to the global cart. The cart itself (lines, customer data and confirmation) lives on `/carrito`.
 */
export function PuntoVenta() {
  const { pagina, irAPagina } = usePaginaUrl('pagina')
  const [respuesta, setRespuesta] = useState<{ clave: string; r?: BusquedaProductosResponse; error?: string } | null>(null)
  const lineas = useCarritoStore(s => s.lineas)
  const agregar = useCarritoStore(s => s.agregar)
  const unidades = unidadesDe(lineas)
  const clave = `${pagina}`

  useEffect(() => {
    let vigente = true
    buscarProductos({ soloActivos: true, pagina, tamano: TAMANO_PAGINA })
      .then(r => vigente && setRespuesta({ clave, r }))
      .catch(e => vigente && setRespuesta({
        clave,
        error: e instanceof Error ? e.message : 'No se pudieron cargar los productos',
      }))
    return () => {
      vigente = false
    }
  }, [clave, pagina])

  const actual = respuesta?.clave === clave ? respuesta : null
  const cargando = !actual
  const resultado = actual?.r ?? null
  const productos = resultado?.productos ?? []

  useEffect(() => {
    if (!resultado || resultado.totalPaginas === 0) return
    const valida = paginaValida(pagina, resultado.totalPaginas)
    if (valida !== pagina) irAPagina(valida, true)
  }, [resultado, pagina, irAPagina])

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Vender</h1>
          <p className="text-sm text-muted-foreground">
            Todos los productos disponibles. Añade al carrito y confirma la venta allí.
          </p>
        </div>
        <Button asChild variant="outline" className="gap-2 self-start sm:self-auto">
          <Link to="/carrito" aria-label={unidades > 0 ? `Ver carrito (${unidades})` : 'Ver carrito'}>
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            <span>Carrito</span>
            {unidades > 0 && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-foreground tabular-nums">
                {unidades}
              </span>
            )}
          </Link>
        </Button>
      </header>

      <MensajeError mensaje={actual?.error ?? null} />

      {cargando && (
        <>
          <p className="sr-only">Cargando productos...</p>
          <Card className="p-4" aria-hidden="true">
            <div className="skeleton h-6 w-48" />
            <div className="skeleton mt-4 h-64 w-full" />
          </Card>
        </>
      )}

      {resultado && (
        <>
          {resultado.total === 0 ? (
            <Card className="flex flex-col items-center gap-2 px-4 py-12 text-center">
              <PackageSearch className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">No hay productos disponibles</p>
              <p className="max-w-md text-sm text-muted-foreground">
                Un administrador debe crear productos activos con stock para poder venderlos.
              </p>
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm" aria-label="Catálogo de productos">
                  <thead className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">Código</th>
                      <th scope="col" className="px-4 py-3 font-medium">Producto</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">Precio final</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">Stock</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">En carrito</th>
                      <th scope="col" className="px-4 py-3"><span className="sr-only">Acciones</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {productos.map(p => {
                      const enCarrito = cantidadDe(lineas, p.codigo)
                      const sinStock = p.stock <= 0
                      const lleno = enCarrito >= p.stock
  return (
                        <tr key={p.codigo} className="border-b border-border last:border-0">
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{p.codigo}</td>
                          <td className="px-4 py-3">{p.nombre}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatearPesos(p.precioFinal)}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{p.stock}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{enCarrito > 0 ? enCarrito : '—'}</td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant={lleno ? 'outline' : 'default'}
                              disabled={sinStock || lleno}
                              aria-label={`Añadir ${p.codigo} al carrito`}
                              onClick={() => agregar(p)}
                            >
                              {sinStock ? 'Sin stock' : lleno ? 'Máximo' : 'Añadir'}
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-border px-4 py-3">
                <Paginador pagina={resultado.pagina} totalPaginas={resultado.totalPaginas}
                  total={resultado.total} etiqueta="productos" onCambiar={irAPagina} />
              </div>
            </Card>
          )}
        </>
      )}
    </section>
  )
}
