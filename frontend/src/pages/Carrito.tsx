import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Minus, Plus, ShoppingCart, X } from 'lucide-react'
import { ApiError } from '@/api/client'
import type { FacturaResponse } from '@/api/domain'
import { emitirFactura } from '@/api/ventas'
import { CampoTexto } from '@/components/Campo'
import { FacturaDetalle } from '@/components/FacturaDetalle'
import { MensajeError } from '@/components/FormFields'
import { Paginador } from '@/components/Paginador'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { usePaginaUrl } from '@/hooks/usePaginaUrl'
import { CANTIDAD_MAXIMA, estimar, subtotalDe, unidadesDe } from '@/lib/carrito'
import { formatearPesos } from '@/lib/formato'
import { TAMANO_PAGINA, paginaValida } from '@/lib/paginacion'
import {
  ETIQUETAS_VENTA, erroresDesdeServidor, hayErrores, validarCliente,
  type CampoCliente, type ErroresCampo,
} from '@/lib/validacion'
import { useCarritoStore } from '@/stores/useCarritoStore'

const vacio = (t: string) => (t.trim() ? t.trim() : null)

/**
 * Cart page (HU-9, RF-10, RF-14, RF-15): the lines added from the catalog, their quantities, the
 * customer data and the confirmation. The cart itself lives in the global Zustand store, so it
 * survives navigating back to `/vender`.
 */
export function Carrito() {
  const navigate = useNavigate()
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
  const { pagina: paginaCarrito, irAPagina: irACarrito } = usePaginaUrl('paginaCarrito')
  const enCurso = useRef(false)

  const totalEstimado = estimar(lineas)
  const totalPaginas = Math.max(Math.ceil(lineas.length / TAMANO_PAGINA), 1)
  const paginaActual = paginaValida(paginaCarrito, totalPaginas)
  const visibles = lineas.slice((paginaActual - 1) * TAMANO_PAGINA, paginaActual * TAMANO_PAGINA)

  useEffect(() => {
    if (paginaActual === paginaCarrito) return
    irACarrito(paginaActual, true)
  }, [paginaActual, paginaCarrito, irACarrito])

  const cambiarCliente = (campo: CampoCliente, valor: string) => {
    cambiarClienteStore(campo, valor)
    setErrores(e => ({ ...e, [campo]: undefined }))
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
          acciones={<Button type="button" variant="secondary" onClick={nuevaVenta} autoFocus>Nueva venta</Button>}
        />
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <Link to="/vender" className="inline-flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Volver a vender
        </Link>
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Carrito</h1>
            <p className="text-sm text-muted-foreground">Revisa las líneas, registra al cliente y confirma la venta.</p>
          </div>
          <p className="text-sm text-muted-foreground tabular-nums">
            {lineas.length} {lineas.length === 1 ? 'producto' : 'productos'} · {unidadesDe(lineas)} unidades
          </p>
        </div>
      </header>

      {lineas.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 px-4 py-12 text-center">
          <ShoppingCart className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium">El carrito está vacío</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Vuelve al catálogo y añade productos con el botón «Añadir».
          </p>
          <Button asChild variant="secondary">
            <Link to="/vender">Ver productos</Link>
          </Button>
        </Card>
      ) : (
        <form onSubmit={confirmar} noValidate aria-label="Venta" className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]">
          <Card className="min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
              <h2 className="text-base font-semibold">Productos</h2>
              <span className="text-sm text-muted-foreground tabular-nums">
                {lineas.length} {lineas.length === 1 ? 'línea' : 'líneas'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table aria-label="Carrito" className="w-full min-w-[560px] text-sm">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">Producto</th>
                    <th className="px-4 py-2 text-right font-medium">Precio final</th>
                    <th className="px-4 py-2 text-right font-medium">Cantidad</th>
                    <th className="px-4 py-2 text-right font-medium">Subtotal</th>
                    <th className="px-4 py-2"><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibles.map(l => {
                    const excede = l.cantidad > l.producto.stock
                    return (
                      <tr key={l.producto.codigo} className="align-middle">
                        <td className="px-4 py-3">
                          <div className="font-medium">{l.producto.nombre}</div>
                          <div className="text-xs text-muted-foreground">{l.producto.codigo}</div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatearPesos(l.producto.precioFinal)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <Button type="button" variant="outline" size="icon" className="h-8 w-8"
                              onClick={() => ajustar(l.producto.codigo, -1)}
                              aria-label={`Disminuir cantidad de ${l.producto.codigo}`}>
                              <Minus className="h-4 w-4" />
                            </Button>
                            <input
                              type="number"
                              min={1}
                              max={CANTIDAD_MAXIMA}
                              value={l.cantidad}
                              aria-label={`Cantidad de ${l.producto.codigo}`}
                              aria-invalid={excede || undefined}
                              aria-describedby={excede ? `excede-${l.producto.codigo}` : undefined}
                              onChange={e => fijarCantidad(l.producto.codigo, Number(e.target.value))}
                              className="h-8 w-14 rounded-md border border-input bg-background text-center text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                            />
                            <Button type="button" variant="outline" size="icon" className="h-8 w-8"
                              onClick={() => ajustar(l.producto.codigo, 1)}
                              aria-label={`Aumentar cantidad de ${l.producto.codigo}`}>
                              <Plus className="h-4 w-4" />
                            </Button>
                          </div>
                          {excede && (
                            <p id={`excede-${l.producto.codigo}`} className="mt-1 text-right text-xs text-destructive">
                              Supera el stock disponible ({l.producto.stock})
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatearPesos(subtotalDe(l))}</td>
                        <td className="px-4 py-3 text-right">
                          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground"
                            onClick={() => quitar(l.producto.codigo)}
                            aria-label={`Quitar ${l.producto.codigo}`}>
                            <X className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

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

            <div className="flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <Button type="button" variant="ghost" onClick={limpiarCarrito}>Limpiar carrito</Button>
              <p className="flex items-baseline gap-2 sm:flex-col sm:items-end sm:gap-0">
                <span className="text-sm text-muted-foreground">Total estimado</span>
                <strong className="text-xl font-bold tabular-nums">{formatearPesos(totalEstimado)}</strong>
              </p>
            </div>
          </Card>

          <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6">
            <Card>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-base font-semibold">Cliente</CardTitle>
                <CardDescription>Solo el nombre es obligatorio; dirección y teléfono son opcionales.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 p-4 pt-0">
                <CampoTexto id="cliente-nombre" label="Nombre del cliente" value={cliente.clienteNombre} error={errores.clienteNombre}
                  maxLength={100} onChange={e => cambiarCliente('clienteNombre', e.target.value)} />
                <CampoTexto id="cliente-direccion" label="Dirección (opcional)" value={cliente.clienteDireccion} error={errores.clienteDireccion}
                  maxLength={150} onChange={e => cambiarCliente('clienteDireccion', e.target.value)} />
                <CampoTexto id="cliente-telefono" label="Teléfono (opcional)" type="tel" value={cliente.clienteTelefono} error={errores.clienteTelefono}
                  onChange={e => cambiarCliente('clienteTelefono', e.target.value)} />
                <MensajeError mensaje={error?.mensaje ?? null} detalles={error?.detalles} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-base font-semibold">Resumen de venta</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 p-4 pt-0">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-muted-foreground">Subtotal productos</span>
                  <span className="tabular-nums">{formatearPesos(totalEstimado)}</span>
                </div>
                <div className="flex items-baseline justify-between gap-3 border-t pt-3">
                  <span className="font-medium">Total a pagar</span>
                  <strong className="text-2xl font-bold tabular-nums text-[var(--hue)]">{formatearPesos(totalEstimado)}</strong>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  El total oficial, con el IVA por línea, lo calcula el servidor al confirmar.
                </p>
                <Button type="submit" size="lg" className="w-full" disabled={enviando}>
                  {enviando ? 'Registrando venta...' : 'Confirmar venta'}
                </Button>
              </CardContent>
            </Card>
          </aside>
        </form>
      )}
    </section>
  )
}
