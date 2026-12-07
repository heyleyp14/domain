import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { buscarProductos, listarTodosProveedores } from '../api/catalogo'
import { registrarCompra } from '../api/compras'
import type { ProductoResponse, ProveedorResponse } from '../api/domain'
import { BuscadorSugerencias } from '../components/BuscadorSugerencias'
import { CampoSelect, CampoTexto } from '../components/Campo'
import { MensajeError } from '../components/FormFields'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Trash2 } from 'lucide-react'
import { hoyEnBogota } from '../lib/fecha'
import { formatearPesos } from '../lib/formato'
import {
  ETIQUETAS_COMPRA,
  erroresDesdeServidor,
  hayErrores,
  validarLineaCompra,
  type CampoCompra,
  type ErroresCampo,
  type ErroresLineaCompra,
} from '../lib/validacion'

interface Linea {
  producto: ProductoResponse
  cantidad: string
  precioCompra: string
}

const aNumero = (t: string) => Number(t.trim().replace(',', '.'))

const subtotal = (l: Linea) => {
  const precio = aNumero(l.precioCompra)
  const cantidad = Number(l.cantidad)
  return Number.isFinite(precio) && Number.isFinite(cantidad)
    ? (Math.round(precio * 100) * cantidad) / 100
    : 0
}

/** Registers a purchase from a supplier (HU-10, RF-18): on confirmation the stock of each product goes up. */
export function RegistrarCompra() {
  const navigate = useNavigate()
  const hoy = hoyEnBogota()
  const [proveedores, setProveedores] = useState<ProveedorResponse[]>([])
  const [proveedorId, setProveedorId] = useState('')
  const [fecha, setFecha] = useState(hoy)
  const [lineas, setLineas] = useState<Linea[]>([])
  const [errores, setErrores] = useState<ErroresCampo<CampoCompra>>({})
  const [erroresLinea, setErroresLinea] = useState<Record<string, ErroresLineaCompra>>({})
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    let vigente = true
    listarTodosProveedores()
      .then(p => vigente && setProveedores(p))
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  }, [])

  const agregar = (p: ProductoResponse) => {
    setError(null)
    if (lineas.some(l => l.producto.codigo === p.codigo)) {
      setAviso(`${p.codigo} ya está en la compra: cambie su cantidad en la tabla.`)
      return
    }
    setAviso(null)
    setLineas(ls => [...ls, { producto: p, cantidad: '1', precioCompra: '' }])
  }

  const cambiar = (codigo: string, campo: 'cantidad' | 'precioCompra', valor: string) => {
    setLineas(ls => ls.map(l => (l.producto.codigo === codigo ? { ...l, [campo]: valor } : l)))
    setErroresLinea(e => ({ ...e, [codigo]: { ...e[codigo], [campo]: undefined } }))
  }

  const quitar = (codigo: string) => {
    setLineas(ls => ls.filter(l => l.producto.codigo !== codigo))
    setErroresLinea(e => {
      const copia = { ...e }
      delete copia[codigo]
      return copia
    })
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setAviso(null)
    const generales: ErroresCampo<CampoCompra> = {}
    if (!proveedorId) generales.proveedorId = 'Seleccione el proveedor'
    if (!fecha) generales.fecha = 'Indique la fecha'
    else if (fecha > hoy) generales.fecha = 'La fecha no puede ser futura'
    const porLinea = Object.fromEntries(
      lineas.map(l => [
        l.producto.codigo,
        validarLineaCompra({ codigo: l.producto.codigo, cantidad: l.cantidad, precioCompra: l.precioCompra }),
      ]),
    )
    setErrores(generales)
    setErroresLinea(porLinea)
    if (lineas.length === 0) setError('Agregue al menos un producto')
    if (hayErrores(generales) || lineas.length === 0 || Object.values(porLinea).some(hayErrores)) return

    setEnviando(true)
    try {
      const compra = await registrarCompra({
        proveedorId: Number(proveedorId),
        fecha,
        items: lineas.map(l => ({
          codigo: l.producto.codigo,
          cantidad: Number(l.cantidad.trim()),
          precioCompra: aNumero(l.precioCompra),
        })),
      })
      navigate('/compras', { state: { compra } })
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        const porCampo = erroresDesdeServidor(err.message, ETIQUETAS_COMPRA)
        setErrores(porCampo)
        if (!hayErrores(porCampo)) setError(err.message)
      } else {
        setError(err instanceof Error ? err.message : 'No se pudo registrar la compra')
      }
    } finally {
      setEnviando(false)
    }
  }

  const estimado = lineas.reduce((s, l) => s + subtotal(l), 0)
  const unidades = lineas.reduce((s, l) => s + (Number(l.cantidad) || 0), 0)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <nav aria-label="Ruta" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link to="/compras" className="transition-colors hover:text-foreground">Compras</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Nueva compra</span>
        </nav>
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">Registrar compra</h1>
          <p className="text-sm text-muted-foreground">Añade los productos adquiridos a tu proveedor.</p>
        </div>
      </div>

      <form className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]" onSubmit={enviar} noValidate
        aria-label="Registrar compra">
        <div className="flex flex-col gap-5">
          <Card className="p-5">
            <h2 className="mb-4 text-base font-semibold">Información de la compra</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoSelect id="compra-proveedor" label="Proveedor" value={proveedorId} error={errores.proveedorId}
                onChange={e => { setProveedorId(e.target.value); setErrores(x => ({ ...x, proveedorId: undefined })) }}>
                <option value="">Seleccione…</option>
                {proveedores.map(p => <option key={p.id} value={String(p.id)}>{p.nombre}</option>)}
              </CampoSelect>
              <CampoTexto id="compra-fecha" label="Fecha de compra" type="date" value={fecha} max={hoy}
                error={errores.fecha}
                onChange={e => { setFecha(e.target.value); setErrores(x => ({ ...x, fecha: undefined })) }} />
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="mb-4 text-base font-semibold">Productos de la compra</h2>
            <div className="mb-4">
              <BuscadorSugerencias<ProductoResponse>
                label="Agregar producto a la compra"
                ocultarEtiqueta
                placeholder="Buscar producto por nombre o código…"
                valor={busqueda}
                onCambio={setBusqueda}
                buscar={texto => buscarProductos({ q: texto, soloActivos: true, pagina: 1, tamano: 8 }).then(r => r.productos)}
                clave={p => p.codigo}
                onElegir={agregar}
                vacio="No se encontraron productos"
                describir={p => (
                  <>
                    <strong className="font-medium">{p.codigo}</strong> {p.nombre} · {p.stock} disponibles
                  </>
                )}
              />
            </div>

            {aviso && (
              <p role="status" className="mb-3 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
                {aviso}
              </p>
            )}

            <div className="overflow-x-auto rounded-md border border-border">
              <table aria-label="Productos de la compra" className="w-full min-w-[560px] text-sm">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Producto</th>
                    <th className="px-3 py-2 text-right font-medium">Cantidad</th>
                    <th className="px-3 py-2 text-right font-medium">Costo unit.</th>
                    <th className="px-3 py-2 text-right font-medium">Subtotal</th>
                    <th className="px-3 py-2"><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lineas.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-sm text-muted-foreground">
                        Añade productos a la compra.
                      </td>
                    </tr>
                  )}
                  {lineas.map(l => {
                    const e = erroresLinea[l.producto.codigo] ?? {}
                    return (
                      <tr key={l.producto.codigo}>
                        <td className="px-3 py-2">
                          <div className="flex flex-col">
                            <span className="font-medium">{l.producto.nombre}</span>
                            <span className="text-xs text-muted-foreground">{l.producto.codigo}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <input inputMode="numeric" value={l.cantidad} aria-label={`Cantidad de ${l.producto.codigo}`}
                            aria-invalid={e.cantidad ? true : undefined}
                            aria-describedby={e.cantidad ? `cant-${l.producto.codigo}` : undefined}
                            onChange={ev => cambiar(l.producto.codigo, 'cantidad', ev.target.value)}
                            className="h-9 w-20 rounded-md border border-input bg-background px-2 text-right text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
                          {e.cantidad && <p id={`cant-${l.producto.codigo}`} className="mt-1 text-right text-xs text-destructive">{e.cantidad}</p>}
                        </td>
                        <td className="px-3 py-2">
                          <input inputMode="decimal" value={l.precioCompra} placeholder="8000"
                            aria-label={`Precio de compra de ${l.producto.codigo}`}
                            aria-invalid={e.precioCompra ? true : undefined}
                            aria-describedby={e.precioCompra ? `precio-${l.producto.codigo}` : undefined}
                            onChange={ev => cambiar(l.producto.codigo, 'precioCompra', ev.target.value)}
                            className="h-9 w-28 rounded-md border border-input bg-background px-2 text-right text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
                          {e.precioCompra && <p id={`precio-${l.producto.codigo}`} className="mt-1 text-right text-xs text-destructive">{e.precioCompra}</p>}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatearPesos(subtotal(l))}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Button type="button" variant="dangerGhost" size="icon" aria-label={`Quitar ${l.producto.codigo}`}
                            onClick={() => quitar(l.producto.codigo)}>
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <aside className="flex flex-col gap-3">
          <Card className="flex flex-col gap-4 p-5 lg:sticky lg:top-6">
            <h2 className="text-base font-semibold">Resumen de compra</h2>
            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Productos diferentes</dt>
                <dd className="tabular-nums">{lineas.length}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Unidades totales</dt>
                <dd className="tabular-nums">{unidades}</dd>
              </div>
            </dl>
            <div className="border-t border-border pt-3">
              <p className="text-sm text-muted-foreground">Total de la compra</p>
              <p className="text-2xl font-bold tabular-nums text-[var(--hue)]">{formatearPesos(estimado)}</p>
            </div>
            <MensajeError mensaje={error} />
            <Button type="submit" disabled={enviando}>{enviando ? 'Registrando...' : 'Confirmar compra'}</Button>
            <Button type="button" variant="outline" onClick={() => navigate('/compras')}>Cancelar</Button>
          </Card>
        </aside>
      </form>
    </div>
  )
}
