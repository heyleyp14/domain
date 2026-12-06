import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { CompraResponse } from '../api/domain'
import { formatearPesos } from '../lib/formato'
import { hoyEnBogota, sumarDias } from '../lib/fecha'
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

const formulario = () => within(screen.getByRole('form', { name: 'Registrar compra' }))

async function prepararCompra() {
  await formulario().findByRole('option', { name: 'Ferremax' })
  await userEvent.selectOptions(formulario().getByLabelText('Proveedor'), 'Ferremax')
  await userEvent.type(formulario().getByRole('combobox', { name: 'Agregar producto a la compra' }), 'mar')
  await screen.findByRole('option', { name: /MAR-01/ })
  await userEvent.keyboard('{Enter}')
}

describe('Registrar compra: formulario (T3.6)', () => {
  it('registra la compra y vuelve al historial con el detalle', async () => {
    const srv = servidor({ 'POST /api/compras': json(201, compra) })
    renderApp('/compras/nueva', ADMIN)
    await prepararCompra()

    const cantidad = formulario().getByLabelText('Cantidad de MAR-01')
    await userEvent.clear(cantidad)
    await userEvent.type(cantidad, '5')
    await userEvent.type(formulario().getByLabelText('Precio de compra de MAR-01'), '18000,50')
    await userEvent.click(formulario().getByRole('button', { name: 'Confirmar compra' }))

    await waitFor(() => expect(srv.llamadasA('POST /api/compras')).toHaveLength(1))
    const aviso = await screen.findByRole('status')
    expect(aviso).toHaveTextContent('Compra CMP-000005 registrada: el stock de 1 producto aumentó')
    const peticion = srv.llamadasA('POST /api/compras')[0]
    expect(peticion.cuerpo).toEqual({
      proveedorId: 2,
      fecha: hoyEnBogota(),
      items: [{ codigo: 'MAR-01', cantidad: 5, precioCompra: 18000.5 }],
    })
    expect(screen.getByRole('region', { name: 'Compra CMP-000005' })).toBeInTheDocument()
  })

  it('usa la fecha de hoy en Bogotá', async () => {
    servidor()
    renderApp('/compras/nueva', ADMIN)

    expect(formulario().getByLabelText('Fecha de compra')).toHaveValue(hoyEnBogota())
  })

  it('valida la fecha futura, la cantidad y el precio', async () => {
    const srv = servidor()
    renderApp('/compras/nueva', ADMIN)
    await prepararCompra()

    const fecha = formulario().getByLabelText('Fecha de compra')
    await userEvent.clear(fecha)
    await userEvent.type(fecha, sumarDias(hoyEnBogota(), 1))
    const cantidad = formulario().getByLabelText('Cantidad de MAR-01')
    await userEvent.clear(cantidad)
    await userEvent.type(cantidad, '0')
    await userEvent.click(formulario().getByRole('button', { name: 'Confirmar compra' }))

    expect(await screen.findByText('La fecha no puede ser futura')).toBeInTheDocument()
    expect(screen.getByText('Entre 1 y 100000 unidades')).toBeInTheDocument()
    expect(screen.getByText('Escriba el precio')).toBeInTheDocument()
    expect(srv.llamadasA('POST /api/compras')).toHaveLength(0)
  })

  it('exige proveedor y al menos un producto', async () => {
    servidor()
    renderApp('/compras/nueva', ADMIN)

    await userEvent.click(formulario().getByRole('button', { name: 'Confirmar compra' }))

    expect(await screen.findByText('Seleccione el proveedor')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Agregue al menos un producto')
  })

  it('impide agregar dos veces el mismo producto', async () => {
    servidor()
    renderApp('/compras/nueva', ADMIN)
    await prepararCompra()

    await userEvent.type(formulario().getByRole('combobox', { name: 'Agregar producto a la compra' }), 'mar')
    await screen.findByRole('option', { name: /MAR-01/ })
    await userEvent.keyboard('{Enter}')

    expect(await screen.findByText('MAR-01 ya está en la compra: cambie su cantidad en la tabla.')).toBeInTheDocument()
  })

  it('muestra el error del servidor y conserva las líneas', async () => {
    servidor({
      'POST /api/compras': json(409, { status: 409, mensaje: 'El producto MAR-01 está desactivado', detalles: [] }),
    })
    renderApp('/compras/nueva', ADMIN)
    await prepararCompra()
    await userEvent.type(formulario().getByLabelText('Precio de compra de MAR-01'), '18000')
    await userEvent.click(formulario().getByRole('button', { name: 'Confirmar compra' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('El producto MAR-01 está desactivado')
    expect(formulario().getByLabelText('Cantidad de MAR-01')).toBeInTheDocument()
  })

  it('resume productos, unidades y total', async () => {
    servidor()
    renderApp('/compras/nueva', ADMIN)
    await prepararCompra()

    const cantidad = formulario().getByLabelText('Cantidad de MAR-01')
    await userEvent.clear(cantidad)
    await userEvent.type(cantidad, '3')
    await userEvent.type(formulario().getByLabelText('Precio de compra de MAR-01'), '18000')

    expect(screen.getByText('Productos diferentes').nextElementSibling).toHaveTextContent('1')
    expect(screen.getByText('Unidades totales').nextElementSibling).toHaveTextContent('3')
    expect(screen.getByText('Total de la compra').nextElementSibling?.textContent).toBe(formatearPesos(54000))
  })

  it('cancela y vuelve al historial', async () => {
    servidor()
    renderApp('/compras/nueva', ADMIN)

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(await screen.findByRole('heading', { name: 'Compras a proveedores' })).toBeInTheDocument()
  })
})
