const CLAVE_SESION = "origenes-sesion-v1";

// eventos relacionados con la sesion
export const EVENTO_SESION_INVALIDA = "origenes:sesion-invalida";
export const EVENTO_SESION_ACTUALIZADA = "origenes:sesion-actualizada";

// notifica los cambios de la sesion
function notificarCambioSesion() {
  window.dispatchEvent(
    new Event(EVENTO_SESION_ACTUALIZADA)
  );
}

// recupera la sesion almacenada
export function obtenerSesion() {
  try {
    const datos = sessionStorage.getItem(CLAVE_SESION);
    return datos ? JSON.parse(datos) : null;
  } catch {
    return null;
  }
}

// guarda los datos de la sesion
export function guardarSesion(sesion) {

  // valida que la sesion contenga los datos necesarios
  if (
    typeof sesion?.token !== "string" ||
    !sesion.token.trim() ||
    !sesion?.user ||
    typeof sesion.user !== "object" ||
    Array.isArray(sesion.user)
  ) {
    throw new Error("Los datos de la sesión no son válidos.");
  }

  sessionStorage.setItem(
    CLAVE_SESION,
    JSON.stringify(sesion)
  );

  notificarCambioSesion();
}

// obtiene el token de autenticacion
export function obtenerToken() {
  return obtenerSesion()?.token ?? null;
}

// elimina la sesion almacenada
export function eliminarSesion() {
  sessionStorage.removeItem(CLAVE_SESION);

  notificarCambioSesion();
}

// elimina una sesion invalida y notifica a la aplicacion
export function invalidarSesion(token) {

  // evita eliminar una sesion nueva por una solicitud anterior
  if (!token || obtenerToken() !== token) {
    return;
  }

  eliminarSesion();

  window.dispatchEvent(
    new Event(EVENTO_SESION_INVALIDA)
  );
}