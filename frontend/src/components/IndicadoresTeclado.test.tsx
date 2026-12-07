/// <reference types="node" />
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { busqueda, json, producto, servidorFalso } from '../test/servidor'
import { renderApp, tokenDePrueba } from '../test/utilidades'

// Vitest no monta la hoja de estilos de la aplicación en jsdom.
const hoja = document.createElement('style')
function montarEstilos() {
  hoja.textContent = readFileSync('src/index.css', 'utf8')
  document.head.append(hoja)
}
afterEach(() => hoja.remove())

it.each(['/', '/perfil'])('distingue el foco de la marca de ruta actual en %s', async ruta => {
  servidorFalso({})
  renderApp(ruta, tokenDePrueba())
  montarEstilos()
  const actual = screen.getByRole('link', { current: 'page', hidden: true })
  actual.focus()
  expect(actual).toHaveFocus()
  expect(getComputedStyle(actual).outline).toContain('solid')
  expect(getComputedStyle(actual).boxShadow).toContain('inset')
})

it('mueve la marca de sugerencia sin desplazar el texto y elige la opción con Enter', async () => {
  servidorFalso({ 'GET /api/productos': json(200, busqueda([
    producto('MAR-01'), producto('MAR-02'),
  ])) })
  renderApp('/compras/nueva', tokenDePrueba({ roles: ['ADMIN'] }))
  const entrada = screen.getByRole('combobox', { name: 'Agregar producto a la compra' })
  await userEvent.type(entrada, 'mar')
  const primera = await screen.findByRole('option', { name: /MAR-01/ })
  const segunda = screen.getByRole('option', { name: /MAR-02/ })
  montarEstilos()
  const borde = (opcion: HTMLElement) => getComputedStyle(opcion).borderInlineStartColor
  expect(borde(primera)).not.toBe(borde(segunda))
  expect(getComputedStyle(segunda).borderInlineStart).toContain('2px solid')
  const marca = borde(primera)
  await userEvent.keyboard('{ArrowDown}')
  expect(entrada).toHaveFocus()
  expect(entrada).toHaveAttribute('aria-activedescendant', segunda.id)
  expect(segunda).toHaveAttribute('aria-selected', 'true')
  expect(borde(segunda)).toBe(marca)
  expect(borde(primera)).not.toBe(marca)
  await userEvent.keyboard('{Enter}')
  expect(screen.getByLabelText('Cantidad de MAR-02')).toBeInTheDocument()
})
