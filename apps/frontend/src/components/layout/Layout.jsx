import { Outlet } from 'react-router-dom';
import Navbar from './Navbar.jsx';
import useSucursal from '../../hooks/useSucursal.js';

export default function Layout() {

  // obtiene la sucursal que se esta consultando
  const { sucursalId } = useSucursal();

  return (
    <>
      <Navbar />

      <main className="container-fluid page-content">
        {/* vuelve a cargar el modulo cuando cambia la sucursal */}
        <Outlet key={sucursalId} />
      </main>
    </>
  );
}