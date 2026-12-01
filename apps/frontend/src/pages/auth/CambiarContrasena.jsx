import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Form, FormGroup, Input, Label } from 'reactstrap';
import { cambiarContrasena } from '../../api/auth.js';
import { eliminarSesion, obtenerSesion } from '../../api/session.js';
import { longitudContrasenaValida } from '../../utils/validaciones.js';

export default function CambiarContrasena() {
  const navigate = useNavigate();
  const debeCambiar = Boolean(obtenerSesion()?.user?.mustChangePassword);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('La nueva contraseña y su confirmación no coinciden.');
      return;
    }
    if (!longitudContrasenaValida(newPassword)) {
      setError('La nueva contraseña debe tener entre 12 y 72 bytes.');
      return;
    }

    setGuardando(true);
    try {
      await cambiarContrasena(currentPassword, newPassword);
      eliminarSesion();
      navigate('/login', {
        replace: true,
        state: { mensajeSesion: 'Contraseña actualizada. Inicia sesión nuevamente.' },
      });
    } catch (requestError) {
      setError(requestError.message || 'No se pudo actualizar la contraseña.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <main className="container py-5">
      <section className="card p-4 mx-auto" style={{ maxWidth: 480 }}>
        <h1 className="h4 mb-3">
          {debeCambiar ? 'Crea tu contraseña personal' : 'Cambiar contraseña'}
        </h1>
        {debeCambiar && (
          <p>Debes cambiar la contraseña temporal antes de usar el sistema.</p>
        )}
        {error && <Alert color="danger">{error}</Alert>}
        <Form onSubmit={submit}>
          <FormGroup>
            <Label for="current-password">Contraseña actual</Label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={event => setCurrentPassword(event.target.value)}
            />
          </FormGroup>
          <FormGroup>
            <Label for="new-password">Nueva contraseña</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              maxLength={72}
              required
              value={newPassword}
              onChange={event => setNewPassword(event.target.value)}
            />
            <small>Debe tener entre 12 y 72 bytes.</small>
          </FormGroup>
          <FormGroup>
            <Label for="confirm-password">Confirmar nueva contraseña</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              maxLength={72}
              required
              value={confirmPassword}
              onChange={event => setConfirmPassword(event.target.value)}
            />
          </FormGroup>
          <Button color="primary" type="submit" disabled={guardando}>
            {guardando ? 'Actualizando…' : 'Actualizar contraseña'}
          </Button>
        </Form>
      </section>
    </main>
  );
}
