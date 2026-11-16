import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { FileSearch } from 'lucide-react'
import type { BusquedaFacturasResponse } from '@/api/domain'
import { buscarFacturas } from '@/api/ventas'
import { useAuth } from '@/auth/useAuth'
import { CampoTexto } from '@/components/Campo'
import { MensajeError } from '@/components/FormFields'
import { Paginador } from '@/components/Paginador'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useDebounce } from '@/hooks/useDebounce'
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
 * Invoices (HU-9): list every invoice, filter it while typing by number or customer, and open one.
 * The filter (`q`) and the page travel in the URL. Opening an invoice navigates to its own page
 * (`/facturas/:numero`), where the detail and the PDF preview live.
 */
export function Facturas() {
  const { hasRole } = useAuth()
  const esAdmin = hasRole('ADMIN')
  const navigate = useNavigate()
  const { params, pagina: paginaLista, actualizar: actualizarLista, irAPagina: irAPaginaLista } = usePaginaUrl('pagina')

  const q = (params.get('q') ?? '').trim()
  const numero = (params.get('numero') ?? '').trim().toUpperCase()

  const [texto, setTexto] = useState(q)
  const [lista, setLista] = useState<{ clave: string; r?: BusquedaFacturasResponse; error?: string } | null>(null)

  const debounced = useDebounce(texto.trim(), 300)
  const claveLista = `${q}|${paginaLista}`

  useEffect(() => {
    if (debounced === q) return
    actualizarLista({ q: debounced || null, pagina: null }, true)
  }, [debounced, q, actualizarLista])

  useEffect(() => {
    let vigente = true
    buscarFacturas(q, paginaLista, TAMANO)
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
  }, [q, paginaLista, claveLista, irAPaginaLista])

  const actualLista = lista?.clave === claveLista ? lista : null
  const cargando = !actualLista

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const n = texto.trim().toUpperCase()
    if (NUMERO.test(n)) navigate(`/facturas/${encodeURIComponent(n)}`)
  }

  const limpiar = () => {
    setTexto('')
    actualizarLista({ pagina: null })
  }

  if (numero) return <Navigate to={`/facturas/${encodeURIComponent(numero)}`} replace />

  const puedeLimpiar = Boolean(texto || q)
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
        <form role="search" onSubmit={enviar} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <CampoTexto
            id="buscar-factura"
            label="Buscar factura"
            type="search"
            placeholder="Número o cliente"
            ayuda="El listado se filtra mientras escribes. Enter abre la factura si el número está completo."
            value={texto}
            autoFocus
            className="flex-1"
            onChange={e => setTexto(e.target.value)}
          />
          <div className="flex gap-2 sm:pt-7">
            {puedeLimpiar && (
              <Button type="button" variant="ghost" onClick={limpiar} className="min-h-[44px]">Limpiar</Button>
            )}
          </div>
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
                {q ? 'No se encontraron facturas' : 'Aún no hay facturas registradas'}
              </p>
              <p className="max-w-md text-sm text-muted-foreground">
                {q
                  ? 'Prueba con otro número o con el nombre del cliente.'
                  : 'Emite la primera venta desde el punto de venta para verla aquí.'}
              </p>
            </Card>
          ) : (
            <Card className="overflow-hidden">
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
                              Ver
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
