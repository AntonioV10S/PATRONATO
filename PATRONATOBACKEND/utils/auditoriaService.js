import { AuditoriaCryptoModel } from '../Models/auditoriacrypto.js';

// =============================================================================
// Servicio central de AUDITORÍA desencadenada.
// EGSI / LOPDP: todo acceso a datos sensibles (historia clínica, expediente,
// verificación de integridad, generación de PDF) debe quedar trazado con
// quién, cuándo, desde qué IP y con qué resultado. Este servicio centraliza
// la escritura en auditoria_crypto de forma que NINGUNA operación principal
// se rompa si la auditoría falla (fire-and-forget con manejo de error).
// =============================================================================

function obtenerIPOrigen(req) {
  if (!req) return null;
  const xff = req.headers && req.headers['x-forwarded-for'];
  if (xff) {
    return String(xff).split(',')[0].trim().slice(0, 45);
  }
  const ip = req.socket && req.socket.remoteAddress
    ? req.socket.remoteAddress
    : (req.ip || null);
  return ip ? String(ip).slice(0, 45) : null;
}

/**
 * Registra un evento de auditoría de forma no bloqueante.
 * @param {object} opciones
 * @param {object|null} opciones.req  Request HTTP (para capturar IP). Puede ser null en jobs.
 * @param {number|string|null} opciones.id_cuenta Cuenta que ejecuta la acción.
 * @param {string} opciones.tabla_afectada Tabla sobre la que se audita.
 * @param {number|string} opciones.id_registro Id del registro afectado.
 * @param {string} opciones.operacion Operación (mayúsculas, ej. ACCESO_HISTORIA_MG).
 * @param {boolean} [opciones.resultado=true] Éxito o fracaso de la operación.
 * @param {string|null} [opciones.detalle=null] Descripción del evento.
 */
export async function registrarAuditoria({ req = null, id_cuenta = null, tabla_afectada, id_registro, operacion, resultado = true, detalle = null }) {
  try {
    await AuditoriaCryptoModel.create({
      id_cuenta: id_cuenta ?? null,
      tabla_afectada: String(tabla_afectada).slice(0, 100),
      id_registro,
      operacion: String(operacion).slice(0, 50),
      resultado: !!resultado,
      ip_origen: obtenerIPOrigen(req),
      detalle: detalle ? String(detalle).slice(0, 2000) : null,
    });
  } catch (error) {
    // La auditoría jamás debe interrumpir la operación principal.
    console.error('Auditoría (no bloqueante) no pudo registrarse:', error.message);
  }
}

export { obtenerIPOrigen };