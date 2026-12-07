import { EtiquetaRol } from '@/components/EtiquetaRol'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { UserResponse, UsuariosResponse } from '../api/auth'
import { ApiError } from '../api/client'
import { confirmarAdmin, listarUsuarios, solicitarCodigoAdmin } from '../api/usuarios'
import { useAuth } from '../auth/useAuth'
import { CampoSelect, CampoTexto } from '../components/Campo'
import { MensajeError } from '../components/FormFields'
import { Modal } from '../components/Modal'
import { Paginador } from '../components/Paginador'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { ShieldCheck } from 'lucide-react'
import { useDebounce } from '../hooks/useDebounce'
import { useEsMovil } from '../hooks/useMediaQuery'
import { usePaginaUrl } from '../hooks/usePaginaUrl'
import { paginaValida } from '../lib/paginacion'

/** Correo visible pero legible por un humano: `ana@dominio.com` → `a***a@dominio.com`. */
function enmascararCorreo(correo: string): string {
  const [usuario, dominio] = correo.split('@')
  if (!dominio || !usuario) return correo
  if (usuario.length <= 2) return `${usuario[0]}***@${dominio}`
  return `${usuario[0]}***${usuario[usuario.length - 1]}@${dominio}`
}

/** Mensaje en línea del modal de promoción, con los casos conocidos de AuthCore. */
function mensajePromocion(error: unknown, porDefecto: string): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'La contraseña no es correcta.'
    if (error.status === 429) return 'Espere un momento antes de volver a intentarlo.'
    return error.message
  }
  return error instanceof Error ? error.message : porDefecto
}

function AvatarUsuario({ imageUrl, username }: { imageUrl?: string | null; username: string }) {
  if (imageUrl) {
    return (
      <img src={imageUrl} alt="" aria-hidden="true" loading="lazy"
        className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-border" />
    )
  }
  return (
    <span aria-hidden="true"
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold uppercase text-muted-foreground">
      {username.charAt(0)}
    </span>
  )
}

/** Users and roles (HU-1, HU-3), ADMIN only: the route is wrapped in <SoloAdmin>. */
export function Usuarios() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const esMovil = useEsMovil()
  const { params, pagina, actualizar, irAPagina } = usePaginaUrl('pagina')
  const qUrl = params.get('q') ?? ''
  const rolUrl = params.get('rol') ?? ''
  const [texto, setTexto] = useState(qUrl)
  const q = useDebounce(texto.trim(), 300)
  const [version, setVersion] = useState(0)
  const [respuesta, setRespuesta] = useState<{ clave: string; r?: UsuariosResponse; error?: string } | null>(null)
  const [porPromover, setPorPromover] = useState<UserResponse | null>(null)
  const [paso, setPaso] = useState<'password' | 'codigo'>('password')
  const [password, setPassword] = useState('')
  const [emailEnmascarado, setEmailEnmascarado] = useState('')
  const [expiraEnMinutos, setExpiraEnMinutos] = useState<number | null>(null)
  const [codigo, setCodigo] = useState('')
  const [reenvioEn, setReenvioEn] = useState(0)
  const [ocupado, setOcupado] = useState(false)
  const [errorPromocion, setErrorPromocion] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const clave = JSON.stringify([q, rolUrl, pagina, version])
  const correoAdmin = user?.email?.trim() || null

  useEffect(() => {
    setTexto(qUrl)
  }, [qUrl])

  useEffect(() => {
    if (q === qUrl) return
    actualizar({ q: q || null, pagina: null }, true)
  }, [q, qUrl, actualizar])

  useEffect(() => {
    let vigente = true
    listarUsuarios(pagina, q || undefined, rolUrl ? (rolUrl as 'ADMIN' | 'USER') : undefined)
      .then(r => vigente && setRespuesta({ clave, r }))
      .catch(e => vigente && setRespuesta({ clave, error: e instanceof Error ? e.message : 'No se pudieron cargar los usuarios' }))
    return () => {
      vigente = false
    }
  }, [clave, q, rolUrl, pagina])

  const actual = respuesta?.clave === clave ? respuesta : null
  const resultado = actual?.r ?? null
  const usuarios = resultado?.usuarios ?? []

  useEffect(() => {
    if (!resultado || resultado.totalPaginas === 0) return
    const valida = paginaValida(pagina, resultado.totalPaginas)
    if (valida !== pagina) irAPagina(valida, true)
  }, [resultado, pagina, irAPagina])

  useEffect(() => {
    const usuario = (location.state as { usuario?: string } | null)?.usuario
    if (!usuario) return
    setAviso(`Usuario ${usuario} creado con el rol USER`)
    setVersion(v => v + 1)
    irAPagina(1, true)
    navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate, irAPagina])

  const limpiar = () => {
    setTexto('')
    actualizar({ q: null, rol: null, pagina: null }, true)
  }

  const hayFiltro = Boolean(texto.trim() || qUrl || rolUrl)

  // Countdown for "Reenviar código" (30 s). It reuses the password kept in memory for the resend.
  useEffect(() => {
    if (!porPromover || reenvioEn <= 0) return
    const temporizador = setTimeout(() => setReenvioEn(segundos => Math.max(0, segundos - 1)), 1000)
    return () => clearTimeout(temporizador)
  }, [porPromover, reenvioEn])

  const abrirPromocion = (usuario: UserResponse) => {
    setAviso(null)
    setPorPromover(usuario)
    setPaso('password')
    setPassword('')
    setEmailEnmascarado('')
    setExpiraEnMinutos(null)
    setCodigo('')
    setReenvioEn(0)
    setErrorPromocion(null)
  }

  const cerrarPromocion = () => {
    if (ocupado) return
    setPorPromover(null)
    setPassword('')
    setCodigo('')
    setErrorPromocion(null)
    setPaso('password')
    setReenvioEn(0)
  }

  const enviarCodigo = async () => {
    if (!porPromover || !password || !correoAdmin) return
    setOcupado(true)
    setErrorPromocion(null)
    try {
      const reto = await solicitarCodigoAdmin(porPromover.id, password)
      setEmailEnmascarado(reto.emailEnmascarado)
      setExpiraEnMinutos(reto.expiresInMinutes)
      setPaso('codigo')
      setCodigo('')
      setReenvioEn(30)
    } catch (e) {
      setErrorPromocion(mensajePromocion(e, 'No se pudo enviar el código'))
    } finally {
      setOcupado(false)
    }
  }

  const reenviarCodigo = async () => {
    if (!porPromover || !password || reenvioEn > 0) return
    setOcupado(true)
    setErrorPromocion(null)
    try {
      const reto = await solicitarCodigoAdmin(porPromover.id, password)
      setEmailEnmascarado(reto.emailEnmascarado)
      setExpiraEnMinutos(reto.expiresInMinutes)
      setReenvioEn(30)
    } catch (e) {
      setErrorPromocion(mensajePromocion(e, 'No se pudo reenviar el código'))
    } finally {
      setOcupado(false)
    }
  }

  const confirmarPromocion = async () => {
    if (!porPromover || codigo.length !== 6) return
    setOcupado(true)
    setErrorPromocion(null)
    try {
      await confirmarAdmin(porPromover.id, codigo)
      setAviso(`${porPromover.username} ahora es administrador. El cambio aplica desde su próximo inicio de sesión.`)
      setPorPromover(null)
      setPassword('')
      setCodigo('')
      setVersion(v => v + 1)
    } catch (e) {
      setErrorPromocion(mensajePromocion(e, 'No se pudo confirmar la promoción'))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">Usuarios</h1>
          <p className="text-sm text-muted-foreground">Cuentas y roles del punto de venta.</p>
        </div>
        <Button type="button" variant="brand" onClick={() => navigate('/usuarios/nuevo')}>+ Crear usuario</Button>
      </header>

      {aviso && (
        <p role="status" className="rounded-md border border-border bg-[var(--pill-positive-bg)] px-3 py-2 text-sm text-[var(--pill-positive-ink)]">
          {aviso}
        </p>
      )}

      {porPromover && (
        <Modal
          titulo={`¿Hacer administrador a ${porPromover.username}?`}
          eyebrow="Cambio de rol"
          icono={<ShieldCheck />}
          onCerrar={cerrarPromocion}
          ocupado={ocupado}
        >
          {paso === 'password' ? (
            <form
              aria-label="Hacer administrador"
              className="flex flex-col gap-4"
              onSubmit={evento => { evento.preventDefault(); void enviarCodigo() }}
            >
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Paso 1 de 2 · Verificación</p>
              <p className="text-sm text-muted-foreground">
                Podrá administrar el catálogo, las compras, anular facturas y ver los reportes. AuthCore no permite quitar un rol después.
              </p>
              {correoAdmin ? (
                <p className="text-sm text-muted-foreground">
                  Enviaremos un código de confirmación a{' '}
                  <strong className="text-foreground">{enmascararCorreo(correoAdmin)}</strong>.
                </p>
              ) : (
                <p role="alert" className="rounded-md border border-[var(--pill-warning-line)] bg-[var(--pill-warning-bg)] px-3 py-2 text-sm text-[var(--pill-warning-ink)]">
                  Este administrador no tiene correo configurado. Configura ADMIN_EMAIL y SMTP en AuthCore para poder recibir el código.
                </p>
              )}
              <CampoTexto
                id="promover-password"
                label="Contraseña de administrador"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={evento => setPassword(evento.target.value)}
                disabled={ocupado}
                autoFocus
              />
              {errorPromocion && (
                <p role="alert" className="rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {errorPromocion}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="secondary" onClick={cerrarPromocion} disabled={ocupado}>
                  Cancelar
                </Button>
                <Button type="submit" variant="brand" disabled={!password || !correoAdmin || ocupado}>
                  Enviar código
                </Button>
              </div>
            </form>
          ) : (
            <form
              aria-label="Confirmar administrador"
              className="flex flex-col gap-4"
              onSubmit={evento => { evento.preventDefault(); void confirmarPromocion() }}
            >
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Paso 2 de 2 · Código</p>
              <p className="text-sm text-muted-foreground">
                Enviamos un código de 6 dígitos a{' '}
                <strong className="text-foreground">{emailEnmascarado}</strong>
                {expiraEnMinutos ? `. Expira en ${expiraEnMinutos} minutos.` : '.'}
              </p>
              <CampoTexto
                id="promover-codigo"
                label="Código de confirmación"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={codigo}
                onChange={evento => setCodigo(evento.target.value.replace(/\D/g, '').slice(0, 6))}
                disabled={ocupado}
                autoFocus
                controlClassName="h-12 text-center text-lg font-semibold tracking-[0.35em]"
              />
              {errorPromocion && (
                <p role="alert" className="rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {errorPromocion}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button type="button" variant="secondary" onClick={cerrarPromocion} disabled={ocupado}>
                  Cancelar
                </Button>
                <Button type="button" variant="brandOutline" onClick={() => void reenviarCodigo()}
                  disabled={reenvioEn > 0 || ocupado || !password}>
                  {reenvioEn > 0 ? `Reenviar código (${reenvioEn} s)` : 'Reenviar código'}
                </Button>
                <Button type="submit" variant="dangerSoft" disabled={codigo.length !== 6 || ocupado}>
                  Confirmar promoción
                </Button>
              </div>
            </form>
          )}
        </Modal>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Usuarios registrados</h2>

        <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
            <div className="w-full lg:flex-1">
              <CampoTexto id="buscar-usuario" label="Buscar usuario" type="search" value={texto}
                onChange={e => setTexto(e.target.value)} autoComplete="off" placeholder="Ej.: vendedor1" />
            </div>
            <div className="w-full lg:w-44">
              <CampoSelect id="filtro-rol" label="Rol" value={rolUrl}
                onChange={e => actualizar({ rol: e.target.value || null, pagina: null })}>
                <option value="">Todos</option>
                <option value="ADMIN">Administrador</option>
                <option value="USER">Vendedor</option>
              </CampoSelect>
            </div>
            <Button type="button" variant="brandOutline" className="h-11 w-full lg:w-auto" onClick={limpiar} disabled={!hayFiltro}>
              Limpiar
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {resultado
              ? `${resultado.total} ${resultado.total === 1 ? 'usuario encontrado' : 'usuarios encontrados'}`
              : 'Cargando usuarios…'}
          </p>
        </div>

        <MensajeError mensaje={actual?.error ?? null} />
        {!actual && <div className="skeleton h-40 w-full" aria-hidden="true" />}

        {resultado && usuarios.length === 0 && (
          <p className="text-sm text-muted-foreground">{hayFiltro ? 'No se encontraron usuarios.' : 'No hay usuarios en esta página.'}</p>
        )}
        {usuarios.length > 0 && (
          <Card className="overflow-hidden">
            {esMovil ? (
              <ul aria-label="Usuarios registrados" className="divide-y divide-[var(--control)]/60">
                {usuarios.map(u => (
                  <li key={u.id} className="flex flex-col gap-2 p-4 hover:bg-[var(--raised)]/50">
                    <div className="flex items-center gap-2">
                      <AvatarUsuario imageUrl={u.imageUrl} username={u.username} />
                      <p className="font-medium">{u.username}{u.username === user?.username && ' (usted)'}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {[...u.roles].sort().map(r => (
                          <EtiquetaRol key={r} rol={r} />
                        ))}
                      </div>
                    </div>
                    {!u.roles.includes('ADMIN') && (
                      <Button type="button" variant="dangerSoft" size="sm" className="self-start"
                        onClick={() => abrirPromocion(u)}>
                        <ShieldCheck aria-hidden="true" />
                        Hacer administrador
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="overflow-x-auto">
                <table aria-label="Usuarios registrados" className="w-full text-sm">
                  <thead className="bg-[var(--raised)] text-[var(--text)]">
                    <tr>
                      <th className="px-3 py-3 text-left font-semibold">Usuario</th>
                      <th className="px-3 py-3 text-left font-semibold">Roles</th>
                      <th className="px-3 py-3 text-right font-semibold"><span className="sr-only">Acciones</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--control)]/60">
                    {usuarios.map(u => (
                      <tr key={u.id} className="hover:bg-[var(--raised)]/50">
                        <td className="px-3 py-3 font-medium">
                          <span className="flex items-center gap-2">
                            <AvatarUsuario imageUrl={u.imageUrl} username={u.username} />
                            <span>{u.username}{u.username === user?.username && ' (usted)'}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <span className="flex flex-wrap gap-1.5">
                            {[...u.roles].sort().map(r => (
                              <EtiquetaRol key={r} rol={r} />
                            ))}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          {!u.roles.includes('ADMIN') && (
                            <Button type="button" variant="dangerSoft" size="sm"
                              onClick={() => abrirPromocion(u)}>
                              <ShieldCheck aria-hidden="true" />
                              Hacer administrador
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {resultado && (
              <div className="border-t border-[var(--control)]/60 px-4 py-3">
                <Paginador
                  variante="numerada"
                  tamano={resultado.tamano}
                  pagina={resultado.pagina}
                  totalPaginas={resultado.totalPaginas}
                  total={resultado.total}
                  etiqueta={resultado.total === 1 ? 'usuario' : 'usuarios'}
                  onCambiar={irAPagina}
                />
              </div>
            )}
          </Card>
        )}
      </section>
    </section>
  )
}
