import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { ProductoResponse } from '@/api/domain'
import { CANTIDAD_MAXIMA, limiteDe, type LineaCarrito } from '@/lib/carrito'
import type { CampoCliente, FormCliente } from '@/lib/validacion'

export const CLIENTE_VACIO: FormCliente = { clienteNombre: '', clienteDireccion: '', clienteTelefono: '' }

/** What survives a reload: the lines and the customer, never the actions. */
interface CarritoPersistido {
  lineas: LineaCarrito[]
  cliente: FormCliente
}

interface CarritoState extends CarritoPersistido {
  agregar: (producto: ProductoResponse) => void
  ajustar: (codigo: string, delta: number) => void
  fijarCantidad: (codigo: string, cantidad: number) => void
  quitar: (codigo: string) => void
  vaciar: () => void
  cambiarCliente: (campo: CampoCliente, valor: string) => void
  /** Leaves the cart and the customer ready for the next sale. */
  reiniciar: () => void
}

const acotar = (cantidad: number, producto: ProductoResponse) =>
  Math.min(limiteDe(producto), Math.max(1, Math.trunc(cantidad) || 1))

/**
 * Global cart (Zustand): the catalog on `/vender` adds lines, the cart page reads and edits them, and
 * both survive navigation. `persist` keeps the sale in `sessionStorage`, so an accidental reload in the
 * same tab does not lose it; a new tab or closing the browser starts clean.
 */
export const useCarritoStore = create<CarritoState>()(
  persist(
    set => ({
      lineas: [],
      cliente: CLIENTE_VACIO,

      agregar: producto => set(estado => {
        if (!producto.activo || producto.stock <= 0) return estado
        const limite = Math.min(CANTIDAD_MAXIMA, producto.stock)
        const existente = estado.lineas.find(l => l.producto.codigo === producto.codigo)
        if (!existente) return { lineas: [...estado.lineas, { producto, cantidad: 1 }] }
        const cantidad = Math.min(limite, existente.cantidad + 1)
        return { lineas: estado.lineas.map(l => l.producto.codigo === producto.codigo ? { ...l, cantidad } : l) }
      }),

      ajustar: (codigo, delta) => set(estado => ({
        lineas: estado.lineas.map(l => l.producto.codigo === codigo
          ? { ...l, cantidad: acotar(l.cantidad + delta, l.producto) }
          : l),
      })),

      fijarCantidad: (codigo, cantidad) => set(estado => ({
        lineas: estado.lineas.map(l => l.producto.codigo === codigo
          ? { ...l, cantidad: acotar(cantidad, l.producto) }
          : l),
      })),

      quitar: codigo => set(estado => ({ lineas: estado.lineas.filter(l => l.producto.codigo !== codigo) })),

      vaciar: () => set({ lineas: [] }),

      cambiarCliente: (campo, valor) => set(estado => ({ cliente: { ...estado.cliente, [campo]: valor } })),

      reiniciar: () => set({ lineas: [], cliente: CLIENTE_VACIO }),
    }),
    {
      name: 'ferreteria-carrito',
      version: 1,
      storage: createJSONStorage(() => sessionStorage),
      partialize: estado => ({ lineas: estado.lineas, cliente: estado.cliente }),
    },
  ),
)
