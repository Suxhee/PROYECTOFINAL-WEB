import { get, post } from "./client.js";
import { guardarSesion, eliminarSesion, obtenerSesion } from "./session.js";

export async function iniciarSesion(email, password) {
  const respuesta = await post("/auth/login", {
    email,
    password,
  });

  const sesion = respuesta?.data;

  if (respuesta?.success !== true || !sesion?.token || !sesion?.user) {
    throw new Error("La respuesta de autenticación no es válida.");
  }

  guardarSesion(sesion);

  return sesion.user;
}

export async function obtenerPerfil() {
  const respuesta = await get("/auth/me");

  if (respuesta?.success !== true || !respuesta?.data) {
    throw new Error("No se pudo obtener el perfil.");
  }

  return respuesta.data;
}

export async function cambiarContrasena(currentPassword, newPassword) {
  return post("/auth/change-password", { currentPassword, newPassword });
}

export async function restablecerContrasenaEmpleado(employeeId, temporaryPassword) {
  return post(
    `/auth/employees/${encodeURIComponent(employeeId)}/password`,
    { temporaryPassword },
  );
}

export async function cerrarSesion() {
  try { await post('/auth/logout', {}); } finally { eliminarSesion(); }
}

export function obtenerUsuarioActual() {
  return obtenerSesion()?.user ?? null;
}
