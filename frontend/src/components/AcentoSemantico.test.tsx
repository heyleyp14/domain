/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { screen, within } from '@testing-library/react'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { formatearPesos } from '@/lib/formato'
import { json, pagina, servidorFalso } from '@/test/servidor'
import { renderApp, tokenDePrueba } from '@/test/utilidades'

const hoja = document.createElement('style')
beforeAll(() => {
  hoja.textContent = readFileSync('src/index.css', 'utf8')
  document.head.append(hoja)
})
afterAll(() => hoja.remove())

it.each([
  ['/login', 'Crear cuenta', '/registro'],
  ['/registro', 'Iniciar sesión', '/login'],
])('subraya en reposo el enlace de %s a la otra pantalla', (ruta, nombre, destino) => {
  renderApp(ruta)
  const enlace = screen.getByRole('link', { name: nombre })
  expect(enlace).toHaveAttribute('href', destino)
  expect(getComputedStyle(enlace).textDecoration).toContain('underline')
})

it('muestra las iniciales sin degradado cuando no hay foto de perfil', () => {
  servidorFalso({})
  renderApp('/perfil', tokenDePrueba())
  const iniciales = within(screen.getByRole('link', { name: /vendedor1/i })).getByText('VE')
  expect(getComputedStyle(iniciales.parentElement!).backgroundImage).toBe('none')
})

it('reserva el morado para el rol ADMIN y no presenta USER como un estado positivo', () => {
  servidorFalso({})
  renderApp('/perfil', tokenDePrueba({ roles: ['USER', 'ADMIN'] }))
  expect(screen.getByText('ADMIN')).toHaveClass('bg-[var(--pill-info-bg)]', 'text-[var(--pill-info-ink)]')
  expect(screen.getByText('USER')).toHaveClass('bg-[var(--pill-neutral-bg)]', 'text-[var(--pill-neutral-ink)]')
})

it('muestra la ausencia de importe en neutro y conserva el acento si el total recibido es cero', async () => {
  servidorFalso({
    'GET /api/compras/resumen': json(200, { comprasRegistradas: 0, comprasDelMes: 0, totalDelMes: 0 }),
    'GET /api/compras': json(200, pagina('compras', [])),
    'GET /api/productos': json(200, pagina('productos', [])),
    'GET /api/proveedores': json(200, pagina('proveedores', [])),
  })
  renderApp('/compras', tokenDePrueba({ roles: ['ADMIN'] }))
  const tarjeta = within(screen.getByText('Total comprado este mes').parentElement!)
  expect(tarjeta.getByText('—')).toHaveClass('text-muted-foreground')
  expect(await tarjeta.findByText(formatearPesos(0), { normalizer: texto => texto })).toHaveClass('text-[var(--hue)]')
})
