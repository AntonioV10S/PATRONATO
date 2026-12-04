import crypto from 'crypto';

// =============================================================================
// GESTIÓN DE LLAVES DE FIRMA DE LOS PROFESIONALES DE SALUD
//
// Principio: la llave privada es SOLO del médico. Él mismo la genera en su
// navegador, la descarga y la custodia; al servidor solo llega la llave
// PÚBLICA. Ni el Administrador ni el servidor pueden ver, generar ni recuperar
// la llave privada de nadie (si pudieran, podrían firmar en su nombre y la
// firma dejaría de probar autoría: no repudio).
//
// El Administrador solo puede REVOCAR una llave (p. ej. un médico que deja el
// Patronato o reporta su archivo perdido); el médico registra una nueva.
// =============================================================================

// Roles que firman historias clínicas (los de atención al paciente).
export function rolRequiereFirma(rol) {
  return !!rol && (rol.atencion === true || rol.atiende_medico === true);
}

// Huella corta de la llave pública (SHA-256 del DER), para que el médico y
// el auditor reconozcan "cuál" llave es sin mostrar el PEM completo.
export function huellaLlave(llavePublicaPem) {
  const der = crypto.createPublicKey(llavePublicaPem).export({ type: 'spki', format: 'der' });
  const hex = crypto.createHash('sha256').update(der).digest('hex').toUpperCase();
  return hex.slice(0, 16).match(/.{4}/g).join(':');
}

// Solo se aceptan llaves públicas ECDSA P-256 (las que genera el navegador).
export function validarLlavePublica(llavePublicaPem) {
  try {
    const llave = crypto.createPublicKey(llavePublicaPem);
    if (llave.asymmetricKeyType !== 'ec' || llave.asymmetricKeyDetails?.namedCurve !== 'prime256v1') {
      return { error: 'La llave debe ser ECDSA sobre la curva P-256.' };
    }
    return { llave };
  } catch (e) {
    return { error: 'La llave pública no tiene un formato PEM válido.' };
  }
}

// Mensaje que el navegador firma con la llave privada NUEVA al registrarla.
// Demuestra que quien registra la llave pública realmente posee la privada
// correspondiente (prueba de posesión), sin enviarla.
export function mensajePruebaPosesion(idCuenta, fecha) {
  return `registro-llave-firma|${idCuenta}|${fecha}`;
}

export function verificarPruebaPosesion(llave, idCuenta, fecha, firmaP1363Hex) {
  try {
    return crypto.verify(
      'sha256',
      Buffer.from(mensajePruebaPosesion(idCuenta, fecha), 'utf8'),
      { key: llave, dsaEncoding: 'ieee-p1363' },
      Buffer.from(String(firmaP1363Hex || ''), 'hex'),
    );
  } catch (e) {
    return false;
  }
}

// Estado de firma de una cuenta para mostrar en pantallas (nunca el PEM).
export function resumenFirma(rol, llaveActiva) {
  if (!rolRequiereFirma(rol)) return { requiere_firma: false, estado: 'no_aplica' };
  if (!llaveActiva) return { requiere_firma: true, estado: 'pendiente' };
  return {
    requiere_firma: true,
    estado: 'activa',
    desde: llaveActiva.fecha_creacion,
    huella: huellaLlave(llaveActiva.llave_publica_pem),
  };
}
