import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { crearUsuario } from '../api/usuarios'
import { useAuth } from '../auth/useAuth'
import { CampoTexto } from '../components/Campo'
import { MensajeError } from '../components/FormFields'
import { ThemeToggle } from '../components/ThemeToggle'
import { Button } from '../components/ui/button'
import { validarEmail, validarUsuario, type ErroresUsuario } from '../lib/validacion'

/** Auto-registro público (HU-1): cualquier visitante puede crear una cuenta USER y luego iniciar sesión. */
export function Registro() {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [repetir, setRepetir] = useState('')
  const [errores, setErrores] = useState<ErroresUsuario>({})
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const { user } = useAuth()
  const navigate = useNavigate()

  if (user) return <Navigate to="/" replace />

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const locales: ErroresUsuario = { ...validarUsuario(username, password, repetir) }
    const correo = validarEmail(email)
    if (correo) locales.email = correo
    setErrores(locales)
    if (Object.values(locales).some(Boolean)) return
    setEnviando(true)
    try {
      const creado = await crearUsuario(username.trim(), password, email.trim())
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
      <section className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold text-foreground">Crear cuenta</h1>
          <p className="text-sm text-muted-foreground">Regístrate para empezar a usar el punto de venta.</p>
        </div>

        <form className="mt-6 flex flex-col gap-4" aria-label="Crear cuenta" onSubmit={enviar} noValidate>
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

        <p className="mt-4 text-sm text-muted-foreground">
          ¿Ya tienes cuenta?{' '}
          <Link to="/login" className="font-medium text-foreground underline underline-offset-4 hover:text-muted-foreground">
            Iniciar sesión
          </Link>
        </p>
      </section>
    </main>
  )
}
