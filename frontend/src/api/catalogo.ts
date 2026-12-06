import { apiDelete, apiGet, apiPost, apiPostForm, apiPut } from './client'
import type {
  BusquedaProductosResponse,
  CategoriaProducto,
  EstadoStock,
  OrdenProductos,
  ProductoEdicionRequest,
  ProductoNuevoRequest,
  ProductoResponse,
  ProveedorDetalleResponse,
  ProveedorRequest,
  ProveedorResponse,
  ProveedoresResponse,
} from './domain'

export interface FiltrosProductos {
  q?: string
  soloActivos?: boolean
  bajoStock?: boolean
  categoria?: CategoriaProducto
  estadoStock?: EstadoStock
  activo?: 'ACTIVO' | 'INACTIVO'
  orden?: OrdenProductos
  pagina?: number
  tamano?: number
}

/** GET /api/productos: una página de resultados con su total. */
export function buscarProductos({
  q, soloActivos, bajoStock, categoria, estadoStock, activo, orden, pagina, tamano,
}: FiltrosProductos): Promise<BusquedaProductosResponse> {
  const params = new URLSearchParams()
  if (q?.trim()) params.set('q', q.trim())
  if (soloActivos) params.set('soloActivos', 'true')
  if (bajoStock) params.set('bajoStock', 'true')
  if (categoria) params.set('categoria', categoria)
  if (estadoStock) params.set('estadoStock', estadoStock)
  if (activo) params.set('activo', activo)
  if (orden) params.set('orden', orden)
  if (pagina) params.set('pagina', String(pagina))
  if (tamano) params.set('tamano', String(tamano))
  const consulta = params.toString()
  return apiGet<BusquedaProductosResponse>(`/productos${consulta ? `?${consulta}` : ''}`)
}

export function obtenerProducto(codigo: string): Promise<ProductoResponse> {
  return apiGet<ProductoResponse>(`/productos/${encodeURIComponent(codigo)}`)
}

export function crearProducto(data: ProductoNuevoRequest): Promise<ProductoResponse> {
  return apiPost<ProductoResponse>('/productos', data)
}

export function editarProducto(codigo: string, data: ProductoEdicionRequest): Promise<ProductoResponse> {
  return apiPut<ProductoResponse>(`/productos/${encodeURIComponent(codigo)}`, data)
}

export function desactivarProducto(codigo: string): Promise<ProductoResponse> {
  return apiPost<ProductoResponse>(`/productos/${encodeURIComponent(codigo)}/desactivar`)
}

export function activarProducto(codigo: string): Promise<ProductoResponse> {
  return apiPost<ProductoResponse>(`/productos/${encodeURIComponent(codigo)}/activar`)
}

/** Sube la foto del producto a Cloudinary (multipart, campo `archivo`). */
export function subirImagenProducto(codigo: string, archivo: File): Promise<ProductoResponse> {
  const datos = new FormData()
  datos.append('archivo', archivo)
  return apiPostForm<ProductoResponse>(`/productos/${encodeURIComponent(codigo)}/imagen`, datos)
}

/** Elimina la foto del producto (Cloudinary y la referencia en la base). */
export function eliminarImagenProducto(codigo: string): Promise<ProductoResponse> {
  return apiDelete<ProductoResponse>(`/productos/${encodeURIComponent(codigo)}/imagen`)
}

export function listarProveedores(
  q?: string,
  pagina = 1,
  tamano = 20,
  contacto?: 'TELEFONO' | 'CORREO',
  orden?: 'NOMBRE_ASC' | 'NOMBRE_DESC',
): Promise<ProveedoresResponse> {
  const params = new URLSearchParams()
  if (q?.trim()) params.set('q', q.trim())
  if (contacto) params.set('contacto', contacto)
  if (orden) params.set('orden', orden)
  params.set('pagina', String(pagina))
  params.set('tamano', String(tamano))
  return apiGet<ProveedoresResponse>(`/proveedores?${params.toString()}`)
}

/** Para los desplegables que necesitan la lista completa, no una página. */
export async function listarTodosProveedores(): Promise<ProveedorResponse[]> {
  const todos: ProveedorResponse[] = []
  for (let pagina = 1; ; pagina++) {
    const r = await listarProveedores(undefined, pagina, 100)
    todos.push(...r.proveedores)
    if (r.proveedores.length === 0 || pagina >= r.totalPaginas) return todos
  }
}

export function obtenerProveedor(id: number, pagina = 1): Promise<ProveedorDetalleResponse> {
  return apiGet<ProveedorDetalleResponse>(`/proveedores/${id}?pagina=${pagina}`)
}

export function crearProveedor(data: ProveedorRequest): Promise<ProveedorResponse> {
  return apiPost<ProveedorResponse>('/proveedores', data)
}

export function editarProveedor(id: number, data: ProveedorRequest): Promise<ProveedorResponse> {
  return apiPut<ProveedorResponse>(`/proveedores/${id}`, data)
}
