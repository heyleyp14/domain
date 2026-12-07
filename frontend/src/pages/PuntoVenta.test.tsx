import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ProductoResumenResponse } from '@/api/domain'
import { renderApp, tokenDePrueba } from '../test/utilidades'
import { json, pagina, producto, servidorFalso } from '../test/servidor'

const USER = tokenDePrueba({ sub: 'vendedor1', roles: ['USER'] })

const martillo = producto('MAR-01', {
  nombre: 'Martillo de uña',
  precioFinal: 29750.4,
  stock: 5,
})
const clavos = producto('CLA-01', { nombre: 'Clavos 2"', precioFinal: 1190.5, stock: 100 })
const agotado = producto('PIN-01', { nombre: 'Pintura blanca', stock: 0 })

function crearServidor(productos: ProductoResumenResponse[] = [martillo, clavos, agotado]) {
  return servidorFalso({
    'GET /api/productos': (url) => {
      const q = (url.searchParams.get('q') ?? '').trim().toLowerCase()
      const paginaPedida = Number(url.searchParams.get('pagina') ?? '1')
      const filtrados = q
        ? productos.filter(
            (p) =>
              p.codigo.toLowerCase().includes(q) || p.nombre.toLowerCase().includes(q),
          )
        : productos
      return json(200, {
        ...pagina('productos', filtrados),
        pagina: paginaPedida,
        total: filtrados.length,
        totalPaginas: Math.max(1, Math.ceil(filtrados.length / 20)),
        mensaje: null,
      })()
    },
  })
}

function fila(codigo: string) {
  return screen.getByText(codigo).closest('tr')!
}

describe('Vender: catálogo paginado (T3.4, RF-11, RF-12)', () => {
  it('lista los productos activos con su stock y ofrece la búsqueda', async () => {
    const srv = crearServidor()
    renderApp('/vender', USER)

    const tabla = await screen.findByRole('table', { name: 'Catálogo de productos' })
    expect(srv.llamadasA('GET /api/productos')[0].url.searchParams.get('soloActivos')).toBe('true')
    expect(srv.llamadasA('GET /api/productos')[0].url.searchParams.get('q')).toBeNull()
    expect(within(tabla).getByText('MAR-01')).toBeInTheDocument()
    expect(within(tabla).getByText('Martillo de uña')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre o código' })).toBeInTheDocument()
  })

  it('añade dos veces y muestra el total y las unidades en el carrito', async () => {
    crearServidor()
    renderApp('/vender', USER)
    const usu = userEvent.setup()

    await screen.findByText('MAR-01')
    const anadir = screen.getByRole('button', { name: 'Añadir MAR-01 al carrito' })
    await usu.click(anadir)
    expect(within(fila('MAR-01')).getByText('1')).toBeInTheDocument()
    await usu.click(anadir)
    expect(within(fila('MAR-01')).getByText('2')).toBeInTheDocument()

    const enlace = screen.getByRole('link', { name: /Ver carrito/ })
    expect(enlace).toHaveAccessibleName(/2 unidades/)
    expect(enlace).toHaveTextContent(/59\.501/)
  })

  it('quitar uno deshace un añadido accidental y devuelve el foco al añadir', async () => {
    crearServidor()
    renderApp('/vender', USER)
    const usu = userEvent.setup()

    await screen.findByText('MAR-01')
    const anadir = screen.getByRole('button', { name: 'Añadir MAR-01 al carrito' })
    await usu.click(anadir)
    await usu.click(anadir)

    await usu.click(screen.getByRole('button', { name: 'Quitar uno de MAR-01' }))
    expect(within(fila('MAR-01')).getByText('1')).toBeInTheDocument()
    await usu.click(screen.getByRole('button', { name: 'Quitar uno de MAR-01' }))
    expect(within(fila('MAR-01')).getByText('—')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Añadir MAR-01 al carrito' })).toHaveFocus()
  })

  it('deshabilita el producto agotado y explica el motivo en el nombre accesible', async () => {
    crearServidor()
    renderApp('/vender', USER)

    await screen.findByText('PIN-01')
    const boton = screen.getByRole('button', { name: 'Sin stock: PIN-01' })
    expect(boton).toBeDisabled()
    expect(boton).toHaveTextContent('Sin stock')
  })

  it('deshabilita el añadir al alcanzar el stock disponible', async () => {
    crearServidor()
    renderApp('/vender', USER)
    const usu = userEvent.setup()

    await screen.findByText('MAR-01')
    const anadir = screen.getByRole('button', { name: 'Añadir MAR-01 al carrito' })
    for (let i = 0; i < 5; i += 1) await usu.click(anadir)

    const maximo = screen.getByRole('button', { name: 'Máximo en carrito: MAR-01' })
    expect(maximo).toBeDisabled()
    expect(maximo).toHaveTextContent('Máximo')
  })

  it('filtra con debounce, reinicia la página y avisa cuando no hay resultados', async () => {
    const srv = crearServidor()
    renderApp('/vender?pagina=2', USER)
    const usu = userEvent.setup()

    await screen.findByText('MAR-01')
    const buscador = screen.getByRole('searchbox', { name: 'Buscar por nombre o código' })
    await usu.type(buscador, 'martillo')

    await waitFor(
      () => {
        const ultima = srv.llamadasA('GET /api/productos').at(-1)!
        expect(ultima.url.searchParams.get('q')).toBe('martillo')
        const paginaEnviada = ultima.url.searchParams.get('pagina')
        expect(paginaEnviada === null || paginaEnviada === '1').toBe(true)
      },
      { timeout: 2000 },
    )
    await waitFor(() => expect(screen.queryByText('CLA-01')).not.toBeInTheDocument())
    expect(screen.getByText('MAR-01')).toBeInTheDocument()

    await usu.clear(buscador)
    await usu.type(buscador, 'zzz')
    await screen.findByText('No se encontraron productos', {}, { timeout: 2000 })
    await usu.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }))
    await screen.findByText('MAR-01')
    expect(buscador).toHaveValue('')
  })

  it('añade con Enter cuando el texto coincide con un código', async () => {
    crearServidor()
    renderApp('/vender', USER)
    const usu = userEvent.setup()

    await screen.findByText('MAR-01')
    const buscador = screen.getByRole('searchbox', { name: 'Buscar por nombre o código' })
    await usu.type(buscador, 'MAR-01{Enter}')

    expect(screen.getByRole('link', { name: /Ver carrito/ })).toHaveAccessibleName(/1 unidad/)
  })

  it('anuncia los cambios del carrito en una región en vivo', async () => {
    crearServidor()
    renderApp('/vender', USER)
    const usu = userEvent.setup()

    await screen.findByText('MAR-01')
    await usu.click(screen.getByRole('button', { name: 'Añadir MAR-01 al carrito' }))

    const estados = screen
      .getAllByRole('status')
      .map((nodo) => nodo.textContent ?? '')
      .join(' ')
    expect(estados).toContain('Añadido MAR-01')
  })

  it('señala el stock bajo cuando el producto lo reporta', async () => {
    const bajo = producto('BAJ-01', { nombre: 'Taladro', stock: 2, stockBajo: true })
    crearServidor([bajo])
    renderApp('/vender', USER)

    const tabla = await screen.findByRole('table', { name: 'Catálogo de productos' })
    expect(within(tabla).getByText('Stock bajo')).toBeInTheDocument()
  })

  it('muestra "Sin stock" en vez de "Stock bajo" cuando no hay unidades', async () => {
    const agotado = producto('AGO-01', { nombre: 'Taladro', stock: 0, stockBajo: true })
    crearServidor([agotado])
    renderApp('/vender', USER)

    const tabla = await screen.findByRole('table', { name: 'Catálogo de productos' })
    const fila = within(tabla).getByText('AGO-01').closest('tr')!
    const celdaStock = within(fila).getByText('0').closest('td')!
    expect(within(celdaStock).getByText('Sin stock')).toBeInTheDocument()
    expect(within(celdaStock).queryByText('Stock bajo')).not.toBeInTheDocument()
  })

  it('usa una lista apilada en móvil y permite añadir desde ella', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((consulta: string) => ({
        matches: true,
        media: consulta,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    )
    crearServidor()
    renderApp('/vender', USER)
    const usu = userEvent.setup()

    const lista = await screen.findByRole('list', { name: 'Catálogo de productos' })
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(within(lista).getByText('MAR-01')).toBeInTheDocument()

    await usu.click(screen.getByRole('button', { name: 'Añadir MAR-01 al carrito' }))
    expect(screen.getByRole('link', { name: /Ver carrito/ })).toHaveAccessibleName(/1 unidad/)
  })

  it('pagina el catálogo y conserva el carrito al navegar', async () => {
    const srv = servidorFalso({
      'GET /api/productos': (url) => {
        const paginaPedida = Number(url.searchParams.get('pagina') ?? '1')
        return json(200, {
          ...pagina('productos', [martillo]),
          pagina: paginaPedida,
          total: 25,
          totalPaginas: 2,
          mensaje: null,
        })()
      },
    })
    renderApp('/vender', USER)
    const usu = userEvent.setup()

    expect(await screen.findByText('25 productos')).toBeInTheDocument()
    await usu.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(await screen.findByText('Página 2 de 2')).toBeInTheDocument()
    expect(srv.llamadasA('GET /api/productos').at(-1)!.url.searchParams.get('pagina')).toBe('2')

    await usu.click(screen.getByRole('button', { name: 'Anterior' }))
    await screen.findByText('Página 1 de 2')

    await usu.click(screen.getByRole('button', { name: 'Añadir MAR-01 al carrito' }))
    await usu.click(screen.getByRole('link', { name: /Ver carrito/ }))

    expect(await screen.findByRole('heading', { name: 'Carrito de venta' })).toBeInTheDocument()
    const carrito = screen.getByRole('table', { name: 'Carrito' })
    expect(within(carrito).getByText('MAR-01')).toBeInTheDocument()
  })
})
