import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError, authReenviarVerificacion, authVerificarCorreo } from '../api/client'
import { CampoTexto } from '../components/Campo'
import { MensajeError } from '../components/FormFields'
import { ThemeToggle } from '../components/ThemeToggle'
import { Button } from '../components/ui/button'

/** Página pública a la que apunta el enlace del correo de verificación (S4 y S8). */
export function VerificarCorreo() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [estado, setEstado] = useState<'verificando' | 'verificado' | 'error'>(token ? 'verificando' : 'error')
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState(token ? '' : 'El enlace de verificación no es válido o ya venció')
  const [username, setUsername] = useState('')
  const [errorReenvio, setErrorReenvio] = useState<string | null>(null)
  const [avisoReenvio, setAvisoReenvio] = useState('')
  const [reenviando, setReenviando] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (!token) return
    let vigente = true
    authVerificarCorreo(token)
      .then(respuesta => {
        if (!vigente) return
        setEstado('verificado')
        setMensaje(respuesta.mensaje)
      })
      .catch(err => {
        if (!vigente) return
        setEstado('error')
        setError(mensajeDeError(err))
      })
    return () => { vigente = false }
  }, [token])

  const reenviar = async (e: FormEvent) => {
    e.preventDefault()
    setErrorReenvio(null)
    setAvisoReenvio('')
    if (!username.trim()) {
      setErrorReenvio('El usuario es obligatorio')
      return
    }
    setReenviando(true)
    try {
      await authReenviarVerificacion(username.trim())
      setAvisoReenvio('Si la cuenta existe y no está verificada, enviamos un nuevo correo.')
    } catch (err) {
      setErrorReenvio(err instanceof ApiError && err.status === 429
        ? 'Demasiadas solicitudes. Espere un momento e intente de nuevo.'
        : err instanceof ApiError
          ? err.message
          : 'No se pudo conectar con el servidor. Revise su conexión e intente de nuevo.')
    } finally {
      setReenviando(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-6">
      <ThemeToggle />
      <section className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold text-foreground">Verificar correo</h1>
          <p className="text-sm text-muted-foreground">Confirma tu dirección para activar la cuenta.</p>
        </div>

        {estado === 'verificando' && (
          <p role="status" className="text-sm text-muted-foreground">Verificando tu correo...</p>
        )}

        {estado === 'verificado' && (
          <>
            <div role="status" className="rounded-md border border-border bg-muted/40 p-3 text-sm text-foreground">
              {mensaje || 'Correo verificado correctamente'}
            </div>
            <Button type="button" onClick={() => navigate('/login', { replace: true })}>Iniciar sesión</Button>
          </>
        )}

        {estado === 'error' && (
          <>
            <MensajeError mensaje={error} />
            <form className="flex flex-col gap-4" aria-label="Reenviar verificación" onSubmit={reenviar} noValidate>
              <p className="text-sm text-muted-foreground">
                Puedes pedir un enlace nuevo con tu nombre de usuario.
              </p>
              <CampoTexto
                id="reenvio-username"
                label="Usuario"
                value={username}
                autoComplete="username"
                disabled={reenviando}
                onChange={e => setUsername(e.target.value)}
              />
              <MensajeError mensaje={errorReenvio} />
              {avisoReenvio && <div role="status" className="text-sm text-foreground">{avisoReenvio}</div>}
              <Button type="submit" disabled={reenviando}>{reenviando ? 'Enviando...' : 'Reenviar correo'}</Button>
            </form>
          </>
        )}
      </section>
    </main>
  )
}

function mensajeDeError(err: unknown): string {
  if (err instanceof ApiError && err.status === 429) {
    return 'Demasiadas solicitudes. Espere un momento e intente de nuevo.'
  }
  if (err instanceof ApiError) return err.message
  return 'No se pudo conectar con el servidor. Revise su conexión e intente de nuevo.'
}
