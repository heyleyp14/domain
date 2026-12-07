import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Package, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { obtenerProducto } from '../api/catalogo'
import { compararPrecios } from '../api/comparacion'
import type { ComparacionResponse, OfertaResponse, ProductoResponse } from '../api/domain'
import { ExploradorProductos } from '../components/ExploradorProductos'
import { MensajeError } from '../components/FormFields'
import { MiniaturaProducto } from '../components/MiniaturaProducto'
import { Paginador } from '../components/Paginador'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { usePaginaUrl } from '../hooks/usePaginaUrl'
import { formatearDia } from '../lib/fecha'
import { formatearPesos } from '../lib/formato'
import { paginaValida } from '../lib/paginacion'

const formatoPorcentaje = new Intl.NumberFormat('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function TarjetaIndicador({ etiqueta, valor, detalle, destacar }: { etiqueta: string; valor: string; detalle?: string; destacar?: boolean }) {
  return (
    <Card className="flex flex-col gap-1 p-4">
      <p className="text-sm text-muted-foreground">{etiqueta}</p>
      <p className={destacar ? 'text-2xl font-bold tabular-nums text-[var(--hue)]' : 'text-2xl font-bold tabular-nums'}>{valor}</p>
      {detalle && <p className="text-sm text-muted-foreground">{detalle}</p>}
    </Card>
  )
}

function menorPor(ofertas: OfertaResponse[], valor: (oferta: OfertaResponse) => number): OfertaResponse | null {
  return ofertas.reduce<OfertaResponse | null>((menor, oferta) => (!menor || valor(oferta) < valor(menor) ? oferta : menor), null)
}

/**
 * Price comparison between suppliers (HU-11, RF-19). ADMIN only: the route is wrapped in <SoloAdmin>.
 * The order and the "lowest price" marks come from the server; on a tie every tied supplier is marked.
 */
export function Comparar() {
  const { params, pagina, actualizar, irAPagina } = usePaginaUrl('paginaOfertas')
  const codigo = params.get('producto') ?? ''
  const [respuesta, setRespuesta] = useState<{ clave: string; r?: ComparacionResponse; error?: string } | null>(null)
  const [detalleResp, setDetalleResp] = useState<{ codigo: string; producto: ProductoResponse } | null>(null)
  const tituloComparacion = useRef<HTMLHeadingElement>(null)
  const enfocarComparacion = useRef(false)
  const clave = `${codigo}|${pagina}`

  useEffect(() => {
    if (!codigo) return
    let vigente = true
    compararPrecios(codigo, pagina)
      .then(r => vigente && setRespuesta({ clave, r }))
      .catch(e => vigente && setRespuesta({ clave, error: e instanceof Error ? e.message : 'No se pudo comparar' }))
    return () => {
      vigente = false
    }
  }, [codigo, pagina, clave])

  useEffect(() => {
    if (!codigo) return
    let vigente = true
    obtenerProducto(codigo)
      .then(producto => vigente && setDetalleResp({ codigo, producto }))
      .catch(() => {
        /* La cabecera degrada al código y al nombre de la comparación. */
      })
    return () => {
      vigente = false
    }
  }, [codigo])

  const detalle = detalleResp?.codigo === codigo ? detalleResp.producto : null

  const actual = codigo && respuesta?.clave === clave ? respuesta : null
  const comparacion = actual?.r
  const ofertas = comparacion?.ofertas ?? []
  const menores = ofertas.filter(o => o.esMenor)

  const menorVigente = menorPor(ofertas, o => o.ultimoPrecio)
  const empatadosVigente = menorVigente ? ofertas.filter(o => o.ultimoPrecio === menorVigente.ultimoPrecio) : []
  const menorHistorico = menorPor(ofertas, o => o.menorPrecioHistorico)
  const maxVigente = Math.max(1, ...ofertas.map(o => o.ultimoPrecio))

  useEffect(() => {
    if (!comparacion || comparacion.totalPaginas === 0) return
    const valida = paginaValida(pagina, comparacion.totalPaginas)
    if (valida !== pagina) irAPagina(valida, true)
  }, [comparacion, pagina, irAPagina])

  useEffect(() => {
    if (!comparacion || !enfocarComparacion.current) return
    enfocarComparacion.current = false
    tituloComparacion.current?.focus()
  }, [comparacion])

  const elegirDelCatalogo = (producto: ProductoResponse) => {
    enfocarComparacion.current = true
    actualizar({ producto: producto.codigo, paginaOfertas: null })
  }

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">Comparar precios entre proveedores</h1>
        <p className="text-sm text-muted-foreground">Consulta el precio vigente y el histórico de cada proveedor.</p>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-6">
          {/* Inactive products are included: their purchase history is still useful for deciding. */}
          <ExploradorProductos onElegir={elegirDelCatalogo} codigoSeleccionado={codigo || undefined} />
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          {codigo && !actual && (
            <>
              <p className="sr-only">Comparando...</p>
              <div className="skeleton h-64 w-full" aria-hidden="true" />
            </>
          )}
          <MensajeError mensaje={actual?.error ?? null} />

          {!codigo && (
            <Card className="flex flex-col items-center gap-2 px-4 py-12 text-center">
              <Search className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">Elige un producto para comparar</p>
              <p className="max-w-md text-sm text-muted-foreground">
                Verás el precio vigente, el menor histórico y las compras registradas a cada proveedor.
              </p>
            </Card>
          )}

          {comparacion && (
            <div role="region" aria-label={`Comparación de ${comparacion.codigoProducto}`} className="flex flex-col gap-4">
              <Card className="flex flex-wrap items-start justify-between gap-4 p-5">
                <div className="flex min-w-0 items-center gap-4">
                  {detalle ? (
                    <MiniaturaProducto producto={detalle} className="h-16 w-16" />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border border-border bg-muted/50">
                      <Package className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 ref={tituloComparacion} tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none">
                      {detalle?.nombre ?? comparacion.nombreProducto}
                    </h2>
                    <p className="mt-1 text-sm tabular-nums text-muted-foreground">
                      {comparacion.codigoProducto}
                      {detalle && ` · ${detalle.stock} ${detalle.stock === 1 ? 'unidad' : 'unidades'} en stock`}
                    </p>
                    {detalle && (
                      <p className="text-sm tabular-nums text-muted-foreground">Precio de venta: {formatearPesos(detalle.precioFinal)}</p>
                    )}
                  </div>
                </div>
                <Button asChild variant="brandOutline" className="shrink-0">
                  <Link to={`/productos?q=${encodeURIComponent(comparacion.codigoProducto)}`}>
                    Ver producto
                    <ArrowUpRight aria-hidden="true" />
                  </Link>
                </Button>
              </Card>

              {ofertas.length === 0 ? (
                <Card className="p-5">
                  <p className="text-sm text-muted-foreground">{comparacion.mensaje ?? 'Este producto aún no tiene compras registradas'}</p>
                </Card>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <TarjetaIndicador
                      etiqueta="Menor precio vigente"
                      destacar
                      valor={menorVigente ? formatearPesos(menorVigente.ultimoPrecio) : '—'}
                      detalle={
                        menorVigente
                          ? empatadosVigente.length > 1
                            ? `Empate: ${empatadosVigente.map(o => o.proveedorNombre).join(', ')}`
                            : menorVigente.proveedorNombre
                          : undefined
                      }
                    />
                    <TarjetaIndicador
                      etiqueta="Menor precio histórico"
                      valor={menorHistorico ? formatearPesos(menorHistorico.menorPrecioHistorico) : '—'}
                      detalle={menorHistorico?.proveedorNombre}
                    />
                    <TarjetaIndicador
                      etiqueta="Proveedores"
                      valor={String(comparacion.totalOfertas)}
                      detalle="Con historial de compra"
                    />
                  </div>
                  {comparacion.totalPaginas > 1 && (
                    <p className="-mt-1 text-xs text-muted-foreground">Los indicadores se calculan con los proveedores de esta página.</p>
                  )}

                  <Card className="overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 p-4">
                      <h3 className="text-base font-semibold">Comparación de proveedores</h3>
                      <span className="text-xs text-muted-foreground">Ordenado por precio ↑</span>
                    </div>
                    <div className="overflow-x-auto border-t border-border">
                      <table aria-label="Precios por proveedor" className="w-full min-w-[720px] text-sm">
                        <thead className="bg-muted/50 text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2 text-left font-medium">Proveedor</th>
                            <th className="px-3 py-2 text-right font-medium">Vigente</th>
                            <th className="px-3 py-2 text-right font-medium">Mín. histórico</th>
                            <th className="px-3 py-2 text-left font-medium">Última compra</th>
                            <th className="px-3 py-2 text-right font-medium">Diferencia</th>
                            <th className="px-3 py-2 text-right font-medium">Historial</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {ofertas.map(o => {
                            const diferencia = menorVigente && menorVigente.ultimoPrecio > 0
                              ? ((o.ultimoPrecio - menorVigente.ultimoPrecio) / menorVigente.ultimoPrecio) * 100
                              : 0
                            return (
                              <tr key={o.proveedorId}>
                                <td className="px-3 py-2 font-medium">{o.proveedorNombre}</td>
                                <td className="px-3 py-2 text-right font-medium tabular-nums">{formatearPesos(o.ultimoPrecio)}</td>
                                <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{formatearPesos(o.menorPrecioHistorico)}</td>
                                <td className="px-3 py-2">{formatearDia(o.fechaUltimaCompra)}</td>
                                <td className="px-3 py-2 text-right">
                                  {o.esMenor ? (
                                    <span className="inline-flex items-center rounded-[var(--radius-chip)] bg-[var(--pill-neutral-bg)] px-2 py-0.5 text-xs font-medium text-[var(--pill-neutral-ink)]">
                                      Mejor precio
                                    </span>
                                  ) : (
                                    <span className="tabular-nums text-muted-foreground">+{formatoPorcentaje.format(diferencia)}%</span>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  <Button asChild variant="brandOutline" size="sm">
                                    <Link
                                      to={`/compras?producto=${encodeURIComponent(comparacion.codigoProducto)}&proveedorId=${o.proveedorId}`}
                                      aria-label={`Ver compras de ${o.proveedorNombre} de ${comparacion.codigoProducto}`}
                                    >
                                      Ver
                                      <ArrowUpRight aria-hidden="true" />
                                    </Link>
                                  </Button>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                    {comparacion.totalPaginas > 1 && (
                      <div className="border-t border-border px-4 py-3">
                        <Paginador
                          pagina={comparacion.pagina}
                          totalPaginas={comparacion.totalPaginas}
                          total={comparacion.totalOfertas}
                          etiqueta={comparacion.totalOfertas === 1 ? 'proveedor' : 'proveedores'}
                          onCambiar={irAPagina}
                        />
                      </div>
                    )}
                    <p className="border-t border-border px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                      El precio vigente es el de la compra más reciente a cada proveedor. Se muestra también el menor precio que ha cobrado.
                    </p>
                  </Card>

                  <Card className="flex flex-col gap-3 p-5">
                    <h3 className="text-base font-semibold">Precio vigente por proveedor</h3>
                    <ul className="flex flex-col gap-3">
                      {ofertas.map(o => (
                        <li key={o.proveedorId} className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] sm:gap-3">
                          <span className="truncate text-sm text-muted-foreground">{o.proveedorNombre}</span>
                          <span className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--raised)]" aria-hidden="true">
                            <span
                              className="block h-full rounded-full bg-[var(--hue)]"
                              style={{ width: `${Math.max(2, (o.ultimoPrecio / maxVigente) * 100)}%` }}
                            />
                          </span>
                          <span className="text-right text-sm tabular-nums">{formatearPesos(o.ultimoPrecio)}</span>
                        </li>
                      ))}
                    </ul>
                  </Card>

                  {menores.length > 1 && (
                    <p className="text-xs text-muted-foreground">
                      Empate en el menor precio vigente: {menores.map(m => m.proveedorNombre).join(', ')}.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
