import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

function abrir({ ocupado }: { ocupado?: boolean } = {}) {
  const onCerrar = vi.fn()
  render(
    <Modal titulo="Hacer administrador" onCerrar={onCerrar} ocupado={ocupado}>
      <button type="button">Primero</button>
      <button type="button">Último</button>
    </Modal>,
  )
  return { onCerrar }
}

describe('Modal', () => {
  it('expone un diálogo accesible y enfoca el primer control al abrir', () => {
    abrir()
    const dialogo = screen.getByRole('dialog', { name: 'Hacer administrador' })
    expect(dialogo).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByRole('button', { name: 'Primero' })).toHaveFocus()
  })

  it('cierra con Escape y con el clic en el fondo', async () => {
    const { onCerrar } = abrir()
    await userEvent.keyboard('{Escape}')
    expect(onCerrar).toHaveBeenCalledTimes(1)

    const fondo = screen.getByRole('dialog', { name: 'Hacer administrador' }).parentElement!
    await userEvent.click(fondo)
    expect(onCerrar).toHaveBeenCalledTimes(2)
  })

  it('no cierra con Escape ni con el fondo mientras está ocupado', async () => {
    const { onCerrar } = abrir({ ocupado: true })
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('dialog', { name: 'Hacer administrador' }).parentElement!)
    expect(onCerrar).not.toHaveBeenCalled()
  })

  it('atrapa el foco: Tab desde el último vuelve al primero', async () => {
    abrir()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Último' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Primero' })).toHaveFocus()
  })
})
