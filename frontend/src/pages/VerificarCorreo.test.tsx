import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/utilidades'
import { json, servidorFalso } from '../test/servidor'

describe('Verificación de correo (S4, S5, S8)', () => {
  it('verifica el token del enlace y muestra el mensaje del servidor', async () => {
    const srv = servidorFalso({
      'GET /api/auth/verify-email': json(200, { mensaje: 'Correo verificado correctamente' }),
    })
    renderApp('/verificar-correo?token=abc123')

    expect(await screen.findByText('Correo verificado correctamente')).toBeInTheDocument()
    const llamada = srv.llamadasA('GET /api/auth/verify-email')[0]
    expect(llamada.url.searchParams.get('token')).toBe('abc123')
    const cabeceras = (globalThis.fetch as unknown as { mock: { calls: [unknown, RequestInit][] } }).mock.calls
      .find(([url]) => String(url).includes('/auth/verify-email'))![1].headers as Headers
    expect(cabeceras.get('Authorization')).toBeNull()
  })

  it('sin token explica que el enlace no es válido y ofrece reenviar', () => {
    const srv = servidorFalso({})
    renderApp('/verificar-correo')

    expect(screen.getByRole('alert')).toHaveTextContent('El enlace de verificación no es válido o ya venció')
    expect(screen.getByRole('form', { name: 'Reenviar verificación' })).toBeInTheDocument()
    expect(srv.llamadasA('GET /api/auth/verify-email')).toHaveLength(0)
  })

  it('muestra el 400 del token vencido y permite pedir otro correo', async () => {
    const srv = servidorFalso({
      'GET /api/auth/verify-email': json(400, { error: 'El enlace de verificación no es válido o ya venció' }),
      'POST /api/auth/resend-verification': () => new Response(null, { status: 202 }),
    })
    renderApp('/verificar-correo?token=vencido')

    expect(await screen.findByRole('alert')).toHaveTextContent('El enlace de verificación no es válido o ya venció')
    await userEvent.type(screen.getByLabelText('Usuario'), 'cajero2')
    await userEvent.click(screen.getByRole('button', { name: 'Reenviar correo' }))

    expect(await screen.findByRole('status'))
      .toHaveTextContent('Si la cuenta existe y no está verificada, enviamos un nuevo correo.')
    expect(srv.llamadasA('POST /api/auth/resend-verification')[0].cuerpo).toEqual({ username: 'cajero2' })
  })

  it('explica el 429 al reenviar', async () => {
    servidorFalso({
      'GET /api/auth/verify-email': json(400, { error: 'El enlace de verificación no es válido o ya venció' }),
      'POST /api/auth/resend-verification': json(429, { error: 'Demasiadas solicitudes' }),
    })
    renderApp('/verificar-correo?token=vencido')

    await screen.findByText('El enlace de verificación no es válido o ya venció')
    await userEvent.type(screen.getByLabelText('Usuario'), 'cajero2')
    await userEvent.click(screen.getByRole('button', { name: 'Reenviar correo' }))

    expect(await screen.findByText('Demasiadas solicitudes. Espere un momento e intente de nuevo.')).toBeInTheDocument()
  })
})
