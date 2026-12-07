import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, PrivateRoute } from './auth/AuthContext'
import { Layout } from './components/Layout'
import { Login } from './pages/Login'
import { Registro } from './pages/Registro'
import { VerificarCorreo } from './pages/VerificarCorreo'
import { Dashboard } from './pages/Dashboard'
import { Productos } from './pages/Productos'
import { ProductoEditor } from './pages/ProductoEditor'
import { Proveedores } from './pages/Proveedores'
import { ProveedorEditor } from './pages/ProveedorEditor'
import { PuntoVenta } from './pages/PuntoVenta'
import { Carrito } from './pages/Carrito'
import { Facturas } from './pages/Facturas'
import { Factura } from './pages/Factura'
import { Compras } from './pages/Compras'
import { RegistrarCompra } from './pages/RegistrarCompra'
import { Comparar } from './pages/Comparar'
import { ReporteDiario } from './pages/ReporteDiario'
import { Usuarios } from './pages/Usuarios'
import { CrearUsuario } from './pages/CrearUsuario'
import { Perfil } from './pages/Perfil'
import './index.css'

/** Any authenticated user (USER or ADMIN). */
function ProtectedLayout() {
  return <PrivateRoute render={() => <Layout />} />
}

/** ADMIN only (guide, section 5.3). The server is still the real barrier; this keeps the UI honest. */
function SoloAdmin({ children }: { children: ReactNode }) {
  return <PrivateRoute allowedRoles={['ADMIN']} render={() => children} />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/registro" element={<Registro />} />
      <Route path="/verificar-correo" element={<VerificarCorreo />} />
      <Route element={<ProtectedLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/vender" element={<PuntoVenta />} />
        <Route path="/carrito" element={<Carrito />} />
        <Route path="/productos" element={<Productos />} />
        <Route path="/productos/nuevo" element={<SoloAdmin><ProductoEditor /></SoloAdmin>} />
        <Route path="/productos/:codigo/editar" element={<SoloAdmin><ProductoEditor /></SoloAdmin>} />
        <Route path="/proveedores" element={<Proveedores />} />
        <Route path="/proveedores/nuevo" element={<SoloAdmin><ProveedorEditor /></SoloAdmin>} />
        <Route path="/proveedores/:id/editar" element={<SoloAdmin><ProveedorEditor /></SoloAdmin>} />
        <Route path="/facturas" element={<Facturas />} />
        <Route path="/facturas/:numero" element={<Factura />} />
        <Route path="/perfil" element={<Perfil />} />
        <Route path="/compras" element={<SoloAdmin><Compras /></SoloAdmin>} />
        <Route path="/compras/nueva" element={<SoloAdmin><RegistrarCompra /></SoloAdmin>} />
        <Route path="/comparar" element={<SoloAdmin><Comparar /></SoloAdmin>} />
        <Route path="/reporte" element={<SoloAdmin><ReporteDiario /></SoloAdmin>} />
        <Route path="/usuarios" element={<SoloAdmin><Usuarios /></SoloAdmin>} />
        <Route path="/usuarios/nuevo" element={<SoloAdmin><CrearUsuario /></SoloAdmin>} />
      </Route>
      {/* Cualquier URL desconocida vuelve a Inicio en vez de dejar la pantalla en blanco. */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App