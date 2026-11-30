const calendario = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/El_Salvador', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function fechaDePlanilla(hoy = new Date()) {
  const {year, month, day} = Object.fromEntries(
    calendario.formatToParts(hoy).map(({type, value}) => [type, value])
  );
  return `${year}-${month}-${day}`;
}

export function validarQuincena(anio, mes, quincena, hoy = new Date()) {
  const year = Number(anio);
  const month = Number(mes);
  const half = Number(quincena);
  if (!Number.isInteger(year) || year < 2020 || year > 2100 ||
      !Number.isInteger(month) || month < 1 || month > 12 || ![1, 2].includes(half)) {
    return 'Selecciona una quincena válida.';
  }
  const inicio = `${year}-${String(month).padStart(2, '0')}-${half === 1 ? '01' : '16'}`;
  return inicio > fechaDePlanilla(hoy) ? 'La quincena seleccionada todavía no ha comenzado.' : '';
}
