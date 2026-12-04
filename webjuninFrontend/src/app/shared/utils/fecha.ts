// Fecha local (zona horaria del navegador) en formato YYYY-MM-DD.
//
// `fecha.toISOString().split('T')[0]` devuelve la fecha en UTC: en Ecuador
// (UTC-5), desde las 19:00 ya es "mañana", así que los filtros de "hoy"
// (citas del día, reportes diarios, fecha de entrega/recaudación) quedaban
// apuntando al día siguiente.
export function fechaLocalISO(fecha: Date = new Date()): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}
