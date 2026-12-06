import { apiGet, apiPost } from './client'
import type { CompraRequest, CompraResponse, ComprasResponse, ResumenComprasResponse } from './domain'

export interface FiltrosCompras {
  proveedorId?: string
  /** AAAA-MM-DD, inclusive. */
  desde?: string
  hasta?: string
  /** Product code contained in the purchase. */
  producto?: string
  /** Código de compra completo o parcial (CMP-000123). */
  codigo?: string
}

/** ADMIN only. All or nothing: the purchase and every stock increase commit together. */
export function registrarCompra(data: CompraRequest): Promise<CompraResponse> {
  return apiPost<CompraResponse>('/compras', data)
}

/** GET /api/compras con filtros opcionales; primero las más recientes, en páginas. */
export function listarCompras(filtros: FiltrosCompras = {}, pagina = 1): Promise<ComprasResponse> {
  const params = new URLSearchParams()
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor?.trim()) params.set(clave, valor.trim())
  }
  params.set('pagina', String(pagina))
  return apiGet<ComprasResponse>(`/compras?${params.toString()}`)
}

export function obtenerCompra(codigo: string): Promise<CompraResponse> {
  return apiGet<CompraResponse>(`/compras/${encodeURIComponent(codigo.trim().toUpperCase())}`)
}

/** Totales del historial y del mes en curso. ADMIN only. */
export function obtenerResumenCompras(): Promise<ResumenComprasResponse> {
  return apiGet<ResumenComprasResponse>('/compras/resumen')
}

/** Autocompletado por código de compra completo o parcial; primero las más recientes. */
export function buscarCompras(codigo: string, tamano = 8): Promise<ComprasResponse> {
  const params = new URLSearchParams({ codigo: codigo.trim(), pagina: '1', tamano: String(tamano) })
  return apiGet<ComprasResponse>(`/compras?${params.toString()}`)
}
