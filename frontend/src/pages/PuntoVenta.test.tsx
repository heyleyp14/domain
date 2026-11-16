import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp, tokenDePrueba } from '../test/utilidades'
import { json, pagina, producto, servidorFalso } from '../test/servidor'

const USER = tokenDePrueba({ sub: 'vendedor1', roles: ['USER'] })
const martillo = producto('MAR-01', { nombre: 'Martillo de uña', precioFinal: 29750.4, stock: 5 })
const clavos = producto('CLA-01', { nombre: 'Clavos 2"', precioFinal: 1190.5, stock: 100 })
const agotado = producto('PIN-01', { nombre: 'Pintura blanca', stock: 0 })

const fila = (codigo: string) => screen.getByText(codigo).closest('tr')!

function servidor(extra = {}) {
  return servidorFalso({
    'GET /api/productos': url => {
      const paginaPedida = Number(url.searchParams.get('pagina') ?? '1')
      const todos = [martillo, clavos, agotado]
      return json(200, { ...pagina('productos', todos), pagina: paginaPedida, mensaje: null })()
    },
    ...extra,
  })
}

describe('Vender: catálogo paginado (T3.4, RF-11, RF-12)', () => {
  it('lista todos los productos activos con su stock y sin buscador', async () => {
    const srv = servidor()
    renderApp('/vender', USER)

    expect(await screen.findByRole('table', { name: 'Catálogo de productos' })).toBeInTheDocument()
    expect(srv.llamadasA('GET /api/productos')[0].url.searchParams.get('soloActivos')).toBe('true')
    expect(srv.llamadasA('GET /api/productos')[0].url.searchParams.get('q')).toBeNull()
    expect(fila('MAR-01')).toHaveTextContent('Martillo de uña')
    expect(fila('MAR-01')).toHaveTextContent('5')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('Añadir agrega al carrito global y lo refleja en la fila y en el contador', async () => {
    servidor()
    renderApp('/vender', USER)
    const boton = await screen.findByRole('button', { name: 'Añadir MAR-01 al carrito' })

    await userEvent.click(boton)
    expect(within(fila('MAR-01')).getByText('1')).toBeInTheDocument()

    await userEvent.click(boton)
    expect(within(fila('MAR-01')).getByText('2')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Ver carrito \(2\)/ })).toBeInTheDocument()
  })

  it('un producto sin stock no se puede añadir', async () => {
    servidor()
    renderApp('/vender', USER)
    const boton = await screen.findByRole('button', { name: 'Añadir PIN-01 al carrito' })
    expect(boton).toBeDisabled()
    expect(boton).toHaveTextContent('Sin stock')
  })

  it('al llegar al stock del producto el botón queda en Máximo', async () => {
    servidor()
    renderApp('/vender', USER)
    const boton = await screen.findByRole('button', { name: 'Añadir MAR-01 al carrito' })
    for (let i = 0; i < 5; i++) await userEvent.click(boton)

    expect(boton).toBeDisabled()
    expect(boton).toHaveTextContent('Máximo')
  })

  it('pagina el catálogo con el total del servidor', async () => {
    const srv = servidorFalso({
      'GET /api/productos': url => {
        const paginaPedida = Number(url.searchParams.get('pagina') ?? '1')
        return respuestaPaginada(paginaPedida)
      },
    })
    renderApp('/vender', USER)
    await screen.findByRole('table', { name: 'Catálogo de productos' })
    expect(screen.getByText('25 productos')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))

    await waitFor(() => expect(srv.llamadasA('GET /api/productos').at(-1)!.url.searchParams.get('pagina')).toBe('2'))
    expect(screen.getByText('Página 2 de 2')).toBeInTheDocument()
  })

  it('el carrito sobrevive a la navegación entre Vender y Carrito', async () => {
    const srv = servidor()
    renderApp('/vender', USER)
    await userEvent.click(await screen.findByRole('button', { name: 'Añadir MAR-01 al carrito' }))

    await userEvent.click(screen.getByRole('link', { name: /Ver carrito \(1\)/ }))

    expect(await screen.findByRole('heading', { name: 'Carrito' })).toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: 'Carrito' })).getByText('MAR-01')).toBeInTheDocument()
    expect(srv.llamadasA('POST /api/facturas')).toHaveLength(0)
  })
})

function respuestaPaginada(paginaPedida: number) {
  return new Response(JSON.stringify({
    ...pagina('productos', [martillo]), pagina: paginaPedida, total: 25, totalPaginas: 2, mensaje: null,
  }), { status: 200, headers: { 'Content-Type': 'application/json' } })
}
