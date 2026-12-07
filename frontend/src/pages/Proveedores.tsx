import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { listarProveedores, obtenerProveedor } from '../api/catalogo'
import type { ProveedorDetalleResponse, ProveedoresResponse } from '../api/domain'
import { useAuth } from '../auth/useAuth'
import { CampoSelect, CampoTexto } from '../components/Campo'
import { EtiquetaStock } from '../components/EtiquetaStock'
import { MensajeError } from '../components/FormFields'
import { Paginador } from '../components/Paginador'
import { Button } from '../components/ui/button'
import { Eye, Pencil, Plus } from 'lucide-react'
import { Card } from '../components/ui/card'
import { useDebounce } from '../hooks/useDebounce'
import { useEsMovil } from '../hooks/useMediaQuery'
import { usePaginaUrl } from '../hooks/usePaginaUrl'
import { formatearPesos } from '../lib/formato'
import { TAMANO_PAGINA, paginaValida } from '../lib/paginacion'

function DetalleProveedor({ detalle, onCerrar, onCambiarPagina }: {
  detalle: ProveedorDetalleResponse
  onCerrar: () => void
  onCambiarPagina: (pagina: number) => void
}) {
  const p = detalle.proveedor
  return (
    <Card role="region" aria-label={`Detalle de ${p.nombre}`} className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-base font-semibold">{p.nombre}</h2>
          <p className="text-sm text-muted-foreground">
            ID: {p.id} · Teléfono: {p.telefono ?? 'Sin dato'} · Correo: {p.correo ?? 'Sin dato'} · Dirección: {p.direccion ?? 'Sin dato'}
          </p>
        </div>
        <Button type="button" variant="secondary" onClick={onCerrar}>Cerrar</Button>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Productos que suministra ({detalle.totalProductos})</h3>
        {detalle.productos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Este proveedor todavía no tiene productos.</p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full min-w-[560px] text-sm">
              <caption className="sr-only">Productos que suministra {p.nombre}</caption>
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-3 py-3 text-left font-medium">Código</th>
                  <th className="px-3 py-3 text-left font-medium">Nombre</th>
                  <th className="px-3 py-2 text-right font-medium">Precio final</th>
                  <th className="px-3 py-2 text-right font-medium">Stock</th>
                  <th className="px-3 py-3 text-left font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {detalle.productos.map(pr => (
                  <tr key={pr.codigo}>
                    <td className="px-3 py-2">{pr.codigo}</td>
                    <td className="px-3 py-2">{pr.nombre}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatearPesos(pr.precioFinal)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {pr.stock} <EtiquetaStock stock={pr.stock} stockBajo={pr.stockBajo} />
                    </td>
                    <td className="px-3 py-2">{pr.activo ? 'Activo' : 'Inactivo'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Paginador
          pagina={detalle.pagina}
          totalPaginas={detalle.totalPaginas}
          total={detalle.totalProductos}
          etiqueta={detalle.totalProductos === 1 ? 'producto' : 'productos'}
          onCambiar={onCambiarPagina}
        />
      </div>
    </Card>
  )
}

/** Suppliers (HU-8): search and detail for everyone; create and edit for ADMIN. */
export function Proveedores() {
  const { hasRole } = useAuth()
  const esAdmin = hasRole('ADMIN')
  const esMovil = useEsMovil()
  const navigate = useNavigate()
  const location = useLocation()
  const { params, pagina, actualizar, irAPagina } = usePaginaUrl('pagina')
  const qUrl = params.get('q') ?? ''
  const contactoUrl = params.get('contacto') ?? ''
  const ordenUrl = params.get('orden') ?? ''
  const [texto, setTexto] = useState(qUrl)
  const q = useDebounce(texto.trim(), 300)
  const proveedorId = Number(params.get('proveedor')) || null
  const productosPagina = Math.max(Number(params.get('productosPagina')) || 1, 1)
  const [version, setVersion] = useState(0)
  const [respuesta, setRespuesta] = useState<{ clave: string; r?: ProveedoresResponse; error?: string } | null>(null)
  const [detalle, setDetalle] = useState<ProveedorDetalleResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const detalleRef = useRef<HTMLDivElement>(null)
  const clave = JSON.stringify([q, contactoUrl, ordenUrl, pagina, version])
  const ultimoQ = useRef(qUrl)
  const volverA = location.pathname + location.search

  useEffect(() => {
    setTexto(qUrl)
  }, [qUrl])

  useEffect(() => {
    if (q === ultimoQ.current) return
    ultimoQ.current = q
    actualizar({ q: q || null, pagina: null }, true)
  }, [q, actualizar])

  useEffect(() => {
    let vigente = true
    listarProveedores(
      q,
      pagina,
      TAMANO_PAGINA,
      contactoUrl ? (contactoUrl as 'TELEFONO' | 'CORREO') : undefined,
      ordenUrl ? (ordenUrl as 'NOMBRE_ASC' | 'NOMBRE_DESC') : undefined,
    )
      .then(r => vigente && setRespuesta({ clave, r }))
      .catch(e => vigente && setRespuesta({ clave, error: e instanceof Error ? e.message : 'No se pudieron cargar los proveedores' }))
    return () => {
      vigente = false
    }
  }, [clave, q, contactoUrl, ordenUrl, pagina])

  const actual = respuesta?.clave === clave ? respuesta : null
  const resultado = actual?.r ?? null
  const lista = resultado?.proveedores ?? null

  useEffect(() => {
    if (!resultado || resultado.totalPaginas === 0) return
    const valida = paginaValida(pagina, resultado.totalPaginas)
    if (valida !== pagina) irAPagina(valida, true)
  }, [resultado, pagina, irAPagina])

  useEffect(() => {
    if (!proveedorId) {
      setDetalle(null)
      return
    }
    let vigente = true
    obtenerProveedor(proveedorId, productosPagina)
      .then(d => {
        if (!vigente) return
        setDetalle(d)
        if (d.totalPaginas > 0 && productosPagina > d.totalPaginas) {
          actualizar({ productosPagina: d.totalPaginas <= 1 ? null : d.totalPaginas }, true)
        }
      })
      .catch(e => {
        if (!vigente) return
        setDetalle(null)
        setError(e instanceof Error ? e.message : 'No se pudo cargar el proveedor')
      })
    return () => {
      vigente = false
    }
  }, [proveedorId, productosPagina, version, actualizar])

  useEffect(() => {
    if (detalle) detalleRef.current?.scrollIntoView?.({ block: 'start' })
  }, [detalle])

  const verDetalle = (id: number) => {
    setError(null)
    actualizar({ proveedor: id, productosPagina: null })
  }

  const cerrarDetalle = () => actualizar({ proveedor: null, productosPagina: null })

  const limpiar = () => {
    setTexto('')
    actualizar({ q: null, contacto: null, orden: null, pagina: null }, true)
  }

  const hayFiltro = Boolean(texto.trim() || qUrl || contactoUrl || ordenUrl)

  useEffect(() => {
    const avisoVolver = (location.state as { aviso?: string } | null)?.aviso
    if (!avisoVolver) return
    setAviso(avisoVolver)
    setVersion(v => v + 1)
    navigate(location.pathname + location.search, { replace: true, state: null })
  }, [location.state, location.pathname, location.search, navigate])

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Proveedores</h1>
          <p className="text-sm text-muted-foreground">Directorio de proveedores y los productos que suministran.</p>
        </div>
        {esAdmin && (
          <Button type="button" variant="brand" onClick={() => { setAviso(null); navigate('/proveedores/nuevo', { state: { volverA } }) }}>
            <Plus aria-hidden="true" />
            Nuevo proveedor
          </Button>
        )}
      </header>

      {aviso && (
        <p role="status" className="rounded-md border border-border bg-[var(--pill-positive-bg)] px-3 py-2 text-sm text-[var(--pill-positive-ink)]">
          {aviso}
        </p>
      )}

      <Card className="p-4">
        <div role="search" className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <CampoTexto id="buscar-proveedor" label="Buscar proveedor por nombre" type="search" value={texto}
            onChange={e => setTexto(e.target.value)} autoComplete="off" placeholder="Ej.: Distribuidora Andina"
            ocultarEtiqueta controlClassName="h-11" className="w-full sm:flex-1" />
          <CampoSelect id="filtro-contacto" label="Contacto" value={contactoUrl}
            onChange={e => actualizar({ contacto: e.target.value || null, pagina: null })}
            ocultarEtiqueta controlClassName="h-11" className="w-full sm:w-44">
            <option value="">Todos los contactos</option>
            <option value="TELEFONO">Con teléfono</option>
            <option value="CORREO">Con correo</option>
          </CampoSelect>
          <CampoSelect id="filtro-orden" label="Ordenar por" value={ordenUrl}
            onChange={e => actualizar({ orden: e.target.value || null, pagina: null })}
            ocultarEtiqueta controlClassName="h-11" className="w-full sm:w-44">
            <option value="">Nombre (A-Z)</option>
            <option value="NOMBRE_DESC">Nombre (Z-A)</option>
          </CampoSelect>
          <Button type="button" variant="brandOutline" className="h-11 w-full sm:w-auto" onClick={limpiar} disabled={!hayFiltro}>
            Limpiar
          </Button>
        </div>
      </Card>

      {detalle && (
        <div ref={detalleRef}>
          <DetalleProveedor
            detalle={detalle}
            onCerrar={cerrarDetalle}
            onCambiarPagina={n => actualizar({ productosPagina: n <= 1 ? null : n })}
          />
        </div>
      )}

      <MensajeError mensaje={error ?? actual?.error ?? null} />
      {!actual && <div className="skeleton h-40 w-full" aria-hidden="true" />}

      {lista && lista.length === 0 && (
        <Card className="flex flex-col items-center gap-2 px-4 py-12 text-center">
          <p className="text-sm font-medium">No se encontraron proveedores</p>
          <p className="text-sm text-muted-foreground">Prueba con otro nombre o quita los filtros.</p>
        </Card>
      )}
      {lista && lista.length > 0 && (
        <Card className="overflow-hidden">
          {esMovil ? (
            <ul aria-label="Proveedores" className="divide-y divide-border">
              {lista.map(p => (
                <li key={p.id} className={`flex flex-col gap-2 p-4 ${detalle?.proveedor.id === p.id ? 'border-l-2 border-[var(--hue)] bg-[var(--pill-info-bg)]' : ''}`}>
                  <div>
                    <p className="font-medium">{p.nombre}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">ID {p.id} · {p.telefono ?? 'Sin teléfono'} · {p.correo ?? 'Sin correo'}</p>
                    <p className="text-xs text-muted-foreground">{p.direccion ?? 'Sin dirección'}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button type="button" variant="brandSecondary" size="sm" onClick={() => void verDetalle(p.id)}>
                      <Eye aria-hidden="true" />
                      Ver productos
                    </Button>
                    {esAdmin && (
                      <Button type="button" variant="warningSecondary" size="sm"
                        onClick={() => { setAviso(null); navigate(`/proveedores/${p.id}/editar`, { state: { volverA } }) }}>
                        <Pencil aria-hidden="true" />
                        Editar
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Proveedores</caption>
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-3 py-3 text-left font-medium">ID</th>
                <th className="px-3 py-3 text-left font-medium">Nombre</th>
                <th className="px-3 py-3 text-left font-medium">Teléfono</th>
                <th className="px-3 py-3 text-left font-medium">Correo</th>
                <th className="px-3 py-3 text-left font-medium">Dirección</th>
                <th className="px-3 py-3 text-left font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {lista.map(p => (
                <tr key={p.id} className={detalle?.proveedor.id === p.id ? 'border-l-2 border-[var(--hue)] bg-[var(--pill-info-bg)]' : undefined}>
                  <td className="px-3 py-3 tabular-nums text-muted-foreground">{p.id}</td>
                  <td className="px-3 py-3 font-medium">{p.nombre}</td>
                  <td className="px-3 py-3">{p.telefono ?? 'Sin dato'}</td>
                  <td className="px-3 py-3">{p.correo ?? 'Sin dato'}</td>
                  <td className="px-3 py-3">{p.direccion ?? 'Sin dato'}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Button type="button" variant="brandSecondary" size="sm" onClick={() => void verDetalle(p.id)}>
                        <Eye aria-hidden="true" />
                        Ver productos
                      </Button>
                      {esAdmin && (
                        <Button type="button" variant="warningSecondary" size="sm"
                          onClick={() => { setAviso(null); navigate(`/proveedores/${p.id}/editar`, { state: { volverA } }) }}>
                          <Pencil aria-hidden="true" />
                          Editar
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          )}
          <div className="border-t border-border px-4 py-3">
            <Paginador
              pagina={resultado!.pagina}
              totalPaginas={resultado!.totalPaginas}
              total={resultado!.total}
              etiqueta={resultado!.total === 1 ? 'proveedor' : 'proveedores'}
              onCambiar={irAPagina}
            />
          </div>
        </Card>
      )}
    </section>
  )
}
