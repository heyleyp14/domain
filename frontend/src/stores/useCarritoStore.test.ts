import { describe, expect, it } from 'vitest'
import { producto } from '../test/servidor'
import { useCarritoStore } from './useCarritoStore'

const martillo = producto('MAR-01', { nombre: 'Martillo de uña', stock: 5 })
const guardado = () => JSON.parse(sessionStorage.getItem('ferreteria-carrito')!)

describe('useCarritoStore: persistencia (RF-11)', () => {
  it('guarda las líneas y el cliente en sessionStorage, sin las acciones', () => {
    const { agregar, cambiarCliente } = useCarritoStore.getState()
    agregar(martillo)
    agregar(martillo)
    cambiarCliente('clienteNombre', 'Ana Pérez')

    const estado = guardado().state
    expect(estado.lineas).toHaveLength(1)
    expect(estado.lineas[0].cantidad).toBe(2)
    expect(estado.lineas[0].producto.codigo).toBe('MAR-01')
    expect(estado.cliente.clienteNombre).toBe('Ana Pérez')
    expect(estado.agregar).toBeUndefined()
    expect(guardado().version).toBe(1)
  })

  it('rehidrata el carrito guardado, como tras recargar la pestaña', async () => {
    sessionStorage.setItem('ferreteria-carrito', JSON.stringify({
      version: 1,
      state: {
        lineas: [{ producto: martillo, cantidad: 3 }],
        cliente: { clienteNombre: 'Beto', clienteDireccion: '', clienteTelefono: '' },
      },
    }))

    await useCarritoStore.persist.rehydrate()

    expect(useCarritoStore.getState().lineas).toHaveLength(1)
    expect(useCarritoStore.getState().lineas[0].cantidad).toBe(3)
    expect(useCarritoStore.getState().cliente.clienteNombre).toBe('Beto')
  })

  it('reiniciar deja vacío también lo persistido', () => {
    const { agregar, reiniciar } = useCarritoStore.getState()
    agregar(martillo)
    reiniciar()

    expect(guardado().state.lineas).toEqual([])
    expect(guardado().state.cliente.clienteNombre).toBe('')
  })

  it('no agrega productos inactivos ni sin stock', () => {
    const { agregar } = useCarritoStore.getState()
    agregar(producto('INA-01', { activo: false }))
    agregar(producto('SIN-01', { stock: 0 }))

    expect(useCarritoStore.getState().lineas).toHaveLength(0)
  })
})
