import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, FileCode2 } from 'lucide-react'
import type { ReporteDiarioResponse } from '../api/domain'
import { pdfReporteDiario, reporteDiario, xmlReporteDiario } from '../api/reportes'
import { CampoTexto } from '../components/Campo'
import { MensajeError } from '../components/FormFields'
import { Paginador } from '../components/Paginador'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { usePaginaUrl } from '../hooks/usePaginaUrl'
import { guardarArchivo } from '../lib/descargar'
import { hoyEnBogota } from '../lib/fecha'
import { formatearPesos } from '../lib/formato'
import { cn } from '@/lib/utils'

const HORA = new Intl.DateTimeFormat('es-CO', { timeStyle: 'short', timeZone: 'America/Bogota' })
const FECHA = /^\d{4}-\d{2}-\d{2}$/

/** Daily sales report (HU-12, RF-17). ADMIN only: the route is wrapped in <SoloAdmin>. */
export function ReporteDiario() {
  const hoy = hoyEnBogota()
  const productosPag = usePaginaUrl('paginaProductos')
  const facturasPag = usePaginaUrl('paginaFacturas')
  const { params, actualizar } = productosPag
  const { pagina: paginaProductos, irAPagina: irAProductos } = productosPag
  const { pagina: paginaFacturas, irAPagina: irAFacturas } = facturasPag
  const fechaUrl = params.get('fecha') ?? hoy
  const [fecha, setFecha] = useState(fechaUrl)
  const [respuesta, setRespuesta] = useState<{ clave: string; r?: ReporteDiarioResponse; error?: string } | null>(null)
  const [descargando, setDescargando] = useState(false)
  const [errorPdf, setErrorPdf] = useState<string | null>(null)
  const [descargandoXml, setDescargandoXml] = useState(false)
  const [errorXml, setErrorXml] = useState<string | null>(null)
  const valida = FECHA.test(fechaUrl)
  const clave = `${fechaUrl}|${paginaProductos}|${paginaFacturas}`

  useEffect(() => {
    setFecha(fechaUrl)
  }, [fechaUrl])

  useEffect(() => {
    if (!valida) return
    let vigente = true
    reporteDiario(fechaUrl, paginaProductos, paginaFacturas)
      .then(r => vigente && setRespuesta({ clave, r }))
      .catch(e => vigente && setRespuesta({ clave, error: e instanceof Error ? e.message : 'No se pudo consultar el reporte' }))
    return () => {
      vigente = false
    }
  }, [clave, fechaUrl, paginaProductos, paginaFacturas, valida])

  const actual = valida && respuesta?.clave === clave ? respuesta : null
  const reporte = actual?.r

  useEffect(() => {
    if (!reporte) return
    if (reporte.totalPaginasProductos > 0 && paginaProductos > reporte.totalPaginasProductos) {
      irAProductos(reporte.totalPaginasProductos, true)
    }
    if (reporte.totalPaginasFacturas > 0 && paginaFacturas > reporte.totalPaginasFacturas) {
      irAFacturas(reporte.totalPaginasFacturas, true)
    }
  }, [reporte, paginaProductos, paginaFacturas, irAProductos, irAFacturas])

  const descargar = async () => {
    setDescargando(true)
    setErrorPdf(null)
    try {
      guardarArchivo(await pdfReporteDiario(fechaUrl))
    } catch (e) {
      setErrorPdf(e instanceof Error ? e.message : 'No se pudo descargar el PDF')
    } finally {
      setDescargando(false)
    }
  }

  const descargarXml = async () => {
    setDescargandoXml(true)
    setErrorXml(null)
    try {
      guardarArchivo(await xmlReporteDiario(fechaUrl))
    } catch (e) {
      setErrorXml(e instanceof Error ? e.message : 'No se pudo descargar el XML')
    } finally {
      setDescargandoXml(false)
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reporte diario de ventas</h1>
          <p className="text-sm text-muted-foreground">Totales, productos y facturas del día.</p>
        </div>
        {reporte && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="brandSecondary" className="min-h-[44px]" onClick={() => void descargar()} disabled={descargando}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {descargando ? 'Descargando...' : 'Descargar PDF'}
            </Button>
            <Button type="button" variant="brandOutline" className="min-h-[44px]" onClick={() => void descargarXml()} disabled={descargandoXml}>
              <FileCode2 className="h-4 w-4" aria-hidden="true" />
              {descargandoXml ? 'Descargando...' : 'Descargar XML'}
            </Button>
          </div>
        )}
      </header>

      <Card className="p-4">
        <div className="max-w-xs">
          <CampoTexto id="reporte-fecha" label="Fecha" type="date" value={fecha} max={hoy}
            onChange={e => {
              setFecha(e.target.value)
              actualizar({ fecha: e.target.value || null, paginaProductos: null, paginaFacturas: null }, true)
            }} ayuda="El día se cuenta en hora de Bogotá" />
        </div>
      </Card>

      {valida && !actual && (
        <>
          <p className="sr-only">Consultando...</p>
          <div className="skeleton h-40 w-full" aria-hidden="true" />
        </>
      )}
      {!valida && <p className="text-sm text-muted-foreground">Seleccione una fecha.</p>}
      <MensajeError mensaje={actual?.error ?? errorPdf ?? errorXml} />

      {reporte && (
        <Card role="region" aria-label={`Reporte del ${reporte.fecha}`} className="flex flex-col gap-4 p-4">
          {reporte.mensaje && <p className="text-sm text-muted-foreground">{reporte.mensaje}</p>}

          <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
            <div className={cn('bg-card p-4', reporte.total === 0 && 'opacity-60')}>
              <dt className="text-xs text-muted-foreground">Total vendido</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-[var(--hue)]">{formatearPesos(reporte.total)}</dd>
            </div>
            <div className="bg-card p-4">
              <dt className="text-xs text-muted-foreground">Subtotal</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">{formatearPesos(reporte.subtotal)}</dd>
            </div>
            <div className="bg-card p-4">
              <dt className="text-xs text-muted-foreground">IVA</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">{formatearPesos(reporte.iva)}</dd>
            </div>
            <div className="bg-card p-4">
              <dt className="text-xs text-muted-foreground">Facturas emitidas</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">{reporte.facturasEmitidas}</dd>
            </div>
            <div className="bg-card p-4">
              <dt className="text-xs text-muted-foreground">Facturas anuladas</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">{reporte.facturasAnuladas}</dd>
            </div>
            <div className="bg-card p-4">
              <dt className="text-xs text-muted-foreground">Unidades vendidas</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">{reporte.unidadesVendidas}</dd>
            </div>
          </dl>

          {reporte.facturasAnuladas > 0 && (
            <p className="text-xs text-muted-foreground">
              Las facturas anuladas aparecen en el listado, pero no suman en los totales.
            </p>
          )}

          {reporte.productos.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-base font-semibold">Productos vendidos</h2>
              <div className="overflow-x-auto rounded-md border border-border">
                <table aria-label="Productos vendidos" className="w-full min-w-[620px] text-sm">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Código</th>
                      <th className="px-3 py-2 text-left font-medium">Producto</th>
                      <th className="px-3 py-2 text-right font-medium">Unidades</th>
                      <th className="px-3 py-2 text-right font-medium">Subtotal</th>
                      <th className="px-3 py-2 text-right font-medium">IVA</th>
                      <th className="px-3 py-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {reporte.productos.map(p => (
                      <tr key={p.codigo}>
                        <td className="px-3 py-2">{p.codigo}</td>
                        <td className="px-3 py-2">{p.nombre}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{p.cantidad}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatearPesos(p.subtotal)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatearPesos(p.iva)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatearPesos(p.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Paginador
                pagina={reporte.paginaProductos}
                totalPaginas={reporte.totalPaginasProductos}
                total={reporte.productosTotal}
                etiqueta={reporte.productosTotal === 1 ? 'producto' : 'productos'}
                onCambiar={irAProductos}
              />
            </section>
          )}

          {reporte.facturas.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-base font-semibold">Facturas del día</h2>
              <div className="overflow-x-auto rounded-md border border-border">
                <table aria-label="Facturas del día" className="w-full min-w-[620px] text-sm">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Número</th>
                      <th className="px-3 py-2 text-left font-medium">Hora</th>
                      <th className="px-3 py-2 text-left font-medium">Cliente</th>
                      <th className="px-3 py-2 text-left font-medium">Vendedor</th>
                      <th className="px-3 py-2 text-right font-medium">Total</th>
                      <th className="px-3 py-2 text-left font-medium">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {reporte.facturas.map(f => (
                      <tr key={f.numero} className={cn(f.anulada && 'opacity-60')}>
                        <td className="px-3 py-2">
                          <Link to={`/facturas/${encodeURIComponent(f.numero)}`} className="font-medium">{f.numero}</Link>
                        </td>
                        <td className="px-3 py-2">{HORA.format(new Date(f.fecha))}</td>
                        <td className="px-3 py-2">{f.cliente}</td>
                        <td className="px-3 py-2">{f.vendedor}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatearPesos(f.total)}</td>
                        <td className="px-3 py-2">
                          {f.anulada ? (
                            <span className="inline-flex items-center rounded-full bg-[var(--pill-negative-bg)] px-2 py-0.5 text-xs font-medium text-[var(--pill-negative-ink)]">
                              Anulada
                            </span>
                          ) : 'Emitida'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Paginador
                pagina={reporte.paginaFacturas}
                totalPaginas={reporte.totalPaginasFacturas}
                total={reporte.facturasTotal}
                etiqueta={reporte.facturasTotal === 1 ? 'factura' : 'facturas'}
                onCambiar={irAFacturas}
              />
            </section>
          )}
        </Card>
      )}
    </section>
  )
}
