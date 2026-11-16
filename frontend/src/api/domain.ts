// Tipos para la API del Domain Service
// Basados en domain/src/main/java/co/edu/unipamplona/ferreteria/infrastructure/adapters/in/rest/dto/*

// Tipos compartidos
/** Money as sent by the server: a JSON number with 2 decimals (Colombian pesos). Display only, never recalculate. */
export type Dinero = number

export interface Auditoria {
  creadoPor: string
  creadoEn: string // ISO 8601
  modificadoPor: string | null
  modificadoEn: string | null
}

// Proveedores
export interface ProveedorRequest {
  nombre: string
  telefono: string | null
  correo: string | null
  direccion: string | null
}

export interface ProveedorResponse {
  id: number
  nombre: string
  telefono: string | null
  correo: string | null
  direccion: string | null
  auditoria: Auditoria
}

export interface ProveedorDetalleResponse {
  proveedor: ProveedorResponse
  totalProductos: number
  pagina: number
  tamano: number
  totalPaginas: number
  productos: ProductoResumenResponse[]
}

// Productos
export interface ProductoNuevoRequest {
  codigo: string
  nombre: string
  precioBase: number
  aplicaIva: boolean
  stockInicial: number
  proveedorId: number
}

export interface ProductoEdicionRequest {
  nombre: string
  precioBase: number
  aplicaIva: boolean
  proveedorId: number
}

export interface ProductoResumenResponse {
  codigo: string
  nombre: string
  precioBase: Dinero
  aplicaIva: boolean
  precioFinal: Dinero
  stock: number
  stockBajo: boolean
  activo: boolean
}

export interface ProductoResponse extends ProductoResumenResponse {
  id: number
  proveedorId: number
  proveedorNombre: string
  auditoria: Auditoria
}

export interface BusquedaProductosResponse {
  total: number
  pagina: number
  tamano: number
  totalPaginas: number
  mensaje: string | null
  productos: ProductoResponse[]
}

export interface ProveedoresResponse {
  total: number
  pagina: number
  tamano: number
  totalPaginas: number
  proveedores: ProveedorResponse[]
}

// Facturas / Ventas
export interface ItemVentaRequest {
  codigo: string
  cantidad: number
}

export interface FacturaRequest {
  clienteNombre: string
  clienteDireccion: string | null
  clienteTelefono: string | null
  items: ItemVentaRequest[]
}

export interface LineaFacturaResponse {
  codigo: string
  nombre: string
  cantidad: number
  precioBase: Dinero
  aplicaIva: boolean
  subtotal: Dinero
  iva: Dinero
  total: Dinero
}

export interface FacturaResponse {
  numero: string
  fecha: string // ISO 8601
  estado: 'EMITIDA' | 'ANULADA'
  clienteNombre: string
  clienteDireccion: string | null
  clienteTelefono: string | null
  vendedor: string
  lineas: LineaFacturaResponse[]
  subtotal: Dinero
  iva: Dinero
  total: Dinero
  anuladaPor: string | null
  anuladaEn: string | null // ISO 8601
  motivoAnulacion: string | null
  /** URL del PDF publicado en Cloudinary; null si aún no se pudo publicar. */
  pdfUrl?: string | null
}

export interface AnulacionRequest {
  motivo: string
}

// Compras
export interface ItemCompraRequest {
  codigo: string
  cantidad: number
  precioCompra: number
}

export interface CompraRequest {
  proveedorId: number
  /** AAAA-MM-DD; optional (the server uses today in Bogotá) and never in the future. */
  fecha: string | null
  items: ItemCompraRequest[]
}

export interface LineaCompraResponse {
  codigo: string
  nombre: string
  cantidad: number
  precioUnitario: Dinero
  total: Dinero
}

export interface CompraResponse {
  codigo: string
  proveedorId: number
  proveedorNombre: string
  fecha: string // YYYY-MM-DD
  registradaPor: string
  registradaEn: string // ISO 8601
  lineas: LineaCompraResponse[]
  total: Dinero
}

export interface ComprasResponse {
  total: number
  pagina: number
  tamano: number
  totalPaginas: number
  compras: CompraResponse[]
}

// Comparación de precios
export interface OfertaResponse {
  proveedorId: number
  proveedorNombre: string
  ultimoPrecio: Dinero
  fechaUltimaCompra: string // YYYY-MM-DD
  menorPrecioHistorico: Dinero
  compras: number
  esMenor: boolean
}

export interface ComparacionResponse {
  codigoProducto: string
  nombreProducto: string
  mensaje: string | null
  totalOfertas: number
  pagina: number
  tamano: number
  totalPaginas: number
  ofertas: OfertaResponse[]
}

// Reporte diario
export interface LineaReporteResponse {
  codigo: string
  nombre: string
  cantidad: number
  subtotal: Dinero
  iva: Dinero
  total: Dinero
}

export interface ResumenFacturaResponse {
  numero: string
  fecha: string // ISO 8601
  cliente: string
  vendedor: string
  total: Dinero
  anulada: boolean
}

export interface BusquedaFacturasResponse {
  total: number
  pagina: number
  tamano: number
  totalPaginas: number
  mensaje: string | null
  facturas: ResumenFacturaResponse[]
}

export interface ReporteDiarioResponse {
  fecha: string // YYYY-MM-DD
  mensaje: string | null
  facturasEmitidas: number
  facturasAnuladas: number
  unidadesVendidas: number
  subtotal: Dinero
  iva: Dinero
  total: Dinero
  productosTotal: number
  paginaProductos: number
  tamanoProductos: number
  totalPaginasProductos: number
  productos: LineaReporteResponse[]
  facturasTotal: number
  paginaFacturas: number
  tamanoFacturas: number
  totalPaginasFacturas: number
  facturas: ResumenFacturaResponse[]
}

// Tendencia de ventas (gráfica de Inicio)
export interface VentaDiariaResponse {
  fecha: string // YYYY-MM-DD
  total: Dinero
  facturasEmitidas: number
  unidadesVendidas: number
}

export interface TendenciaVentasResponse {
  desde: string // YYYY-MM-DD
  hasta: string // YYYY-MM-DD
  dias: number
  total: Dinero
  mensaje: string | null
  puntos: VentaDiariaResponse[]
}
