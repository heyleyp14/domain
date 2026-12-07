import { EtiquetaRol } from '@/components/EtiquetaRol'
import { Camera, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { subirImagenRegistro, validarImagen } from '../api/cloudinary'
import { ApiError } from '../api/client'
import { crearUsuarioComoAdmin } from '../api/usuarios'
import { CampoTexto } from '../components/Campo'
import { MensajeError } from '../components/FormFields'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { validarEmailOpcional, validarUsuario, type ErroresUsuario } from '../lib/validacion'

function crearVistaPrevia(archivo: File): string | null {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(archivo) : null
}

function revocarVistaPrevia(url: string | null) {
  if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
}

/** Creates a user from the admin panel. The email is optional; the new user always starts as USER. */
export function CrearUsuario() {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [repetir, setRepetir] = useState('')
  const [foto, setFoto] = useState<File | null>(null)
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null)
  const [errorFoto, setErrorFoto] = useState<string | null>(null)
  const [errores, setErrores] = useState<ErroresUsuario>({})
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const inputFotoRef = useRef<HTMLInputElement>(null)

  useEffect(() => () => revocarVistaPrevia(vistaPrevia), [vistaPrevia])

  const inicial = (username.trim() || 'U').charAt(0).toUpperCase()

  const elegirFoto = (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    const errorLocal = validarImagen(archivo)
    if (errorLocal) {
      setErrorFoto(errorLocal)
      return
    }
    setErrorFoto(null)
    setError(null)
    setFoto(archivo)
    revocarVistaPrevia(vistaPrevia)
    setVistaPrevia(crearVistaPrevia(archivo))
  }

  const quitarFoto = () => {
    revocarVistaPrevia(vistaPrevia)
    setVistaPrevia(null)
    setFoto(null)
    setErrorFoto(null)
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const locales: ErroresUsuario = { ...validarUsuario(username, password, repetir) }
    const correo = validarEmailOpcional(email)
    if (correo) locales.email = correo
    setErrores(locales)
    if (Object.values(locales).some(Boolean)) return
    setEnviando(true)

    let imageUrl: string | undefined
    if (foto) {
      try {
        imageUrl = await subirImagenRegistro(foto)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo subir la foto. Intenta de nuevo.')
        setEnviando(false)
        return
      }
    }

    try {
      const creado = await crearUsuarioComoAdmin(
        username.trim(),
        password,
        email.trim() || undefined,
        imageUrl,
      )
      navigate('/usuarios', { state: { usuario: creado.username } })
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const campo = err.message.toLowerCase().includes('correo') ? 'email' : 'username'
        setErrores({ [campo]: err.message })
      } else if (err instanceof ApiError) setError(err.message)
      else setError(err instanceof Error ? err.message : 'No se pudo crear el usuario')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <nav aria-label="Ruta" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link to="/usuarios" className="transition-colors hover:text-foreground">Usuarios</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Nuevo usuario</span>
        </nav>
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">Crear usuario</h1>
          <p className="text-sm text-muted-foreground">El usuario nuevo empieza con el rol USER (vendedor).</p>
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-5">
          <form className="flex flex-col gap-5" onSubmit={enviar} noValidate aria-label="Crear usuario"
            aria-busy={enviando}>
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-semibold">Datos de acceso</h2>
              <p className="text-sm text-muted-foreground">El usuario inicia sesión con estas credenciales.</p>
            </div>

            <MensajeError mensaje={error} />

            <div className="flex items-center gap-4">
              <div className="shrink-0">
                {vistaPrevia ? (
                  <img src={vistaPrevia} alt="Vista previa de la foto de perfil"
                    className="h-16 w-16 rounded-full border border-border object-cover" />
                ) : (
                  <div aria-hidden="true"
                    className="flex h-16 w-16 items-center justify-center rounded-full border border-border bg-muted text-xl font-bold text-muted-foreground">
                    {inicial}
                  </div>
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => inputFotoRef.current?.click()} disabled={enviando}>
                    <Camera aria-hidden="true" />
                    {vistaPrevia ? 'Cambiar foto' : 'Subir foto'}
                  </Button>
                  {vistaPrevia && (
                    <Button type="button" variant="dangerGhost" size="sm" onClick={quitarFoto} disabled={enviando}>
                      Quitar
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">JPG, PNG o WebP. Máximo 2 MB. Opcional.</p>
              </div>
              <input
                ref={inputFotoRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                aria-label="Subir foto de perfil"
                onChange={elegirFoto}
                disabled={enviando}
              />
            </div>
            {errorFoto && <p role="alert" className="text-xs text-destructive">{errorFoto}</p>}

            <CampoTexto id="usuario-username" label="Usuario" value={username} error={errores.username}
              ayuda="Entre 3 y 50 caracteres, sin espacios"
              autoComplete="username" autoFocus disabled={enviando}
              onChange={e => { setUsername(e.target.value); setErrores(x => ({ ...x, username: undefined })) }} />

            <CampoTexto id="usuario-email" label="Correo electrónico" type="email" value={email} error={errores.email}
              ayuda="Opcional. Si lo indicas, el usuario deberá verificarlo antes de iniciar sesión"
              autoComplete="email" disabled={enviando}
              onChange={e => { setEmail(e.target.value); setErrores(x => ({ ...x, email: undefined })) }} />

            <div className="grid gap-4 sm:grid-cols-2">
              <CampoTexto id="usuario-password" label="Contraseña" type="password" value={password} error={errores.password}
                autoComplete="new-password" ayuda="Mínimo 8 caracteres, con letras y números" disabled={enviando}
                onChange={e => { setPassword(e.target.value); setErrores(x => ({ ...x, password: undefined })) }} />
              <CampoTexto id="usuario-repetir" label="Repita la contraseña" type="password" value={repetir} error={errores.repetir}
                autoComplete="new-password" disabled={enviando}
                onChange={e => { setRepetir(e.target.value); setErrores(x => ({ ...x, repetir: undefined })) }} />
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => navigate('/usuarios')}>
                Cancelar
              </Button>
              <Button type="submit" variant="brand" className="w-full sm:w-auto" disabled={enviando}>
                {enviando ? 'Creando...' : 'Crear usuario'}
              </Button>
            </div>
          </form>
        </Card>

        <aside className="flex flex-col gap-3 lg:sticky lg:top-6">
          <Card className="flex flex-col gap-4 p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <h2 className="text-base font-semibold">Rol asignado</h2>
            </div>

            <div className="flex items-center gap-2">
              <EtiquetaRol rol="USER" />
              <span className="text-sm">Vendedor</span>
            </div>

            <p className="text-sm text-muted-foreground">
              El rol USER trabaja en el mostrador; las tareas de administración quedan para los ADMIN.
            </p>

            <p className="border-t border-border pt-3 text-xs text-muted-foreground">
              Un administrador puede promoverlo después. AuthCore no permite quitar un rol.
            </p>
          </Card>
        </aside>
      </div>
    </div>
  )
}
