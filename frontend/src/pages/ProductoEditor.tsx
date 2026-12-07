import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { obtenerProducto } from '../api/catalogo'
import type { ProductoResponse } from '../api/domain'
import { MensajeError } from '../components/FormFields'
import { Button } from '../components/ui/button'
import { ProductoFormulario } from './ProductoFormulario'

type EstadoVolver = { volverA?: string } | null

/** ADMIN page for creating or editing a product; the list stays at /productos. */
export function ProductoEditor() {
  const { codigo } = useParams<{ codigo: string }>()
  const editando = Boolean(codigo)
  const location = useLocation()
  const navigate = useNavigate()
  const estado = location.state as EstadoVolver
  const volverA = estado?.volverA?.startsWith('/productos') ? estado.volverA : '/productos'

  const [producto, setProducto] = useState<ProductoResponse | undefined>(undefined)
  const [cargando, setCargando] = useState(editando)
  const [error, setError] = useState<string | null>(null)
  const formularioRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!codigo) {
      setCargando(false)
      return
    }
    let vigente = true
    setCargando(true)
    setError(null)
    obtenerProducto(codigo)
      .then(p => { if (vigente) setProducto(p) })
      .catch(e => { if (vigente) setError(e instanceof Error ? e.message : 'No se pudo cargar el producto') })
      .finally(() => { if (vigente) setCargando(false) })
    return () => { vigente = false }
  }, [codigo])

  const guardar = (p: ProductoResponse) => {
    navigate(volverA, { state: { aviso: `Producto ${p.codigo} guardado` } })
  }

  useEffect(() => {
    if (cargando || error) return
    formularioRef.current?.querySelector<HTMLElement>('input, select, textarea')?.focus()
  }, [cargando, error, producto])

  return (
    <section className="flex flex-col gap-4">
      <nav aria-label="Ruta" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link to={volverA} className="transition-colors hover:text-foreground">Productos</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{editando ? 'Editar producto' : 'Nuevo producto'}</span>
      </nav>

      {cargando && <p role="status" className="text-sm text-muted-foreground">Cargando producto…</p>}
      {!cargando && error && (
        <div className="flex flex-col items-start gap-3">
          <MensajeError mensaje={error} />
          <Button asChild variant="secondary"><Link to={volverA}>Volver a productos</Link></Button>
        </div>
      )}
      {!cargando && !error && (
        <div ref={formularioRef}>
          <ProductoFormulario
            key={producto?.codigo ?? 'nuevo'}
            producto={producto}
            onGuardado={guardar}
            onCancelar={() => navigate(volverA)}
          />
        </div>
      )}
    </section>
  )
}
