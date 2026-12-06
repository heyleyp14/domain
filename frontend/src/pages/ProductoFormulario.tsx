import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { ApiError } from '../api/client'
import {
  crearProducto, editarProducto, eliminarImagenProducto, listarTodosProveedores, subirImagenProducto,
} from '../api/catalogo'
import type { CategoriaProducto, ProductoResponse, ProveedorResponse } from '../api/domain'
import { CampoSelect, CampoTexto } from '../components/Campo'
import { MensajeError } from '../components/FormFields'
import { Button } from '../components/ui/button'
import { Checkbox } from '../components/ui/checkbox'
import { CATEGORIAS } from '../lib/categorias'
import {
  ETIQUETAS_PRODUCTO, erroresDesdeServidor, hayErrores, validarProducto,
  type CampoProducto, type ErroresCampo, type FormProducto,
} from '../lib/validacion'

interface Props {
  /** Product to edit; undefined to create a new one. */
  producto?: ProductoResponse
  onGuardado: (producto: ProductoResponse) => void
  onCancelar: () => void
}

function inicial(p?: ProductoResponse): FormProducto {
  return {
    codigo: p?.codigo ?? '',
    nombre: p?.nombre ?? '',
    precioBase: p ? p.precioBase.toFixed(2) : '',
    aplicaIva: p?.aplicaIva ?? true,
    stockInicial: '0',
    proveedorId: p ? String(p.proveedorId) : '',
    categoria: p?.categoria ?? 'HERRAMIENTAS',
    codigoBarras: p?.codigoBarras ?? '',
  }
}

/** Create or edit a product (ADMIN, HU-8). Editing never shows the stock as editable: it only changes through sales, purchases and cancellations. */
export function ProductoFormulario({ producto, onGuardado, onCancelar }: Props) {
  const editando = producto !== undefined
  const [form, setForm] = useState<FormProducto>(() => inicial(producto))
  const [errores, setErrores] = useState<ErroresCampo<CampoProducto>>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [proveedores, setProveedores] = useState<ProveedorResponse[]>([])
  const [guardando, setGuardando] = useState(false)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null)

  useEffect(() => {
    listarTodosProveedores()
      .then(setProveedores)
      .catch(e => setErrorGeneral(e instanceof Error ? e.message : 'No se pudieron cargar los proveedores'))
  }, [])

  useEffect(() => () => {
    if (vistaPrevia?.startsWith('blob:')) URL.revokeObjectURL(vistaPrevia)
  }, [vistaPrevia])

  const cambiar = <K extends keyof FormProducto>(campo: K, valor: FormProducto[K]) => {
    setForm(f => ({ ...f, [campo]: valor }))
    setErrores(e => ({ ...e, [campo]: undefined }))
  }

  const elegirArchivo = (evento: ChangeEvent<HTMLInputElement>) => {
    const elegido = evento.target.files?.[0] ?? null
    setArchivo(elegido)
    setVistaPrevia(elegido ? URL.createObjectURL(elegido) : null)
  }

  const quitarImagen = async () => {
    if (!editando) return
    setGuardando(true)
    setErrorGeneral(null)
    try {
      const actualizado = await eliminarImagenProducto(producto.codigo)
      onGuardado(actualizado)
    } catch (err) {
      setErrorGeneral(err instanceof Error ? err.message : 'No se pudo quitar la imagen')
    } finally {
      setGuardando(false)
    }
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setErrorGeneral(null)
    const locales = validarProducto(form, editando)
    setErrores(locales)
    if (hayErrores(locales)) return

    setGuardando(true)
    try {
      const datos = {
        nombre: form.nombre.trim(),
        precioBase: Number(form.precioBase.trim().replace(',', '.')),
        aplicaIva: form.aplicaIva,
        proveedorId: Number(form.proveedorId),
        categoria: form.categoria as CategoriaProducto,
        codigoBarras: form.codigoBarras.trim() || null,
      }
      let guardado = editando
        ? await editarProducto(producto.codigo, datos)
        : await crearProducto({ ...datos, codigo: form.codigo.trim().toUpperCase(), stockInicial: Number(form.stockInicial) })

      if (archivo) {
        try {
          guardado = await subirImagenProducto(guardado.codigo, archivo)
        } catch (err) {
          setErrorGeneral(
            `El producto quedó guardado, pero no se pudo subir la imagen: ${err instanceof Error ? err.message : 'error desconocido'}. Puedes reintentar con Guardar.`,
          )
          return
        }
      }
      onGuardado(guardado)
    } catch (err) {
      if (err instanceof ApiError && [400, 404, 409].includes(err.status)) {
        const porCampo = erroresDesdeServidor(err.message, ETIQUETAS_PRODUCTO)
        setErrores(porCampo)
        if (!hayErrores(porCampo)) setErrorGeneral(err.message)
      } else {
        setErrorGeneral(err instanceof Error ? err.message : 'No se pudo guardar el producto')
      }
    } finally {
      setGuardando(false)
    }
  }

  const imagenVisible = vistaPrevia ?? producto?.imagenUrl ?? null

  return (
    <form className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4" onSubmit={enviar} noValidate
      aria-label={editando ? 'Editar producto' : 'Nuevo producto'}>
      <h2 className="text-base font-semibold">{editando ? `Editar ${producto.codigo}` : 'Nuevo producto'}</h2>
      <MensajeError mensaje={errorGeneral} />

      <div className="grid gap-4 sm:grid-cols-2">
        {!editando && (
          <CampoTexto id="producto-codigo" label="Código" value={form.codigo}
            onChange={e => cambiar('codigo', e.target.value.toUpperCase())} error={errores.codigo}
            ayuda="De 2 a 20 caracteres: letras, números o guion" maxLength={20} autoFocus />
        )}
        <CampoTexto id="producto-nombre" label="Nombre" value={form.nombre}
          onChange={e => cambiar('nombre', e.target.value)} error={errores.nombre} maxLength={100} />
        <CampoTexto id="producto-precio" label="Precio base (sin IVA)" inputMode="decimal"
          value={form.precioBase} onChange={e => cambiar('precioBase', e.target.value)}
          error={errores.precioBase} ayuda="Ejemplo: 25000.50" />
        {!editando && (
          <CampoTexto id="producto-stock" label="Stock inicial" inputMode="numeric"
            value={form.stockInicial} onChange={e => cambiar('stockInicial', e.target.value)}
            error={errores.stockInicial} />
        )}
        <CampoSelect id="producto-categoria" label="Categoría" value={form.categoria}
          onChange={e => cambiar('categoria', e.target.value)} error={errores.categoria}>
          {CATEGORIAS.map(categoria => (
            <option key={categoria.valor} value={categoria.valor}>{categoria.etiqueta}</option>
          ))}
        </CampoSelect>
        <CampoTexto id="producto-codigo-barras" label="Código de barras" value={form.codigoBarras}
          onChange={e => cambiar('codigoBarras', e.target.value)} error={errores.codigoBarras}
          ayuda="Opcional; se usa para buscar el producto" maxLength={60} />
        <CampoSelect id="producto-proveedor" label="Proveedor" value={form.proveedorId}
          onChange={e => cambiar('proveedorId', e.target.value)} error={errores.proveedorId}>
          <option value="">Seleccione…</option>
          {proveedores.map(p => (
            <option key={p.id} value={String(p.id)}>{p.nombre}</option>
          ))}
        </CampoSelect>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={form.aplicaIva} onCheckedChange={v => cambiar('aplicaIva', v === true)} />
        Aplica IVA (19 %)
      </label>

      <div className="flex flex-col gap-3 rounded-md border border-border p-3 sm:flex-row sm:items-center">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/40">
          {imagenVisible ? (
            <img src={imagenVisible} alt="Vista previa del producto" className="h-full w-full object-cover" />
          ) : (
            <ImagePlus className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <label htmlFor="producto-imagen" className="text-sm font-medium">Imagen del producto</label>
          <input id="producto-imagen" type="file" accept="image/jpeg,image/png,image/webp"
            onChange={elegirArchivo} className="text-sm" />
          <p className="text-xs text-muted-foreground">JPG, PNG o WebP. Máximo 2 MB. Se sube al guardar.</p>
        </div>
        {editando && producto.imagenUrl && !archivo && (
          <Button type="button" variant="ghost" className="h-11 gap-2 text-destructive! hover:bg-destructive/10"
            onClick={() => void quitarImagen()} disabled={guardando}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Quitar imagen
          </Button>
        )}
      </div>

      {editando && (
        <p className="text-xs text-muted-foreground">
          Stock actual: <strong>{producto.stock}</strong>. Editar no cambia el inventario: el stock solo cambia con
          ventas, compras y anulaciones.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar'}</Button>
        <Button type="button" variant="secondary" onClick={onCancelar} disabled={guardando}>Cancelar</Button>
      </div>
    </form>
  )
}
