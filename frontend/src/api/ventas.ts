import { apiGet, apiGetPdf, apiPost } from './client'
import type { BusquedaFacturasResponse, FacturaRequest, FacturaResponse } from './domain'

const ruta = (numero: string) => `/facturas/${encodeURIComponent(numero.trim().toUpperCase())}`

/** POST /api/facturas: all or nothing. A 409 lists every product without enough stock in `detalles`. */
export function emitirFactura(data: FacturaRequest): Promise<FacturaResponse> {
  return apiPost<FacturaResponse>('/facturas', data)
}

export function obtenerFactura(numero: string): Promise<FacturaResponse> {
  return apiGet<FacturaResponse>(ruta(numero))
}

/** Lista las facturas o las filtra por número o cliente, de la más reciente a la más antigua. */
export interface FiltrosFacturas {
  estado?: 'EMITIDA' | 'ANULADA'
  fecha?: 'HOY' | '7D' | '30D' | 'TODAS'
  orden?: 'RECIENTES' | 'ANTIGUAS'
}

export function buscarFacturas(
  q = '', pagina = 1, tamano = 20, filtros: FiltrosFacturas = {},
): Promise<BusquedaFacturasResponse> {
  const params = new URLSearchParams({ pagina: String(pagina), tamano: String(tamano) })
  const texto = q.trim()
  if (texto) params.set('q', texto)
  if (filtros.estado) params.set('estado', filtros.estado)
  if (filtros.fecha) params.set('fecha', filtros.fecha)
  if (filtros.orden) params.set('orden', filtros.orden)
  return apiGet<BusquedaFacturasResponse>(`/facturas?${params.toString()}`)
}

/** ADMIN only. Returns the stock and leaves the invoice ANULADA; a second cancellation is a 409. */
export function anularFactura(numero: string, motivo: string): Promise<FacturaResponse> {
  return apiPost<FacturaResponse>(`${ruta(numero)}/anulacion`, { motivo })
}

export function pdfFactura(numero: string) {
  return apiGetPdf(`${ruta(numero)}/pdf`)
}
