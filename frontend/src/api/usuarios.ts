import { ApiError, apiGet, apiPost, apiPostForm, authRegister } from './client'
import type { RegisterResponse, RoleChallengeResponse, UserResponse, UsuariosResponse } from './auth'

/** AuthCore, ADMIN only: una página de usuarios con sus roles. */
export function listarUsuarios(
  pagina = 1,
  q?: string,
  rol?: 'ADMIN' | 'USER',
): Promise<UsuariosResponse> {
  const params = new URLSearchParams({ pagina: String(pagina) })
  if (q?.trim()) params.set('q', q.trim())
  if (rol) params.set('rol', rol)
  return apiGet<UsuariosResponse>(`/auth/users?${params.toString()}`)
}

/** AuthCore: perfil del usuario autenticado, incluida su imagen de Cloudinary. */
export function obtenerMiPerfil(): Promise<UserResponse> {
  return apiGet<UserResponse>('/auth/me')
}

/** AuthCore: sube la imagen del usuario autenticado. Devuelve la URL guardada. */
export function subirMiImagen(archivo: File): Promise<{ imageUrl: string }> {
  const datos = new FormData()
  datos.append('archivo', archivo)
  return apiPostForm<{ imageUrl: string }>('/auth/me/image', datos)
}

/**
 * AuthCore, ADMIN only. Paso 1: valida la contraseña del admin y pide el código al correo (202).
 *
 * AuthCore responde 401 cuando la contraseña es incorrecta. El cliente compartido trata todo 401 de
 * una petición con sesión como sesión vencida, pero aquí la sesión sigue siendo válida: se envía esta
 * petición directamente para que una contraseña equivocada quede como error en línea en lugar de
 * cerrar la sesión. Sigue lanzando `ApiError` como el resto del cliente.
 */
export function solicitarCodigoAdmin(id: number, password: string): Promise<RoleChallengeResponse> {
  return postSinExpirarSesion<RoleChallengeResponse>(`/auth/users/${id}/role-challenge`, { password })
}

/** AuthCore, ADMIN only. Paso 2: canjea el código y otorga el rol ADMIN (204). */
export function confirmarAdmin(id: number, code: string): Promise<void> {
  return apiPost<void>(`/auth/users/${id}/roles`, { role: 'ADMIN', code })
}

async function postSinExpirarSesion<T>(path: string, body: unknown): Promise<T> {
  const token = sessionStorage.getItem('token')
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(`/api${path}`, { method: 'POST', headers, body: JSON.stringify(body) })
  if (!response.ok) {
    const cuerpo = (await response.json().catch(() => ({}))) as Record<string, unknown>
    const mensaje =
      (typeof cuerpo.mensaje === 'string' && cuerpo.mensaje) ||
      (typeof cuerpo.error === 'string' && cuerpo.error) ||
      `Error ${response.status}`
    const detalles = Array.isArray(cuerpo.detalles) ? cuerpo.detalles.map(String) : []
    throw new ApiError(response.status, mensaje, detalles)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** Public AuthCore registration: requires an email and the new user always starts with the USER role. */
export function crearUsuario(
  username: string,
  password: string,
  email?: string,
  imageUrl?: string,
): Promise<RegisterResponse> {
  return authRegister({
    username,
    password,
    ...(email ? { email } : {}),
    ...(imageUrl ? { imageUrl } : {}),
  })
}

/**
 * AuthCore, ADMIN only: alta desde el panel. El correo es opcional; sin correo la cuenta queda
 * verificada y puede iniciar sesión de inmediato. El rol asignado siempre es USER.
 */
export function crearUsuarioComoAdmin(
  username: string,
  password: string,
  email?: string,
  imageUrl?: string,
): Promise<RegisterResponse> {
  return apiPost<RegisterResponse>('/auth/users', {
    username,
    password,
    ...(email ? { email } : {}),
    ...(imageUrl ? { imageUrl } : {}),
  })
}
