import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderApp } from '../test/utilidades'
import { json, servidorFalso } from '../test/servidor'

const registro = () => within(screen.getByRole('form', { name: 'Crear cuenta' }))

async function llenar(usuario: string, correo: string, clave: string, repetir = clave) {
  const escribir = async (campo: string, valor: string) => {
    if (valor) await userEvent.type(registro().getByLabelText(campo), valor)
  }
  await escribir('Usuario', usuario)
  await escribir('Correo electrónico', correo)
  await escribir('Contraseña', clave)
  await escribir('Repita la contraseña', repetir)
  await userEvent.click(registro().getByRole('button', { name: 'Crear cuenta' }))
}

describe('Registro público (HU-1)', () => {
  it('crea la cuenta por el registro público y vuelve al login con el usuario precargado', async () => {
    const srv = servidorFalso({
      'POST /api/auth/register': json(201, { id: 3, username: 'cajero2', emailVerificationRequired: true }),
    })
    renderApp('/registro')

    await llenar(' cajero2 ', ' Correo@Ejemplo.com ', 'Clave2026x')

    const login = await screen.findByRole('form', { name: 'Inicio de sesión' })
    expect(await screen.findByRole('status'))
      .toHaveTextContent('Cuenta creada. Revisa tu correo y verifica la cuenta antes de ingresar.')
    expect(within(login).getByLabelText('Usuario')).toHaveValue('cajero2')

    const llamada = srv.llamadasA('POST /api/auth/register')[0]
    expect(llamada.cuerpo).toEqual({ username: 'cajero2', password: 'Clave2026x', email: 'Correo@Ejemplo.com' })
    const cabeceras = (globalThis.fetch as unknown as { mock: { calls: [unknown, RequestInit][] } }).mock.calls
      .find(([url]) => String(url).endsWith('/auth/register'))![1].headers as Headers
    expect(cabeceras.get('Authorization')).toBeNull()
  })

  it('valida sin llamar al servidor: usuario, correo, contraseña y confirmación', async () => {
    const srv = servidorFalso({})
    renderApp('/registro')

    await llenar('ab', 'no-es-correo', 'abcdef', 'otra')

    expect(registro().getByLabelText('Usuario')).toHaveAccessibleDescription('Entre 3 y 50 caracteres')
    expect(registro().getByLabelText('Correo electrónico')).toHaveAccessibleDescription('Correo electrónico inválido')
    expect(registro().getByLabelText('Contraseña')).toHaveAccessibleDescription('Mínimo 8 caracteres, con letras y números')
    expect(registro().getByLabelText('Repita la contraseña')).toHaveAccessibleDescription('Las contraseñas no coinciden')
    expect(srv.llamadasA('POST /api/auth/register')).toHaveLength(0)
  })

  it('exige el correo electrónico', async () => {
    const srv = servidorFalso({})
    renderApp('/registro')

    await llenar('cajero2', '', 'Clave2026x')

    expect(registro().getByLabelText('Correo electrónico')).toHaveAccessibleDescription('El correo es obligatorio')
    expect(srv.llamadasA('POST /api/auth/register')).toHaveLength(0)
  })

  it('muestra el 409 de usuario repetido junto al campo usuario', async () => {
    servidorFalso({ 'POST /api/auth/register': json(409, { error: 'Ya existe un usuario con username: vendedor1' }) })
    renderApp('/registro')

    await llenar('vendedor1', 'correo@ejemplo.com', 'Clave2026x')

    expect(registro().getByLabelText('Usuario')).toHaveAccessibleDescription('Ya existe un usuario con username: vendedor1')
    expect(screen.getByRole('form', { name: 'Crear cuenta' })).toBeInTheDocument()
  })

  it('muestra el 409 de correo repetido junto al campo correo', async () => {
    servidorFalso({ 'POST /api/auth/register': json(409, { error: 'Ya existe un usuario con el correo: correo@ejemplo.com' }) })
    renderApp('/registro')

    await llenar('cajero2', 'correo@ejemplo.com', 'Clave2026x')

    expect(registro().getByLabelText('Correo electrónico'))
      .toHaveAccessibleDescription('Ya existe un usuario con el correo: correo@ejemplo.com')
    expect(screen.getByRole('form', { name: 'Crear cuenta' })).toBeInTheDocument()
  })

  it('explica el 429 cuando el servidor limita los intentos', async () => {
    servidorFalso({ 'POST /api/auth/register': json(429, { error: 'Demasiadas solicitudes' }) })
    renderApp('/registro')

    await llenar('cajero2', 'correo@ejemplo.com', 'Clave2026x')

    expect(await screen.findByRole('alert')).toHaveTextContent('Demasiadas solicitudes. Espere un momento e intente de nuevo.')
    expect(screen.getByRole('form', { name: 'Crear cuenta' })).toBeInTheDocument()
  })

  it('sube la foto a Cloudinary y la envía como imageUrl en el registro', async () => {
    vi.stubEnv('VITE_CLOUDINARY_CLOUD_NAME', 'demo')
    vi.stubEnv('VITE_CLOUDINARY_UPLOAD_PRESET', 'ferreteria_preset')
    const srv = servidorFalso({
      'POST /v1_1/demo/image/upload': json(200, {
        secure_url: 'https://res.cloudinary.com/demo/image/upload/avatar.png',
      }),
      'POST /api/auth/register': json(201, { id: 4, username: 'cajero2', emailVerificationRequired: true }),
    })
    renderApp('/registro')

    const foto = new File(['foto'], 'avatar.png', { type: 'image/png' })
    await userEvent.upload(registro().getByLabelText('Subir foto de perfil'), foto)
    await llenar('cajero2', 'correo@ejemplo.com', 'Clave2026x')

    await screen.findByRole('form', { name: 'Inicio de sesión' })
    expect(srv.llamadasA('POST /v1_1/demo/image/upload')).toHaveLength(1)
    expect(srv.llamadasA('POST /api/auth/register')[0].cuerpo).toMatchObject({
      username: 'cajero2',
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/avatar.png',
    })
  })

  it('rechaza una foto con formato no permitido sin llamar al servidor', async () => {
    const srv = servidorFalso({})
    renderApp('/registro')

    const archivo = new File(['nota'], 'nota.txt', { type: 'text/plain' })
    fireEvent.change(registro().getByLabelText('Subir foto de perfil'), { target: { files: [archivo] } })

    expect(screen.getByRole('alert')).toHaveTextContent('Formato no permitido; use JPG, PNG o WebP')
    expect(srv.llamadasDePantalla()).toHaveLength(0)
  })
})
