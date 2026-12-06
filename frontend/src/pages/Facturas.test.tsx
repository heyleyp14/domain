import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { FacturaResponse } from '../api/domain'
import { renderApp, respuestaJson, tokenDePrueba } from '../test/utilidades'
import { json, pagina, servidorFalso } from '../test/servidor'

const USER = tokenDePrueba({ roles: ['USER'] })

const resumen = {
  numero: 'FAC-2026-000007', fecha: '2026-10-30T20:15:00Z', cliente: 'Ana Pérez', vendedor: 'vendedor1', total: 59500, anulada: false,
}

const factura: FacturaResponse = {
  numero: 'FAC-2026-000007', fecha: '2026-10-30T20:15:00Z', estado: 'EMITIDA', clienteNombre: 'Ana Pérez',
  clienteDireccion: null, clienteTelefono: null, vendedor: 'vendedor1',
  lineas: [{ codigo: 'MAR-01', nombre: 'Martillo', cantidad: 2, precioBase: 25000, aplicaIva: true, subtotal: 50000, iva: 9500, total: 59500 }],
  subtotal: 50000, iva: 9500, total: 59500, anuladaPor: null, anuladaEn: null, motivoAnulacion: null, pdfUrl: null,
}

const lista = (facturas: unknown[] = [resumen]) =>
  pagina('facturas', facturas, { mensaje: facturas.length ? null : 'No se encontraron facturas' })

const vacia = () => lista([])

function prepararPdf() {
  Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:factura'), configurable: true })
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true })
}

const pdfOk = () => () =>
  new Response(new Blob(['%PDF-1.4']), { status: 200, headers: { 'Content-Disposition': 'inline; filename="factura-FAC-2026-000007.pdf"' } })

describe('Facturas: listado y filtro (T3.5, HU-9)', () => {
  it('al entrar lista todas las facturas con su total y sin filtro', async () => {
    const srv = servidorFalso({ 'GET /api/facturas': json(200, lista()) })
    renderApp('/facturas', USER)

    expect(await screen.findByRole('table', { name: 'Listado de facturas' })).toBeInTheDocument()
    expect(screen.getByText('FAC-2026-000007')).toBeInTheDocument()
    expect(screen.getByText('Ana Pérez')).toBeInTheDocument()
    expect(screen.getByText('1 facturas')).toBeInTheDocument()
    expect(srv.llamadasA('GET /api/facturas')[0].url.searchParams.get('q')).toBeNull()
  })

  it('filtra por estado, fecha y orden en el servidor', async () => {
    const srv = servidorFalso({ 'GET /api/facturas': json(200, lista()) })
    renderApp('/facturas', USER)
    await screen.findByRole('table', { name: 'Listado de facturas' })

    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'ANULADA')
    await waitFor(() => expect(srv.llamadasA('GET /api/facturas').at(-1)!.url.searchParams.get('estado')).toBe('ANULADA'))

    await userEvent.selectOptions(screen.getByLabelText('Fecha'), 'HOY')
    await waitFor(() => expect(srv.llamadasA('GET /api/facturas').at(-1)!.url.searchParams.get('fecha')).toBe('HOY'))

    await userEvent.selectOptions(screen.getByLabelText('Ordenar por'), 'ANTIGUAS')
    await waitFor(() => expect(srv.llamadasA('GET /api/facturas').at(-1)!.url.searchParams.get('orden')).toBe('ANTIGUAS'))
  })

  it('filtra mientras se escribe, con una sola consulta tras el debounce', async () => {
    const srv = servidorFalso({
      'GET /api/facturas': url => respuestaJson(200, url.searchParams.get('q') ? lista() : vacia()),
    })
    renderApp('/facturas', USER)
    await screen.findByText('Aún no hay facturas registradas')

    await userEvent.type(screen.getByLabelText('Buscar factura'), 'ana')

    expect(await screen.findByText('FAC-2026-000007')).toBeInTheDocument()
    const consultas = srv.llamadasA('GET /api/facturas').filter(l => l.url.searchParams.get('q'))
    expect(consultas).toHaveLength(1)
    expect(consultas[0].url.searchParams.get('q')).toBe('ana')
    expect(await screen.findByText('1 facturas')).toBeInTheDocument()
  })

  it('la paginación conserva el filtro y avanza de página', async () => {
    const srv = servidorFalso({
      'GET /api/facturas': url => respuestaJson(200, {
        ...lista(), total: 25, totalPaginas: 2, pagina: Number(url.searchParams.get('pagina') ?? '1'),
      }),
    })
    renderApp('/facturas?q=ana', USER)
    await screen.findByRole('table', { name: 'Listado de facturas' })

    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))

    await waitFor(() => {
      const ultima = srv.llamadasA('GET /api/facturas').at(-1)!
      expect(ultima.url.searchParams.get('pagina')).toBe('2')
      expect(ultima.url.searchParams.get('q')).toBe('ana')
    })
    expect(screen.getByText('Página 2 de 2')).toBeInTheDocument()
  })

  it('Ver enlaza a la página propia de la factura', async () => {
    servidorFalso({ 'GET /api/facturas': json(200, lista()) })
    renderApp('/facturas', USER)
    await screen.findByRole('table', { name: 'Listado de facturas' })

    expect(screen.getByRole('link', { name: 'Ver FAC-2026-000007' }))
      .toHaveAttribute('href', '/facturas/FAC-2026-000007')
  })

  it('un número completo y Enter abre la página de la factura', async () => {
    servidorFalso({
      'GET /api/facturas': json(200, lista()),
      'GET /api/facturas/FAC-2026-000007': json(200, factura),
      'GET /api/facturas/FAC-2026-000007/pdf': pdfOk(),
    })
    prepararPdf()
    renderApp('/facturas', USER)
    await screen.findByRole('table', { name: 'Listado de facturas' })

    await userEvent.type(screen.getByLabelText('Buscar factura'), 'fac-2026-000007{Enter}')

    expect(await screen.findByRole('article', { name: 'Factura FAC-2026-000007' })).toBeInTheDocument()
  })

  it('un número incompleto solo filtra el listado, sin abrir el detalle', async () => {
    const srv = servidorFalso({ 'GET /api/facturas': json(200, vacia()) })
    renderApp('/facturas', USER)
    await screen.findByText('Aún no hay facturas registradas')

    await userEvent.type(screen.getByLabelText('Buscar factura'), '123{Enter}')

    expect(await screen.findByText('No se encontraron facturas')).toBeInTheDocument()
    expect(srv.llamadas.filter(l => l.url.pathname.startsWith('/api/facturas/'))).toHaveLength(0)
  })

  it('sin facturas muestra el estado vacío', async () => {
    servidorFalso({ 'GET /api/facturas': json(200, vacia()) })
    renderApp('/facturas', USER)
    expect(await screen.findByText('Aún no hay facturas registradas')).toBeInTheDocument()
  })

  it('la dirección antigua ?numero= redirige a la página de la factura', async () => {
    servidorFalso({
      'GET /api/facturas': json(200, lista()),
      'GET /api/facturas/FAC-2026-000007': json(200, factura),
      'GET /api/facturas/FAC-2026-000007/pdf': pdfOk(),
    })
    prepararPdf()
    renderApp('/facturas?numero=FAC-2026-000007', USER)
    expect(await screen.findByRole('article', { name: 'Factura FAC-2026-000007' })).toBeInTheDocument()
  })

  it('limpiar borra el filtro y vuelve a la primera página', async () => {
    const srv = servidorFalso({ 'GET /api/facturas': json(200, lista()) })
    renderApp('/facturas?q=ana&pagina=2', USER)
    await screen.findByRole('table', { name: 'Listado de facturas' })

    await userEvent.click(screen.getByRole('button', { name: 'Limpiar' }))

    expect(screen.getByLabelText('Buscar factura')).toHaveValue('')
    await waitFor(() => expect(srv.llamadasA('GET /api/facturas').at(-1)!.url.searchParams.get('q')).toBeNull())
    expect(srv.llamadasA('GET /api/facturas').at(-1)!.url.searchParams.get('pagina')).toBe('1')
  })
})
