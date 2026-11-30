import { obtenerToken, invalidarSesion } from "./session.js";

const API_URL = import.meta.env?.VITE_API_URL || "/api";

export async function obtenerDatos(peticion) {
  const respuesta = await peticion;
  if (respuesta?.success !== true || respuesta.data == null) {
    throw new Error('La respuesta de la API no contiene los datos esperados.');
  }
  return respuesta.data;
}

// crea un error conservando el codigo http
function crearErrorHttp(mensaje, status) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}

async function request(
  path,
  { method = "GET", body, headers = {}, ...options } = {},
) {
  const token = obtenerToken();
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...options,
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw error;
    }

    // error de conexion con el servidor
    throw new Error("No se pudo establecer comunicación con el servidor.");
  }

  // invalida la sesion si el servidor rechaza un token
  // no se aplica a las solicitudes de inicio de sesion
  if (
    response.status === 401 &&
    token &&
    path !== "/auth/login"
  ) {
    invalidarSesion(token);
  }

  const contentType = response.headers.get("content-type") || "";

  let data;

  try {
    data = contentType.includes("application/json")
      ? await response.json()
      : await response.text();
  } catch {
    // conserva el codigo si la respuesta no se puede interpretar
    throw crearErrorHttp(
      `No se pudo interpretar la respuesta del servidor (HTTP ${response.status}).`,
      response.status
    );
  }

  // conserva el mensaje y el codigo del error
  if (!response.ok) {
    throw crearErrorHttp(
      data?.message ||
      data?.error ||
      `Error HTTP ${response.status}`,
      response.status
    );
  }

  return data;
}

export const get = (path, options) => request(path, options);

export const post = (path, body, options) =>
  request(path, { ...options, method: "POST", body });

export const put = (path, body, options) =>
  request(path, { ...options, method: "PUT", body });

export const del = (path, options) =>
  request(path, { ...options, method: "DELETE" });

export const patch = (path, body, options) =>
  request(path, { ...options, method: "PATCH", body });

export { request };
