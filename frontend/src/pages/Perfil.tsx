import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Camera, ShieldCheck } from 'lucide-react'
import { subirMiImagen } from '../api/usuarios'
import { useAuth } from '../auth/useAuth'
import { CampoTexto } from '../components/Campo'
import { MensajeError } from '../components/FormFields'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'

const CLAVE_NOMBRE = 'perfil-nombre'
const MAX_BYTES = 2 * 1024 * 1024
const TIPOS_PERMITIDOS = ['image/png', 'image/jpeg', 'image/webp']

function claseRol(rol: string) {
  return rol === 'ADMIN'
    ? 'bg-[var(--pill-info-bg)] text-[var(--pill-info-ink)]'
    : 'bg-[var(--pill-positive-bg)] text-[var(--pill-positive-ink)]'
}

export function Perfil() {
  const { user, actualizarImagen } = useAuth()
  const [nombre, setNombre] = useState(() => localStorage.getItem(CLAVE_NOMBRE) ?? user?.username ?? '')
  const [subiendo, setSubiendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const onElegirFoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    setError(null)
    setMensaje(null)
    if (!TIPOS_PERMITIDOS.includes(archivo.type)) {
      setError('Formato no permitido; use JPG, PNG o WebP')
      return
    }
    if (archivo.size > MAX_BYTES) {
      setError('La imagen no debe superar 2 MB')
      return
    }
    setSubiendo(true)
    try {
      const { imageUrl } = await subirMiImagen(archivo)
      actualizarImagen(imageUrl)
      setMensaje('Foto de perfil actualizada')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir la foto')
    } finally {
      setSubiendo(false)
    }
  }

  const onGuardar = (e: FormEvent) => {
    e.preventDefault()
    setGuardando(true)
    setMensaje(null)
    setError(null)
    try {
      localStorage.setItem(CLAVE_NOMBRE, nombre.trim())
      setMensaje('Perfil guardado')
    } catch {
      setError('No se pudo guardar')
    } finally {
      setGuardando(false)
    }
  }

  const inicial = (nombre || user?.username || 'U').charAt(0).toUpperCase()

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">Mi perfil</h1>
        <p className="text-sm text-muted-foreground">Información de tu cuenta y preferencias</p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-5">
          <form className="flex flex-col gap-5" onSubmit={onGuardar} noValidate aria-busy={guardando}>
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-semibold">Foto de perfil</h2>
              <p className="text-sm text-muted-foreground">
                {subiendo ? 'Subiendo a Cloudinary...' : 'JPG, PNG o WebP. Máximo 2 MB.'}
              </p>
            </div>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="relative shrink-0">
                {user?.imageUrl ? (
                  <img src={user.imageUrl} alt="Foto de perfil"
                    className="h-20 w-20 rounded-full border border-border object-cover" />
                ) : (
                  <div aria-hidden="true"
                    className="flex h-20 w-20 items-center justify-center rounded-full border border-border bg-muted text-2xl font-bold text-muted-foreground">
                    {inicial}
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <Button type="button" variant="outline" size="sm" className="w-fit"
                  onClick={() => inputRef.current?.click()} disabled={subiendo}>
                  <Camera aria-hidden="true" />
                  {subiendo ? 'Subiendo...' : 'Cambiar foto'}
                </Button>
                <p className="text-xs text-muted-foreground">La foto se publica en Cloudinary.</p>
              </div>
              <input
                ref={inputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                aria-label="Subir foto de perfil"
                onChange={onElegirFoto}
              />
            </div>

            <div className="flex flex-col gap-4 border-t border-border pt-5">
              <div className="flex flex-col gap-1">
                <h2 className="text-base font-semibold">Datos de la cuenta</h2>
                <p className="text-sm text-muted-foreground">El nombre se guarda en este navegador.</p>
              </div>

              <CampoTexto
                id="perfil-nombre"
                label="Nombre de usuario"
                value={nombre}
                autoComplete="nickname"
                onChange={e => setNombre(e.target.value)}
                aria-describedby={error ? 'perfil-error' : undefined}
              />

              <div id="perfil-error">
                <MensajeError mensaje={error} />
              </div>
              {mensaje && (
                <p role="status" aria-live="polite"
                  className="rounded-md border border-border bg-[var(--pill-positive-bg)] px-3 py-2 text-sm text-[var(--pill-positive-ink)]">
                  {mensaje}
                </p>
              )}
            </div>

            <div className="flex justify-end border-t border-border pt-4">
              <Button type="submit" className="w-full sm:w-auto" disabled={guardando}>
                {guardando ? 'Guardando...' : 'Guardar cambios'}
              </Button>
            </div>
          </form>
        </Card>

        <aside className="flex flex-col gap-3 lg:sticky lg:top-6">
          <Card className="flex flex-col gap-4 p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <h2 className="text-base font-semibold">Tu cuenta</h2>
            </div>

            <div className="flex items-center gap-3">
              {user?.imageUrl ? (
                <img src={user.imageUrl} alt="" aria-hidden="true"
                  className="h-12 w-12 shrink-0 rounded-full border border-border object-cover" />
              ) : (
                <div aria-hidden="true"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-lg font-bold text-muted-foreground">
                  {inicial}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{nombre || user?.username || 'Usuario'}</p>
                <p className="truncate text-xs text-muted-foreground">@{user?.username ?? '—'}</p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <p className="text-sm font-medium">Roles</p>
              <div className="flex flex-wrap gap-2">
                {(user?.roles ?? []).map(r => (
                  <span key={r}
                    className={`inline-flex items-center rounded-[var(--radius-chip)] px-2 py-0.5 text-xs font-medium ${claseRol(r)}`}>
                    {r}
                  </span>
                ))}
                {(!user?.roles || user.roles.length === 0) && (
                  <span className="text-sm text-muted-foreground">Sin roles</span>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium">ID de usuario</p>
              <p className="text-sm tabular-nums text-muted-foreground">{user?.id ?? '—'}</p>
            </div>

            <p className="border-t border-border pt-3 text-xs text-muted-foreground">
              Los roles de tu cuenta los gestiona un administrador. El nombre se guarda solo en este navegador.
            </p>
          </Card>
        </aside>
      </div>
    </div>
  )
}
