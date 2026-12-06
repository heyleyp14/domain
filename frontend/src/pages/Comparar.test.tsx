import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { ComparacionResponse, OfertaResponse } from '../api/domain'
import { renderApp, respuestaJson, tokenDePrueba } from '../test/utilidades'
import { busqueda, json, producto, servidorFalso } from '../test/servidor'

const ADMIN = tokenDePrueba({ sub: 'admin', roles: ['USER', 'ADMIN'] })

const oferta = (proveedorId: number, proveedorNombre: string, ultimoPrecio: number, extra: Partial<OfertaResponse> = {}): OfertaResponse => ({
  proveedorId, proveedorNombre, ultimoPrecio, fechaUltimaCompra: '2026-10-20', menorPrecioHistorico: ultimoPrecio, compras: 1, esMenor: false, ...extra,
})

const comparacionConOferta = (): ComparacionResponse => ({
  codigoProducto: 'MAR-01', nombreProducto: 'Martillo de uña', mensaje: null,
  totalOfertas: 1, pagina: 1, tamano: 20, totalPaginas: 1,
  ofertas: [oferta(1, 'Distribuidora Andina', 18000, { esMenor: true })],
})

function servidor(comparacion: ComparacionResponse | null, status = 200) {
  return servidorFalso({
    'GET /api/productos': json(200, busqueda([producto('MAR-01', { nombre: 'Martillo de uña', activo: false })])),
    'GET /api/productos/MAR-01': json(200, producto('MAR-01', { nombre: 'Martillo de uña', activo: false, stock: 27 })),
    'GET /api/productos/MAR-01/comparacion-precios': json(status, comparacion ?? { status, mensaje: 'No existe el producto MAR-01', detalles: [] }),
  })
}

async function elegirDelRiel() {
  const lista = await screen.findByRole('list', { name: 'Catálogo de productos' })
  await userEvent.click(within(lista).getByRole('button', { name: 'Comparar MAR-01: Martillo de uña' }))
}

describe('Comparar precios (T3.7, HU-11, RF-19)', () => {
  it('sin producto muestra el estado inicial y no consulta la comparación', () => {
    const srv = servidorFalso({
      'GET /api/productos': json(200, busqueda([producto('MAR-01', { nombre: 'Martillo de uña', activo: false })])),
    })
    renderApp('/comparar', ADMIN)
    expect(screen.getByText(/Elige un producto para comparar/)).toBeInTheDocument()
    expect(srv.llamadasA('GET /api/productos/MAR-01/comparacion-precios')).toHaveLength(0)
  })

  it('muestra cada proveedor con su precio vigente, histórico, fecha y compras, y marca el menor', async () => {
    const srv = servidor({
      codigoProducto: 'MAR-01', nombreProducto: 'Martillo de uña', mensaje: null,
      totalOfertas: 2, pagina: 1, tamano: 20, totalPaginas: 1,
      ofertas: [
        oferta(2, 'Ferremax', 17500, { esMenor: true, menorPrecioHistorico: 16000, compras: 3, fechaUltimaCompra: '2026-10-28' }),
        oferta(1, 'Distribuidora Andina', 18000),
      ],
    })
    renderApp('/comparar', ADMIN)
    await elegirDelRiel()

    const region = await screen.findByRole('region', { name: 'Comparación de MAR-01' })
    expect(region).toHaveTextContent('Menor precio vigente')
    expect(region).toHaveTextContent('Ferremax')
    expect(region).toHaveTextContent('Menor precio histórico')
    expect(region).toHaveTextContent('27 unidades en stock')
    expect(region).toHaveTextContent('Precio de venta')

    const filas = within(region).getAllByRole('row').slice(1)
    expect(filas[0]).toHaveTextContent('Ferremax')
    expect(within(filas[0]).getByText('Mejor precio')).toBeInTheDocument()
    expect(filas[0]).toHaveTextContent('17.500,00')
    expect(filas[0]).toHaveTextContent('16.000,00')
    expect(filas[0]).toHaveTextContent(/28[/ ](10|oct\.?)[/ ]2026/) // es-CO date; the exact style depends on the ICU data
    expect(within(filas[1]).queryByText('Mejor precio')).not.toBeInTheDocument()
    expect(filas[1]).toHaveTextContent('+2,9%')

    // The rail requests 8 products per page and includes inactive ones.
    const llamada = srv.llamadasA('GET /api/productos')[0].url.searchParams
    expect(llamada.get('pagina')).toBe('1')
    expect(llamada.get('tamano')).toBe('8')
    expect(llamada.get('q')).toBeNull()
    expect(llamada.get('activo')).toBeNull()
  })

  it('con un empate marca a todos los proveedores empatados', async () => {
    servidor({
      codigoProducto: 'MAR-01', nombreProducto: 'Martillo de uña', mensaje: null,
      totalOfertas: 3, pagina: 1, tamano: 20, totalPaginas: 1,
      ofertas: [oferta(1, 'Andina', 17500, { esMenor: true }), oferta(2, 'Ferremax', 17500, { esMenor: true }), oferta(3, 'Otro', 19000)],
    })
    renderApp('/comparar', ADMIN)
    await elegirDelRiel()
    const region = await screen.findByRole('region', { name: 'Comparación de MAR-01' })
    expect(within(region).getAllByText('Mejor precio')).toHaveLength(2)
    expect(region).toHaveTextContent('Empate: Andina, Ferremax')
  })

  it('un producto sin compras muestra el mensaje del servidor, no un error', async () => {
    servidor({ codigoProducto: 'MAR-01', nombreProducto: 'Martillo de uña', mensaje: 'Este producto aún no tiene compras registradas', totalOfertas: 0, pagina: 1, tamano: 20, totalPaginas: 0, ofertas: [] })
    renderApp('/comparar', ADMIN)
    await elegirDelRiel()
    const region = await screen.findByRole('region', { name: 'Comparación de MAR-01' })
    expect(region).toHaveTextContent('Este producto aún no tiene compras registradas')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(within(region).queryByRole('table')).not.toBeInTheDocument()
  })

  it('un 404 del servidor se muestra como error', async () => {
    servidor(null, 404)
    renderApp('/comparar', ADMIN)
    await elegirDelRiel()
    expect(await screen.findByRole('alert')).toHaveTextContent('No existe el producto MAR-01')
  })

  it('un USER que abre /comparar ve "No tiene permiso"', () => {
    servidorFalso({})
    renderApp('/comparar', tokenDePrueba({ roles: ['USER'] }))
    expect(screen.getByRole('heading', { name: 'No tiene permiso' })).toBeInTheDocument()
  })
})

describe('Comparar precios: catálogo navegable (T3.7, HU-11, RF-19)', () => {
  it('permite elegir un producto sin escribir su nombre y lleva el foco a la comparación', async () => {
    const srv = servidor(comparacionConOferta())
    renderApp('/comparar', ADMIN)

    const lista = await screen.findByRole('list', { name: 'Catálogo de productos' })
    const llamada = srv.llamadasA('GET /api/productos')[0].url.searchParams
    expect(llamada.get('pagina')).toBe('1')
    expect(llamada.get('tamano')).toBe('8')
    expect(llamada.get('q')).toBeNull()
    expect(llamada.get('activo')).toBeNull()

    await userEvent.click(within(lista).getByRole('button', { name: 'Comparar MAR-01: Martillo de uña' }))

    const region = await screen.findByRole('region', { name: 'Comparación de MAR-01' })
    expect(within(region).getByRole('heading', { level: 2 })).toHaveFocus()
    expect(screen.getByRole('list', { name: 'Catálogo de productos' })).toBeInTheDocument()
  })

  it('busca dentro del catálogo con debounce, muestra el vacío y permite limpiar', async () => {
    const srv = servidorFalso({
      'GET /api/productos': (url) => {
        const q = url.searchParams.get('q') ?? ''
        const items = q === 'zzz' ? [] : [producto('MAR-01', { nombre: 'Martillo de uña' })]
        return respuestaJson(200, { ...busqueda(items), total: items.length, totalPaginas: items.length > 0 ? 1 : 0 })
      },
      'GET /api/productos/MAR-01': json(200, producto('MAR-01', { nombre: 'Martillo de uña' })),
      'GET /api/productos/MAR-01/comparacion-precios': json(200, comparacionConOferta()),
    })
    renderApp('/comparar', ADMIN)

    const buscador = await screen.findByRole('searchbox', { name: 'Buscar en el catálogo' })
    await userEvent.type(buscador, 'zzz')

    expect(await screen.findByText('No se encontraron productos')).toBeInTheDocument()
    expect(srv.llamadasA('GET /api/productos').at(-1)?.url.searchParams.get('q')).toBe('zzz')

    await userEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda y filtros' }))
    expect(await screen.findByRole('button', { name: 'Comparar MAR-01: Martillo de uña' })).toBeInTheDocument()
    expect(buscador).toHaveValue('')
  })

  it('pagina el catálogo sin perder la búsqueda', async () => {
    const srv = servidorFalso({
      'GET /api/productos': (url) => {
        const paginaPedida = Number(url.searchParams.get('pagina') ?? '1')
        const item = paginaPedida === 1
          ? producto('MAR-01', { nombre: 'Martillo de uña' })
          : producto('CLA-01', { nombre: 'Clavos 2"' })
        return respuestaJson(200, { ...busqueda([item]), total: 25, pagina: paginaPedida, totalPaginas: 2 })
      },
      'GET /api/productos/MAR-01': json(200, producto('MAR-01', { nombre: 'Martillo de uña' })),
      'GET /api/productos/MAR-01/comparacion-precios': json(200, comparacionConOferta()),
    })
    renderApp('/comparar', ADMIN)

    expect(await screen.findByText('Mostrando 1–8 de 25 productos')).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Paginación' })).getByRole('button', { name: '2' }))

    await waitFor(() => {
      expect(srv.llamadasA('GET /api/productos').at(-1)?.url.searchParams.get('pagina')).toBe('2')
    })
    expect(await screen.findByText('Mostrando 9–16 de 25 productos')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Comparar CLA-01: Clavos 2"' })).toBeInTheDocument()
  })
})
