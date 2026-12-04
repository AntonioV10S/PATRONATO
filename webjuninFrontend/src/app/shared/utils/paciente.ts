// Utilidades compartidas de datos de paciente.

// Los formularios actuales guardan "Hombre"/"Mujer", pero hay pacientes
// antiguos registrados como "Masculino"/"Femenino" (o "M"/"F"). Sin
// normalizar, el desplegable de Sexo aparecía vacío al editarlos y la tabla
// mostraba valores mezclados.
export function normalizarSexo(sexo?: string | null): string | undefined {
  const s = (sexo || '').trim().toLowerCase();
  if (['hombre', 'masculino', 'm'].includes(s)) return 'Hombre';
  if (['mujer', 'femenino', 'f'].includes(s)) return 'Mujer';
  return sexo || undefined;
}

export function esSexoFemenino(sexo?: string | null): boolean {
  return normalizarSexo(sexo) === 'Mujer';
}

// Texto que el backend devuelve cuando un dato personal fue cifrado con una
// clave anterior y ya no puede leerse.
export const DATO_ILEGIBLE = '[No se pudo descifrar]';

export function esDatoIlegible(valor?: string | null): boolean {
  return valor === DATO_ILEGIBLE;
}

// Cédula ecuatoriana: 10 dígitos.
export function cedulaValida(cedula?: string | null): boolean {
  return /^\d{10}$/.test((cedula || '').trim());
}
