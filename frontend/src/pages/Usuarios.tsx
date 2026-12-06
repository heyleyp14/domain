import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { UserResponse, UsuariosResponse } from '../api/auth'
import { agregarRol, listarUsuarios } from '../api/usuarios'
import { useAuth } from '../auth/useAuth'
import { CampoSelect, CampoTexto } from '../components/Campo'
import { Confirmacion } from '../components/Confirmacion'
import { MensajeError } from '../components/FormFields'
import { Paginador } from '../components/Paginador'
import { Button } from '../components/ui/button'
import { ShieldCheck } from 'lucide-react'
import { useDebounce } from '../hooks/useDebounce'
import { useEsMovil } from '../hooks/useMediaQuery'
import { usePaginaUrl } from '../hooks/usePaginaUrl'
import { paginaValida } from '../lib/paginacion'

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
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const clave = JSON.stringify([q, rolUrl, pagina, version])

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

  const promover = async (u: UserResponse) => {
    setOcupado(true)
    setError(null)
    try {
      await agregarRol(u.id, 'ADMIN')
      setAviso(`${u.username} ahora es administrador. El cambio aplica desde su próximo inicio de sesión.`)
      setPorPromover(null)
      setVersion(v => v + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo asignar el rol')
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
        <Button type="button" onClick={() => navigate('/usuarios/nuevo')}>+ Crear usuario</Button>
      </header>

      {aviso && (
        <p role="status" className="rounded-md border border-border bg-[var(--pill-positive-bg)] px-3 py-2 text-sm text-[var(--pill-positive-ink)]">
          {aviso}
        </p>
      )}

      {porPromover && (
        <Confirmacion titulo={`¿Hacer administrador a ${porPromover.username}?`} confirmar="Hacer administrador" ocupado={ocupado}
          variante="default"
          onConfirmar={() => void promover(porPromover)} onCancelar={() => setPorPromover(null)}>
          <p className="text-sm text-muted-foreground">
            Podrá administrar el catálogo, las compras, anular facturas y ver los reportes. AuthCore no permite quitar un rol después.
          </p>
        </Confirmacion>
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
            <Button type="button" variant="outline" className="h-11 w-full lg:w-auto" onClick={limpiar} disabled={!hayFiltro}>
              Limpiar
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {resultado
              ? `${resultado.total} ${resultado.total === 1 ? 'usuario encontrado' : 'usuarios encontrados'}`
              : 'Cargando usuarios…'}
          </p>
        </div>

        <MensajeError mensaje={error ?? actual?.error ?? null} />
        {!actual && <div className="skeleton h-40 w-full" aria-hidden="true" />}

        {resultado && usuarios.length === 0 && (
          <p className="text-sm text-muted-foreground">{hayFiltro ? 'No se encontraron usuarios.' : 'No hay usuarios en esta página.'}</p>
        )}
        {usuarios.length > 0 && (
          esMovil ? (
            <ul aria-label="Usuarios registrados" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
              {usuarios.map(u => (
                <li key={u.id} className="flex flex-col gap-2 p-4">
                  <div>
                    <p className="font-medium">{u.username}{u.username === user?.username && ' (usted)'}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {[...u.roles].sort().map(r => (
                        <span key={r} className={r === 'ADMIN'
                          ? 'inline-flex items-center rounded-full bg-[var(--pill-info-bg)] px-2 py-0.5 text-xs font-medium text-[var(--pill-info-ink)]'
                          : 'inline-flex items-center rounded-full bg-[var(--pill-positive-bg)] px-2 py-0.5 text-xs font-medium text-[var(--pill-positive-ink)]'}>
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>
                  {!u.roles.includes('ADMIN') && (
                    <Button type="button" variant="secondary" size="sm" className="self-start"
                      onClick={() => { setAviso(null); setPorPromover(u) }}>
                      <ShieldCheck aria-hidden="true" />
                      Hacer administrador
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table aria-label="Usuarios registrados" className="w-full text-sm">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Usuario</th>
                    <th className="px-3 py-2 text-left font-medium">Roles</th>
                    <th className="px-3 py-2 text-right font-medium"><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {usuarios.map(u => (
                    <tr key={u.id}>
                      <td className="px-3 py-2 font-medium">{u.username}{u.username === user?.username && ' (usted)'}</td>
                      <td className="px-3 py-2">
                        <span className="flex flex-wrap gap-1.5">
                          {[...u.roles].sort().map(r => (
                            <span key={r} className={r === 'ADMIN'
                              ? 'inline-flex items-center rounded-full bg-[var(--pill-info-bg)] px-2 py-0.5 text-xs font-medium text-[var(--pill-info-ink)]'
                              : 'inline-flex items-center rounded-full bg-[var(--pill-positive-bg)] px-2 py-0.5 text-xs font-medium text-[var(--pill-positive-ink)]'}>
                              {r}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        {!u.roles.includes('ADMIN') && (
                          <Button type="button" variant="secondary" size="sm"
                            onClick={() => { setAviso(null); setPorPromover(u) }}>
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
          )
        )}
        {resultado && usuarios.length > 0 && (
          <Paginador
            variante="numerada"
            tamano={resultado.tamano}
            pagina={resultado.pagina}
            totalPaginas={resultado.totalPaginas}
            total={resultado.total}
            etiqueta={resultado.total === 1 ? 'usuario' : 'usuarios'}
            onCambiar={irAPagina}
          />
        )}
      </section>
    </section>
  )
}
