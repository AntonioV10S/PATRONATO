import { CryptoService } from './cryptoService.js';
import { Op } from 'sequelize';

// =============================================================================
// CADENA DE HASHES (HASH CHAIN) — Inmutabilidad forense de historias clínicas.
//
// Cada historia clínica (MG o RF) almacena:
//   - hash_anterior : SHA-256 del hash_registro del eslabón previo de la
//                     cadena (ordenada por fecha ASC, id ASC). NULL en el
//                     primer registro (génesis).
//   - hash_registro : SHA-256 de la entrada canónica que amarra el contenido
//                     (hash_integridad del criptograma) + los metadatos de
//                     identificación + el eslabón anterior:
//
//         entrada = tipo | id_paciente | id_medico | fecha | hash_integridad | hash_anterior
//         hash_registro = SHA256(entrada)
//
// Con esto, modificar UNA SOLA historia (su contenido, su paciente, su fecha
// o su médico firmante) rompe su hash_registro; y ACTUALIZAR el hash_registro
// a mano rompe la coincidencia con el hash_anterior del siguiente eslabón.
// Solo el TRIGGER de base de datos (inmutabilidad.sql) + esta validación en
// verificar-todas pueden demostrar la integridad total de la cadena.
// =============================================================================

const PREFIJO_GENESIS = 'GENESIS';

// Claves fijas y distintas para el advisory lock de Postgres (pg_advisory_xact_lock
// toma un bigint). Una por cada cadena independiente (MG / RF), para no
// serializar innecesariamente entre especialidades distintas.
const CLAVE_LOCK_CADENA = { mg: 913200001, rf: 913200002 };

/**
 * Obtiene el último eslabón de la cadena (para calcular hash_anterior de un
 * registro nuevo) de forma segura ante inserciones concurrentes.
 *
 * Un simple SELECT ... ORDER BY ... LIMIT 1 (aunque esté dentro de la misma
 * transacción de creación) NO es suficiente: dos transacciones concurrentes
 * pueden leer el mismo "último eslabón" antes de que ninguna haga commit,
 * generando dos registros con el mismo hash_anterior (la cadena se bifurca).
 * Un lock de fila (SELECT ... FOR UPDATE) tampoco alcanza aquí, porque la fila
 * "más reciente" cambia con cada inserción — bloquear una fila concreta no
 * evita que la segunda transacción siga viendo esa misma fila como "la
 * última" tras el commit de la primera.
 *
 * La solución correcta es un advisory lock de transacción (pg_advisory_xact_lock):
 * serializa el tramo crítico "leer último eslabón + insertar" para toda la
 * cadena de ese tipo (mg/rf), sin necesidad de tocar el esquema, y se libera
 * solo automáticamente al hacer commit o rollback de la transacción.
 *
 * @param {object} opciones
 * @param {import('sequelize').Model} opciones.modelo   HistoriaClinicaMGModel o HistoriaClinicaRFModel.
 * @param {string} opciones.campoIdOrden                Columna de desempate ('id_historia_mg' | 'id_rf').
 * @param {'mg'|'rf'} opciones.tipo
 * @param {import('sequelize').Sequelize} opciones.sequelize
 * @param {import('sequelize').Transaction} opciones.transaction
 * @returns {Promise<string|null>} hash_registro del eslabón previo, o null si es el primero.
 */
export async function obtenerEslabonPrevio({ modelo, campoIdOrden, tipo, sequelize, transaction }) {
  const clave = CLAVE_LOCK_CADENA[tipo];
  if (!clave) throw new Error(`Tipo de cadena desconocido: ${tipo}`);

  // Bloquea el tramo crítico para esta cadena hasta que la transacción actual
  // termine (commit o rollback) — cualquier otra creación concurrente del
  // mismo tipo espera aquí en vez de leer un eslabón previo obsoleto.
  await sequelize.query('SELECT pg_advisory_xact_lock(:clave)', {
    replacements: { clave },
    transaction,
  });

  const eslabonPrevio = await modelo.findOne({
    where: { hash_registro: { [Op.ne]: null } },
    order: [['fecha', 'DESC'], [campoIdOrden, 'DESC']],
    transaction,
  });
  return eslabonPrevio ? eslabonPrevio.hash_registro : null;
}

/**
 * Calcula el hash de un eslabón de la cadena forense.
 * @param {'mg'|'rf'} tipo  Especialidad de la historia clínica.
 * @param {object} datos    { id_paciente, id_medico, fecha, hash_integridad, hash_anterior }
 * @returns {string} Hash SHA-256 en hexadecimal.
 */
export function construirHashRegistro(tipo, { id_paciente, id_medico, fecha, hash_integridad, hash_anterior }) {
  const eslabonPrev = hash_anterior || PREFIJO_GENESIS;
  const entrada = [
    String(tipo),
    String(id_paciente ?? ''),
    String(id_medico ?? ''),
    String(fecha ?? ''),
    String(hash_integridad ?? ''),
    String(eslabonPrev),
  ].join('|');
  return CryptoService.calcularHashSHA256(entrada);
}

function idDeRegistro(h) {
  return h.id_historia_mg ?? h.id_rf;
}

function fechaDeRegistro(h) {
  return String(h.fecha ?? '');
}

/**
 * Verifica la continuidad de la cadena completa de hashes para un conjunto de
 * registros (que deben venir con `hash_anterior` y `hash_registro` cargados).
 * Registros LEGACY (sin hash_registro) se reportan como `null` (no
 * participan) y no rompen la cadena alrededor de ellos.
 *
 * @param {Array} registros  Historias (MG o RF) desde el ORM.
 * @param {'mg'|'rf'} tipo
 * @returns {{ continua: boolean, desviaciones: Array, porId: Map<string, boolean|null> }}
 */
export function verificarCadena(registros, tipo) {
  const ordenados = [...registros].sort((a, b) => {
    const fa = fechaDeRegistro(a);
    const fb = fechaDeRegistro(b);
    if (fa !== fb) return fa < fb ? -1 : 1;
    return Number(idDeRegistro(a)) - Number(idDeRegistro(b));
  });

  const porId = new Map();
  const desviaciones = [];
  let prev = null; // hash_registro del último eslabón con metadatos de cadena

  ordenados.forEach((h, indice) => {
    const id = String(idDeRegistro(h));
    const real = h.hash_registro || null;

    // Registros anteriores a la implementación de la cadena (sin hash_registro):
    // no son auditables, se marcan null y no alteran el eslabón previo.
    if (!real) {
      porId.set(id, null);
      return;
    }

    const prefijoOk = String(h.hash_anterior ?? '') === String(prev ?? '');
    const hashOk = real === construirHashRegistro(tipo, {
      id_paciente: h.id_paciente,
      id_medico: h.id_cuenta_auditoria,
      fecha: h.fecha,
      hash_integridad: h.hash_integridad,
      hash_anterior: h.hash_anterior,
    });

    const valido = prefijoOk && hashOk;
    porId.set(id, valido);
    if (!valido) {
      desviaciones.push({ posicion: indice + 1, id: Number(id), prefijo_ok: prefijoOk, hash_ok: hashOk });
    }
    prev = real;
  });

  return { continua: desviaciones.length === 0, desviaciones, porId };
}

/**
 * Verificación de cadena para UN registro individual (usada en
 * verificarIntegridad y en cada fila de verificar-todas): comprueba que su
 * propio hash_registro se recalcula correctamente (autoconstistencia).
 * La CONTINUIDAD con el eslabón anterior/siguiente solo la garantiza
 * `verificarCadena` sobre el conjunto completo.
 * @returns {boolean|null} true/false si el registro tiene cadena; null si es legacy.
 */
export function autoverificarRegistro(tipo, h) {
  if (h.hash_registro == null && h.hash_anterior == null) return null;
  if (h.hash_registro == null) return false;
  const calculado = construirHashRegistro(tipo, {
    id_paciente: h.id_paciente,
    id_medico: h.id_cuenta_auditoria,
    fecha: h.fecha,
    hash_integridad: h.hash_integridad,
    hash_anterior: h.hash_anterior,
  });
  return calculado === h.hash_registro;
}