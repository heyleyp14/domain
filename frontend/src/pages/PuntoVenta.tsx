import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { Minus, PackageSearch, Plus, SearchX, ShoppingCart } from 'lucide-react'
import { buscarProductos } from '@/api/catalogo'
import type { BusquedaProductosResponse, CategoriaProducto, EstadoStock, OrdenProductos, ProductoResponse } from '@/api/domain'
import { EtiquetaStock } from '@/components/EtiquetaStock'
import { MensajeError } from '@/components/FormFields'
import { MiniaturaProducto } from '@/components/MiniaturaProducto'
import { Paginador } from '@/components/Paginador'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useDebounce } from '@/hooks/useDebounce'
import { useEsMovil } from '@/hooks/useMediaQuery'
import { usePaginaUrl } from '@/hooks/usePaginaUrl'
import { cantidadDe, estimar, unidadesDe } from '@/lib/carrito'
import { CATEGORIAS } from '@/lib/categorias'
import { formatearPesos } from '@/lib/formato'
import { TAMANO_PAGINA, paginaValida } from '@/lib/paginacion'
import { useCarritoStore } from '@/stores/useCarritoStore'

interface FilaProps {
  producto: ProductoResponse
  enCarrito: number
  onAgregar: (producto: ProductoResponse) => void
  onQuitar: (codigo: string, enCarrito: number) => void
  registrar: (codigo: string, boton: HTMLButtonElement | null) => void
}

function Miniatura({ producto }: { producto: ProductoResponse }) {
  return <MiniaturaProducto producto={producto} />
}

function BotonAgregar({ producto, enCarrito, onAgregar, registrar }: Omit<FilaProps, 'onQuitar'>) {
  const sinStock = producto.stock <= 0
  const lleno = enCarrito >= producto.stock
  const etiqueta = sinStock
    ? `Sin stock: ${producto.codigo}`
    : lleno
      ? `Máximo en carrito: ${producto.codigo}`
      : `Añadir ${producto.codigo} al carrito`

  return (
    <Button
      ref={(boton) => registrar(producto.codigo, boton)}
      type="button"
      variant="successOutline"
      className="h-11 px-4 disabled:border-border disabled:bg-muted disabled:text-muted-foreground! disabled:opacity-100"
      disabled={sinStock || lleno}
      aria-label={etiqueta}
      onClick={() => onAgregar(producto)}
    >
      {!sinStock && !lleno && <Plus aria-hidden="true" />}
      {sinStock ? 'Sin stock' : lleno ? 'Máximo' : 'Añadir'}
    </Button>
  )
}

function Cantidad({ producto, enCarrito, onQuitar }: Pick<FilaProps, 'producto' | 'enCarrito' | 'onQuitar'>) {
  if (enCarrito <= 0) return <span className="text-muted-foreground">—</span>
  return (
    <span className="inline-flex items-center gap-1">
      <Button
        type="button"
        size="icon"
        variant="dangerOutline"
        className="h-9 w-9"
        aria-label={`Quitar uno de ${producto.codigo}`}
        onClick={() => onQuitar(producto.codigo, enCarrito)}
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </Button>
      <span className="min-w-6 text-center font-medium tabular-nums">{enCarrito}</span>
    </span>
  )
}

export function PuntoVenta() {
  const { params, pagina, irAPagina, actualizar } = usePaginaUrl('pagina')
  const qUrl = params.get('q') ?? ''
  const categoriaUrl = params.get('categoria') ?? ''
  const stockUrl = params.get('stock') ?? ''
  const ordenUrl = params.get('orden') ?? ''
  const [texto, setTexto] = useState(qUrl)
  const q = useDebounce(texto.trim(), 300)
  const ultimoQ = useRef(qUrl)

  const [respuesta, setRespuesta] = useState<{
    clave: string
    r?: BusquedaProductosResponse
    error?: string
  }>({ clave: '' })

  const lineas = useCarritoStore((estado) => estado.lineas)
  const agregar = useCarritoStore((estado) => estado.agregar)
  const ajustar = useCarritoStore((estado) => estado.ajustar)
  const quitar = useCarritoStore((estado) => estado.quitar)

  const [anuncio, setAnuncio] = useState('')
  const botonesAnadir = useRef<Map<string, HTMLButtonElement>>(new Map())
  const esMovil = useEsMovil()

  const unidades = unidadesDe(lineas)
  const estimado = estimar(lineas)
  const clave = JSON.stringify([pagina, q, categoriaUrl, stockUrl, ordenUrl])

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
      q: q || undefined,
      soloActivos: true,
      categoria: (categoriaUrl || undefined) as CategoriaProducto | undefined,
      estadoStock: (stockUrl || undefined) as EstadoStock | undefined,
      orden: (ordenUrl || undefined) as OrdenProductos | undefined,
      pagina,
      tamano: TAMANO_PAGINA,
    })
      .then((r) => {
        if (vigente) setRespuesta({ clave, r })
      })
      .catch(() => {
        if (vigente) setRespuesta({ clave, error: 'No se pudieron cargar los productos.' })
      })
    return () => {
      vigente = false
    }
  }, [clave, pagina, q, categoriaUrl, stockUrl, ordenUrl])

  const actual = respuesta.clave === clave ? respuesta : undefined
  const cargando = !actual
  const resultado = actual?.r
  const productos = resultado?.productos ?? []

  useEffect(() => {
    if (!resultado) return
    const valida = paginaValida(pagina, resultado.totalPaginas)
    if (valida !== pagina) irAPagina(valida, true)
  }, [pagina, resultado, irAPagina])

  const registrarBoton = (codigo: string, boton: HTMLButtonElement | null) => {
    if (boton) botonesAnadir.current.set(codigo, boton)
    else botonesAnadir.current.delete(codigo)
  }

  const alAgregar = (producto: ProductoResponse) => {
    if (producto.stock <= 0) return
    if (cantidadDe(useCarritoStore.getState().lineas, producto.codigo) >= producto.stock) return
    agregar(producto)
    const enCarrito = cantidadDe(useCarritoStore.getState().lineas, producto.codigo)
    setAnuncio(`Añadido ${producto.codigo}: ${enCarrito} en el carrito`)
  }

  const alQuitar = (codigo: string, enCarrito: number) => {
    if (enCarrito <= 1) {
      quitar(codigo)
      setAnuncio(`Quitado ${codigo}`)
      botonesAnadir.current.get(codigo)?.focus()
      return
    }
    ajustar(codigo, -1)
    setAnuncio(`Quitado uno de ${codigo}`)
  }

  const alPresionarTecla = (evento: KeyboardEvent<HTMLInputElement>) => {
    if (evento.key !== 'Enter') return
    evento.preventDefault()
    const buscado = texto.trim().toUpperCase()
    if (!buscado) return
    const coincidencia = productos.find((p) => p.codigo.toUpperCase() === buscado)
    const objetivo = coincidencia ?? (productos.length === 1 ? productos[0] : undefined)
    if (!objetivo) return
    if (objetivo.stock <= 0) {
      setAnuncio(`Sin stock de ${objetivo.codigo}`)
      return
    }
    if (cantidadDe(lineas, objetivo.codigo) >= objetivo.stock) {
      setAnuncio(`Máximo en carrito: ${objetivo.codigo}`)
      return
    }
    alAgregar(objetivo)
  }

  const cambiarFiltro = (nombre: 'categoria' | 'stock' | 'orden', valor: string) => {
    actualizar({ [nombre]: valor || null, pagina: null }, true)
  }

  const limpiar = () => {
    setTexto('')
    actualizar({ q: null, categoria: null, stock: null, orden: null, pagina: null }, true)
  }

  const hayFiltro = q.length > 0 || categoriaUrl.length > 0 || stockUrl.length > 0 || ordenUrl.length > 0

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">Vender</h1>
          <p className="text-sm text-muted-foreground">
            Busca un producto, añádelo al carrito y confirma la venta allí.
          </p>
        </div>
        <Button asChild className="h-11 gap-2 self-start bg-[var(--hue)] text-primary-foreground hover:bg-[var(--hue)]/90 sm:self-auto">
          <Link
            to="/carrito"
            aria-label={
              unidades > 0
                ? `Ver carrito: ${formatearPesos(estimado)}, ${unidades} ${unidades === 1 ? 'unidad' : 'unidades'}`
                : `Ver carrito: ${formatearPesos(estimado)}`
            }
          >
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            <span className="tabular-nums">{formatearPesos(estimado)}</span>
            <span>Carrito</span>
            {unidades > 0 && (
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-semibold tabular-nums">
                {unidades}
              </span>
            )}
          </Link>
        </Button>
      </header>

      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-sm lg:flex-row lg:items-end" role="search">
        <div className="flex-1">
          <label htmlFor="buscar-vender" className="sr-only">
            Buscar por nombre o código
          </label>
          <Input
            id="buscar-vender"
            type="search"
            className="h-11"
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
            onKeyDown={alPresionarTecla}
            placeholder="Buscar por nombre, código o código de barras"
            autoFocus
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div>
            <label htmlFor="filtro-categoria" className="sr-only">
              Categoría
            </label>
            <select
              id="filtro-categoria"
              className="h-11 w-full cursor-pointer rounded-lg border border-input bg-background px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              value={categoriaUrl}
              onChange={(evento) => cambiarFiltro('categoria', evento.target.value)}
            >
              <option value="">Todas las categorías</option>
              {CATEGORIAS.map((categoria) => (
                <option key={categoria.valor} value={categoria.valor}>
                  {categoria.etiqueta}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filtro-stock" className="sr-only">
              Stock
            </label>
            <select
              id="filtro-stock"
              className="h-11 w-full cursor-pointer rounded-lg border border-input bg-background px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              value={stockUrl}
              onChange={(evento) => cambiarFiltro('stock', evento.target.value)}
            >
              <option value="">Todo el stock</option>
              <option value="DISPONIBLE">Disponible</option>
              <option value="BAJO">Stock bajo</option>
              <option value="AGOTADO">Sin stock</option>
            </select>
          </div>
          <div>
            <label htmlFor="filtro-orden" className="sr-only">
              Ordenar por
            </label>
            <select
              id="filtro-orden"
              className="h-11 w-full cursor-pointer rounded-lg border border-input bg-background px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              value={ordenUrl}
              onChange={(evento) => cambiarFiltro('orden', evento.target.value)}
            >
              <option value="">Nombre (A-Z)</option>
              <option value="PRECIO_ASC">Precio: menor a mayor</option>
              <option value="PRECIO_DESC">Precio: mayor a menor</option>
              <option value="STOCK_ASC">Stock: menor a mayor</option>
              <option value="STOCK_DESC">Stock: mayor a menor</option>
            </select>
          </div>
        </div>
        <Button type="button" variant="brandOutline" className="h-11" onClick={limpiar} disabled={!hayFiltro}>
          Limpiar
        </Button>
      </div>

      <p className="sr-only" role="status">
        {anuncio}
      </p>

      <MensajeError mensaje={actual?.error ?? null} />

      {cargando && (
        <>
          <p className="sr-only">Cargando productos...</p>
          <Card className="p-4" aria-hidden="true">
            <div className="h-6 w-48 animate-pulse rounded bg-muted" />
            <div className="mt-4 h-64 w-full animate-pulse rounded bg-muted" />
          </Card>
        </>
      )}

      {resultado && (
        <p className="sr-only" role="status">
          {resultado.total} {resultado.total === 1 ? 'producto encontrado' : 'productos encontrados'}
        </p>
      )}

      {resultado && resultado.total === 0 && (
        <Card className="flex flex-col items-center gap-2 px-4 py-12 text-center shadow-none">
          {hayFiltro ? (
            <>
              <SearchX className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <p className="font-medium">No se encontraron productos</p>
              <p className="max-w-md text-sm text-muted-foreground">
                No hay coincidencias con los filtros actuales. Revisa el código, el nombre o la categoría.
              </p>
              <Button type="button" variant="brandOutline" className="mt-2 h-11" onClick={limpiar}>
                Limpiar búsqueda
              </Button>
            </>
          ) : (
            <>
              <PackageSearch className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <p className="font-medium">No hay productos disponibles</p>
              <p className="max-w-md text-sm text-muted-foreground">
                Cuando registres productos activos aparecerán aquí para venderlos.
              </p>
            </>
          )}
        </Card>
      )}

      {resultado && resultado.total > 0 && !esMovil && (
        <Card className="overflow-hidden shadow-none">
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-label="Catálogo de productos">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Producto
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Precio
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Stock
                  </th>
                  <th scope="col" className="px-4 py-3 text-center font-medium">
                    Cantidad
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    <span className="sr-only">Acción</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {productos.map((p) => {
                  const enCarrito = cantidadDe(lineas, p.codigo)
                  return (
                    <tr key={p.codigo} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Miniatura producto={p} />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{p.nombre}</p>
                            <p className="font-mono text-xs text-muted-foreground">
                              Cód. <span>{p.codigo}</span>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                        {formatearPesos(p.precioFinal)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span className="inline-flex items-center justify-end gap-1">
                          <span className={p.stock <= 0 ? 'text-destructive' : undefined}>{p.stock}</span>
                          <EtiquetaStock stock={p.stock} stockBajo={p.stockBajo} />
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Cantidad producto={p} enCarrito={enCarrito} onQuitar={alQuitar} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <BotonAgregar
                          producto={p}
                          enCarrito={enCarrito}
                          onAgregar={alAgregar}
                          registrar={registrarBoton}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-border px-4 py-3">
            <Paginador
              pagina={resultado.pagina}
              totalPaginas={resultado.totalPaginas}
              total={resultado.total}
              etiqueta="productos"
              onCambiar={irAPagina}
            />
          </div>
        </Card>
      )}

      {resultado && resultado.total > 0 && esMovil && (
        <Card className="shadow-none">
          <ul className="divide-y divide-border" aria-label="Catálogo de productos">
            {productos.map((p) => {
              const enCarrito = cantidadDe(lineas, p.codigo)
              return (
                <li key={p.codigo} className="flex flex-col gap-3 px-4 py-4">
                  <div className="flex items-start gap-3">
                    <Miniatura producto={p} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.nombre}</p>
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        Cód. <span>{p.codigo}</span>
                      </p>
                    </div>
                    <p className="whitespace-nowrap font-semibold tabular-nums">
                      {formatearPesos(p.precioFinal)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                      <span className="tabular-nums">Stock {p.stock}</span>
                      <EtiquetaStock stock={p.stock} stockBajo={p.stockBajo} />
                    </div>
                    <div className="flex items-center gap-2">
                      <Cantidad producto={p} enCarrito={enCarrito} onQuitar={alQuitar} />
                      <BotonAgregar
                        producto={p}
                        enCarrito={enCarrito}
                        onAgregar={alAgregar}
                        registrar={registrarBoton}
                      />
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="border-t border-border px-4 py-3">
            <Paginador
              pagina={resultado.pagina}
              totalPaginas={resultado.totalPaginas}
              total={resultado.total}
              etiqueta="productos"
              onCambiar={irAPagina}
            />
          </div>
        </Card>
      )}
    </section>
  )
}
