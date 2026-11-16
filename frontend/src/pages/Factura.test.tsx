import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { FacturaResponse } from '../api/domain'
import { renderApp, tokenDePrueba } from '../test/utilidades'
import { json, servidorFalso } from '../test/servidor'

const ADMIN = tokenDePrueba({ sub: 'admin', roles: ['USER', 'ADMIN'] })
const USER = tokenDePrueba({ roles: ['USER'] })

const emitida: FacturaResponse = {
  numero: 'FAC-2026-000007', fecha: '2026-10-30T20:15:00Z', estado: 'EMITIDA', clienteNombre: 'Ana Pérez',
  clienteDireccion: 'Calle 10 # 5-20', clienteTelefono: null, vendedor: 'vendedor1',
  lineas: [{ codigo: 'MAR-01', nombre: 'Martillo', cantidad: 2, precioBase: 25000, aplicaIva: true, subtotal: 50000, iva: 9500, total: 59500 }],
  subtotal: 50000, iva: 9500, total: 59500, anuladaPor: null, anuladaEn: null, motivoAnulacion: null,
  pdfUrl: 'https://res.cloudinary.com/rln6jzqz/image/upload/v1/ferreteria/facturas/FAC-2026-000007.pdf',
}
const anulada: FacturaResponse = {
  ...emitida, estado: 'ANULADA', anuladaPor: 'admin', anuladaEn: '2026-10-30T21:00:00Z', motivoAnulacion: 'Error en el cobro',
}

const pdfOk = () => () =>
  new Response(new Blob(['%PDF-1.4']), { status: 200, headers: { 'Content-Disposition': 'inline; filename="factura-FAC-2026-000007.pdf"' } })

function prepararPdf() {
  Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:factura'), configurable: true })
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true })
}

describe('Factura: página de detalle (T3.5, HU-9)', () => {
  it('muestra la tabla con sus botones y la vista previa del PDF', async () => {
    const srv = servidorFalso({
      'GET /api/facturas/FAC-2026-000007': json(200, emitida),
      'GET /api/facturas/FAC-2026-000007/pdf': pdfOk(),
    })
    prepararPdf()
    renderApp('/facturas/FAC-2026-000007', USER)

    const detalle = await screen.findByRole('article', { name: 'Factura FAC-2026-000007' })
    expect(within(detalle).getByText(/Ana Pérez/)).toBeInTheDocument()
    expect(within(detalle).getByRole('button', { name: 'Descargar PDF' })).toBeInTheDocument()
    expect(within(detalle).getByRole('link', { name: 'Ver PDF en la nube' }))
      .toHaveAttribute('href', 'https://res.cloudinary.com/rln6jzqz/image/upload/v1/ferreteria/facturas/FAC-2026-000007.pdf')

    const vista = screen.getByRole('region', { name: 'Vista previa del PDF' })
    expect(within(vista).getByTitle('Vista previa del PDF de la factura FAC-2026-000007'))
      .toHaveAttribute('src', 'blob:factura')
    expect(srv.llamadasA('GET /api/facturas/FAC-2026-000007/pdf')).toHaveLength(1)
  })

  it('tiene un enlace para volver al listado', async () => {
    servidorFalso({
      'GET /api/facturas/FAC-2026-000007': json(200, emitida),
      'GET /api/facturas/FAC-2026-000007/pdf': pdfOk(),
    })
    prepararPdf()
    renderApp('/facturas/FAC-2026-000007', USER)
    expect(await screen.findByRole('link', { name: /Volver a facturas/ })).toHaveAttribute('href', '/facturas')
  })

  it('si el PDF falla, la tabla sigue visible y se explica el error', async () => {
    servidorFalso({
      'GET /api/facturas/FAC-2026-000007': json(200, emitida),
      'GET /api/facturas/FAC-2026-000007/pdf': json(500, { status: 500, mensaje: 'No se pudo generar el PDF', detalles: [] }),
    })
    renderApp('/facturas/FAC-2026-000007', USER)

    expect(await screen.findByRole('article', { name: 'Factura FAC-2026-000007' })).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo generar el PDF')
  })

  it('una factura inexistente muestra el mensaje del servidor', async () => {
    servidorFalso({
      'GET /api/facturas/FAC-2026-999999': json(404, { status: 404, mensaje: 'No existe la factura FAC-2026-999999', detalles: [] }),
    })
    renderApp('/facturas/FAC-2026-999999', USER)
    expect(await screen.findByRole('alert')).toHaveTextContent('No existe la factura FAC-2026-999999')
  })

  it('un USER no ve el botón de anular', async () => {
    servidorFalso({
      'GET /api/facturas/FAC-2026-000007': json(200, emitida),
      'GET /api/facturas/FAC-2026-000007/pdf': pdfOk(),
    })
    prepararPdf()
    renderApp('/facturas/FAC-2026-000007', USER)
    await screen.findByRole('article', { name: 'Factura FAC-2026-000007' })
    expect(screen.queryByRole('button', { name: 'Anular factura' })).not.toBeInTheDocument()
  })

  it('una factura anulada muestra quién, cuándo y el motivo, y no se puede anular otra vez', async () => {
    servidorFalso({
      'GET /api/facturas/FAC-2026-000007': json(200, anulada),
      'GET /api/facturas/FAC-2026-000007/pdf': pdfOk(),
    })
    prepararPdf()
    renderApp('/facturas/FAC-2026-000007', ADMIN)
    const detalle = await screen.findByRole('article', { name: 'Factura FAC-2026-000007' })
    expect(within(detalle).getByText('ANULADA')).toBeInTheDocument()
    expect(detalle).toHaveTextContent('Anulada por admin')
    expect(detalle).toHaveTextContent('Motivo: Error en el cobro')
    expect(screen.queryByRole('button', { name: 'Anular factura' })).not.toBeInTheDocument()
  })
})

describe('Factura: anulación (T3.5, solo ADMIN)', () => {
  it('anula con motivo, muestra la factura ANULADA y regenera la vista previa', async () => {
    const srv = servidorFalso({
      'GET /api/facturas/FAC-2026-000007': json(200, emitida),
      'GET /api/facturas/FAC-2026-000007/pdf': pdfOk(),
      'POST /api/facturas/FAC-2026-000007/anulacion': json(200, anulada),
    })
    prepararPdf()
    renderApp('/facturas/FAC-2026-000007', ADMIN)
    await userEvent.click(await screen.findByRole('button', { name: 'Anular factura' }))

    const form = screen.getByRole('form', { name: 'Anular FAC-2026-000007' })
    expect(form).toHaveTextContent('el stock de cada producto vuelve al inventario')
    await userEvent.type(within(form).getByLabelText('Motivo de la anulación'), '  Error en el cobro ')
    await userEvent.click(within(form).getByRole('button', { name: 'Anular factura' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Factura FAC-2026-000007 anulada')
    expect(srv.llamadasA('POST /api/facturas/FAC-2026-000007/anulacion')[0].cuerpo).toEqual({ motivo: 'Error en el cobro' })
    expect(screen.getByText('ANULADA')).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Anular FAC-2026-000007' })).not.toBeInTheDocument()
    await waitFor(() => expect(srv.llamadasA('GET /api/facturas/FAC-2026-000007/pdf')).toHaveLength(2))
  })

  it('un motivo de menos de 5 caracteres se marca y no se envía', async () => {
    const srv = servidorFalso({
      'GET /api/facturas/FAC-2026-000007': json(200, emitida),
      'GET /api/facturas/FAC-2026-000007/pdf': pdfOk(),
    })
    prepararPdf()
    renderApp('/facturas/FAC-2026-000007', ADMIN)
    await userEvent.click(await screen.findByRole('button', { name: 'Anular factura' }))
    const form = screen.getByRole('form', { name: 'Anular FAC-2026-000007' })
    await userEvent.type(within(form).getByLabelText('Motivo de la anulación'), 'abc')
    await userEvent.click(within(form).getByRole('button', { name: 'Anular factura' }))

    expect(within(form).getByLabelText('Motivo de la anulación')).toHaveAccessibleDescription('Escriba el motivo, entre 5 y 300 caracteres')
    expect(srv.llamadasA('POST /api/facturas/FAC-2026-000007/anulacion')).toHaveLength(0)
  })

  it('si otra persona ya la anuló, muestra el 409 del servidor', async () => {
    servidorFalso({
      'GET /api/facturas/FAC-2026-000007': json(200, emitida),
      'GET /api/facturas/FAC-2026-000007/pdf': pdfOk(),
      'POST /api/facturas/FAC-2026-000007/anulacion': json(409, { status: 409, mensaje: 'La factura FAC-2026-000007 ya está anulada', detalles: [] }),
    })
    prepararPdf()
    renderApp('/facturas/FAC-2026-000007', ADMIN)
    await userEvent.click(await screen.findByRole('button', { name: 'Anular factura' }))
    const form = screen.getByRole('form', { name: 'Anular FAC-2026-000007' })
    await userEvent.type(within(form).getByLabelText('Motivo de la anulación'), 'Error en el cobro')
    await userEvent.click(within(form).getByRole('button', { name: 'Anular factura' }))

    await waitFor(() => expect(within(form).getByRole('alert')).toHaveTextContent('ya está anulada'))
  })
})
