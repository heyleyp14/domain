import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { crearProveedor, editarProveedor } from '../api/catalogo'
import type { ProveedorResponse } from '../api/domain'
import { CampoTexto } from '../components/Campo'
import { MensajeError } from '../components/FormFields'
import { Button } from '../components/ui/button'
import {
  ETIQUETAS_PROVEEDOR, erroresDesdeServidor, hayErrores, validarProveedor,
  type CampoProveedor, type ErroresCampo, type FormProveedor,
} from '../lib/validacion'

const vacio = (texto: string) => (texto.trim() ? texto.trim() : null)

interface Props {
  proveedor?: ProveedorResponse
  onGuardado: (proveedor: ProveedorResponse) => void
  onCancelar: () => void
}

/** Create or edit a supplier (ADMIN, HU-8). */
export function ProveedorFormulario({ proveedor, onGuardado, onCancelar }: Props) {
  const editando = proveedor !== undefined
  const [form, setForm] = useState<FormProveedor>({
    nombre: proveedor?.nombre ?? '',
    telefono: proveedor?.telefono ?? '',
    correo: proveedor?.correo ?? '',
    direccion: proveedor?.direccion ?? '',
  })
  const [errores, setErrores] = useState<ErroresCampo<CampoProveedor>>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const cambiar = (campo: CampoProveedor, valor: string) => {
    setForm(f => ({ ...f, [campo]: valor }))
    setErrores(e => ({ ...e, [campo]: undefined }))
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setErrorGeneral(null)
    const locales = validarProveedor(form)
    setErrores(locales)
    if (hayErrores(locales)) return

    setGuardando(true)
    try {
      const datos = { nombre: form.nombre.trim(), telefono: vacio(form.telefono), correo: vacio(form.correo), direccion: vacio(form.direccion) }
      onGuardado(editando ? await editarProveedor(proveedor.id, datos) : await crearProveedor(datos))
    } catch (err) {
      if (err instanceof ApiError && [400, 409].includes(err.status)) {
        const porCampo = erroresDesdeServidor(err.message, ETIQUETAS_PROVEEDOR)
        setErrores(porCampo)
        if (!hayErrores(porCampo)) setErrorGeneral(err.message)
      } else {
        setErrorGeneral(err instanceof Error ? err.message : 'No se pudo guardar el proveedor')
      }
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4" onSubmit={enviar} noValidate
      aria-label={editando ? 'Editar proveedor' : 'Nuevo proveedor'}>
      <h2 className="text-base font-semibold">{editando ? `Editar ${proveedor.nombre}` : 'Nuevo proveedor'}</h2>
      <MensajeError mensaje={errorGeneral} />

      <div className="grid gap-4 sm:grid-cols-2">
        <CampoTexto id="proveedor-nombre" label="Nombre" value={form.nombre}
          onChange={e => cambiar('nombre', e.target.value)} error={errores.nombre} maxLength={100} autoFocus />
        <CampoTexto id="proveedor-telefono" label="Teléfono" type="tel" value={form.telefono}
          onChange={e => cambiar('telefono', e.target.value)} error={errores.telefono}
          ayuda="Teléfono o correo: al menos uno de los dos" />
        <CampoTexto id="proveedor-correo" label="Correo" type="email" value={form.correo}
          onChange={e => cambiar('correo', e.target.value)} error={errores.correo} />
        <CampoTexto id="proveedor-direccion" label="Dirección" value={form.direccion}
          onChange={e => cambiar('direccion', e.target.value)} error={errores.direccion} maxLength={150} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar'}</Button>
        <Button type="button" variant="secondary" onClick={onCancelar} disabled={guardando}>Cancelar</Button>
      </div>
    </form>
  )
}
