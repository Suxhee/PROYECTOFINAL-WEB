import { useState, useRef } from 'react';
import {
    Button,
    Form,
    FormGroup,
    Label,
    Input,
    Alert,
    FormFeedback,
    Spinner
} from 'reactstrap';
import { useNavigate, useLocation } from 'react-router-dom';
import { iniciarSesion } from '../../api/auth.js';
import './login.css';

// clave para recordar el correo del usuario
const CLAVE_CORREO = 'origenes-correo-recordado';

// recupera el correo guardado anteriormente
function obtenerCorreoGuardado() {
    try {
        return localStorage.getItem(CLAVE_CORREO) || '';
    } catch {
        return '';
    }
}

export default function Login() {

    // estados del formulario
    const [correo, setCorreo] = useState(obtenerCorreoGuardado);
    const [contrasena, setContrasena] = useState('');
    const [mostrarContrasena, setMostrarContrasena] = useState(false);
    const [recordarCorreo, setRecordarCorreo] = useState(
        () => Boolean(obtenerCorreoGuardado())
    );

    // estados de validacion
    const [error, setError] = useState('');
    const [erroresCampos, setErroresCampos] = useState({});
    const [bloqMayus, setBloqMayus] = useState(false);
    const [cargando, setCargando] = useState(false);

    // evita solicitudes duplicadas
    const solicitudActiva = useRef(false);

    const navigate = useNavigate();

    // recupera el aviso de sesion invalida
    const location = useLocation();
    const [mensajeSesion, setMensajeSesion] = useState(
    location.state?.mensajeSesion || ''
);

    // actualiza el correo y limpia sus errores
    const manejarCorreo = (e) => {
        setCorreo(e.target.value);
        setError('');

        setErroresCampos(anterior => ({
            ...anterior,
            correo: ''
        }));
    };

    // actualiza la contraseña y limpia sus errores
    const manejarContrasena = (e) => {
        setContrasena(e.target.value);
        setError('');

        setErroresCampos(anterior => ({
            ...anterior,
            contrasena: ''
        }));
    };

    // permite mostrar u ocultar la contraseña
    const alternarContrasena = () => {
        setMostrarContrasena(anterior => !anterior);
    };

    // detecta si las mayusculas estan activadas
    const detectarBloqMayus = (e) => {
        setBloqMayus(e.getModifierState('CapsLock'));
    };

    // activa o desactiva la opcion de recordar correo
    const manejarRecordarCorreo = (e) => {
        const seleccionado = e.target.checked;

        setRecordarCorreo(seleccionado);

        // elimina el correo guardado si se desmarca la opcion
        if (!seleccionado) {
            try {
                localStorage.removeItem(CLAVE_CORREO);
            } catch {
                // permite continuar si el almacenamiento no esta disponible
            }
        }
    };

    // guarda solamente el correo, nunca la contraseña
    const guardarCorreo = (correoLimpio) => {
        try {
            if (recordarCorreo) {
                localStorage.setItem(CLAVE_CORREO, correoLimpio);
            } else {
                localStorage.removeItem(CLAVE_CORREO);
            }
        } catch {
            // no interrumpe el inicio de sesion
        }
    };

    // valida todos los campos del formulario
    const validarFormulario = () => {
        const errores = {};
        const correoLimpio = correo.trim();

        const formatoCorreo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        // valida el correo electronico
        if (!correoLimpio) {
            errores.correo = 'Ingresa tu correo electrónico.';
        } else if (!formatoCorreo.test(correoLimpio)) {
            errores.correo = 'Ingresa un correo electrónico válido.';
        }

        // valida la contraseña
        if (!contrasena.trim()) {
            errores.contrasena = 'Ingresa tu contraseña.';
        }

        setErroresCampos(errores);

        // comprueba si existen errores
        return Object.keys(errores).length === 0;
    };

    // prepara los mensajes de error del servidor
    const obtenerMensajeError = (error) => {
        const mensaje = error?.message || '';
        const mensajeNormalizado = mensaje.toLowerCase();

        // problemas de conexion
        if (
            mensajeNormalizado.includes('comunicación') ||
            mensajeNormalizado.includes('failed to fetch') ||
            mensajeNormalizado.includes('network error')
        ) {
            return 'No se pudo conectar con el servidor. Inténtalo nuevamente.';
        }

        // errores de autenticacion
        if (
            error?.status === 401 ||
            mensajeNormalizado.includes('http 401') ||
            mensajeNormalizado.includes('credenciales')
        ) {
            return 'El correo o la contraseña son incorrectos.';
        }

        // demasiados intentos
        if (
            error?.status === 429 ||
            mensajeNormalizado.includes('http 429')
        ) {
            return 'Demasiados intentos. Inténtalo más tarde.';
        }

        // errores internos del servidor
        if (
            error?.status >= 500 ||
            /http 5\d{2}/i.test(mensaje)
        ) {
            return 'El servidor presenta problemas. Inténtalo más tarde.';
        }

        // acceso denegado
        if (
            error?.status === 403 ||
            mensajeNormalizado.includes('http 403')
        ) {
            return 'No tienes autorización para acceder al sistema.';
        }

        // mensaje general para errores no identificados
        return 'No se pudo iniciar sesión. Verifica tus datos e inténtalo nuevamente.';
    };

    // procesa el inicio de sesion
    const manejarLogin = async (e) => {
        e.preventDefault();

        // evita realizar varias solicitudes al mismo tiempo
        if (solicitudActiva.current) return;

        setError('');
        setMensajeSesion('');

        // detiene el proceso si existen campos incorrectos
        if (!validarFormulario()) {
            return;
        }

        const correoLimpio = correo.trim();

        solicitudActiva.current = true;
        setCargando(true);

        try {
            // envia las credenciales al backend
            await iniciarSesion(correoLimpio, contrasena);

            // guarda el correo si el usuario lo selecciono
            guardarCorreo(correoLimpio);

            // limpia la contraseña del formulario
            setContrasena('');

            // redirige al pos
            navigate('/pos', { replace: true });

        } catch (error) {

            // muestra un mensaje segun el error recibido
            setError(obtenerMensajeError(error));

        } finally {

            // habilita nuevamente el formulario
            solicitudActiva.current = false;
            setCargando(false);
        }
    };

    return (
        <main className="login-page">

            {/* identidad del restaurante */}
            <section className="login-brand">
                <div className="login-brand-content">

                    <span className="login-logo">
                        orígenes.
                    </span>

                    <p className="login-slogan">
                        De nuestra tierra, a tu mesa.
                    </p>

                    <div className="login-brand-line"></div>

                    <p className="login-brand-description">
                        Sistema de gestión
                        <br />
                        Restaurante Orígenes SV
                    </p>

                </div>
            </section>

            {/* formulario de inicio de sesion */}
            <section className="login-form-section">
                <div className="login-form-container">

                    <span className="login-eyebrow">
                        ACCESO AL SISTEMA
                    </span>

                    <h1>Iniciar sesión</h1>

                    <p className="login-description">
                        Ingresa tus credenciales para acceder al sistema.
                    </p>

                    {/* muestra errores generales */}
                    {/* aviso de sesion invalida */}
                    {mensajeSesion && (
                        <Alert color="warning" role="alert">
                     {mensajeSesion}
                        </Alert>
                    )}
                    {error && (
                        <Alert color="danger" role="alert">
                            {error}
                        </Alert>
                    )}

                    <Form
                        onSubmit={manejarLogin}
                        noValidate
                        aria-busy={cargando}
                    >

                        {/* campo de correo electronico */}
                        <FormGroup>

                            <Label for="correo">
                                Correo electrónico
                            </Label>

                            <Input
                                id="correo"
                                name="email"
                                type="email"
                                placeholder="correo@ejemplo.com"
                                value={correo}
                                onChange={manejarCorreo}
                                autoComplete="username"
                                invalid={Boolean(erroresCampos.correo)}
                                aria-describedby={
                                    erroresCampos.correo
                                        ? 'correo-error'
                                        : undefined
                                }
                                disabled={cargando}
                                required
                            />

                            {/* error especifico del correo */}
                            <FormFeedback id="correo-error">
                                {erroresCampos.correo}
                            </FormFeedback>

                        </FormGroup>

                        {/* campo de contraseña */}
                        <FormGroup>

                            <Label for="contrasena">
                                Contraseña
                            </Label>

                            <div className="login-password">

                                <Input
                                    id="contrasena"
                                    name="password"
                                    type={
                                        mostrarContrasena
                                            ? 'text'
                                            : 'password'
                                    }
                                    placeholder="Ingresa tu contraseña"
                                    value={contrasena}
                                    onChange={manejarContrasena}
                                    onKeyDown={detectarBloqMayus}
                                    onKeyUp={detectarBloqMayus}
                                    onBlur={() => setBloqMayus(false)}
                                    autoComplete="current-password"
                                    invalid={Boolean(
                                        erroresCampos.contrasena
                                    )}
                                    aria-describedby={
                                        [
                                            erroresCampos.contrasena
                                                ? 'contrasena-error'
                                                : '',
                                            bloqMayus
                                                ? 'aviso-mayusculas'
                                                : ''
                                        ].filter(Boolean).join(' ') ||
                                        undefined
                                    }
                                    disabled={cargando}
                                    required
                                />

                                {/* mostrar u ocultar contraseña */}
                                <button
                                    type="button"
                                    className="login-toggle-password"
                                    onClick={alternarContrasena}
                                    aria-controls="contrasena"
                                    aria-pressed={mostrarContrasena}
                                    disabled={cargando}
                                >
                                    {mostrarContrasena
                                        ? 'Ocultar'
                                        : 'Mostrar'}
                                </button>

                            </div>

                            {/* error especifico de la contraseña */}
                            {erroresCampos.contrasena && (
                                <FormFeedback
                                    id="contrasena-error"
                                    className="d-block"
                                >
                                    {erroresCampos.contrasena}
                                </FormFeedback>
                            )}

                            {/* aviso de mayusculas activadas */}
                            {bloqMayus && (
                                <small
                                    id="aviso-mayusculas"
                                    className="text-warning d-block mt-2"
                                    role="status"
                                >
                                    Bloq Mayús está activado.
                                </small>
                            )}

                        </FormGroup>

                        {/* opcion para recordar el correo */}
                        <FormGroup check>

                            <Input
                                id="recordarCorreo"
                                type="checkbox"
                                checked={recordarCorreo}
                                onChange={manejarRecordarCorreo}
                                disabled={cargando}
                            />

                            <Label
                                for="recordarCorreo"
                                check
                            >
                                Recordar mi correo electrónico
                            </Label>

                        </FormGroup>

                        {/* boton de inicio de sesion */}
                        <Button
                            type="submit"
                            className="login-submit"
                            disabled={cargando}
                        >

                            {cargando ? (
                                <>
                                    <Spinner
                                        size="sm"
                                        className="me-2"
                                        aria-hidden="true"
                                    />

                                    Iniciando sesión...
                                </>
                            ) : (
                                'Iniciar sesión'
                            )}

                        </Button>

                    </Form>

                    <p className="login-footer">
                        Orígenes SV · Sistema de gestión interna
                    </p>

                </div>
            </section>

        </main>
    );
}