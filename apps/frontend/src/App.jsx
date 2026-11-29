import { useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import AppRoutes from './routes/AppRoutes.jsx';
import Login from './pages/Login.jsx';
import { modoDemostracion } from './api/mode.js';
import { obtenerUsuarioActual, cerrarSesion } from './api/auth.js';
export default function App(){
  const [user,setUser]=useState(obtenerUsuarioActual),[error,setError]=useState('');
  if(!modoDemostracion&&!user)return <ErrorBoundary><Login onLogin={setUser}/></ErrorBoundary>;
  return <ErrorBoundary><BrowserRouter>{!modoDemostracion&&<div className="container-fluid d-flex justify-content-end gap-2 align-items-center py-2"><span>{user?.name} · {user?.role}</span><button className="btn btn-sm btn-outline-secondary" onClick={async()=>{try{await cerrarSesion();setUser(null);setError('');}catch(e){setUser(null);setError(e.message);}}}>Cerrar sesión</button>{error&&<span role="alert">{error}</span>}</div>}<AppRoutes/></BrowserRouter></ErrorBoundary>;
}
