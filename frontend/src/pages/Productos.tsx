import { useEffect, useRef, useState } from 'react'
import { Pencil, Plus, RotateCcw, SearchX, Trash2 } from 'lucide-react'
import { activarProducto, buscarProductos, desactivarProducto } from '../api/catalogo'
import type { BusquedaProductosResponse, CategoriaProducto, EstadoStock, OrdenProductos, ProductoResponse } from '../api/domain'
import { useAuth } from '../auth/useAuth'
import { Confirmacion } from '../components/Confirmacion'
import { EstadoVacio } from '../components/EstadoVacio'
import { EtiquetaStock } from '../components/EtiquetaStock'
import { MensajeError } from '../components/FormFields'
import { Paginador } from '../components/Paginador'
import { useDebounce } from '../hooks/useDebounce'
import { useEsMovil } from '../hooks/useMediaQuery'
import { usePaginaUrl } from '../hooks/usePaginaUrl'
import { CATEGORIAS, categoriaDe } from '../lib/categorias'
import { formatearPesos } from '../lib/formato'
import { TAMANO_PAGINA, paginaValida } from '../lib/paginacion'
import { ProductoFormulario } from './ProductoFormulario'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { CampoSelect } from '../components/Campo'
import { Card } from '../components/ui/card'
import { cn } from '@/lib/utils'

type Edicion = { modo: 'nuevo' } | { modo: 'editar'; producto: ProductoResponse } | null

export function Productos() {
  const { hasRole } = useAuth()
  const esAdmin = hasRole('ADMIN')
  const esMovil = useEsMovil()

  const { params, pagina, actualizar, irAPagina } = usePaginaUrl('pagina')
  const qUrl = params.get('q') ?? ''
  const categoriaUrl = params.get('categoria') ?? ''
  const stockUrl = params.get('stock') ?? ''
  const estadoUrl = params.get('estado') ?? ''
  const ordenUrl = params.get('orden') ?? ''
  const [texto, setTexto] = useState(qUrl)
  const q = useDebounce(texto.trim(), 300)

  const [version, setVersion] = useState(0)
  const [respuesta, setRespuesta] = useState<{ clave: string; r?: BusquedaProductosResponse; error?: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [edicion, setEdicion] = useState<Edicion>(null)
  const [porDesactivar, setPorDesactivar] = useState<ProductoResponse | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const clave = JSON.stringify([q, categoriaUrl, stockUrl, estadoUrl, ordenUrl, pagina, version])
  const ultimoQ = useRef(qUrl)
  const panelFormulario = useRef<HTMLDivElement>(null)
  const panelConfirmacion = useRef<HTMLDivElement>(null)
  const disparador = useRef<HTMLElement | null>(null)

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
    buscarProductos({
      q,
      categoria: categoriaUrl ? (categoriaUrl as CategoriaProducto) : undefined,
      estadoStock: stockUrl ? (stockUrl as EstadoStock) : undefined,
      activo: estadoUrl ? (estadoUrl as 'ACTIVO' | 'INACTIVO') : undefined,
      orden: ordenUrl ? (ordenUrl as OrdenProductos) : undefined,
      pagina,
      tamano: TAMANO_PAGINA,
    })
      .then(r => vigente && setRespuesta({ clave, r }))
      .catch(e => vigente && setRespuesta({ clave, error: e instanceof Error ? e.message : 'No se pudo buscar' }))
    return () => {
      vigente = false
    }
  }, [clave, q, categoriaUrl, stockUrl, estadoUrl, ordenUrl, pagina])

  const actual = respuesta?.clave === clave ? respuesta : null
  const cargando = !actual
  const resultado = actual?.r ?? null

  useEffect(() => {
    if (!resultado || resultado.totalPaginas === 0) return
    const valida = paginaValida(pagina, resultado.totalPaginas)
    if (valida !== pagina) irAPagina(valida, true)
  }, [resultado, pagina, irAPagina])

  useEffect(() => {
    const panel = edicion ? panelFormulario.current : porDesactivar ? panelConfirmacion.current : null
    if (!panel) return
    panel.scrollIntoView({ block: 'nearest' })
    const objetivo = edicion
      ? panel.querySelector<HTMLElement>('input, select, textarea')
      : panel.querySelectorAll<HTMLButtonElement>('button')[1]
    objetivo?.focus()
  }, [edicion, porDesactivar])

  useEffect(() => {
    if (edicion || porDesactivar) return
    const elemento = disparador.current
    disparador.current = null
    if (elemento?.isConnected) elemento.focus()
  }, [edicion, porDesactivar])

  const limpiar = () => {
    setTexto('')
    actualizar({ q: null, categoria: null, stock: null, estado: null, orden: null, pagina: null }, true)
  }

  const hayFiltro = Boolean(texto.trim() || categoriaUrl || stockUrl || estadoUrl || ordenUrl)

  const alGuardar = (p: ProductoResponse) => {
    setEdicion(null)
    setAviso(`Producto ${p.codigo} guardado`)
    setVersion(v => v + 1)
  }

  const cambiarEstado = async (p: ProductoResponse) => {
    setOcupado(true)
    setError(null)
    try {
      const r = p.activo ? await desactivarProducto(p.codigo) : await activarProducto(p.codigo)
      setAviso(`Producto ${r.codigo} ${r.activo ? 'reactivado' : 'desactivado'}`)
      setPorDesactivar(null)
      setVersion(v => v + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cambiar el estado')
    } finally {
      setOcupado(false)
    }
  }

  const abrirNuevo = (evento: React.MouseEvent<HTMLButtonElement>) => {
    disparador.current = evento.currentTarget
    setAviso(null)
    setEdicion({ modo: 'nuevo' })
  }

  const abrirEdicion = (evento: React.MouseEvent<HTMLButtonElement>, p: ProductoResponse) => {
    disparador.current = evento.currentTarget
    setAviso(null)
    setEdicion({ modo: 'editar', producto: p })
  }

  const abrirDesactivar = (evento: React.MouseEvent<HTMLButtonElement>, p: ProductoResponse) => {
    disparador.current = evento.currentTarget
    setPorDesactivar(p)
  }

  const accionesFila = (p: ProductoResponse) => (
    <div className="flex flex-wrap gap-1.5">
      <Button type="button" variant="secondary" className="h-11 px-3" onClick={e => abrirEdicion(e, p)}>
        <Pencil aria-hidden="true" />
        Editar
      </Button>
      {p.activo ? (
        <Button
          type="button"
          variant="ghost"
          className="h-11 px-3 text-destructive! hover:bg-destructive/10 hover:text-destructive!"
          onClick={e => abrirDesactivar(e, p)}
        >
          <Trash2 aria-hidden="true" />
          Desactivar
        </Button>
      ) : (
        <Button
          type="button"
          variant="secondary"
          className="h-11 px-3"
          onClick={e => { disparador.current = e.currentTarget; void cambiarEstado(p) }}
          disabled={ocupado}
        >
          <RotateCcw aria-hidden="true" />
          Reactivar
        </Button>
      )}
    </div>
  )

  const productos = resultado?.productos ?? []

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Productos</h1>
          <p className="text-sm text-muted-foreground">Catálogo, precios y stock.</p>
        </div>
        {esAdmin && !edicion && (
          <Button type="button" size="sm" className="h-11 px-3" onClick={abrirNuevo}>
            <Plus aria-hidden="true" />
            Nuevo producto
          </Button>
        )}
      </div>

      {aviso && <p role="status" className="rounded-md border border-border bg-[var(--pill-positive-bg)] px-3 py-2 text-sm text-[var(--pill-positive-ink)]">{aviso}</p>}

      {edicion && (
        <div ref={panelFormulario}>
          <ProductoFormulario
            key={edicion.modo === 'editar' ? edicion.producto.codigo : 'nuevo'}
            producto={edicion.modo === 'editar' ? edicion.producto : undefined}
            onGuardado={alGuardar}
            onCancelar={() => setEdicion(null)}
          />
        </div>
      )}

      {porDesactivar && (
        <div ref={panelConfirmacion}>
          <Confirmacion
            titulo={`¿Desactivar ${porDesactivar.codigo}?`}
            confirmar="Desactivar"
            ocupado={ocupado}
            onConfirmar={() => void cambiarEstado(porDesactivar)}
            onCancelar={() => setPorDesactivar(null)}
          >
            <p>
              «{porDesactivar.nombre}» dejará de venderse y de comprarse. Su historial de facturas y compras se
              conserva, y se puede reactivar cuando quiera.
            </p>
          </Confirmacion>
        </div>
      )}

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center" role="search">
          <label htmlFor="buscar-producto" className="sr-only">Buscar por código, nombre o proveedor</label>
          <Input
            id="buscar-producto"
            type="search"
            className="h-11 w-full sm:flex-1"
            value={texto}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTexto(e.target.value)}
            placeholder="Ej.: martillo, MAR-01"
            autoFocus
          />
          <CampoSelect id="filtro-categoria" label="Categoría" value={categoriaUrl} ocultarEtiqueta controlClassName="h-11" className="w-full sm:w-44"
            onChange={e => actualizar({ categoria: e.target.value || null, pagina: null })}>
            <option value="">Todas las categorías</option>
            {CATEGORIAS.map(c => <option key={c.valor} value={c.valor}>{c.etiqueta}</option>)}
          </CampoSelect>
          <CampoSelect id="filtro-stock" label="Stock" value={stockUrl} ocultarEtiqueta controlClassName="h-11" className="w-full sm:w-44"
            onChange={e => actualizar({ stock: e.target.value || null, pagina: null })}>
            <option value="">Todo el stock</option>
            <option value="DISPONIBLE">Disponible</option>
            <option value="BAJO">Stock bajo</option>
            <option value="AGOTADO">Agotado</option>
          </CampoSelect>
          <CampoSelect id="filtro-estado" label="Estado" value={estadoUrl} ocultarEtiqueta controlClassName="h-11" className="w-full sm:w-44"
            onChange={e => actualizar({ estado: e.target.value || null, pagina: null })}>
            <option value="">Todos los estados</option>
            <option value="ACTIVO">Activos</option>
            <option value="INACTIVO">Inactivos</option>
          </CampoSelect>
          <CampoSelect id="filtro-orden" label="Ordenar por" value={ordenUrl} ocultarEtiqueta controlClassName="h-11" className="w-full sm:w-44"
            onChange={e => actualizar({ orden: e.target.value || null, pagina: null })}>
            <option value="">Nombre (A-Z)</option>
            <option value="PRECIO_ASC">Precio (menor a mayor)</option>
            <option value="PRECIO_DESC">Precio (mayor a menor)</option>
            <option value="STOCK_ASC">Stock (menor a mayor)</option>
            <option value="STOCK_DESC">Stock (mayor a menor)</option>
          </CampoSelect>
          <Button type="button" variant="outline" className="h-11 w-full sm:w-auto" onClick={limpiar} disabled={!hayFiltro}>
            Limpiar
          </Button>
        </div>
      </Card>

      <MensajeError mensaje={error ?? actual?.error ?? null} />

      {cargando && <div className="skeleton h-40 w-full" aria-hidden="true" />}
      {resultado && !cargando && resultado.total === 0 && (
        <EstadoVacio
          icono={SearchX}
          titulo="No se encontraron productos"
          descripcion={
            hayFiltro
              ? `No hay coincidencias${q ? ` para «${q}»` : ''}. Prueba con otro código o nombre, o quita los filtros.`
              : 'Todavía no hay productos en el catálogo.'
          }
          acciones={
            <Button type="button" variant="secondary" size="sm" className="h-11 px-3" onClick={limpiar}>
              Limpiar búsqueda y filtros
            </Button>
          }
        />
      )}

      {productos.length > 0 && (
        <>
          {esMovil ? (
            <ul aria-label="Catálogo de productos" className="divide-y divide-border rounded-lg border border-border bg-card text-sm">
              {productos.map(p => (
                <li key={p.codigo} className={cn('flex flex-col gap-3 p-4', !p.activo && 'bg-muted/40')}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.nombre}</p>
                      <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                        {p.codigo} · {categoriaDe(p.categoria).etiqueta} · {p.proveedorNombre}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-medium tabular-nums">{formatearPesos(p.precioFinal)}</p>
                      <p className="text-xs text-muted-foreground">IVA {p.aplicaIva ? '19 %' : 'No'}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="tabular-nums text-muted-foreground">Stock: {p.stock}</span>
                      <EtiquetaStock stock={p.stock} stockBajo={p.stockBajo} />
                      <span className={cn(p.activo ? 'text-muted-foreground' : 'font-medium')}>
                        {p.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </div>
                    {esAdmin && accionesFila(p)}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Catálogo de productos</caption>
                <thead className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Código</th>
                    <th className="px-3 py-2 text-left font-medium">Nombre</th>
                    <th className="px-3 py-2 text-left font-medium">Categoría</th>
                    <th className="px-3 py-2 text-left font-medium">Proveedor</th>
                    <th className="px-3 py-2 text-right font-medium">Precio base</th>
                    <th className="px-3 py-2 text-left font-medium">IVA</th>
                    <th className="px-3 py-2 text-right font-medium">Precio final</th>
                    <th className="px-3 py-2 text-right font-medium">Stock</th>
                    <th className="px-3 py-2 text-left font-medium">Estado</th>
                    {esAdmin && <th className="px-3 py-2 text-left font-medium">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {productos.map(p => (
                    <tr key={p.codigo} className={cn(!p.activo && 'bg-muted/40')}>
                      <td className="px-3 py-2">{p.codigo}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
                            {p.imagenUrl ? (
                              <img src={p.imagenUrl} alt="" className="h-full w-full object-cover" />
                            ) : (
                              (() => {
                                const Icono = categoriaDe(p.categoria).Icono
                                return <Icono className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                              })()
                            )}
                          </span>
                          <span>{p.nombre}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2">{categoriaDe(p.categoria).etiqueta}</td>
                      <td className="px-3 py-2">{p.proveedorNombre}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatearPesos(p.precioBase)}</td>
                      <td className="px-3 py-2">{p.aplicaIva ? '19 %' : 'No'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatearPesos(p.precioFinal)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {p.stock} <EtiquetaStock stock={p.stock} stockBajo={p.stockBajo} />
                      </td>
                      <td className="px-3 py-2">{p.activo ? 'Activo' : 'Inactivo'}</td>
                      {esAdmin && <td className="px-3 py-2">{accionesFila(p)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
              <div className="border-t border-border px-4 py-3">
                <Paginador
                  pagina={resultado!.pagina}
                  totalPaginas={resultado!.totalPaginas}
                  total={resultado!.total}
                  etiqueta={resultado!.total === 1 ? 'producto' : 'productos'}
                  onCambiar={irAPagina}
                />
              </div>
            </Card>
          )}
        </>
      )}

    </section>
  )
}
