import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { CompraResponse } from '../api/domain'
import { formatearPesos } from '../lib/formato'
import { hoyEnBogota, inicioDeMes } from '../lib/fecha'
import { renderApp, tokenDePrueba } from '../test/utilidades'
import { busqueda, json, pagina, producto, proveedor, servidorFalso } from '../test/servidor'

const ADMIN = tokenDePrueba({ sub: 'admin', roles: ['USER', 'ADMIN'] })
const martillo = producto('MAR-01', { nombre: 'Martillo de uña', stock: 4 })
const compra: CompraResponse = {
  codigo: 'CMP-000005',
  proveedorId: 2,
  proveedorNombre: 'Ferremax',
  fecha: '2026-10-30',
  registradaPor: 'admin',
  registradaEn: '2026-10-30T20:00:00Z',
  total: 90000,
  lineas: [{ codigo: 'MAR-01', nombre: 'Martillo de uña', cantidad: 5, precioUnitario: 18000, total: 90000 }],
}

function servidor(extra: Record<string, () => Response> = {}) {
  return servidorFalso({
    'GET /api/compras/resumen': json(200, { comprasRegistradas: 3, comprasDelMes: 2, totalDelMes: 350000 }),
    'GET /api/proveedores': json(200, pagina('proveedores', [proveedor(1, 'Distribuidora Andina'), proveedor(2, 'Ferremax')])),
    'GET /api/productos': json(200, busqueda([martillo])),
    'GET /api/compras': json(200, pagina('compras', [compra])),
    ...extra,
  })
}

describe('Compras: historial (T3.6)', () => {
  it('abre la página de registro', async () => {
    servidor()
    renderApp('/compras', ADMIN)

    await userEvent.click(screen.getByRole('button', { name: /Registrar compra/ }))

    expect(await screen.findByRole('heading', { name: 'Registrar compra' })).toBeInTheDocument()
  })

  it('lista las compras y muestra el detalle de una', async () => {
    servidor()
    renderApp('/compras', ADMIN)
    const historial = await screen.findByRole('table', { name: 'Historial de compras' })
    const fila = within(historial).getByText('CMP-000005').closest('tr')!
    expect(within(fila).getByText('Ferremax')).toBeInTheDocument()

    await userEvent.click(within(fila).getByRole('button', { name: 'Ver' }))

    const detalle = screen.getByRole('region', { name: 'Compra CMP-000005' })
    expect(within(detalle).getByText('Martillo de uña')).toBeInTheDocument()
  })

  it('muestra el resumen en tarjetas', async () => {
    servidor()
    renderApp('/compras', ADMIN)

    expect(await screen.findByText('Compras registradas')).toBeInTheDocument()
    expect(screen.getByText('Compras del mes')).toBeInTheDocument()
    expect(screen.getByText('Total comprado este mes')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
    expect(screen.getByText('Total comprado este mes').nextElementSibling?.textContent).toBe(formatearPesos(350000))
  })

  it('envía los filtros de proveedor, rango de fechas y producto', async () => {
    const srv = servidor()
    renderApp('/compras', ADMIN)
    await screen.findByRole('table', { name: 'Historial de compras' })

    await userEvent.selectOptions(screen.getByLabelText('Proveedor'), 'Ferremax')
    await userEvent.selectOptions(screen.getByLabelText('Rango de fechas'), 'MES')
    await userEvent.selectOptions(screen.getByLabelText('Producto'), 'MAR-01')

    await waitFor(() => {
      const llamada = srv.llamadasA('GET /api/compras').find(l => l.url.searchParams.get('producto') === 'MAR-01')
      expect(llamada).toBeTruthy()
      const params = llamada!.url.searchParams
      expect(params.get('proveedorId')).toBe('2')
      expect(params.get('producto')).toBe('MAR-01')
      expect(params.get('desde')).toBe(inicioDeMes(hoyEnBogota()))
      expect(params.get('hasta')).toBe(hoyEnBogota())
      expect(params.get('pagina')).toBe('1')
    })
  })

  it('limpia los filtros y el buscador', async () => {
    const srv = servidor()
    renderApp('/compras', ADMIN)
    await screen.findByRole('table', { name: 'Historial de compras' })
    await userEvent.selectOptions(screen.getByLabelText('Proveedor'), 'Ferremax')

    await userEvent.click(screen.getByRole('button', { name: 'Limpiar' }))

    await waitFor(() => {
      const ultima = srv.llamadasA('GET /api/compras').at(-1)!
      expect(ultima.url.searchParams.get('proveedorId')).toBeNull()
      expect(ultima.url.searchParams.get('producto')).toBeNull()
    })
    expect(screen.getByLabelText('Código de compra')).toHaveValue('')
  })

  it('busca una compra por código y muestra el 404 del servidor', async () => {
    servidor({
      'GET /api/compras/CMP-999999': json(404, { status: 404, mensaje: 'No existe la compra CMP-999999', detalles: [] }),
    })
    renderApp('/compras', ADMIN)

    await userEvent.type(screen.getByLabelText('Código de compra'), 'cmp-999999')
    await userEvent.keyboard('{Enter}')

    expect(await screen.findByText('No existe la compra CMP-999999')).toBeInTheDocument()
  })

  it('sugiere compras por código parcial y abre la elegida', async () => {
    const srv = servidor()
    renderApp('/compras', ADMIN)

    await userEvent.type(screen.getByLabelText('Código de compra'), 'cmp-000')
    await userEvent.click(await screen.findByRole('option', { name: /CMP-000005/ }))

    expect(await screen.findByRole('region', { name: 'Compra CMP-000005' })).toBeInTheDocument()
    expect(srv.llamadasA('GET /api/compras').some(l => l.url.searchParams.get('codigo') === 'CMP-000')).toBe(true)
  })

  it('un USER que abre /compras ve "No tiene permiso" y no se consulta nada', () => {
    const srv = servidorFalso({})
    renderApp('/compras', tokenDePrueba({ roles: ['USER'] }))

    expect(screen.getByRole('heading', { name: 'No tiene permiso' })).toBeInTheDocument()
    expect(srv.llamadasDePantalla()).toHaveLength(0)
  })
})
