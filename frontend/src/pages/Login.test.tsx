import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/utilidades'
import { json, servidorFalso } from '../test/servidor'

const login = () => within(screen.getByRole('form', { name: 'Inicio de sesión' }))

describe('Login: acceso al registro público', () => {
  it('el enlace "Crear cuenta" lleva a /registro', async () => {
    renderApp('/login')

    await userEvent.click(screen.getByRole('link', { name: 'Crear cuenta' }))

    expect(screen.getByRole('form', { name: 'Crear cuenta' })).toBeInTheDocument()
  })

  it('tras crear la cuenta muestra el aviso y precarga el usuario', () => {
    renderApp('/login', undefined, { estado: { usuarioRegistrado: 'cajero2' } })

    expect(screen.getByRole('status')).toHaveTextContent('Cuenta creada. Ingresa con tu contraseña.')
    expect(login().getByLabelText('Usuario')).toHaveValue('cajero2')
  })

  it('tras crear la cuenta con correo pide verificarlo antes de ingresar', () => {
    renderApp('/login', undefined, { estado: { usuarioRegistrado: 'cajero2', verificacionPendiente: true } })

    expect(screen.getByRole('status'))
      .toHaveTextContent('Cuenta creada. Revisa tu correo y verifica la cuenta antes de ingresar.')
    expect(login().getByLabelText('Usuario')).toHaveValue('cajero2')
  })

  it('explica el 429 cuando el servidor limita los intentos', async () => {
    servidorFalso({ 'POST /api/auth/login': json(429, { error: 'Demasiadas solicitudes' }) })
    renderApp('/login')

    await userEvent.type(login().getByLabelText('Usuario'), 'cajero2')
    await userEvent.type(login().getByLabelText('Contraseña'), 'Clave2026x')
    await userEvent.click(login().getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Demasiados intentos. Espere un momento e intente de nuevo.')
  })
})
