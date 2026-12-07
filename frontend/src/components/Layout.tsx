import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { ThemeToggle } from './ThemeToggle'
import { useSidebarStore } from '../stores/useSidebarStore'
import { useCarritoStore } from '../stores/useCarritoStore'
import { unidadesDe } from '../lib/carrito'
import {
  IconoInicio, IconoVender, IconoCarrito, IconoFactura, IconoProductos, IconoProveedores,
  IconoCompras, IconoComparar, IconoReporte, IconoUsuarios, IconoCerrar, IconoMenu, IconoSalir,
} from './Iconos'

interface Destino { to: string; label: string; icono: ReactNode; soloAdmin?: boolean; contador?: boolean }
interface Grupo { titulo: string; destinos: Destino[] }

const GRUPOS: Grupo[] = [
  {
    titulo: 'Mostrador',
    destinos: [
      { to: '/', label: 'Inicio', icono: <IconoInicio className="w-4 h-4" /> },
      { to: '/vender', label: 'Vender', icono: <IconoVender className="w-4 h-4" /> },
      { to: '/carrito', label: 'Carrito', icono: <IconoCarrito className="w-4 h-4" />, contador: true },
      { to: '/facturas', label: 'Facturas', icono: <IconoFactura className="w-4 h-4" /> },
    ],
  },
  {
    titulo: 'Catálogo',
    destinos: [
      { to: '/productos', label: 'Productos', icono: <IconoProductos className="w-4 h-4" /> },
      { to: '/proveedores', label: 'Proveedores', icono: <IconoProveedores className="w-4 h-4" /> },
    ],
  },
  {
    titulo: 'Administración',
    destinos: [
      { to: '/compras', label: 'Compras', icono: <IconoCompras className="w-4 h-4" />, soloAdmin: true },
      { to: '/comparar', label: 'Comparar precios', icono: <IconoComparar className="w-4 h-4" />, soloAdmin: true },
      { to: '/reporte', label: 'Reporte diario', icono: <IconoReporte className="w-4 h-4" />, soloAdmin: true },
      { to: '/usuarios', label: 'Usuarios', icono: <IconoUsuarios className="w-4 h-4" />, soloAdmin: true },
    ],
  },
]

export function Layout() {
  const { user, logout, hasRole } = useAuth()
  const esAdmin = hasRole('ADMIN')
  const { pathname } = useLocation()
  const { colapsado, abierto, toggleColapsado, setAbierto } = useSidebarStore()
  const unidades = useCarritoStore(s => unidadesDe(s.lineas))
  const [rutaAbierta, setRutaAbierta] = useState(pathname)
  const sidebarRef = useRef<HTMLElement>(null)
  const cerrarMenuRef = useRef<HTMLButtonElement>(null)
  const botonMenuRef = useRef<HTMLButtonElement>(null)

  const iniciales = (user?.username ?? 'U').slice(0, 2).toUpperCase()

  if (rutaAbierta !== pathname) {
    setRutaAbierta(pathname)
    setAbierto(false)
  }

  useEffect(() => {
    if (!abierto) return
    const anterior = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    cerrarMenuRef.current?.focus()

    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierto(false)
        return
      }
      if (e.key !== 'Tab') return
      const panel = sidebarRef.current
      if (!panel) return
      const enfocables = Array.from(panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter(el => el.getAttribute('aria-hidden') !== 'true')
      if (enfocables.length === 0) {
        e.preventDefault()
        panel.focus()
        return
      }
      const primero = enfocables[0]
      const ultimo = enfocables[enfocables.length - 1]
      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault()
        ultimo.focus()
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault()
        primero.focus()
      }
    }

    document.addEventListener('keydown', alTeclear)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', alTeclear)
      ;(anterior?.isConnected ? anterior : botonMenuRef.current)?.focus()
    }
  }, [abierto, setAbierto])

  const grupos = GRUPOS.map(g => ({ ...g, destinos: g.destinos.filter(d => !d.soloAdmin || esAdmin) })).filter(g => g.destinos.length)

  const efectivamenteColapsado = colapsado && !abierto

  return (
    <div className={`layout ${colapsado ? 'colapsado' : ''}`}>
      {abierto && <div className="overlay" onClick={() => setAbierto(false)} aria-hidden="true" />}
      <aside ref={sidebarRef} id="navegacion" className={`sidebar ${abierto ? 'abierto' : ''}`}>
        {abierto && (
          <div className="sidebar-cerrar-movil">
            <button ref={cerrarMenuRef} type="button" className="boton-cerrar-menu" onClick={() => setAbierto(false)} aria-label="Cerrar menú">
              <IconoCerrar />
              <span>Cerrar</span>
            </button>
          </div>
        )}
        <a href="/" className="marca" onClick={e => e.preventDefault()}>
          {!efectivamenteColapsado && (
            <>
              <img src="/logo-murano.png" alt="Murano 3D" className="marca-logo" width={32} height={32} />
              <div className="marca-texto">
                <strong>Ferretería Ambiente Murano 3D</strong>
                <span>Punto de venta · Cúcuta 🇨🇴</span>
              </div>
            </>
          )}
          <button type="button" className="btn-colapsar" aria-label={efectivamenteColapsado ? 'Expandir menú' : 'Contraer menú'} onClick={toggleColapsado}>
            {efectivamenteColapsado ? '»' : '«'}
          </button>
        </a>
        <nav className="sidebar-nav" aria-label="Menú principal">
          {grupos.map(g => (
            <div key={g.titulo} className="nav-grupo">
              {!efectivamenteColapsado && <span className="nav-grupo-titulo" aria-hidden="true">{g.titulo}</span>}
              {g.destinos.map(d => (
                <NavLink key={d.to} to={d.to} end={d.to === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                  {d.icono}
                  {!efectivamenteColapsado && <span>{d.label}</span>}
                  {d.contador && !efectivamenteColapsado && unidades > 0 && (
                    <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums">{unidades}</span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-pie">
          <ThemeToggle className="toggle-tema toggle-tema-sidebar" conEtiqueta={!efectivamenteColapsado} />
          {!efectivamenteColapsado && (
            <NavLink to="/perfil" className={({ isActive }) => `usuario usuario-link${isActive ? ' active' : ''}`}>
              <div className="avatar-sidebar">
                {user?.imageUrl ? (
                  <img src={user.imageUrl} alt="Foto de perfil" className="avatar-img" />
                ) : (
                  <span>{iniciales}</span>
                )}
              </div>
              <div className="usuario-texto">
                <strong>{user?.username ?? 'admin'}</strong>
              </div>
            </NavLink>
          )}
          <button type="button" className="nav-link btn-salir" onClick={logout}>
            <IconoSalir className="w-4 h-4" />
            {!efectivamenteColapsado && <span>Cerrar sesión</span>}
          </button>
        </div>
      </aside>
      <div className="barra-movil">
        <Link to="/" className="marca-movil" aria-label="Ir al inicio" onClick={() => setAbierto(false)}>
          <img src="/logo-murano.png" alt="" className="marca-movil-logo" width={28} height={28} aria-hidden="true" />
          <strong>Murano 3D</strong>
        </Link>
        <div className="barra-movil-acciones">
          <ThemeToggle className="toggle-tema-barra" />
          <button ref={botonMenuRef} type="button" className="boton-menu" aria-expanded={abierto} aria-controls="navegacion" aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setAbierto(!abierto)}>
            {abierto ? <IconoCerrar /> : <IconoMenu />}
          </button>
        </div>
      </div>
      <main className="main-content">
        <Outlet />
      </main>
    </div>
  )
}