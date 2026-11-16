import type { ProductoResponse } from '@/api/domain'

export interface LineaCarrito {
  producto: ProductoResponse
  cantidad: number
}

export const CANTIDAD_MAXIMA = 100_000

/** Largest quantity allowed for a product: its stock, capped by the hard limit. */
export function limiteDe(producto: ProductoResponse): number {
  return Math.min(CANTIDAD_MAXIMA, Math.max(producto.stock, 0))
}

/**
 * Display-only estimate of the cart. Works in cents to avoid floating point drift, but it is NOT the
 * invoice total: VAT is computed per line by the server, which returns the official amounts.
 */
export function estimar(lineas: LineaCarrito[]): number {
  const centavos = lineas.reduce((suma, l) => suma + Math.round(l.producto.precioFinal * 100) * l.cantidad, 0)
  return centavos / 100
}

export function subtotalDe(linea: LineaCarrito): number {
  return Math.round(linea.producto.precioFinal * 100) * linea.cantidad / 100
}

export function unidadesDe(lineas: LineaCarrito[]): number {
  return lineas.reduce((total, l) => total + l.cantidad, 0)
}

export function cantidadDe(lineas: LineaCarrito[], codigo: string): number {
  return lineas.find(l => l.producto.codigo === codigo)?.cantidad ?? 0
}
