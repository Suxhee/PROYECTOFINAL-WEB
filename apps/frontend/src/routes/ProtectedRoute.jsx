import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { obtenerSesion } from '../api/session.js';

import {
    PERMISOS_MODULOS,
    tienePermiso,
    obtenerRutaInicial
} from '../utils/permisos.js';

export default function ProtectedRoute() {

    // obtiene la sesion guardada del usuario
    const sesion = obtenerSesion();

    // obtiene la ruta que intenta consultar
    const location = useLocation();

    // si no hay una sesion, redirige al login
    if (!sesion?.token || !sesion?.user) {
        return <Navigate to="/login" replace />;
    }

    // obtiene el usuario y su modulo inicial
    const usuario = sesion.user;
    const rutaInicial = obtenerRutaInicial(usuario);

    if (usuario.mustChangePassword && location.pathname !== '/cambiar-password') {
        return <Navigate to="/cambiar-password" replace />;
    }

    // identifica el modulo solicitado
    const modulo = '/' + location.pathname.split('/')[1];

    // muestra un mensaje si el rol no tiene modulos asignados
    if (!rutaInicial) {
        return (
            <div className="container py-5">
                <div className="alert alert-danger">
                    Tu usuario no tiene módulos asignados.
                    Contacta al administrador.
                </div>

                <a href="/login">Volver al inicio de sesión</a>
            </div>
        );
    }

    // redirige al modulo inicial segun el rol
    if (location.pathname === '/') {
        return <Navigate to={rutaInicial} replace />;
    }

    // impide acceder a modulos sin autorizacion
    if (
        Object.hasOwn(PERMISOS_MODULOS, modulo) &&
        !tienePermiso(usuario, modulo)
    ) {
        return <Navigate to={rutaInicial} replace />;
    }

    // permite acceder a las rutas autorizadas
    return <Outlet />;
}