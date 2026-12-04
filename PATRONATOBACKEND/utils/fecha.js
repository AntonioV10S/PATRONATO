// =============================================================================
// Fechas en la zona horaria institucional (Ecuador continental, UTC-5).
//
// `new Date().toISOString().split('T')[0]` devuelve la fecha en UTC: desde las
// 19:00 hora local ya es "mañana" en UTC, por lo que una historia clínica,
// una cita o un consentimiento registrados en la noche quedaban con la fecha
// del día siguiente (y los filtros de "hoy" dejaban de encontrarlos).
// Estas funciones siempre calculan la fecha/hora en America/Guayaquil,
// independientemente de la zona horaria configurada en el servidor.
// =============================================================================

const ZONA_HORARIA = 'America/Guayaquil';

const formatoFecha = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const formatoHora = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONA_HORARIA,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Fecha local institucional en formato YYYY-MM-DD. */
export function fechaLocalISO(fecha = new Date()) {
  return formatoFecha.format(fecha);
}

/** Hora y minutos locales institucionales como números. */
export function horaLocal(fecha = new Date()) {
  const [horas, minutos] = formatoHora.format(fecha).split(':').map(Number);
  return { horas, minutos };
}
