import { CryptoService } from './cryptoService.js';
import {
  obtenerLlavePrivadaInstitucional,
} from './institutionalKeys.js';
import { bloqueFirmaMG, bloqueFirmaRF, verificarFirmaRegistro } from './integridadHistoria.js';
import { autoverificarRegistro, verificarCadena } from './hashChain.js';

// =============================================================================
// "Jobs" de comprobación de datos (EGSI).
// Centraliza la verificación de integridad de una historia clínica en QUÉ
// comprobar, para que el job programado, la auditoría masiva del Admin y el
// endpoint HTTP usen EXACTAMENTE la misma lógica:
//   (1) checksum ASCII  -> réplica de integridad de bajo costo (cambio de 1 byte)
//   (2) hash SHA-256    -> integridad criptográfica fuerte del criptograma
//   (3) firma ECDSA v2->v1 -> autenticidad: metadatos + payload firmados
//   (4) descifrado real -> comprueba que la llave institucional actual lo lee
// =============================================================================

// `llavePrivadaInstitucional` es opcional: si se pasa (recomendado al auditar
// muchos registros de una vez, ver cargarLlaveInstitucionalSegura más abajo),
// se reutiliza en vez de releer el archivo .pem del disco en cada llamada.
function evaluarRegistro(hc, contenido, bloqueFirmaFn, llavePrivadaInstitucional) {
  if (!contenido) {
    return { estado: 'Sin contenido', detalle: 'No se encontró el contenido de la consulta.' };
  }

  const checksumCalculado = CryptoService.calcularChecksumASCII(contenido.payload_clinico);
  const checksumValido = contenido.checksum_ascii != null
    ? checksumCalculado === Number(contenido.checksum_ascii)
    : null; // registros pre-migración sin réplica: no se puede afirmar ni negar

  const hashCalculado = CryptoService.calcularHashSHA256(contenido.payload_clinico);
  const hashIntegro = hashCalculado === hc.hash_integridad;

  let firmaValida = false;
  if (hc.llave_publica_pem && hc.firma_ecdsa) {
    firmaValida = verificarFirmaRegistro(bloqueFirmaFn(hc), hc.firma_ecdsa, hc.llave_publica_pem);
  }

  if (checksumValido === false || !hashIntegro || !firmaValida) {
    // Texto pensado para el personal (no técnico); el detalle técnico queda
    // en los campos checksum_* y en la bitácora de auditoría.
    const motivo = [];
    if (checksumValido === false || !hashIntegro) motivo.push('el contenido de la consulta fue modificado después de firmarse.');
    if (!firmaValida) motivo.push('la firma no corresponde al profesional que registró la consulta.');
    return { estado: 'Alterado', detalle: motivo.join(' Además, '), checksum_calculado: checksumCalculado, checksum_guardado: contenido.checksum_ascii };
  }

  let llave = llavePrivadaInstitucional;
  if (llave === undefined) {
    // Nadie pasó una llave precargada (llamada suelta a un solo registro):
    // se lee del disco como antes.
    try {
      llave = obtenerLlavePrivadaInstitucional();
    } catch (e) {
      llave = null;
    }
  }

  try {
    if (!llave) throw new Error('Llave institucional no configurada');
    CryptoService.descifrarConECDH(contenido.payload_clinico, llave);
    const detalle = checksumValido === null
      ? 'Sin cambios desde que se firmó; la firma es válida y se puede leer.'
      : 'Sin cambios desde que se firmó; la firma es válida y se puede leer.';
    return { estado: 'Íntegro', detalle, checksum_calculado: checksumCalculado };
  } catch (e) {
    return { estado: 'No descifrable', detalle: 'No fue modificada, pero no se puede leer con la clave actual del Patronato (la clave pudo cambiarse o perderse).' };
  }
}

export function verificarRegistroMG(hc, llavePrivadaInstitucional) {
  const contenido = hc.contenidoCifrado;
  const r = evaluarRegistro(hc, contenido ? {
    payload_clinico: contenido.payload_clinico_mg,
    checksum_ascii: contenido.checksum_ascii,
  } : null, () => bloqueFirmaMG({
    id_paciente: hc.id_paciente,
    id_enfermedad: hc.id_enfermedad,
    id_medico: hc.id_cuenta_auditoria,
    fecha: hc.fecha,
    tipo_atencion: hc.tipo_atencion,
    condicion_diagnostico: hc.condicion_diagnostico,
    lugar_atencion: hc.lugar_atencion,
    certificado: hc.certificado,
    edad: hc.edad,
    hash_integridad: hc.hash_integridad,
  }), llavePrivadaInstitucional);
  return {
    ...r,
    cadena_ok: autoverificarRegistro('mg', hc),
    id_historia_mg: hc.id_historia_mg,
    fecha: hc.fecha,
    // Seudónimo: la auditoría de integridad (Administrador) no necesita el
    // nombre del paciente; si debe investigarlo, usa Trazabilidad por cédula.
    paciente: `Paciente #${hc.id_paciente}`,
    medico: hc.medico?.nombres || '—',
  };
}

export function verificarRegistroRF(hc, llavePrivadaInstitucional) {
  const contenido = hc.contenidoCifradoRF;
  const r = evaluarRegistro(hc, contenido ? {
    payload_clinico: contenido.payload_clinico_rf,
    checksum_ascii: contenido.checksum_ascii,
  } : null, () => bloqueFirmaRF({
    id_paciente: hc.id_paciente,
    id_tratamiento: hc.id_tratamiento,
    id_diagnostico: hc.id_diagnostico,
    id_medico: hc.id_cuenta_auditoria,
    fecha: hc.fecha,
    lugar_atencion: hc.lugar_atencion,
    certificado: hc.certificado,
    edad: hc.edad,
    hash_integridad: hc.hash_integridad,
  }), llavePrivadaInstitucional);
  return {
    ...r,
    cadena_ok: autoverificarRegistro('rf', hc),
    id_rf: hc.id_rf,
    fecha: hc.fecha,
    // Seudónimo: la auditoría de integridad (Administrador) no necesita el
    // nombre del paciente; si debe investigarlo, usa Trazabilidad por cédula.
    paciente: `Paciente #${hc.id_paciente}`,
    medico: hc.medico?.nombres || '—',
  };
}

// Carga la llave privada institucional UNA sola vez, para pasarla a
// verificarRegistroMG/RF dentro de un .map() sobre muchos registros (ver
// verificarTodas en ambos controladores, comprobacionMasiva del Admin y el
// job programado) en vez de releer el mismo archivo .pem del disco por
// cada historia clínica auditada.
export function cargarLlaveInstitucionalParaAuditoria() {
  try {
    return obtenerLlavePrivadaInstitucional();
  } catch (e) {
    return null;
  }
}

export function resumir(resultados) {
  return {
    total: resultados.length,
    integros: resultados.filter(r => r.estado === 'Íntegro').length,
    alterados: resultados.filter(r => r.estado === 'Alterado').length,
    noDescifrables: resultados.filter(r => r.estado === 'No descifrable').length,
    sinContenido: resultados.filter(r => r.estado === 'Sin contenido').length,
    cadenaVerificados: resultados.filter(r => r.cadena_ok === true).length,
    cadenaLegacy: resultados.filter(r => r.cadena_ok === null).length,
  };
}

// =============================================================================
// Auditoría global de la CADENA DE HASHES sobre un conjunto completo.
// Se usa en verificar-todas (MG/RF) y en la comprobación masiva del Admin.
// =============================================================================
export { verificarCadena };