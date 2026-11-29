export function cargarDatos(clave, iniciales) {
  try {
    const guardado = localStorage.getItem(clave);

    if (guardado !== null) {
      const datos = JSON.parse(guardado);

      if (Array.isArray(datos)) {
        return datos;
      }
    }
  } catch (error) {
    console.warn('No se pudieron recuperar los datos:', error);
  }

  return structuredClone(iniciales);
}

export function guardarDatos(clave, datos) {
  localStorage.setItem(clave, JSON.stringify(datos));
}