// =============================================================================
// JOB DE COMPROBACIÓN DE DATOS (EGSI) — Auditoría de Integridad completa.
//
// Recorre TODAS las historias clínicas (Medicina General y Rehabilitación
// Física) y verifica, para cada criptograma:
//   (1) checksum ASCII  -> réplica de integridad de bajo costo
//   (2) hash SHA-256    -> integridad criptográfica del contenido
//   (3) firma ECDSA     -> autenticidad de metadatos + contenido
//   (4) descifrado real -> comprobación de que la llave actual lo lee
//
// Escribe el resultado como INCIDENTE de seguridad si se detectan anomalías,
// con detalle del registro afectado (nunca contenido clínico en claro).
//
// Uso:
//   node scripts/jobComprobacionIntegridad.js            -> audita y reporta
//   node scripts/jobComprobacionIntegridad.js --backfill-checksum -> recalcula
//        e inserta el checksum ASCII en los registros pre-migración
//   node scripts/jobComprobacionIntegridad.js --encadenar-hash -> calcula y
//        persiste hash_anterior/hash_registro en los registros pre-migración
// =============================================================================
import { sequelize } from '../db/conexion.js';
import { CryptoService } from '../utils/cryptoService.js';
import { IncidenteSeguridadModel } from '../Models/incidenteseguridad.js';
import {
  HistoriaClinicaMGModel,
  ContenidoCifradoMGModel,
  HistoriaClinicaRFModel,
  ContenidoCifradoRFModel,
  PacienteModel,
  MedicoModel,
} from '../Models/index.js';
import { verificarRegistroMG, verificarRegistroRF, resumir, verificarCadena, cargarLlaveInstitucionalParaAuditoria } from '../utils/integridadJob.js';
import { construirHashRegistro } from '../utils/hashChain.js';
import { fechaLocalISO } from '../utils/fecha.js';

const flagBackfill = process.argv.includes('--backfill-checksum');
const flagEncadenar = process.argv.includes('--encadenar-hash');

// -----------------------------------------------------------------------------
// Encadenado de hashes sobre registros pre-migración (--encadenar-hash)
// Recorre en orden cronológico y va "cosiendo" hash_anterior -> hash_registro.
// Idempotente: solo toca registros con hash_registro IS NULL, y respeta los
// eslabones ya registrados (el último de ellos pasa a ser el previo siguiente).
// -----------------------------------------------------------------------------
async function encadenar(modelo, tipo, campoCadena) {
  const registros = await modelo.findAll({
    order: [['fecha', 'ASC'], [[campoCadena, 'ASC']]],
  });
  let prev = null;
  let n = 0;
  for (const h of registros) {
    if (h.hash_registro != null) {
      prev = h.hash_registro; // eslabón ya existente: continúa desde ahí
      continue;
    }
    const hashAnterior = prev;
    const hashRegistro = construirHashRegistro(tipo, {
      id_paciente: h.id_paciente,
      id_medico: h.id_cuenta_auditoria,
      fecha: h.fecha,
      hash_integridad: h.hash_integridad,
      hash_anterior: hashAnterior,
    });
    await modelo.update(
      { hash_anterior: hashAnterior, hash_registro: hashRegistro },
      { where: { [campoCadena]: h[campoCadena] } }
    );
    prev = hashRegistro;
    n++;
  }
  console.log(`Cadena ${tipo}: ${n} eslabón(es) encadenado(s).`);
}

async function main() {
  if (flagBackfill) {
    console.log('Backfill de checksum ASCII activado.');
  }
  if (flagEncadenar) {
    console.log('Encadenado forense de hashes activado.');
    await encadenar(HistoriaClinicaMGModel, 'mg', 'id_historia_mg');
    await encadenar(HistoriaClinicaRFModel, 'rf', 'id_rf');
  }

  const [mg, rf] = await Promise.all([
    HistoriaClinicaMGModel.findAll({
      include: [
        { model: ContenidoCifradoMGModel, as: 'contenidoCifrado' },
        { model: PacienteModel, as: 'paciente', attributes: ['nombres', 'apellidos'] },
        { model: MedicoModel, as: 'medico', attributes: ['nombres'] },
      ],
      order: [['fecha', 'DESC']],
    }),
    HistoriaClinicaRFModel.findAll({
      include: [
        { model: ContenidoCifradoRFModel, as: 'contenidoCifradoRF' },
        { model: PacienteModel, as: 'paciente', attributes: ['nombres', 'apellidos'] },
        { model: MedicoModel, as: 'medico', attributes: ['nombres'] },
      ],
      order: [['fecha', 'DESC']],
    }),
  ]);

  // Backfill de la réplica ASCII en registros pre-migración (una sola vez)
  if (flagBackfill) {
    let n = 0;
    for (const hc of mg) {
      const c = hc.contenidoCifrado;
      if (c && c.checksum_ascii == null) {
        await ContenidoCifradoMGModel.update(
          { checksum_ascii: CryptoService.calcularChecksumASCII(c.payload_clinico_mg) },
          { where: { id_dato: c.id_dato } }
        );
        n++;
      }
    }
    for (const hc of rf) {
      const c = hc.contenidoCifradoRF;
      if (c && c.checksum_ascii == null) {
        await ContenidoCifradoRFModel.update(
          { checksum_ascii: CryptoService.calcularChecksumASCII(c.payload_clinico_rf) },
          { where: { id_dato: c.id_dato } }
        );
        n++;
      }
    }
    console.log(`Backfill completado: ${n} registro(s) con réplica ASCII calculada.`);
  }

  const llaveInstitucional = cargarLlaveInstitucionalParaAuditoria();
  const resMG = mg.map((hc) => verificarRegistroMG(hc, llaveInstitucional));
  const resRF = rf.map((hc) => verificarRegistroRF(hc, llaveInstitucional));

  const resumen = resumir([...resMG, ...resRF]);

  // Cadena forense de hashes: se audita la continuidad de los eslabones.
  const cadenaMG = verificarCadena(mg, 'mg');
  const cadenaRF = verificarCadena(rf, 'rf');
  resumen.cadena_mg_continua = cadenaMG.continua;
  resumen.cadena_rf_continua = cadenaRF.continua;
  resumen.desviaciones_cadena_mg = cadenaMG.desviaciones;
  resumen.desviaciones_cadena_rf = cadenaRF.desviaciones;

  // Registrar alerta global en incidentes si hay problemas
  const conProblemas = [...resMG, ...resRF].filter(r => r.estado === 'Alterado');
  const cadenaRota = !cadenaMG.continua || !cadenaRF.continua;
  if (conProblemas.length > 0 || cadenaRota) {
    await IncidenteSeguridadModel.create({
      fecha_incidente: fechaLocalISO(),
      tipo: 'AUDITORIA_PROGRAMADA',
      descripcion: `Job de comprobación de datos: ${conProblemas.length} registro(s) con integridad alterada${cadenaRota ? ' y cadena forense de hashes COMPROMETIDA (MG ' + cadenaMG.desviaciones.length + ' desviaciones, RF ' + cadenaRF.desviaciones.length + ' desviaciones)' : ''}.`,
      datos_afectados: `${conProblemas.length} registro(s)${cadenaRota ? ' + cadena' : ''}`,
      accion_tomada: 'Revisar y restaurar desde respaldo o llave de firma.',
      notificado_autoridad: false,
      notificado_titulares: false,
      estado: 'Abierto',
      registrado_por: null,
    });
  }

  console.log('\n===== RESUMEN DE AUDITORÍA =====');
  console.log(JSON.stringify(resumen, null, 2));
  console.log('\nCadena MG continua?', cadenaMG.continua, '| Cadena RF continua?', cadenaRF.continua);
  if (cadenaMG.desviaciones.length) console.log('Desviaciones cadena MG:', JSON.stringify(cadenaMG.desviaciones));
  if (cadenaRF.desviaciones.length) console.log('Desviaciones cadena RF:', JSON.stringify(cadenaRF.desviaciones));
  console.log('\nResultados MG:', JSON.stringify(resMG.map(r => ({ id: r.id_historia_mg, estado: r.estado, cadena_ok: r.cadena_ok }))));
  console.log('Resultados RF:', JSON.stringify(resRF.map(r => ({ id: r.id_rf, estado: r.estado, cadena_ok: r.cadena_ok }))));

  await sequelize.close();
  process.exit(conProblemas.length > 0 || cadenaRota ? 1 : 0);
}

main().catch(async (e) => {
  console.error('Error en el job de comprobación:', e);
  await sequelize.close();
  process.exit(2);
});
