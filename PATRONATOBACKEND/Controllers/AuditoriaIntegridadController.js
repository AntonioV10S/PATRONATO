import { HistoriaClinicaMGModel, ContenidoCifradoMGModel, HistoriaClinicaRFModel, ContenidoCifradoRFModel, PacienteModel, MedicoModel, IncidenteSeguridadModel, AuditoriaCryptoModel } from '../Models/index.js';
import { Op } from 'sequelize';
import { fechaLocalISO } from '../utils/fecha.js';
import { verificarRegistroMG, verificarRegistroRF, resumir, cargarLlaveInstitucionalParaAuditoria } from '../utils/integridadJob.js';
import { verificarCadena } from '../utils/hashChain.js';
import { registrarAuditoria } from '../utils/auditoriaService.js';

// =============================================================================
// Auditoría de integridad global (EGSI) expuesta al Administrador.
// Ejecuta la MISMA verificación que el job programado para MG y RF, persiste
// un evento de auditoría y abre un INCIDENTE de seguridad si se encuentra
// cualquier registro alterado. No devuelve contenido clínico.
// =============================================================================

export const AuditoriaIntegridadController = {

    // POST /auditoria/comprobacion-integridad  (solo Administrador)
    comprobacionMasiva: async (req, res) => {
        try {
            const [mg, rf] = await Promise.all([
                HistoriaClinicaMGModel.findAll({
                    include: [
                        { model: ContenidoCifradoMGModel, as: 'contenidoCifrado' },
                        { model: PacienteModel, as: 'paciente', attributes: ['nombres', 'apellidos'] },
                        { model: MedicoModel, as: 'medico', attributes: ['nombres'] }
                    ],
                    order: [['fecha', 'DESC']]
                }),
                HistoriaClinicaRFModel.findAll({
                    include: [
                        { model: ContenidoCifradoRFModel, as: 'contenidoCifradoRF' },
                        { model: PacienteModel, as: 'paciente', attributes: ['nombres', 'apellidos'] },
                        { model: MedicoModel, as: 'medico', attributes: ['nombres'] }
                    ],
                    order: [['fecha', 'DESC']]
                })
            ]);

            // Llave institucional cargada UNA sola vez para todo el barrido.
            const llaveInstitucional = cargarLlaveInstitucionalParaAuditoria();
            const informesMG = mg.map((hc) => verificarRegistroMG(hc, llaveInstitucional));
            const informesRF = rf.map((hc) => verificarRegistroRF(hc, llaveInstitucional));
            const conjuntos = [...informesMG, ...informesRF];
            const resumen = resumir(conjuntos);
            const alterados = conjuntos.filter(r => r.estado === 'Alterado');

            // Continuidad de la cadena forense de hashes — esta es la MISMA
            // comprobación que hace scripts/jobComprobacionIntegridad.js. Antes
            // este endpoint solo revisaba hash/firma/checksum por registro y
            // nunca detectaba una cadena rota (p. ej. por una bifurcación).
            const cadenaMG = verificarCadena(mg, 'mg');
            const cadenaRF = verificarCadena(rf, 'rf');
            resumen.cadena_mg_continua = cadenaMG.continua;
            resumen.cadena_rf_continua = cadenaRF.continua;
            resumen.desviaciones_cadena_mg = cadenaMG.desviaciones;
            resumen.desviaciones_cadena_rf = cadenaRF.desviaciones;
            const cadenaRota = !cadenaMG.continua || !cadenaRF.continua;

            // Si hay registros alterados o la cadena está rota, se abre un
            // incidente de seguridad (EGSI)
            if (alterados.length > 0 || cadenaRota) {
                try {
                    await IncidenteSeguridadModel.create({
                        fecha_incidente: fechaLocalISO(),
                        tipo: 'INTEGRIDAD_ALTERADA',
                        descripcion: `Comprobación masiva: ${alterados.length} registro(s) con integridad alterada${cadenaRota ? ' y cadena forense de hashes COMPROMETIDA (MG ' + cadenaMG.desviaciones.length + ' desviaciones, RF ' + cadenaRF.desviaciones.length + ' desviaciones)' : ''}. Requiere restauración desde respaldo o revisión de llaves.`,
                        datos_afectados: `${alterados.length} registro(s) de historias clínicas${cadenaRota ? ' + cadena' : ''}`,
                        accion_tomada: 'Notificación generada automáticamente por la comprobación de datos.',
                        notificado_autoridad: false,
                        notificado_titulares: false,
                        estado: 'Abierto',
                        registrado_por: req.user?.id_cuenta ?? null
                    });
                } catch (errInc) {
                    console.error('No se pudo abrir incidente:', errInc.message);
                }
            }

            // Auditoría desencadenada del barrido completo
            await registrarAuditoria({
                req,
                id_cuenta: req.user?.id_cuenta,
                tabla_afectada: 'historias_clinicas_mg',
                id_registro: 0,
                operacion: 'COMPROBACION_INTEGRIDAD_GLOBAL',
                resultado: alterados.length === 0 && !cadenaRota,
                detalle: `MG+RF: ${resumen.total} verificados, ${resumen.alterados} alterados, ${resumen.noDescifrables} no descifrables, ${resumen.sinContenido} sin contenido. Cadena: ${cadenaRota ? 'ROTA' : 'continua'}.`
            });

            return res.json({
                result: {
                    resumen,
                    alterados: alterados.map(r => ({ especialidad: r.id_historia_mg ? 'MG' : 'RF', id: r.id_historia_mg ?? r.id_rf, detalle: r.detalle }))
                },
                code: '201'
            });
        } catch (error) {
            return res.status(500).json({ mensaje: 'Error al ejecutar la comprobación de integridad', error: error.message });
        }
    },

    // GET /auditoria/paciente/:id_paciente  (solo Administrador)
    // Trazabilidad LOPDP del expediente de un paciente: qué registros clínicos
    // existen (fecha, especialidad, médico firmante, lugar) con su estado de
    // integridad, y quién accedió al expediente y cuándo. NO devuelve
    // diagnósticos ni contenido clínico: el Administrador audita, no atiende.
    trazabilidadPaciente: async (req, res) => {
        try {
            const { id_paciente } = req.params;
            const paciente = await PacienteModel.findByPk(id_paciente, {
                attributes: ['id_paciente', 'nombres', 'apellidos', 'bloqueado_datos', 'consentimiento_datos', 'fecha_consentimiento']
            });
            if (!paciente) return res.status(404).json({ mensaje: 'Paciente no encontrado' });

            const [mg, rf] = await Promise.all([
                HistoriaClinicaMGModel.findAll({
                    where: { id_paciente },
                    include: [
                        { model: ContenidoCifradoMGModel, as: 'contenidoCifrado' },
                        { model: MedicoModel, as: 'medico', attributes: ['nombres'] }
                    ]
                }),
                HistoriaClinicaRFModel.findAll({
                    where: { id_paciente },
                    include: [
                        { model: ContenidoCifradoRFModel, as: 'contenidoCifradoRF' },
                        { model: MedicoModel, as: 'medico', attributes: ['nombres'] }
                    ]
                })
            ]);

            const llaveInstitucional = cargarLlaveInstitucionalParaAuditoria();
            const registros = [
                ...mg.map((hc) => {
                    const v = verificarRegistroMG(hc, llaveInstitucional);
                    return {
                        especialidad: 'Medicina General', id: hc.id_historia_mg, fecha: hc.fecha,
                        medico: hc.medico?.nombres || '—', lugar_atencion: hc.lugar_atencion || '—',
                        estado_integridad: v.estado, detalle_integridad: v.detalle
                    };
                }),
                ...rf.map((hc) => {
                    const v = verificarRegistroRF(hc, llaveInstitucional);
                    return {
                        especialidad: 'Rehabilitación Física', id: hc.id_rf, fecha: hc.fecha,
                        medico: hc.medico?.nombres || '—', lugar_atencion: hc.lugar_atencion || '—',
                        estado_integridad: v.estado, detalle_integridad: v.detalle
                    };
                })
            ].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || b.id - a.id);

            const condiciones = [{ tabla_afectada: 'pacientes', id_registro: id_paciente }];
            if (mg.length) condiciones.push({ tabla_afectada: 'historias_clinicas_mg', id_registro: mg.map((h) => h.id_historia_mg) });
            if (rf.length) condiciones.push({ tabla_afectada: 'historias_clinicas_rf', id_registro: rf.map((h) => h.id_rf) });
            const accesos = await AuditoriaCryptoModel.findAll({
                where: { [Op.or]: condiciones },
                include: [{ model: MedicoModel, as: 'cuenta', attributes: ['nombres'] }],
                order: [['fecha_hora', 'DESC']],
                limit: 100
            });

            registrarAuditoria({
                req,
                id_cuenta: req.user?.id_cuenta,
                tabla_afectada: 'pacientes',
                id_registro: id_paciente,
                operacion: 'AUDITORIA_TRAZABILIDAD',
                resultado: true,
                detalle: `Revisión de trazabilidad del expediente del paciente #${id_paciente} (sin contenido clínico)`
            });

            return res.json({
                result: {
                    paciente,
                    registros,
                    accesos: accesos.map((a) => ({
                        fecha_hora: a.fecha_hora,
                        operacion: a.operacion,
                        resultado: a.resultado,
                        usuario: a.cuenta?.nombres || (a.id_cuenta ? `Cuenta #${a.id_cuenta}` : 'Sistema'),
                        ip_origen: a.ip_origen
                    }))
                },
                code: '201'
            });
        } catch (error) {
            return res.status(500).json({ mensaje: 'Error al consultar la trazabilidad del paciente', error: error.message });
        }
    },

    // GET /auditoria/eventos  (solo Administrador)
    listarEventos: async (req, res) => {
        try {
            const datos = await AuditoriaCryptoModel.findAll({
                order: [['fecha_hora', 'DESC']],
                limit: 200
            });
            return res.json({ result: datos });
        } catch (error) {
            return res.status(500).json({ mensaje: 'Error al listar eventos de auditoría', error: error.message });
        }
    }
};
