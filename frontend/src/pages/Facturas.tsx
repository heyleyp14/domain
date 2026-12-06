import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Eye, FileSearch } from 'lucide-react'
import type { BusquedaFacturasResponse } from '@/api/domain'
import { buscarFacturas, type FiltrosFacturas } from '@/api/ventas'
import { useAuth } from '@/auth/useAuth'
import { CampoSelect, CampoTexto } from '@/components/Campo'
import { MensajeError } from '@/components/FormFields'
import { Paginador } from '@/components/Paginador'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useDebounce } from '@/hooks/useDebounce'
import { useEsMovil } from '@/hooks/useMediaQuery'
import { usePaginaUrl } from '@/hooks/usePaginaUrl'
import { formatearPesos } from '@/lib/formato'
import { cn } from '@/lib/utils'

const NUMERO = /^FAC-\d{4}-\d{6}$/
const TAMANO = 20

const FECHA_HORA = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
})

/**
 * Invoices (HU-9): list every invoice, filter by number, customer, state and date, and open one.
 * The filters and the page travel in the URL. Opening an invoice navigates to its own page
 * (`/facturas/:numero`), where the detail and the PDF preview live.
 */
export function Facturas() {
  const { hasRole } = useAuth()
  const esAdmin = hasRole('ADMIN')
  const esMovil = useEsMovil()
  const navigate = useNavigate()
  const { params, pagina: paginaLista, actualizar: actualizarLista, irAPagina: irAPaginaLista } = usePaginaUrl('pagina')

  const q = (params.get('q') ?? '').trim()
  const numero = (params.get('numero') ?? '').trim().toUpperCase()
  const estado = params.get('estado') ?? ''
  const fecha = params.get('fecha') ?? ''
  const orden = params.get('orden') ?? ''

  const [texto, setTexto] = useState(q)
  const [lista, setLista] = useState<{ clave: string; r?: BusquedaFacturasResponse; error?: string } | null>(null)

  const debounced = useDebounce(texto.trim(), 300)
  const claveLista = JSON.stringify([q, paginaLista, estado, fecha, orden])

  useEffect(() => {
    if (debounced === q) return
    actualizarLista({ q: debounced || null, pagina: null }, true)
  }, [debounced, q, actualizarLista])

  useEffect(() => {
    let vigente = true
    const filtros: FiltrosFacturas = {
      estado: estado ? (estado as FiltrosFacturas['estado']) : undefined,
      fecha: fecha ? (fecha as FiltrosFacturas['fecha']) : undefined,
      orden: orden ? (orden as FiltrosFacturas['orden']) : undefined,
    }
    buscarFacturas(q, paginaLista, TAMANO, filtros)
      .then(r => {
        if (!vigente) return
        if (r.totalPaginas > 0 && paginaLista > r.totalPaginas) {
          irAPaginaLista(r.totalPaginas, true)
          return
        }
        setLista({ clave: claveLista, r })
      })
      .catch(e => vigente && setLista({
        clave: claveLista,
        error: e instanceof Error ? e.message : 'No se pudieron listar las facturas',
      }))
    return () => {
      vigente = false
    }
  }, [q, paginaLista, estado, fecha, orden, claveLista, irAPaginaLista])

  const actualLista = lista?.clave === claveLista ? lista : null
  const cargando = !actualLista

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const n = texto.trim().toUpperCase()
    if (NUMERO.test(n)) navigate(`/facturas/${encodeURIComponent(n)}`)
  }

  const limpiar = () => {
    setTexto('')
    actualizarLista({ q: null, estado: null, fecha: null, orden: null, pagina: null }, true)
  }

  if (numero) return <Navigate to={`/facturas/${encodeURIComponent(numero)}`} replace />

  const hayFiltro = Boolean(texto.trim() || estado || fecha || orden)
  const puedeLimpiar = Boolean(texto || q || estado || fecha || orden)
  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Facturas</h1>
          <p className="text-sm text-muted-foreground">
            Todas las facturas, de la más reciente a la más antigua. Filtra mientras escribes y abre el detalle.
          </p>
        </div>
        {esAdmin && (
          <Button asChild variant="outline" className="min-h-[44px]">
            <Link to="/reporte">Ver reporte diario</Link>
          </Button>
        )}
      </header>

      <Card className="p-4">
        <form role="search" onSubmit={enviar} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <CampoTexto
            id="buscar-factura"
            label="Buscar factura"
            type="search"
            placeholder="Buscar por número o cliente"
            ocultarEtiqueta
            controlClassName="h-11"
            className="w-full sm:flex-1"
            value={texto}
            autoFocus
            onChange={e => setTexto(e.target.value)}
          />
          <CampoSelect id="filtro-estado" label="Estado" value={estado} ocultarEtiqueta controlClassName="h-11" className="w-full sm:w-44"
            onChange={e => actualizarLista({ estado: e.target.value || null, pagina: null })}>
            <option value="">Todos los estados</option>
            <option value="EMITIDA">Emitidas</option>
            <option value="ANULADA">Anuladas</option>
          </CampoSelect>
          <CampoSelect id="filtro-fecha" label="Fecha" value={fecha} ocultarEtiqueta controlClassName="h-11" className="w-full sm:w-44"
            onChange={e => actualizarLista({ fecha: e.target.value || null, pagina: null })}>
            <option value="">Todas las fechas</option>
            <option value="HOY">Hoy</option>
            <option value="7D">Últimos 7 días</option>
            <option value="30D">Últimos 30 días</option>
          </CampoSelect>
          <CampoSelect id="filtro-orden" label="Ordenar por" value={orden} ocultarEtiqueta controlClassName="h-11" className="w-full sm:w-44"
            onChange={e => actualizarLista({ orden: e.target.value || null, pagina: null })}>
            <option value="">Más recientes</option>
            <option value="ANTIGUAS">Más antiguas</option>
          </CampoSelect>
          <Button type="button" variant="outline" className="h-11 w-full sm:w-auto" onClick={limpiar} disabled={!puedeLimpiar}>
            Limpiar
          </Button>
        </form>
      </Card>

      <MensajeError mensaje={actualLista?.error ?? null} />

      {cargando && (
        <>
          <p className="sr-only">Cargando facturas...</p>
          <Card className="p-4" aria-hidden="true">
            <div className="skeleton h-6 w-48" />
            <div className="skeleton mt-4 h-40 w-full" />
          </Card>
        </>
      )}

      {actualLista?.r && (
        <>
          {actualLista.r.total === 0 ? (
            <Card className="flex flex-col items-center gap-2 px-4 py-12 text-center">
              <FileSearch className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">
                {hayFiltro ? 'No se encontraron facturas' : 'Aún no hay facturas registradas'}
              </p>
              <p className="max-w-md text-sm text-muted-foreground">
                {hayFiltro
                  ? 'Prueba con otro número, cliente o filtro.'
                  : 'Emite la primera venta desde el punto de venta para verla aquí.'}
              </p>
            </Card>
          ) : (
            <Card className="overflow-hidden">
              {esMovil ? (
                <ul aria-label="Listado de facturas" className="divide-y divide-border">
                  {actualLista.r.facturas.map(f => (
                    <li key={f.numero} className="flex flex-col gap-2 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-xs">{f.numero}</p>
                          <p className="truncate font-medium">{f.cliente}</p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {FECHA_HORA.format(new Date(f.fecha))} · {f.vendedor}
                          </p>
                        </div>
                        <span className={cn(
                          'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium',
                          f.anulada
                            ? 'bg-[var(--pill-negative-bg)] text-[var(--pill-negative-ink)]'
                            : 'bg-[var(--pill-positive-bg)] text-[var(--pill-positive-ink)]',
                        )}>
                          {f.anulada ? 'ANULADA' : 'EMITIDA'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-medium tabular-nums">{formatearPesos(f.total)}</p>
                        <Button asChild variant="ghost" size="sm">
                          <Link to={`/facturas/${encodeURIComponent(f.numero)}`} aria-label={`Ver ${f.numero}`}>
                            <Eye aria-hidden="true" />
                            Ver
                          </Link>
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" aria-label="Listado de facturas">
                    <thead className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-4 py-3 font-medium">Número</th>
                        <th scope="col" className="px-4 py-3 font-medium">Fecha y hora</th>
                        <th scope="col" className="px-4 py-3 font-medium">Cliente</th>
                        <th scope="col" className="px-4 py-3 font-medium">Vendedor</th>
                        <th scope="col" className="px-4 py-3 text-right font-medium">Total</th>
                        <th scope="col" className="px-4 py-3 font-medium">Estado</th>
                        <th scope="col" className="px-4 py-3"><span className="sr-only">Acciones</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {actualLista.r.facturas.map(f => (
                        <tr key={f.numero} className="border-b border-border last:border-0">
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{f.numero}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted-foreground tabular-nums">
                            {FECHA_HORA.format(new Date(f.fecha))}
                          </td>
                          <td className="px-4 py-3">{f.cliente}</td>
                          <td className="px-4 py-3 text-muted-foreground">{f.vendedor}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatearPesos(f.total)}</td>
                          <td className="px-4 py-3">
                            <span className={cn(
                              'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                              f.anulada
                                ? 'bg-[var(--pill-negative-bg)] text-[var(--pill-negative-ink)]'
                                : 'bg-[var(--pill-positive-bg)] text-[var(--pill-positive-ink)]',
                            )}>
                              {f.anulada ? 'ANULADA' : 'EMITIDA'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button asChild variant="ghost" size="sm">
                              <Link to={`/facturas/${encodeURIComponent(f.numero)}`} aria-label={`Ver ${f.numero}`}>
                                <Eye aria-hidden="true" />
                                Ver
                              </Link>
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="border-t border-border px-4 py-3">
                <Paginador pagina={actualLista.r.pagina} totalPaginas={actualLista.r.totalPaginas}
                  total={actualLista.r.total} etiqueta="facturas" onCambiar={irAPaginaLista} />
              </div>
            </Card>
          )}
        </>
      )}
    </section>
  )
}
