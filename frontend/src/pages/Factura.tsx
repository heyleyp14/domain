import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { ApiError } from '@/api/client'
import type { FacturaResponse } from '@/api/domain'
import { anularFactura, obtenerFactura, pdfFactura } from '@/api/ventas'
import { useAuth } from '@/auth/useAuth'
import { CampoArea } from '@/components/Campo'
import { FacturaDetalle } from '@/components/FacturaDetalle'
import { MensajeError } from '@/components/FormFields'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { usePaginaUrl } from '@/hooks/usePaginaUrl'

/** Cancellation form (ADMIN): the reason is mandatory, 5 to 300 characters (Factura.java). */
function Anulacion({ factura, onAnulada, onCancelar }: {
  factura: FacturaResponse
  onAnulada: (f: FacturaResponse) => void
  onCancelar: () => void
}) {
  const [motivo, setMotivo] = useState('')
  const [errorMotivo, setErrorMotivo] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const texto = motivo.trim()
    if (texto.length < 5 || texto.length > 300) {
      setErrorMotivo('Escriba el motivo, entre 5 y 300 caracteres')
      return
    }
    setEnviando(true)
    try {
      onAnulada(await anularFactura(factura.numero, texto))
    } catch (err) {
      if (err instanceof ApiError && err.status === 400 && /motivo/i.test(err.message)) setErrorMotivo(err.message)
      else setError(err instanceof Error ? err.message : 'No se pudo anular la factura')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} noValidate aria-label={`Anular ${factura.numero}`}
      className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-semibold">¿Anular la factura {factura.numero}?</h3>
        <p className="text-sm text-muted-foreground">
          La factura queda ANULADA, el stock de cada producto vuelve al inventario y deja de sumar en el reporte
          diario. Esta acción no se puede deshacer.
        </p>
      </div>
      <CampoArea id="motivo-anulacion" label="Motivo de la anulación" value={motivo} error={errorMotivo}
        rows={3} maxLength={300} autoFocus
        onChange={e => { setMotivo(e.target.value); setErrorMotivo(undefined) }} />
      <MensajeError mensaje={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="destructive" disabled={enviando}>{enviando ? 'Anulando...' : 'Anular factura'}</Button>
        <Button type="button" variant="secondary" onClick={onCancelar} disabled={enviando}>Cancelar</Button>
      </div>
    </form>
  )
}

/**
 * Invoice detail page: the invoice exactly as stored, its actions (PDF, ADMIN cancellation) and a
 * preview of the generated PDF underneath. The PDF requires the Bearer token, so it is fetched as a
 * blob and shown through an object URL instead of pointing the iframe at the API.
 */
export function Factura() {
  const { numero: parametro = '' } = useParams()
  const numero = parametro.trim().toUpperCase()
  const { hasRole } = useAuth()
  const esAdmin = hasRole('ADMIN')
  const lineasPag = usePaginaUrl('paginaLineas')

  const [estado, setEstado] = useState<{ numero: string; factura?: FacturaResponse; error?: string } | null>(null)
  const [anulando, setAnulando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [pdf, setPdf] = useState<{ numero: string; url?: string; error?: string } | null>(null)
  const [versionPdf, setVersionPdf] = useState(0)
  const urlPdf = useRef<string | null>(null)

  useEffect(() => {
    if (!numero) return
    let vigente = true
    obtenerFactura(numero)
      .then(factura => vigente && setEstado({ numero, factura }))
      .catch(e => vigente && setEstado({
        numero,
        error: e instanceof Error ? e.message : 'No se pudo consultar la factura',
      }))
    return () => {
      vigente = false
    }
  }, [numero])

  useEffect(() => {
    if (!numero) return
    let vigente = true
    const guardarUrl = (url: string) => {
      if (urlPdf.current) URL.revokeObjectURL(urlPdf.current)
      urlPdf.current = url
      setPdf({ numero, url })
    }
    pdfFactura(numero)
      .then(({ archivo }) => vigente && guardarUrl(URL.createObjectURL(archivo)))
      .catch(e => vigente && setPdf({
        numero,
        error: e instanceof Error ? e.message : 'No se pudo cargar la vista previa del PDF',
      }))
    return () => {
      vigente = false
    }
  }, [numero, versionPdf])

  useEffect(() => () => {
    if (urlPdf.current) URL.revokeObjectURL(urlPdf.current)
  }, [])

  const actual = numero && estado?.numero === numero ? estado : null
  const factura = actual?.factura
  const actualPdf = numero && pdf?.numero === numero ? pdf : null

  const alAnular = (f: FacturaResponse) => {
    setEstado({ numero: f.numero, factura: f })
    setAnulando(false)
    setVersionPdf(n => n + 1)
    setAviso(`Factura ${f.numero} anulada; el stock de sus productos volvió al inventario.`)
  }

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <Link to="/facturas" className="inline-flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Volver a facturas
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">Detalle de la factura</h1>
      </header>

      {aviso && (
        <p role="status" className="rounded-lg border border-border bg-[var(--pill-positive-bg)] px-4 py-3 text-sm text-[var(--pill-positive-ink)]">
          {aviso}
        </p>
      )}
      <MensajeError mensaje={actual?.error ?? null} />

      {!actual && (
        <>
          <p className="sr-only">Buscando factura...</p>
          <Card className="p-4" aria-hidden="true">
            <div className="skeleton h-6 w-48" />
            <div className="skeleton mt-4 h-40 w-full" />
          </Card>
        </>
      )}

      {factura && (
        <FacturaDetalle
          factura={factura}
          pagina={lineasPag.pagina}
          onCambiarPagina={n => lineasPag.irAPagina(n)}
          acciones={esAdmin && factura.estado === 'EMITIDA' && !anulando && (
            <Button type="button" variant="destructive" onClick={() => { setAviso(null); setAnulando(true) }}>
              Anular factura
            </Button>
          )}
        />
      )}
      {factura && anulando && <Anulacion factura={factura} onAnulada={alAnular} onCancelar={() => setAnulando(false)} />}

      {factura && (
        <section aria-label="Vista previa del PDF" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Vista previa del PDF</h2>
            {actualPdf?.url && (
              <a
                href={actualPdf.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[36px] items-center gap-2 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                Abrir en una pestaña
              </a>
            )}
          </div>
          {!actualPdf && (
            <Card className="p-4" aria-hidden="true">
              <div className="skeleton h-64 w-full" />
              <p className="sr-only">Cargando vista previa del PDF...</p>
            </Card>
          )}
          <MensajeError mensaje={actualPdf?.error ?? null} />
          {actualPdf?.url && (
            <iframe
              src={actualPdf.url}
              title={`Vista previa del PDF de la factura ${numero}`}
              className="h-[70vh] min-h-[520px] w-full rounded-lg border border-border bg-muted"
            />
          )}
        </section>
      )}
    </section>
  )
}
