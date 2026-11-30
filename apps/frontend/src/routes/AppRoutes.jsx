import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from '../components/layout/Layout.jsx';
import POS from '../pages/pos/POS.jsx';
import Inventario from '../pages/inventario/Inventario.jsx';
import Compras from '../pages/compras/Compras.jsx';
import Caja from '../pages/caja/Caja.jsx';
import RRHH from '../pages/rrhh/RRHH.jsx';
import NotFound from '../pages/NotFound.jsx';
import Login from '../pages/auth/Login.jsx';
import { Alert } from 'reactstrap';
import useSucursal from '../hooks/useSucursal.js';
import { canAccessModule } from './moduleAccess.js';

function ModuleRoute({ path, children }) {
  const { usuario } = useSucursal();
  if (!usuario) return <Navigate to="/login" replace />;
  if (!canAccessModule(path, usuario)) {
    return <Alert color="danger">Tu rol no tiene acceso a este módulo.</Alert>;
  }
  return children;
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route element={<Layout />}>
        <Route index element={<Navigate to="/pos" replace />} />
        <Route path="/pos" element={<POS />} />
        <Route path="/inventario" element={<Inventario />} />
        <Route path="/compras" element={<Compras />} />
        <Route path="/caja" element={<ModuleRoute path="/caja"><Caja /></ModuleRoute>} />
        <Route path="/rrhh" element={<ModuleRoute path="/rrhh"><RRHH /></ModuleRoute>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
