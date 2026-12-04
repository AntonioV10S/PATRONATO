import { CryptoService } from './cryptoService.js';
import { fechaLocalISO } from './fecha.js';

// ============================================================
// Bloque de firma de integridad (v2)
//
// La firma ECDSA de una historia clínica debe cubrir NO SOLO el
// hash del criptograma (que es lo que detecta alteración del
// contenido cifrado) sino TAMBIÉN los metadatos del registro
// (id_paciente, fecha, médico, lugar, diagnóstico, etc.).
//
// Sin esto, un atacante con acceso de escritura a la base de
// datos podría "reasignar" un expediente a otro paciente (cambiar
// id_paciente/fecha) o a otro médico sin que la verificación
// forense lo detectara, porque esos campos no quedaban amparados
// por la firma.
//
// v1 (legado): firma sobre el hash_integridad solamente.
// v2 (actual): firma sobre el bloque de metadatos + hash.
//   verificarFirmaRegistro() intenta v2 y, si falla, cae a v1
//   para no invalidar los registros firmados antes del refuerzo.
// ============================================================

const VERSION = 2;

// Normaliza cualquier fecha de atención a un YYYY-MM-DD canónico antes de
// usarla para firmar/encadenar un registro. A diferencia de Medicina General
// (que siempre genera la fecha en el servidor), Rehabilitación Física acepta
// una fecha provista por el cliente — sin esta normalización, un valor con
// hora incluida (ej. "2026-08-21T10:00:00.000Z") se firma y encadena tal
// cual, pero la columna DATEONLY de la base de datos lo trunca al releerlo,
// por lo que la firma/hash nunca vuelve a coincidir (falso "Alterado").
export function normalizarFechaAtencion(fecha) {
  if (typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fecha;
  const parseada = fecha ? new Date(fecha) : new Date();
  if (isNaN(parseada.getTime())) return fechaLocalISO();
  return fechaLocalISO(parseada);
}

// Los valores se firman con el MISMO tipo con el que la base de datos los
// devuelve al verificar (columnas STRING -> texto, BOOLEAN -> booleano,
// ausente -> null). Sin esto, un cliente que envíe edad: 35 (número) o que
// omita un campo opcional firmaba {"edad":35} / sin la clave, pero la
// verificación reconstruye {"edad":"35"} / {"campo":null} y la firma nunca
// vuelve a coincidir (falso "Alterado"). Para valores leídos de la BD estas
// funciones no cambian nada, así que los registros ya firmados no se afectan.
function texto(valor) {
  return valor === undefined || valor === null ? null : String(valor);
}

function booleano(valor) {
  if (valor === undefined || valor === null) return null;
  return valor === true || valor === 'true' || valor === 1 || valor === '1';
}

export function bloqueFirmaMG(f) {
  return {
    v: VERSION,
    tipo: 'mg',
    id_paciente: String(f.id_paciente),
    id_enfermedad: String(f.id_enfermedad),
    id_medico: String(f.id_medico),
    fecha: f.fecha,
    tipo_atencion: texto(f.tipo_atencion),
    condicion_diagnostico: texto(f.condicion_diagnostico),
    lugar_atencion: texto(f.lugar_atencion),
    certificado: booleano(f.certificado),
    edad: texto(f.edad),
    hash_integridad: f.hash_integridad,
  };
}

export function bloqueFirmaRF(f) {
  return {
    v: VERSION,
    tipo: 'rf',
    id_paciente: String(f.id_paciente),
    id_tratamiento: String(f.id_tratamiento),
    id_diagnostico: String(f.id_diagnostico),
    id_medico: String(f.id_medico),
    fecha: f.fecha,
    lugar_atencion: texto(f.lugar_atencion),
    certificado: booleano(f.certificado),
    edad: texto(f.edad),
    hash_integridad: f.hash_integridad,
  };
}

// Firma el bloque con la llave privada que sube el médico y comprueba de
// ---------------------------------------------------------------------------
// FIRMA EN EL NAVEGADOR (WebCrypto)
//
// La llave privada del médico NUNCA llega al servidor: el navegador cifra el
// contenido clínico (ECDH contra la llave pública institucional), calcula el
// hash del criptograma, arma el bloque de firma canónico y lo firma con
// ECDSA P-256/SHA-256. El servidor solo recibe criptograma + firma y la
// VERIFICA contra la llave pública registrada del médico antes de guardar.
//
// WebCrypto entrega la firma en formato IEEE P1363 (r||s, 64 bytes); el resto
// del sistema (verificación forense, jobs, registros ya existentes) trabaja
// con firmas DER, así que se convierte a DER antes de persistirla.
// ---------------------------------------------------------------------------
function enteroDer(bytes) {
  let i = 0;
  while (i < bytes.length - 1 && bytes[i] === 0) i++;
  let valor = bytes.subarray(i);
  if (valor[0] & 0x80) valor = Buffer.concat([Buffer.from([0]), valor]);
  return Buffer.concat([Buffer.from([0x02, valor.length]), valor]);
}

export function firmaP1363ADer(firmaHex) {
  const crudo = Buffer.from(String(firmaHex || ''), 'hex');
  if (crudo.length !== 64) {
    throw new Error('Formato de firma inválido (se esperaba ECDSA P-256 de 64 bytes).');
  }
  const secuencia = Buffer.concat([enteroDer(crudo.subarray(0, 32)), enteroDer(crudo.subarray(32))]);
  return Buffer.concat([Buffer.from([0x30, secuencia.length]), secuencia]).toString('hex');
}

// Comprueba la firma generada en el navegador contra la llave pública ACTIVA
// del médico. Devuelve { firma } (en DER, lista para guardar) o { error }
// con un mensaje apto para el usuario (400).
export function comprobarFirmaCliente(bloque, firmaP1363Hex, llaveActivaMedico) {
  if (!llaveActivaMedico || !llaveActivaMedico.llave_publica_pem) {
    return { error: 'Su cuenta no tiene una llave de firma activa registrada. Solicite al Administrador que regenere su llave.' };
  }

  let firma;
  try {
    firma = firmaP1363ADer(firmaP1363Hex);
  } catch (e) {
    return { error: e.message };
  }

  if (!CryptoService.verificarFirma(bloque, firma, llaveActivaMedico.llave_publica_pem)) {
    return { error: 'La firma no corresponde a su llave de firma activa. Verifique que cargó su archivo .pem más reciente.' };
  }
  return { firma };
}

// El criptograma lo genera el navegador: antes de aceptarlo se comprueba que
// la institución realmente puede descifrarlo (está cifrado contra SU llave
// pública) y que trae los campos clínicos obligatorios. Así nunca se guarda un
// registro inmutable que después resulte ilegible.
export function validarContenidoCifrado(contenidoCifrado, llavePrivadaInstitucional, camposObligatorios) {
  if (typeof contenidoCifrado !== 'string' || contenidoCifrado.length > 200000) {
    return { error: 'El contenido clínico cifrado no es válido.' };
  }
  let datos;
  try {
    datos = JSON.parse(CryptoService.descifrarConECDH(contenidoCifrado, llavePrivadaInstitucional));
  } catch (e) {
    return { error: 'El contenido clínico no está cifrado con la llave institucional vigente. Recargue la página e intente de nuevo.' };
  }
  const faltante = camposObligatorios.find((campo) => typeof datos?.[campo] !== 'string' || !datos[campo].trim());
  if (faltante) {
    return { error: `El contenido clínico cifrado no incluye el campo obligatorio "${faltante}".` };
  }
  return { datos };
}

// Verifica una firma ECDSA. Primero intenta el formato v2 (bloque de
// metadatos + hash) y, si no coincide, prueba v1 (firma sobre el hash
// solamente) para preservar la verificabilidad de registros antiguos.
export function verificarFirmaRegistro(bloque, firmaHex, llavePublicaPem) {
  if (!firmaHex || !llavePublicaPem) return false;

  if (CryptoService.verificarFirma(bloque, firmaHex, llavePublicaPem)) {
    return true;
  }

  if (bloque.hash_integridad) {
    return CryptoService.verificarFirma(bloque.hash_integridad, firmaHex, llavePublicaPem);
  }

  return false;
}
