import { Camera } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { subirImagenRegistro, validarImagen } from '../api/cloudinary'
import { ApiError } from '../api/client'
import { crearUsuario } from '../api/usuarios'
import { useAuth } from '../auth/useAuth'
import { CampoTexto } from '../components/Campo'
import { MensajeError } from '../components/FormFields'
import { ThemeToggle } from '../components/ThemeToggle'
import { Button } from '../components/ui/button'
import { validarEmail, validarUsuario, type ErroresUsuario } from '../lib/validacion'

function crearVistaPrevia(archivo: File): string | null {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(archivo) : null
}

function revocarVistaPrevia(url: string | null) {
  if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
}

/** Auto-registro público (HU-1): cualquier visitante puede crear una cuenta USER y luego iniciar sesión. */
export function Registro() {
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
  const { user } = useAuth()
  const navigate = useNavigate()

  useEffect(() => () => revocarVistaPrevia(vistaPrevia), [vistaPrevia])

  if (user) return <Navigate to="/" replace />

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
    const correo = validarEmail(email)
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
      const creado = await crearUsuario(username.trim(), password, email.trim(), imageUrl)
      navigate('/login', {
        replace: true,
        state: { usuarioRegistrado: creado.username, verificacionPendiente: creado.emailVerificationRequired },
      })
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const campo = err.message.toLowerCase().includes('correo') ? 'email' : 'username'
        setErrores({ [campo]: err.message })
      } else if (err instanceof ApiError && err.status === 429) setError('Demasiadas solicitudes. Espere un momento e intente de nuevo.')
      else if (err instanceof ApiError) setError(err.message)
      else setError('No se pudo conectar con el servidor. Revise su conexión e intente de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-6">
      <ThemeToggle />
      <a href="#registro-form" className="skip-link">Saltar al formulario de registro</a>
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-2xl border border-border bg-card shadow-sm md:grid-cols-2">
        <section aria-label="Marca" className="flex flex-col justify-between gap-8 bg-[var(--hue)] p-8 text-primary-foreground sm:p-10">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-primary-foreground/80">
              Ferretería Ambiente Murano 3D
            </span>
            <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Punto de venta</h1>
            <p className="max-w-sm text-base text-primary-foreground/85">
              Gestiona ventas, inventario y proveedores desde un solo lugar.
            </p>
          </div>
          <p className="text-sm text-primary-foreground/75">Crea tu cuenta y empieza a trabajar.</p>
        </section>

        <section className="flex flex-col justify-center gap-6 p-6 sm:p-10">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold text-foreground">Crear cuenta</h2>
            <p className="text-sm text-muted-foreground">Regístrate para empezar a usar el punto de venta.</p>
          </div>

          <form id="registro-form" className="flex flex-col gap-4" aria-label="Crear cuenta" onSubmit={enviar} noValidate>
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

            <CampoTexto
              id="registro-username"
              label="Usuario"
              value={username}
              error={errores.username}
              ayuda="Entre 3 y 50 caracteres, sin espacios"
              autoComplete="username"
              autoFocus
              disabled={enviando}
              onChange={e => { setUsername(e.target.value); setErrores(x => ({ ...x, username: undefined })) }}
            />
            <CampoTexto
              id="registro-email"
              label="Correo electrónico"
              type="email"
              value={email}
              error={errores.email}
              ayuda="Te enviaremos un enlace para verificar la cuenta"
              autoComplete="email"
              disabled={enviando}
              onChange={e => { setEmail(e.target.value); setErrores(x => ({ ...x, email: undefined })) }}
            />
            <CampoTexto
              id="registro-password"
              label="Contraseña"
              type="password"
              value={password}
              error={errores.password}
              ayuda="Mínimo 8 caracteres, con letras y números"
              autoComplete="new-password"
              disabled={enviando}
              onChange={e => { setPassword(e.target.value); setErrores(x => ({ ...x, password: undefined })) }}
            />
            <CampoTexto
              id="registro-repetir"
              label="Repita la contraseña"
              type="password"
              value={repetir}
              error={errores.repetir}
              autoComplete="new-password"
              disabled={enviando}
              onChange={e => { setRepetir(e.target.value); setErrores(x => ({ ...x, repetir: undefined })) }}
            />

            <MensajeError mensaje={error} />
            <Button type="submit" disabled={enviando}>{enviando ? 'Creando...' : 'Crear cuenta'}</Button>
          </form>

          <p className="text-sm text-muted-foreground">
            ¿Ya tienes cuenta?{' '}
            <Link to="/login" className="enlace-en-texto">
              Iniciar sesión
            </Link>
          </p>
        </section>
      </div>
    </main>
  )
}
