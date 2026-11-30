import { useEffect } from 'react';
import { BrowserRouter, useNavigate } from 'react-router-dom';

import ErrorBoundary from './components/ErrorBoundary.jsx';
import AppRoutes from './routes/AppRoutes.jsx';

import { EVENTO_SESION_INVALIDA } from './api/session.js';

// escucha los eventos relacionados con la sesion
function ControlSesion() {

  const navigate = useNavigate();

  useEffect(() => {

    // redirige al login cuando la sesion deja de ser valida
    const manejarSesionInvalida = () => {
      navigate('/login', {
        replace: true,
        state: {
          mensajeSesion: 'Tu sesión ya no es válida. Inicia sesión nuevamente.'
        }
      });
    };

    window.addEventListener(
      EVENTO_SESION_INVALIDA,
      manejarSesionInvalida
    );

    // elimina el evento cuando se desmonta el componente
    return () => {
      window.removeEventListener(
        EVENTO_SESION_INVALIDA,
        manejarSesionInvalida
      );
    };

  }, [navigate]);

  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>

        {/* controla las sesiones invalidas */}
        <ControlSesion />

        <AppRoutes />

      </BrowserRouter>
    </ErrorBoundary>
  );
}