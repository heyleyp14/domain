import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { buscarProductos, listarTodosProveedores } from '../api/catalogo'
import {
  listarCompras,
  obtenerCompra,
  obtenerResumenCompras,
  type FiltrosCompras,
} from '../api/compras'
import type {
  CompraResponse,
  ComprasResponse,
  ProductoResponse,
  ProveedorResponse,
  ResumenComprasResponse,
} from '../api/domain'
import { CampoSelect } from '../components/Campo'
import { BuscadorCompras } from '../components/BuscadorCompras'
import { MensajeError } from '../components/FormFields'
import { Paginador } from '../components/Paginador'
import { Button } from '../components/ui/button'
import { CalendarRange, ClipboardList, DollarSign, Eye } from 'lucide-react'
import { Card } from '../components/ui/card'
import { usePaginaUrl } from '../hooks/usePaginaUrl'
import { formatearDia, hoyEnBogota, inicioDeMes, sumarDias } from '../lib/fecha'
import { formatearPesos } from '../lib/formato'
import { paginaValida } from '../lib/paginacion'

function DetalleCompra({ compra, onCerrar }: { compra: CompraResponse; onCerrar: () => void }) {
  return (
    <Card role="region" aria-label={`Compra ${compra.codigo}`} className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h3 className="text-base font-semibold">Compra {compra.codigo}</h3>
          <p className="text-sm text-muted-foreground">
            {compra.proveedorNombre} · {formatearDia(compra.fecha)} · Registrada por {compra.registradaPor}
          </p>
        </div>
        <Button type="button" variant="secondary" onClick={onCerrar}>Cerrar</Button>
      </div>

      <div className="overflow-x-auto rounded-md border border-[var(--control)]">
        <table className="w-full min-w-[520px] text-sm">
          <caption className="sr-only">Líneas de la compra {compra.codigo}</caption>
          <thead className="bg-[var(--raised)] text-[var(--text)]">
            <tr>
              <th className="px-3 py-2 text-left font-semibold">Código</th>
              <th className="px-3 py-2 text-left font-semibold">Producto</th>
              <th className="px-3 py-2 text-right font-semibold">Cantidad</th>
              <th className="px-3 py-2 text-right font-semibold">Precio unitario</th>
              <th className="px-3 py-2 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--control)]/60">
            {compra.lineas.map(l => (
              <tr key={l.codigo}>
                <td className="px-3 py-2">{l.codigo}</td>
                <td className="px-3 py-2">{l.nombre}</td>
                <td className="px-3 py-2 text-right tabular-nums">{l.cantidad}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatearPesos(l.precioUnitario)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatearPesos(l.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="flex items-baseline justify-end gap-2 text-sm">
        <span className="text-muted-foreground">Total:</span>
        <strong className="text-lg font-bold tabular-nums">{formatearPesos(compra.total)}</strong>
      </p>
    </Card>
  )
}

/** Purchases (HU-10): ADMIN only. The route is already wrapped in <SoloAdmin> in App.tsx. */
export function Compras() {
  const navigate = useNavigate()
  const location = useLocation()
  const { params, pagina, actualizar, irAPagina } = usePaginaUrl('pagina')
  const rango = params.get('rango') ?? ''
  const filtros = useMemo<FiltrosCompras>(() => {
    const hoy = hoyEnBogota()
    let desde = ''
    let hasta = ''
    if (rango === 'HOY') {
      desde = hoy
      hasta = hoy
    } else if (rango === '7D') {
      desde = sumarDias(hoy, -6)
      hasta = hoy
    } else if (rango === 'MES') {
      desde = inicioDeMes(hoy)
      hasta = hoy
    } else if (rango === '30D') {
      desde = sumarDias(hoy, -29)
      hasta = hoy
    }
    return {
      proveedorId: params.get('proveedorId') ?? '',
      desde,
      hasta,
      producto: params.get('producto') ?? '',
    }
  }, [params, rango])
  const [proveedores, setProveedores] = useState<ProveedorResponse[]>([])
  const [productos, setProductos] = useState<ProductoResponse[]>([])
  const [resumen, setResumen] = useState<ResumenComprasResponse | null>(null)
  const [version, setVersion] = useState(0)
  const [respuesta, setRespuesta] = useState<{ clave: string; r?: ComprasResponse; error?: string } | null>(null)
  const [detalle, setDetalle] = useState<CompraResponse | null>(null)
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const clave = JSON.stringify([filtros, pagina, version])

  useEffect(() => {
    listarTodosProveedores()
      .then(setProveedores)
      .catch(e => setError(e instanceof Error ? e.message : 'No se pudieron cargar los proveedores'))
  }, [])

  useEffect(() => {
    buscarProductos({ orden: 'NOMBRE', pagina: 1, tamano: 100 })
      .then(r => setProductos(r.productos))
      .catch(() => setProductos([]))
  }, [])

  useEffect(() => {
    let vigente = true
    listarCompras(filtros, pagina)
      .then(r => vigente && setRespuesta({ clave, r }))
      .catch(e => vigente && setRespuesta({ clave, error: e instanceof Error ? e.message : 'No se pudieron cargar las compras' }))
    return () => {
      vigente = false
    }
  }, [clave, filtros, pagina, version])

  useEffect(() => {
    let vigente = true
    obtenerResumenCompras()
      .then(r => vigente && setResumen(r))
      .catch(() => vigente && setResumen(null))
    return () => {
      vigente = false
    }
  }, [version])

  const actual = respuesta?.clave === clave ? respuesta : null
  const resultado = actual?.r ?? null
  const compras = resultado?.compras ?? []

  useEffect(() => {
    if (!resultado || resultado.totalPaginas === 0) return
    const valida = paginaValida(pagina, resultado.totalPaginas)
    if (valida !== pagina) irAPagina(valida, true)
  }, [resultado, pagina, irAPagina])

  useEffect(() => {
    const compra = (location.state as { compra?: CompraResponse } | null)?.compra
    if (!compra) return
    const productosComprados = compra.lineas.length
    setAviso(`Compra ${compra.codigo} registrada: el stock de ${productosComprados} ${productosComprados === 1 ? 'producto aumentó' : 'productos aumentó'}.`)
    setDetalle(compra)
    setVersion(v => v + 1)
    navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate])

  const consultarCodigo = async (valor: string) => {
    setError(null)
    if (!/^CMP-\d{6}$/i.test(valor.trim())) {
      setError('Escriba el código completo, por ejemplo CMP-000001')
      return
    }
    try {
      setDetalle(await obtenerCompra(valor))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar la compra')
    }
  }

  const buscarPorCodigo = (e: FormEvent) => {
    e.preventDefault()
    void consultarCodigo(codigo)
  }

  const limpiar = () => {
    setCodigo('')
    setError(null)
    setDetalle(null)
    actualizar({ proveedorId: null, rango: null, producto: null, pagina: null })
  }

  const puedeLimpiar = Boolean(filtros.proveedorId || filtros.producto || rango || codigo)

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">Compras a proveedores</h1>
          <p className="text-sm text-muted-foreground">Registra y consulta las compras de tu negocio.</p>
        </div>
        <Button type="button" variant="brand" onClick={() => navigate('/compras/nueva')}>
          + Registrar compra
        </Button>
      </header>

      {aviso && (
        <p role="status" className="rounded-md border border-border bg-[var(--pill-positive-bg)] px-3 py-2 text-sm text-[var(--pill-positive-ink)]">
          {aviso}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="flex items-start justify-between gap-3 p-4">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">Compras registradas</p>
            <p className="text-2xl font-bold tabular-nums">{resumen ? resumen.comprasRegistradas : '—'}</p>
          </div>
          <ClipboardList className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        </Card>
        <Card className="flex items-start justify-between gap-3 p-4">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">Compras del mes</p>
            <p className="text-2xl font-bold tabular-nums">{resumen ? resumen.comprasDelMes : '—'}</p>
          </div>
          <CalendarRange className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        </Card>
        <Card className="flex items-start justify-between gap-3 p-4">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">Total comprado este mes</p>
            <p className={`text-2xl font-bold tabular-nums ${resumen ? 'text-[var(--hue)]' : 'text-muted-foreground'}`}>
              {resumen ? formatearPesos(resumen.totalDelMes) : '—'}
            </p>
          </div>
          <DollarSign className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        </Card>
      </div>

      {detalle && <DetalleCompra compra={detalle} onCerrar={() => setDetalle(null)} />}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Historial de compras</h2>

        <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <form aria-label="Buscar compra por código" onSubmit={buscarPorCodigo} className="w-full lg:flex-1">
              <BuscadorCompras
                valor={codigo}
                onCambio={v => { setCodigo(v.toUpperCase()); setError(null) }}
                onElegir={c => { setError(null); setDetalle(c) }}
                onEnter={valor => { setCodigo(valor.toUpperCase()); void consultarCodigo(valor) }}
                esCodigoCompleto={valor => /^CMP-\d{6}$/i.test(valor.trim())}
                ocultarEtiqueta
              />
            </form>
            <CampoSelect
              id="filtro-proveedor"
              label="Proveedor"
              value={filtros.proveedorId ?? ''}
              ocultarEtiqueta
              controlClassName="h-11"
              className="w-full lg:w-44"
              onChange={e => actualizar({ proveedorId: e.target.value || null, pagina: null })}
            >
              <option value="">Todos los proveedores</option>
              {proveedores.map(p => <option key={p.id} value={String(p.id)}>{p.nombre}</option>)}
            </CampoSelect>
            <CampoSelect
              id="filtro-rango"
              label="Rango de fechas"
              value={rango}
              ocultarEtiqueta
              controlClassName="h-11"
              className="w-full lg:w-44"
              onChange={e => actualizar({ rango: e.target.value || null, pagina: null })}
            >
              <option value="">Todas las fechas</option>
              <option value="HOY">Hoy</option>
              <option value="7D">Últimos 7 días</option>
              <option value="MES">Mes actual</option>
              <option value="30D">Últimos 30 días</option>
            </CampoSelect>
            <CampoSelect
              id="filtro-producto"
              label="Producto"
              value={filtros.producto ?? ''}
              ocultarEtiqueta
              controlClassName="h-11"
              className="w-full lg:w-48"
              onChange={e => actualizar({ producto: e.target.value || null, pagina: null })}
            >
              <option value="">Todos los productos</option>
              {productos.map(p => <option key={p.codigo} value={p.codigo}>{p.nombre}</option>)}
            </CampoSelect>
            <Button
              type="button"
              variant="brandOutline"
              className="h-11 w-full lg:w-auto"
              onClick={limpiar}
              disabled={!puedeLimpiar}
            >
              Limpiar
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {resultado
              ? `${resultado.total} ${resultado.total === 1 ? 'compra encontrada' : 'compras encontradas'}`
              : 'Cargando compras…'}
          </p>
        </div>

        <MensajeError mensaje={error ?? actual?.error ?? null} />
        {!actual && <div className="skeleton h-40 w-full" aria-hidden="true" />}
        {resultado && compras.length === 0 && (
          <p className="text-sm text-muted-foreground">No hay compras con esos filtros</p>
        )}
        {compras.length > 0 && (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table aria-label="Historial de compras" className="w-full text-sm">
                <thead className="bg-[var(--raised)] text-[var(--text)]">
                  <tr>
                    <th className="px-3 py-3 text-left font-semibold">Compra</th>
                    <th className="px-3 py-3 text-left font-semibold">Proveedor</th>
                    <th className="px-3 py-3 text-center font-semibold">Productos</th>
                    <th className="px-3 py-3 text-right font-semibold">Total</th>
                    <th className="px-3 py-3 text-left font-semibold">Registró</th>
                    <th className="px-3 py-3 text-right font-semibold"><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--control)]/60">
                  {compras.map(c => (
                    <tr key={c.codigo} className="hover:bg-[var(--raised)]/50">
                      <td className="px-3 py-3">
                        <div className="flex flex-col">
                          <span className="font-medium">{c.codigo}</span>
                          <span className="text-xs text-muted-foreground">{formatearDia(c.fecha)}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3">{c.proveedorNombre}</td>
                      <td className="px-3 py-3 text-center tabular-nums">{c.lineas.length}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatearPesos(c.total)}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs font-medium uppercase" aria-hidden="true">
                            {c.registradaPor.charAt(0)}
                          </span>
                          <span>{c.registradaPor}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <Button type="button" variant="brandOutline" size="sm" onClick={() => setDetalle(c)}>
                          <Eye aria-hidden="true" />
                          Ver
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {resultado && (
              <div className="border-t border-[var(--control)]/60 px-4 py-3">
                <Paginador
                  variante="numerada"
                  tamano={resultado.tamano}
                  pagina={resultado.pagina}
                  totalPaginas={resultado.totalPaginas}
                  total={resultado.total}
                  etiqueta={resultado.total === 1 ? 'compra' : 'compras'}
                  onCambiar={irAPagina}
                />
              </div>
            )}
          </Card>
        )}
      </section>
    </section>
  )
}
