import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { FacturaResponse } from '../api/domain'
import { useCarritoStore } from '../stores/useCarritoStore'
import { renderApp, tokenDePrueba } from '../test/utilidades'
import { json, pagina, producto, servidorFalso } from '../test/servidor'

const USER = tokenDePrueba({ sub: 'vendedor1', roles: ['USER'] })
const martillo = producto('MAR-01', { nombre: 'Martillo de uña', precioFinal: 29750.4, stock: 5 })
const clavos = producto('CLA-01', { nombre: 'Clavos 2"', precioFinal: 1190.5, stock: 100 })

const factura: FacturaResponse = {
  numero: 'FAC-2026-000042', fecha: '2026-10-30T20:15:00Z', estado: 'EMITIDA', clienteNombre: 'Ana Pérez',
  clienteDireccion: null, clienteTelefono: null, vendedor: 'vendedor1',
  lineas: [{ codigo: 'MAR-01', nombre: 'Martillo de uña', cantidad: 2, precioBase: 25000, aplicaIva: true, subtotal: 50000, iva: 9500, total: 59500 }],
  subtotal: 50000, iva: 9500, total: 59500, anuladaPor: null, anuladaEn: null, motivoAnulacion: null,
}

const carrito = () => within(screen.getByRole('table', { name: 'Carrito' }))

function llenar() {
  const { agregar } = useCarritoStore.getState()
  agregar(martillo)
  agregar(martillo)
  agregar(clavos)
}

const catalogo = { 'GET /api/productos': json(200, pagina('productos', [martillo])) }

describe('Carrito: líneas (T3.4, RF-11, RF-12, RF-13)', () => {
  it('muestra las líneas del store global con el total estimado', () => {
    llenar()
    servidorFalso({})
    renderApp('/carrito', USER)

    expect(carrito().getByText('MAR-01')).toBeInTheDocument()
    expect(carrito().getByText('CLA-01')).toBeInTheDocument()
    expect(carrito().getByLabelText('Cantidad de MAR-01')).toHaveValue(2)
    expect(screen.getAllByText('Total estimado')).toHaveLength(1)
    expect(screen.getByText('Total estimado').parentElement).toHaveTextContent('60.691,30')
    expect(screen.getByRole('heading', { name: 'Carrito de venta' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Añadir productos' })).toHaveAttribute('href', '/vender')
    expect(screen.getByRole('button', { name: 'Vaciar carrito' })).toBeInTheDocument()
    expect(screen.getByText('3 unidades en total')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Datos del cliente' })).toBeInTheDocument()
    expect(screen.getByText('El total oficial se calculará al confirmar la venta.')).toBeInTheDocument()
  })

  it('permite añadir la dirección de forma opcional', async () => {
    llenar()
    servidorFalso({})
    renderApp('/carrito', USER)

    expect(screen.queryByLabelText('Dirección (opcional)')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Añadir dirección (opcional)' }))
    const direccion = screen.getByLabelText('Dirección (opcional)')
    await userEvent.type(direccion, 'Calle 10 #5-20')
    expect(direccion).toHaveValue('Calle 10 #5-20')
  })

  it('ajusta cantidades sin pasar del stock y quita líneas', async () => {
    llenar()
    servidorFalso({})
    renderApp('/carrito', USER)

    await userEvent.click(carrito().getByRole('button', { name: 'Aumentar cantidad de MAR-01' }))
    expect(carrito().getByLabelText('Cantidad de MAR-01')).toHaveValue(3)
    await userEvent.click(carrito().getByRole('button', { name: 'Disminuir cantidad de MAR-01' }))
    expect(carrito().getByLabelText('Cantidad de MAR-01')).toHaveValue(2)

    const cantidad = carrito().getByLabelText('Cantidad de MAR-01')
    await userEvent.clear(cantidad)
    await userEvent.type(cantidad, '9')
    expect(cantidad).toHaveValue(5)

    await userEvent.click(carrito().getByRole('button', { name: 'Quitar CLA-01' }))
    expect(carrito().queryByText('CLA-01')).not.toBeInTheDocument()
  })

  it('pagina las líneas cuando hay más de una página', async () => {
    const { agregar } = useCarritoStore.getState()
    for (let i = 1; i <= 21; i++) agregar(producto(`P-${i}`, { nombre: `Producto ${i}`, stock: 10 }))
    servidorFalso({})
    renderApp('/carrito', USER)

    expect(within(screen.getByRole('navigation', { name: 'Paginación' })).getByText('21 líneas')).toBeInTheDocument()
    expect(carrito().queryByText('P-21')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(await screen.findByText('P-21')).toBeInTheDocument()
  })

  it('el carrito vacío invita a volver al catálogo', async () => {
    servidorFalso({})
    renderApp('/carrito', USER)
    expect(screen.getByText('El carrito está vacío')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver productos' })).toHaveAttribute('href', '/vender')
    expect(screen.queryByRole('button', { name: 'Confirmar venta' })).not.toBeInTheDocument()
  })

  it('limpiar el carrito pide confirmación y deja la venta sin confirmar', async () => {
    llenar()
    servidorFalso({})
    renderApp('/carrito', USER)

    await userEvent.click(screen.getByRole('button', { name: 'Vaciar carrito' }))
    const dialogo = screen.getByRole('alertdialog')
    expect(dialogo).toHaveTextContent('¿Vaciar el carrito?')
    expect(dialogo).toHaveTextContent('2 líneas (3 unidades)')
    expect(useCarritoStore.getState().lineas).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(useCarritoStore.getState().lineas).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Vaciar carrito' })).toHaveFocus()

    await userEvent.click(screen.getByRole('button', { name: 'Vaciar carrito' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sí, vaciar carrito' }))
    expect(screen.getByText('El carrito está vacío')).toBeInTheDocument()
    expect(useCarritoStore.getState().lineas).toHaveLength(0)
  })

  it('anuncia el cambio y mueve el foco al quitar una línea', async () => {
    llenar()
    servidorFalso({})
    renderApp('/carrito', USER)

    await userEvent.click(carrito().getByRole('button', { name: 'Quitar CLA-01' }))

    const aviso = screen.getByRole('status')
    expect(aviso).toHaveTextContent('Quitado CLA-01')
    expect(aviso).toHaveTextContent('Total estimado')
    expect(carrito().getByLabelText('Cantidad de MAR-01')).toHaveFocus()
  })

  it('en móvil muestra una lista apilada con los mismos controles', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((consulta: string) => ({
      matches: true,
      media: consulta,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })))
    llenar()
    servidorFalso({})
    renderApp('/carrito', USER)

    const lista = screen.getByRole('list', { name: 'Carrito' })
    expect(within(lista).getByText('MAR-01')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Carrito' })).not.toBeInTheDocument()

    await userEvent.click(within(lista).getByRole('button', { name: 'Aumentar cantidad de MAR-01' }))
    expect(within(lista).getByLabelText('Cantidad de MAR-01')).toHaveValue(3)
  })
})

describe('Carrito: confirmar la venta (T3.4, RF-10, RF-14, RF-15)', () => {
  it('envía la venta, muestra la factura y vacía el carrito', async () => {
    const srv = servidorFalso({ ...catalogo, 'POST /api/facturas': json(201, factura) })
    llenar()
    renderApp('/carrito', USER)
    await userEvent.type(screen.getByLabelText(/Nombre del cliente/), '  Ana Pérez ')
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar venta' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Venta registrada: factura FAC-2026-000042')
    expect(srv.llamadasA('POST /api/facturas')[0].cuerpo).toEqual({
      clienteNombre: 'Ana Pérez', clienteDireccion: null, clienteTelefono: null,
      items: [{ codigo: 'MAR-01', cantidad: 2 }, { codigo: 'CLA-01', cantidad: 1 }],
    })
    expect(useCarritoStore.getState().lineas).toHaveLength(0)
    expect(screen.getByRole('article', { name: 'Factura FAC-2026-000042' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Nueva venta' }))
    expect(await screen.findByRole('heading', { name: 'Vender' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Ver carrito/ })).toBeInTheDocument()
  })

  it('sin nombre del cliente marca el campo y no envía la venta', async () => {
    const srv = servidorFalso({ ...catalogo })
    llenar()
    renderApp('/carrito', USER)
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar venta' }))
    expect(screen.getByLabelText(/Nombre del cliente/)).toHaveAccessibleDescription('El nombre del cliente es obligatorio')
    expect(srv.llamadasA('POST /api/facturas')).toHaveLength(0)
  })

  it('un 400 del servidor sobre el cliente se marca en su campo', async () => {
    servidorFalso({
      ...catalogo,
      'POST /api/facturas': json(400, { status: 400, mensaje: 'El nombre del cliente debe tener entre 2 y 100 caracteres', detalles: [] }),
    })
    llenar()
    renderApp('/carrito', USER)
    await userEvent.type(screen.getByLabelText(/Nombre del cliente/), 'Ana')
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar venta' }))
    await waitFor(() =>
      expect(screen.getByLabelText(/Nombre del cliente/)).toHaveAccessibleDescription('El nombre del cliente debe tener entre 2 y 100 caracteres'))
  })

  it('el 409 de stock lista cada faltante y conserva el carrito', async () => {
    servidorFalso({
      ...catalogo,
      'POST /api/facturas': json(409, {
        status: 409, mensaje: 'Stock insuficiente para completar la venta',
        detalles: ['MAR-01 Martillo de uña (disponible 1, solicitado 2)', 'CLA-01 Clavos 2" (disponible 0, solicitado 1)'],
      }),
    })
    llenar()
    renderApp('/carrito', USER)
    await userEvent.type(screen.getByLabelText(/Nombre del cliente/), 'Ana')
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar venta' }))

    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('Stock insuficiente para completar la venta')
    expect(within(alerta).getAllByRole('listitem')).toHaveLength(2)
    expect(alerta).toHaveTextContent('MAR-01 Martillo de uña (disponible 1, solicitado 2)')
    expect(carrito().getByLabelText('Cantidad de MAR-01')).toHaveValue(2)
    expect(carrito().getByText('CLA-01')).toBeInTheDocument()
  })

  it('un doble clic en confirmar envía la venta una sola vez', async () => {
    let responder: (r: Response) => void = () => {}
    const srv = servidorFalso({ ...catalogo, 'POST /api/facturas': () => new Promise<Response>(r => { responder = r }) })
    llenar()
    renderApp('/carrito', USER)
    await userEvent.type(screen.getByLabelText(/Nombre del cliente/), 'Ana')
    await userEvent.dblClick(screen.getByRole('button', { name: 'Confirmar venta' }))

    expect(screen.getByRole('button', { name: 'Registrando venta...' })).toBeDisabled()
    expect(srv.llamadasA('POST /api/facturas')).toHaveLength(1)
    responder(new Response(JSON.stringify(factura), { status: 201 }))
    expect(await screen.findByRole('status')).toHaveTextContent('FAC-2026-000042')
  })
})
