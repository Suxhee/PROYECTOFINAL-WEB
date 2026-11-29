export function cargarDatos(clave, iniciales) {
  try {
    const guardado = localStorage.getItem(clave);
    if (guardado === null) return structuredClone(iniciales);

    const datos = JSON.parse(guardado);
    if (Array.isArray(datos)) return datos;
  } catch (error) {
    throw new Error("No se pudieron leer los datos guardados de proveedores.", { cause: error });
  }

  throw new Error("Los datos guardados de proveedores no son válidos.");
}

export function guardarDatos(clave, datos) {
  localStorage.setItem(clave, JSON.stringify(datos));
}
