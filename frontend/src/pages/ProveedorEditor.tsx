import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { obtenerProveedor } from '../api/catalogo'
import type { ProveedorResponse } from '../api/domain'
import { MensajeError } from '../components/FormFields'
import { Button } from '../components/ui/button'
import { ProveedorFormulario } from './ProveedorFormulario'

type EstadoVolver = { volverA?: string } | null

/** ADMIN page for creating or editing a supplier; the list stays at /proveedores. */
export function ProveedorEditor() {
  const { id } = useParams<{ id: string }>()
  const editando = Boolean(id)
  const location = useLocation()
  const navigate = useNavigate()
  const estado = location.state as EstadoVolver
  const volverA = estado?.volverA?.startsWith('/proveedores') ? estado.volverA : '/proveedores'

  const [proveedor, setProveedor] = useState<ProveedorResponse | undefined>(undefined)
  const [cargando, setCargando] = useState(editando)
  const [error, setError] = useState<string | null>(null)
  const formularioRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!id) {
      setCargando(false)
      return
    }
    const numero = Number(id)
    if (!Number.isInteger(numero) || numero <= 0) {
      setError('El proveedor no existe.')
      setCargando(false)
      return
    }
    let vigente = true
    setCargando(true)
    setError(null)
    obtenerProveedor(numero)
      .then(detalle => { if (vigente) setProveedor(detalle.proveedor) })
      .catch(e => { if (vigente) setError(e instanceof Error ? e.message : 'No se pudo cargar el proveedor') })
      .finally(() => { if (vigente) setCargando(false) })
    return () => { vigente = false }
  }, [id])

  const guardar = (p: ProveedorResponse) => {
    navigate(volverA, { state: { aviso: `Proveedor «${p.nombre}» guardado` } })
  }

  useEffect(() => {
    if (cargando || error) return
    formularioRef.current?.querySelector<HTMLElement>('input, select, textarea')?.focus()
  }, [cargando, error, proveedor])

  return (
    <section className="flex flex-col gap-4">
      <nav aria-label="Ruta" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link to={volverA} className="transition-colors hover:text-foreground">Proveedores</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{editando ? 'Editar proveedor' : 'Nuevo proveedor'}</span>
      </nav>

      {cargando && <p role="status" className="text-sm text-muted-foreground">Cargando proveedor…</p>}
      {!cargando && error && (
        <div className="flex flex-col items-start gap-3">
          <MensajeError mensaje={error} />
          <Button asChild variant="secondary"><Link to={volverA}>Volver a proveedores</Link></Button>
        </div>
      )}
      {!cargando && !error && (
        <div ref={formularioRef}>
          <ProveedorFormulario
            key={proveedor?.id ?? 'nuevo'}
            proveedor={proveedor}
            onGuardado={guardar}
            onCancelar={() => navigate(volverA)}
          />
        </div>
      )}
    </section>
  )
}
