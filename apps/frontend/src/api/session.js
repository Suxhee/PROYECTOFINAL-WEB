const CLAVE_SESION = "origenes-sesion-v1";

export function obtenerSesion() {
  try {
    const datos = sessionStorage.getItem(CLAVE_SESION);
    return datos ? JSON.parse(datos) : null;
  } catch {
    return null;
  }
}

export function guardarSesion(sesion) {
  sessionStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
}

export function obtenerToken() {
  return obtenerSesion()?.token ?? null;
}

export function eliminarSesion() {
  sessionStorage.removeItem(CLAVE_SESION);
}
