import { useState } from 'react';
import { iniciarSesion } from '../api/auth.js';
export default function Login({ onLogin }) {
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e){e.preventDefault();setBusy(true);setError('');try{onLogin(await iniciarSesion(email,password));}catch(err){setError(err.message);}finally{setBusy(false);}}
  return <main className="container py-5"><form className="card p-4 mx-auto" style={{maxWidth:420}} onSubmit={submit}><h1 className="h4 mb-3">Orígenes SV · Iniciar sesión</h1>{error&&<div role="alert" className="alert alert-danger">{error}</div>}<label htmlFor="login-email" className="form-label">Correo</label><input id="login-email" className="form-control mb-3" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/><label htmlFor="login-password" className="form-label">Contraseña</label><input id="login-password" className="form-control mb-3" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/><button className="btn btn-primary" disabled={busy}>{busy?'Ingresando…':'Ingresar'}</button></form></main>;
}
