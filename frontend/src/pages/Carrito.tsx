import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Minus, Plus, ShoppingCart, Trash2, User } from 'lucide-react'
import { ApiError } from '@/api/client'
import type { FacturaResponse } from '@/api/domain'
import { emitirFactura } from '@/api/ventas'
import { CampoTexto } from '@/components/Campo'
import { Confirmacion } from '@/components/Confirmacion'
import { FacturaDetalle } from '@/components/FacturaDetalle'
import { MensajeError } from '@/components/FormFields'
import { MiniaturaProducto } from '@/components/MiniaturaProducto'
import { Paginador } from '@/components/Paginador'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useEsMovil } from '@/hooks/useMediaQuery'
import { usePaginaUrl } from '@/hooks/usePaginaUrl'
import { CANTIDAD_MAXIMA, estimar, subtotalDe, unidadesDe, type LineaCarrito } from '@/lib/carrito'
import { formatearPesos } from '@/lib/formato'
import { TAMANO_PAGINA, paginaValida } from '@/lib/paginacion'
import {
  ETIQUETAS_VENTA, erroresDesdeServidor, hayErrores, validarCliente,
  type CampoCliente, type ErroresCampo,
} from '@/lib/validacion'
import { useCarritoStore } from '@/stores/useCarritoStore'

const vacio = (t: string) => (t.trim() ? t.trim() : null)

interface ControlesCantidadProps {
  linea: LineaCarrito
  onAjustar: (codigo: string, delta: number) => void
  onFijar: (codigo: string, cantidad: number) => void
  registrar: (codigo: string, el: HTMLInputElement | null) => void
}

function ControlesCantidad({ linea, onAjustar, onFijar, registrar }: ControlesCantidadProps) {
  const { codigo, stock } = linea.producto
  const excede = linea.cantidad > stock
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <Button type="button" variant="dangerOutline" size="icon" className="h-11 w-11"
          onClick={() => onAjustar(codigo, -1)} aria-label={`Disminuir cantidad de ${codigo}`}>
          <Minus className="h-4 w-4" />
        </Button>
        <input
          type="number"
          min={1}
          max={CANTIDAD_MAXIMA}
          value={linea.cantidad}
          ref={el => registrar(codigo, el)}
          aria-label={`Cantidad de ${codigo}`}
          aria-invalid={excede || undefined}
          aria-describedby={excede ? `excede-${codigo}` : undefined}
          onChange={e => onFijar(codigo, Number(e.target.value))}
          className="h-11 w-16 rounded-md border border-input bg-background text-center text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        />
        <Button type="button" variant="successOutline" size="icon" className="h-11 w-11"
          onClick={() => onAjustar(codigo, 1)} aria-label={`Aumentar cantidad de ${codigo}`}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      {excede && (
        <p id={`excede-${codigo}`} className="text-xs text-destructive">
          Supera el stock disponible ({stock})
        </p>
      )}
    </div>
  )
}

/**
 * Cart page (HU-9, RF-10, RF-14, RF-15): the lines added from the catalog, their quantities, the
 * customer data and the confirmation. The cart itself lives in the global Zustand store, so it
 * survives navigating back to `/vender`.
 */
export function Carrito() {
  const navigate = useNavigate()
  const esMovil = useEsMovil()
  const lineas = useCarritoStore(s => s.lineas)
  const cliente = useCarritoStore(s => s.cliente)
  const ajustar = useCarritoStore(s => s.ajustar)
  const fijarCantidad = useCarritoStore(s => s.fijarCantidad)
  const quitar = useCarritoStore(s => s.quitar)
  const vaciar = useCarritoStore(s => s.vaciar)
  const cambiarClienteStore = useCarritoStore(s => s.cambiarCliente)
  const reiniciar = useCarritoStore(s => s.reiniciar)

  const [errores, setErrores] = useState<ErroresCampo<CampoCliente>>({})
  const [error, setError] = useState<{ mensaje: string; detalles: string[] } | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [factura, setFactura] = useState<FacturaResponse | null>(null)
  const [paginaFactura, setPaginaFactura] = useState(1)
  const [confirmandoLimpiar, setConfirmandoLimpiar] = useState(false)
  const [anuncio, setAnuncio] = useState('')
  const [enfocarVacio, setEnfocarVacio] = useState(false)
  const [volverALimpiar, setVolverALimpiar] = useState(false)
  const [mostrarDireccion, setMostrarDireccion] = useState(() => Boolean(cliente.clienteDireccion))
  const { pagina: paginaCarrito, irAPagina: irACarrito } = usePaginaUrl('paginaCarrito')
  const enCurso = useRef(false)
  const controles = useRef(new Map<string, HTMLInputElement | null>())
  const botonLimpiar = useRef<HTMLButtonElement>(null)
  const panelConfirmacion = useRef<HTMLDivElement>(null)
  const enlaceVacio = useRef<HTMLAnchorElement>(null)

  const totalEstimado = estimar(lineas)
  const totalPaginas = Math.max(Math.ceil(lineas.length / TAMANO_PAGINA), 1)
  const paginaActual = paginaValida(paginaCarrito, totalPaginas)
  const visibles = lineas.slice((paginaActual - 1) * TAMANO_PAGINA, paginaActual * TAMANO_PAGINA)
  const direccionVisible = mostrarDireccion || Boolean(cliente.clienteDireccion) || Boolean(errores.clienteDireccion)

  useEffect(() => {
    if (paginaActual === paginaCarrito) return
    irACarrito(paginaActual, true)
  }, [paginaActual, paginaCarrito, irACarrito])

  useEffect(() => {
    if (confirmandoLimpiar) {
      panelConfirmacion.current?.querySelectorAll('button')[1]?.focus()
      return
    }
    if (volverALimpiar && lineas.length > 0) {
      botonLimpiar.current?.focus()
      setVolverALimpiar(false)
    }
  }, [confirmandoLimpiar, volverALimpiar, lineas.length])

  useEffect(() => {
    if (lineas.length > 0 || !enfocarVacio) return
    enlaceVacio.current?.focus()
    setEnfocarVacio(false)
  }, [lineas.length, enfocarVacio])

  const cambiarCliente = (campo: CampoCliente, valor: string) => {
    cambiarClienteStore(campo, valor)
    setErrores(e => ({ ...e, [campo]: undefined }))
  }

  const registrarControl = (codigo: string, el: HTMLInputElement | null) => {
    if (el) controles.current.set(codigo, el)
    else controles.current.delete(codigo)
  }

  const resumen = (restantes: LineaCarrito[]) =>
    `${restantes.length} ${restantes.length === 1 ? 'producto' : 'productos'}, ` +
    `${unidadesDe(restantes)} unidades. Total estimado ${formatearPesos(estimar(restantes))}.`

  const cambiarCantidad = (codigo: string, delta: number) => {
    ajustar(codigo, delta)
    const restantes = useCarritoStore.getState().lineas
    const linea = restantes.find(l => l.producto.codigo === codigo)
    setAnuncio(`Cantidad de ${codigo}: ${linea?.cantidad ?? 0}. ${resumen(restantes)}`)
  }

  const quitarLinea = (codigo: string) => {
    const indice = lineas.findIndex(l => l.producto.codigo === codigo)
    quitar(codigo)
    const restantes = useCarritoStore.getState().lineas
    setAnuncio(`Quitado ${codigo}. ${resumen(restantes)}`)
    if (restantes.length === 0) {
      setEnfocarVacio(true)
      return
    }
    const siguiente = restantes[Math.min(Math.max(indice, 0), restantes.length - 1)]
    controles.current.get(siguiente.producto.codigo)?.focus()
  }

  const confirmar = async (e: FormEvent) => {
    e.preventDefault()
    if (enCurso.current || lineas.length === 0) return
    setError(null)
    const locales = validarCliente(cliente)
    setErrores(locales)
    if (hayErrores(locales)) return

    enCurso.current = true
    setEnviando(true)
    try {
      const emitida = await emitirFactura({
        clienteNombre: cliente.clienteNombre.trim(),
        clienteDireccion: vacio(cliente.clienteDireccion),
        clienteTelefono: vacio(cliente.clienteTelefono),
        items: lineas.map(l => ({ codigo: l.producto.codigo, cantidad: l.cantidad })),
      })
      setFactura(emitida)
      reiniciar()
      irACarrito(1, true)
    } catch (err) {
      // The cart is kept on purpose: the cashier fixes the quantities and confirms again.
      if (err instanceof ApiError && err.status === 400) {
        const porCampo = erroresDesdeServidor(err.message, ETIQUETAS_VENTA)
        setErrores(porCampo)
        if (!hayErrores(porCampo)) setError({ mensaje: err.message, detalles: [] })
      } else if (err instanceof ApiError) {
        setError({ mensaje: err.message, detalles: err.detalles })
      } else {
        setError({ mensaje: 'No se pudo conectar con el servidor. La venta no se registró.', detalles: [] })
      }
    } finally {
      enCurso.current = false
      setEnviando(false)
    }
  }

  const limpiarCarrito = () => {
    vaciar()
    setError(null)
    setErrores({})
    irACarrito(1, true)
    setConfirmandoLimpiar(false)
    setAnuncio('Carrito vaciado. No quedan productos.')
    setEnfocarVacio(true)
  }

  const cancelarLimpiar = () => {
    setConfirmandoLimpiar(false)
    setVolverALimpiar(true)
  }

  const nuevaVenta = () => {
    setFactura(null)
    setPaginaFactura(1)
    setError(null)
    setErrores({})
    navigate('/vender')
  }

  if (factura) {
    return (
      <section className="flex flex-col gap-4">
        <p role="status" className="rounded-lg border border-border bg-card px-4 py-3 text-sm">
          Venta registrada: factura {factura.numero}
        </p>
        <FacturaDetalle
          factura={factura}
          pagina={paginaFactura}
          onCambiarPagina={setPaginaFactura}
          acciones={<Button type="button" variant="brandSecondary" onClick={nuevaVenta} autoFocus>Nueva venta</Button>}
        />
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-5">
      {anuncio && <p role="status" aria-live="polite" className="sr-only">{anuncio}</p>}

      <header className="flex flex-col gap-2">
        <Link to="/vender" className="inline-flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Volver a vender
        </Link>
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Carrito de venta</h1>
            <p className="text-sm text-muted-foreground">Revisa los productos y completa la información de la venta.</p>
          </div>
          <p className="text-sm text-muted-foreground tabular-nums">
            {lineas.length} {lineas.length === 1 ? 'producto' : 'productos'} · {unidadesDe(lineas)} unidades
          </p>
        </div>
      </header>

      {lineas.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 px-4 py-12 text-center shadow-none">
          <ShoppingCart className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium">El carrito está vacío</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Vuelve al catálogo y añade productos con el botón «Añadir».
          </p>
          <Button asChild variant="brandSecondary">
            <Link to="/vender" ref={enlaceVacio}>Ver productos</Link>
          </Button>
        </Card>
      ) : (
        <form onSubmit={confirmar} noValidate aria-label="Venta" className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]">
          <Card className="min-w-0 overflow-hidden shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
              <h2 className="text-base font-semibold">Productos seleccionados</h2>
              <Button asChild type="button" variant="successOutline" size="sm">
                <Link to="/vender">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Añadir productos
                </Link>
              </Button>
            </div>

            {esMovil ? (
              <ul aria-label="Carrito" className="divide-y divide-border">
                {visibles.map(l => (
                  <li key={l.producto.codigo} className="px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <MiniaturaProducto producto={l.producto} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{l.producto.nombre}</p>
                          <p className="font-mono text-xs text-muted-foreground">{l.producto.codigo}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-muted-foreground">Subtotal</p>
                        <p className="font-semibold tabular-nums">{formatearPesos(subtotalDe(l))}</p>
                        <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                          {formatearPesos(l.producto.precioFinal)} c/u
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-end justify-between gap-3">
                      <Button type="button" variant="dangerGhost" className="h-11 px-3 text-muted-foreground"
                        onClick={() => quitarLinea(l.producto.codigo)}
                        aria-label={`Quitar ${l.producto.codigo}`}>
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Quitar
                      </Button>
                      <ControlesCantidad linea={l} onAjustar={cambiarCantidad} onFijar={fijarCantidad} registrar={registrarControl} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="overflow-x-auto">
                <table aria-label="Carrito" className="w-full min-w-[560px] text-sm">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Producto</th>
                      <th className="px-4 py-3 text-right font-medium">Precio unit.</th>
                      <th className="px-4 py-3 text-right font-medium">Cantidad</th>
                      <th className="px-4 py-3 text-right font-medium">Subtotal</th>
                      <th className="px-4 py-3"><span className="sr-only">Acciones</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {visibles.map(l => (
                      <tr key={l.producto.codigo} className="align-middle">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <MiniaturaProducto producto={l.producto} />
                            <div>
                              <div className="font-medium">{l.producto.nombre}</div>
                              <div className="text-xs text-muted-foreground">{l.producto.codigo}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatearPesos(l.producto.precioFinal)}</td>
                        <td className="px-4 py-3">
                          <ControlesCantidad linea={l} onAjustar={cambiarCantidad} onFijar={fijarCantidad} registrar={registrarControl} />
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatearPesos(subtotalDe(l))}</td>
                        <td className="px-4 py-3 text-right">
                          <Button type="button" variant="dangerGhost" size="icon" className="h-11 w-11 text-muted-foreground"
                            onClick={() => quitarLinea(l.producto.codigo)}
                            aria-label={`Quitar ${l.producto.codigo}`}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {lineas.length > TAMANO_PAGINA && (
              <div className="border-t border-border px-4 py-2">
                <Paginador
                  pagina={paginaActual}
                  totalPaginas={totalPaginas}
                  total={lineas.length}
                  etiqueta={lineas.length === 1 ? 'línea' : 'líneas'}
                  onCambiar={irACarrito}
                />
              </div>
            )}

            <div className="border-t px-4 py-3">
              {confirmandoLimpiar ? (
                <div ref={panelConfirmacion}>
                  <Confirmacion
                    titulo="¿Vaciar el carrito?"
                    confirmar="Sí, vaciar carrito"
                    onConfirmar={limpiarCarrito}
                    onCancelar={cancelarLimpiar}
                  >
                    <p className="text-sm text-muted-foreground">
                      Se quitarán {lineas.length} {lineas.length === 1 ? 'línea' : 'líneas'} ({unidadesDe(lineas)} unidades).
                      Esta acción no se puede deshacer.
                    </p>
                  </Confirmacion>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button ref={botonLimpiar} type="button" variant="dangerGhost" className="h-11 px-3 text-muted-foreground"
                    onClick={() => setConfirmandoLimpiar(true)}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Vaciar carrito
                  </Button>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {unidadesDe(lineas)} unidades en total
                  </span>
                </div>
              )}
            </div>
          </Card>

          <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6">
            <Card className="shadow-none">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                  <User className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  Datos del cliente
                </CardTitle>
                <CardDescription>Completa la información del comprador.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 p-4 pt-0">
                <CampoTexto id="cliente-nombre" label="Nombre del cliente *" required aria-required="true"
                  placeholder="Ej. Juan Pérez" value={cliente.clienteNombre} error={errores.clienteNombre}
                  maxLength={100} onChange={e => cambiarCliente('clienteNombre', e.target.value)} />
                <CampoTexto id="cliente-telefono" label="Teléfono (opcional)" type="tel" placeholder="Ej. 300 123 4567"
                  value={cliente.clienteTelefono} error={errores.clienteTelefono}
                  onChange={e => cambiarCliente('clienteTelefono', e.target.value)} />
                {direccionVisible ? (
                  <div className="flex flex-col gap-1.5">
                    <CampoTexto id="cliente-direccion" label="Dirección (opcional)" value={cliente.clienteDireccion}
                      error={errores.clienteDireccion} maxLength={150}
                      onChange={e => cambiarCliente('clienteDireccion', e.target.value)} />
                    <button type="button"
                      className="w-fit text-sm text-muted-foreground underline-offset-4 hover:text-destructive hover:underline"
                      onClick={() => { cambiarCliente('clienteDireccion', ''); setMostrarDireccion(false) }}>
                      Quitar dirección
                    </button>
                  </div>
                ) : (
                  <Button type="button" variant="successGhost" className="w-fit"
                    onClick={() => setMostrarDireccion(true)}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Añadir dirección (opcional)
                  </Button>
                )}
                <MensajeError mensaje={error?.mensaje ?? null} detalles={error?.detalles} />
              </CardContent>
            </Card>

            <Card className="shadow-none">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-base font-semibold">Resumen de venta</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 p-4 pt-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm text-muted-foreground">Productos</span>
                  <span className="text-sm font-medium tabular-nums">{unidadesDe(lineas)} unidades</span>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm text-muted-foreground">Total estimado</span>
                  <strong className="text-2xl font-bold tabular-nums text-[var(--hue)]">{formatearPesos(totalEstimado)}</strong>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  El total oficial se calculará al confirmar la venta.
                </p>
                <Button type="submit" variant="brand" size="lg" className="w-full" disabled={enviando}>
                  {enviando ? 'Registrando venta...' : (
                    <>
                      Confirmar venta
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </aside>
        </form>
      )}
    </section>
  )
}
