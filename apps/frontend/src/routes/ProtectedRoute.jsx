import { Navigate, Outlet } from 'react-router-dom';
import { obtenerSesion } from '../api/session.js';

export default function ProtectedRoute() {

    // obtiene la sesion guardada del usuario
    const sesion = obtenerSesion();

    // si no hay una sesion, redirige al login
    if (!sesion?.token || !sesion?.user) {
        return <Navigate to="/login" replace />;
    }

    // permite acceder a las rutas protegidas
    return <Outlet />;
}