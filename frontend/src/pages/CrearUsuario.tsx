import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { ApiError } from '../api/client'
import { crearUsuario } from '../api/usuarios'
import { CampoTexto } from '../components/Campo'
import { MensajeError } from '../components/FormFields'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { validarUsuario, type ErroresUsuario } from '../lib/validacion'

/** Creates a user through AuthCore's public registration (HU-1, HU-3). ADMIN only via <SoloAdmin>. */
export function CrearUsuario() {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [repetir, setRepetir] = useState('')
  const [errores, setErrores] = useState<ErroresUsuario>({})
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const locales = validarUsuario(username, password, repetir)
    setErrores(locales)
    if (Object.values(locales).some(Boolean)) return
    setEnviando(true)
    try {
      const creado = await crearUsuario(username.trim(), password)
      navigate('/usuarios', { state: { usuario: creado.username } })
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setErrores({ username: err.message })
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

            <CampoTexto id="usuario-username" label="Usuario" value={username} error={errores.username}
              autoComplete="username" autoFocus
              onChange={e => { setUsername(e.target.value); setErrores(x => ({ ...x, username: undefined })) }} />

            <div className="grid gap-4 sm:grid-cols-2">
              <CampoTexto id="usuario-password" label="Contraseña" type="password" value={password} error={errores.password}
                autoComplete="new-password" ayuda="Mínimo 8 caracteres, con letras y números"
                onChange={e => { setPassword(e.target.value); setErrores(x => ({ ...x, password: undefined })) }} />
              <CampoTexto id="usuario-repetir" label="Repita la contraseña" type="password" value={repetir} error={errores.repetir}
                autoComplete="new-password"
                onChange={e => { setRepetir(e.target.value); setErrores(x => ({ ...x, repetir: undefined })) }} />
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => navigate('/usuarios')}>
                Cancelar
              </Button>
              <Button type="submit" className="w-full sm:w-auto" disabled={enviando}>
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
              <span className="inline-flex items-center rounded-[var(--radius-chip)] bg-[var(--pill-neutral-bg)] px-2 py-0.5 text-xs font-medium text-[var(--pill-neutral-ink)]">
                USER
              </span>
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
