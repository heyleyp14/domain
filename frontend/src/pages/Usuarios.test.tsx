import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { UserResponse } from '../api/auth'
import { renderApp, respuestaJson, tokenDePrueba } from '../test/utilidades'
import { json, pagina, servidorFalso } from '../test/servidor'

const ADMIN = tokenDePrueba({ sub: 'admin', roles: ['USER', 'ADMIN'] })
const FOTO_ADMIN = 'https://res.cloudinary.com/rln6jzqz/image/upload/v1/ferreteria/usuarios/admin.jpg'
const usuarios: UserResponse[] = [
  { id: 1, username: 'admin', roles: ['ADMIN', 'USER'], imageUrl: FOTO_ADMIN },
  { id: 2, username: 'vendedor1', roles: ['USER'], imageUrl: null },
]

type Manejador = (url: URL, init: RequestInit) => Response | Promise<Response>

function servidor(
  { correoAdmin = 'admin@ferreteria.test', extra = {} }:
  { correoAdmin?: string | null; extra?: Record<string, Manejador> } = {},
) {
  let lista = usuarios
  const srv = servidorFalso({
    'GET /api/auth/me': json(200, {
      id: 1,
      username: 'admin',
      roles: ['ADMIN', 'USER'],
      imageUrl: FOTO_ADMIN,
      email: correoAdmin,
      emailVerified: correoAdmin !== null,
    }),
    'GET /api/auth/users': () => json(200, pagina('usuarios', lista))(),
    'POST /api/auth/users/2/role-challenge': json(202, {
      emailEnmascarado: 'a***n@ferreteria.test',
      expiresInMinutes: 10,
    }),
    'POST /api/auth/users/2/roles': (_url, init) => {
      const cuerpo = JSON.parse(String(init.body)) as { role?: string; code?: string }
      if (cuerpo.code !== '123456') return respuestaJson(400, { error: 'Código inválido o expirado' })
      lista = lista.map(u => (u.id === 2 ? { ...u, roles: ['USER', 'ADMIN'] } : u))
      return new Response(null, { status: 204 })
    },
    ...extra,
  })
  return srv
}

const crear = () => within(screen.getByRole('form', { name: 'Crear usuario' }))

async function llenar(usuario: string, clave: string, repetir = clave, correo = '') {
  await userEvent.type(crear().getByLabelText('Usuario'), usuario)
  if (correo) await userEvent.type(crear().getByLabelText('Correo electrónico'), correo)
  await userEvent.type(crear().getByLabelText('Contraseña'), clave)
  await userEvent.type(crear().getByLabelText('Repita la contraseña'), repetir)
  await userEvent.click(crear().getByRole('button', { name: 'Crear usuario' }))
}

/** Opens the promotion modal from the row of vendedor1. */
async function abrirPromocion() {
  const tabla = await screen.findByRole('table', { name: 'Usuarios registrados' })
  const fila = within(tabla).getByText('vendedor1').closest('tr')!
  await userEvent.click(within(fila).getByRole('button', { name: 'Hacer administrador' }))
  return screen.getByRole('dialog', { name: /¿Hacer administrador a vendedor1\?/ })
}

describe('Usuarios (T3.9, HU-1, HU-3)', () => {
  it('lista los usuarios con sus roles y marca al usuario actual', async () => {
    servidor()
    renderApp('/usuarios', ADMIN)
    const tabla = await screen.findByRole('table', { name: 'Usuarios registrados' })
    const admin = within(tabla).getByText(/^admin/).closest('tr')!
    expect(admin).toHaveTextContent('admin (usted)')
    expect(within(admin).getByText('ADMIN')).toBeInTheDocument()
    expect(within(admin).queryByRole('button', { name: 'Hacer administrador' })).not.toBeInTheDocument()
    expect(admin.querySelector('img')).toHaveAttribute('src', FOTO_ADMIN)
    const vendedor = within(tabla).getByText('vendedor1').closest('tr')!
    expect(within(vendedor).queryByText('ADMIN')).not.toBeInTheDocument()
    expect(within(vendedor).getByText(/^v$/i)).toBeInTheDocument()
  })

  it('filtra por rol y usuario en el servidor', async () => {
    const srv = servidor()
    renderApp('/usuarios', ADMIN)
    await screen.findByRole('table', { name: 'Usuarios registrados' })

    await userEvent.selectOptions(screen.getByLabelText('Rol'), 'USER')
    await waitFor(() => expect(srv.llamadasA('GET /api/auth/users').at(-1)!.url.searchParams.get('rol')).toBe('USER'))

    await userEvent.type(screen.getByLabelText('Buscar usuario'), 'admin')
    await waitFor(() => expect(srv.llamadasA('GET /api/auth/users').at(-1)!.url.searchParams.get('q')).toBe('admin'))
  })

  it('crea un usuario desde el panel con el endpoint de admin y sin correo', async () => {
    const srv = servidor({ extra: { 'POST /api/auth/users': json(201, { id: 3, username: 'cajero2' }) } })
    renderApp('/usuarios', ADMIN)
    await screen.findByRole('table', { name: 'Usuarios registrados' })
    await userEvent.click(screen.getByRole('button', { name: '+ Crear usuario' }))
    await screen.findByRole('form', { name: 'Crear usuario' })
    await llenar(' cajero2 ', 'Clave2026x')

    expect(await screen.findByRole('status')).toHaveTextContent('Usuario cajero2 creado con el rol USER')
    const alta = srv.llamadasA('POST /api/auth/users')[0]
    expect(alta.cuerpo).toEqual({ username: 'cajero2', password: 'Clave2026x' })
    await waitFor(() => expect(srv.llamadasA('GET /api/auth/users').length).toBeGreaterThanOrEqual(2))
    expect(screen.getByRole('heading', { name: 'Usuarios' })).toBeInTheDocument()
  })

  it('exige 8 caracteres con letras y números aunque AuthCore acepte 6 (D2), y que las claves coincidan', async () => {
    const srv = servidor()
    renderApp('/usuarios/nuevo', ADMIN)
    await screen.findByRole('form', { name: 'Crear usuario' })
    await llenar('cajero2', 'abcdef', 'otra')
    expect(crear().getByLabelText('Contraseña')).toHaveAccessibleDescription('Mínimo 8 caracteres, con letras y números')
    expect(crear().getByLabelText('Repita la contraseña')).toHaveAccessibleDescription('Las contraseñas no coinciden')

    await userEvent.clear(crear().getByLabelText('Contraseña'))
    await userEvent.type(crear().getByLabelText('Contraseña'), 'solamenteletras')
    await userEvent.click(crear().getByRole('button', { name: 'Crear usuario' }))
    expect(crear().getByLabelText('Contraseña')).toHaveAccessibleDescription('Mínimo 8 caracteres, con letras y números')
    expect(srv.llamadasA('POST /api/auth/users')).toHaveLength(0)
  })

  it('valida el correo solo cuando se escribe: vacío es válido, inválido no', async () => {
    const srv = servidor()
    renderApp('/usuarios/nuevo', ADMIN)
    await screen.findByRole('form', { name: 'Crear usuario' })

    await llenar('cajero2', 'Clave2026x', 'Clave2026x', 'no-es-correo')

    expect(crear().getByLabelText('Correo electrónico'))
      .toHaveAccessibleDescription('Correo electrónico inválido')
    expect(srv.llamadasA('POST /api/auth/users')).toHaveLength(0)
  })

  it('envía el correo opcional y la foto al alta desde el panel', async () => {
    vi.stubEnv('VITE_CLOUDINARY_CLOUD_NAME', 'demo')
    vi.stubEnv('VITE_CLOUDINARY_UPLOAD_PRESET', 'ferreteria_preset')
    const srv = servidor({
      extra: {
        'POST /v1_1/demo/image/upload': json(200, {
          secure_url: 'https://res.cloudinary.com/demo/image/upload/avatar.png',
        }),
        'POST /api/auth/users': json(201, { id: 4, username: 'cajero2', emailVerificationRequired: true }),
      },
    })
    renderApp('/usuarios/nuevo', ADMIN)
    await screen.findByRole('form', { name: 'Crear usuario' })

    const foto = new File(['foto'], 'avatar.png', { type: 'image/png' })
    await userEvent.upload(crear().getByLabelText('Subir foto de perfil'), foto)
    await llenar('cajero2', 'Clave2026x', 'Clave2026x', 'cajero2@ejemplo.com')

    await waitFor(() => expect(srv.llamadasA('POST /api/auth/users')).toHaveLength(1))
    expect(srv.llamadasA('POST /api/auth/users')[0].cuerpo).toEqual({
      username: 'cajero2',
      password: 'Clave2026x',
      email: 'cajero2@ejemplo.com',
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/avatar.png',
    })
  })

  it('el 409 de usuario repetido aparece junto al campo usuario', async () => {
    servidor({ extra: { 'POST /api/auth/users': json(409, { error: 'Ya existe un usuario con username: vendedor1' }) } })
    renderApp('/usuarios/nuevo', ADMIN)
    await screen.findByRole('form', { name: 'Crear usuario' })
    await llenar('vendedor1', 'Clave2026x')
    await waitFor(() =>
      expect(crear().getByLabelText('Usuario')).toHaveAccessibleDescription('Ya existe un usuario con username: vendedor1'))
  })

  it('promueve a administrador: pide contraseña, envía el código y canjea el código de 6 dígitos', async () => {
    const srv = servidor()
    renderApp('/usuarios', ADMIN)
    const dialogo = await abrirPromocion()

    expect(dialogo).toHaveTextContent('AuthCore no permite quitar un rol después')
    // El correo del admin se muestra enmascarado cuando /me ya lo trajo.
    expect(await within(dialogo).findByText(/a\*+n@ferreteria\.test/)).toBeInTheDocument()

    const enviar = within(dialogo).getByRole('button', { name: 'Enviar código' })
    expect(enviar).toBeDisabled()
    await userEvent.type(within(dialogo).getByLabelText('Contraseña de administrador'), 'ClaveAdmin1')
    await waitFor(() => expect(enviar).toBeEnabled())
    await userEvent.click(enviar)

    const codigo = await within(dialogo).findByLabelText('Código de confirmación')
    expect(within(dialogo).getByText(/a\*\*\*n@ferreteria\.test/)).toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: /Reenviar código/ })).toBeDisabled()

    await userEvent.type(codigo, '12ab3456')
    expect(codigo).toHaveValue('123456')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar promoción' }))

    expect(await screen.findByRole('status')).toHaveTextContent('vendedor1 ahora es administrador')
    expect(srv.llamadasA('POST /api/auth/users/2/role-challenge')[0].cuerpo).toEqual({ password: 'ClaveAdmin1' })
    expect(srv.llamadasA('POST /api/auth/users/2/roles')[0].cuerpo).toEqual({ role: 'ADMIN', code: '123456' })
    await waitFor(() =>
      expect(within(screen.getByText('vendedor1').closest('tr')!).getByText('ADMIN')).toBeInTheDocument())
  })

  it('muestra en línea el 401 de contraseña equivocada sin cerrar la sesión', async () => {
    const srv = servidor({
      extra: {
        'POST /api/auth/users/2/role-challenge': json(401, { error: 'Contraseña incorrecta' }),
      },
    })
    renderApp('/usuarios', ADMIN)
    const dialogo = await abrirPromocion()

    await userEvent.type(within(dialogo).getByLabelText('Contraseña de administrador'), 'mala-clave')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Enviar código' }))

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('La contraseña no es correcta.')
    // La sesión sigue viva: el diálogo y la pantalla no desaparecen.
    expect(screen.getByRole('dialog', { name: /¿Hacer administrador a vendedor1\?/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Usuarios' })).toBeInTheDocument()
    expect(srv.llamadasA('POST /api/auth/users/2/roles')).toHaveLength(0)
  })

  it('sin correo del admin muestra el aviso de configuración y deshabilita el envío', async () => {
    servidor({ correoAdmin: null })
    renderApp('/usuarios', ADMIN)
    const dialogo = await abrirPromocion()

    const aviso = within(dialogo).getByRole('alert')
    expect(aviso).toHaveTextContent('ADMIN_EMAIL')
    expect(aviso).toHaveTextContent('SMTP')

    const enviar = within(dialogo).getByRole('button', { name: 'Enviar código' })
    await userEvent.type(within(dialogo).getByLabelText('Contraseña de administrador'), 'ClaveAdmin1')
    expect(enviar).toBeDisabled()
  })

  it('cierra el modal con Escape y con Cancelar sin enviar nada', async () => {
    const srv = servidor()
    renderApp('/usuarios', ADMIN)
    await abrirPromocion()

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    const tabla = screen.getByRole('table', { name: 'Usuarios registrados' })
    const fila = within(tabla).getByText('vendedor1').closest('tr')!
    await userEvent.click(within(fila).getByRole('button', { name: 'Hacer administrador' }))
    const otro = screen.getByRole('dialog', { name: /¿Hacer administrador a vendedor1\?/ })
    await userEvent.click(within(otro).getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(srv.llamadasA('POST /api/auth/users/2/role-challenge')).toHaveLength(0)
    expect(srv.llamadasA('POST /api/auth/users/2/roles')).toHaveLength(0)
  })

  it('un USER que abre /usuarios ve "No tiene permiso" y no se consulta nada', () => {
    const srv = servidorFalso({})
    renderApp('/usuarios', tokenDePrueba({ roles: ['USER'] }))
    expect(screen.getByRole('heading', { name: 'No tiene permiso' })).toBeInTheDocument()
    expect(srv.llamadasDePantalla()).toHaveLength(0)
  })
})
