import {
    HistoriaClinicaRFModel,
    ContenidoCifradoRFModel,
    MedicoModel,
    PacienteModel,
    CitaModel,
    RolModel,
    DiagnosticoModel,
    TratamientoModel,
    LlaveEccModel
} from '../Models/index.js';
import { AsignacionModel } from '../Models/asignaciones.js';
import { descifrarPaciente } from './PacienteController.js';
import { CryptoService } from '../utils/cryptoService.js';
import {
    obtenerLlavePublicaInstitucional,
    obtenerLlavePrivadaInstitucional,
} from '../utils/institutionalKeys.js';
import { bloqueFirmaRF, normalizarFechaAtencion, comprobarFirmaCliente, validarContenidoCifrado } from '../utils/integridadHistoria.js';
import { marcarCitasAtendidasHoy } from './CitaController.js';
import { registrarAuditoria } from '../utils/auditoriaService.js';
import { verificarRegistroRF, resumir, verificarCadena, cargarLlaveInstitucionalParaAuditoria } from '../utils/integridadJob.js';
import { construirHashRegistro, obtenerEslabonPrevio } from '../utils/hashChain.js';
import { sequelize } from '../db/conexion.js';
import { Op } from 'sequelize';
import { fechaLocalISO } from '../utils/fecha.js';

export const HistoriaClinicaRFController = {

    // POST /rf/historias -> Consulta firmada EN EL NAVEGADOR (ver la nota
    // equivalente en HistoriaClinicaMGController.crearHistoria). El servidor
    // recibe criptograma + firma ECDSA y los valida; la llave privada del
    // médico nunca viaja.
    store: async (req, res) => {
        const t = await sequelize.transaction();
        try {
            const {
                id_paciente, id_tratamiento, id_diagnostico, lugar_atencion,
                certificado, edad, grupo_atencion,
                fecha, contenido_cifrado, firma_ecdsa, llavePrivadaPem
            } = req.body;

            const id_medico = req.user.id_cuenta;

            if (llavePrivadaPem) {
                await t.rollback();
                return res.status(400).json({ message: "Actualice la página (tecla F5) y vuelva a intentarlo." });
            }
            if (!id_paciente || !id_tratamiento || !id_diagnostico || !lugar_atencion || !contenido_cifrado || !firma_ecdsa) {
                await t.rollback();
                return res.status(400).json({ message: "Faltan datos obligatorios de la consulta o su firma digital." });
            }

            // La fecha de atención la fija el servidor (igual que en Medicina
            // General): la cadena forense se ordena por fecha y una fecha fuera
            // de orden rompía la verificación de continuidad de la cadena.
            const fechaAtencion = normalizarFechaAtencion();
            if (fecha !== fechaAtencion) {
                await t.rollback();
                return res.status(409).json({ message: "La fecha de atención cambió mientras se firmaba. Vuelva a guardar la consulta." });
            }

            const contenido = validarContenidoCifrado(contenido_cifrado, obtenerLlavePrivadaInstitucional(), ['motivo_consulta']);
            if (contenido.error) {
                await t.rollback();
                return res.status(400).json({ message: contenido.error });
            }

            const hashIntegridad = CryptoService.calcularHashSHA256(contenido_cifrado);
            // Réplica de integridad ASCII (EGSI) para los jobs de comprobación.
            const checksumASCII = CryptoService.calcularChecksumASCII(contenido_cifrado);
            // Firma v2: cubre metadatos + hash (ver utils/integridadHistoria.js).
            const certificadoFinal = certificado || false;
            const bloqueFirma = bloqueFirmaRF({
                id_paciente, id_tratamiento, id_diagnostico, id_medico,
                fecha: fechaAtencion,
                lugar_atencion,
                certificado: certificadoFinal,
                edad,
                hash_integridad: hashIntegridad
            });

            // Se guarda la llave PÚBLICA activa del médico junto con el registro,
            // no solo su id, para que el registro siga siendo verificable aunque
            // el médico rote su llave privada más adelante.
            const llaveActivaMedico = await LlaveEccModel.findOne({
                where: { creado_por: id_medico, activa: true },
                order: [['fecha_creacion', 'DESC']],
                transaction: t
            });

            const firmaECC = comprobarFirmaCliente(bloqueFirma, firma_ecdsa, llaveActivaMedico);
            if (firmaECC.error) {
                await t.rollback();
                return res.status(400).json({ message: firmaECC.error });
            }

            // Cadena forense de hashes: enlaza este registro con el eslabón previo
            // (orden cronológico). obtenerEslabonPrevio serializa este tramo con
            // un advisory lock para que dos creaciones concurrentes no lean el
            // mismo "último eslabón".
            const hashAnterior = await obtenerEslabonPrevio({
                modelo: HistoriaClinicaRFModel,
                campoIdOrden: 'id_rf',
                tipo: 'rf',
                sequelize,
                transaction: t
            });
            const hashRegistro = construirHashRegistro('rf', {
                id_paciente, id_medico,
                fecha: fechaAtencion,
                hash_integridad: hashIntegridad,
                hash_anterior: hashAnterior
            });

            // Persistencia Base
            const nuevaHC = await HistoriaClinicaRFModel.create({
                id_paciente,
                id_tratamiento,
                id_diagnostico,
                id_cuenta_auditoria: id_medico,
                lugar_atencion,
                certificado: certificadoFinal,
                fecha: fechaAtencion,
                edad,
                firma_ecdsa: firmaECC.firma,
                hash_integridad: hashIntegridad,
                llave_publica_pem: llaveActivaMedico.llave_publica_pem,
                hash_anterior: hashAnterior,
                hash_registro: hashRegistro
            }, { transaction: t });

            // Persistencia Satélite 1:1 (la columna real de la tabla es id_rf).
            await ContenidoCifradoRFModel.create({
                id_rf: nuevaHC.id_rf,
                payload_clinico_rf: contenido_cifrado,
                checksum_ascii: checksumASCII
            }, { transaction: t });

            // Grupo prioritario del paciente y cierre de su cita de hoy en
            // Rehabilitación Física (queda "Atendida" automáticamente).
            const paciente = await PacienteModel.findByPk(id_paciente, { transaction: t });
            if (paciente) {
                if (grupo_atencion) paciente.grupo_a_prioritaria = grupo_atencion;
                await paciente.save({ transaction: t });
                await marcarCitasAtendidasHoy(paciente.cedula_hash, 'Rehabilitación Física', t);
            }

            await t.commit();

            registrarAuditoria({
                req,
                id_cuenta: id_medico,
                tabla_afectada: 'historias_clinicas_rf',
                id_registro: nuevaHC.id_rf,
                operacion: 'CREAR_HISTORIA_RF',
                resultado: true,
                detalle: `Consulta RF #${nuevaHC.id_rf} firmada en el navegador (ECDSA P-256) para el paciente #${id_paciente}`
            });

            return res.status(201).json({ result: "Datos guardados", code: '201', id_registro: nuevaHC.id_rf });

        } catch (error) {
            await t.rollback();
            return res.status(500).json({ mensaje: "Error al guardar historia RF", error: error.message });
        }
    },

    // GET /historia-rf/:id
    show: async (req, res) => {
        try {
            const { id } = req.params;
            const id_medico_consulta = req.user.id_cuenta;

            const hc = await HistoriaClinicaRFModel.findByPk(id, {
                include: [{ model: ContenidoCifradoRFModel, as: 'contenidoCifradoRF' }]
            });

            if (!hc) return res.status(404).json({ message: "Registro clínico no encontrado." });

            if (!hc.contenidoCifradoRF) {
                return res.status(404).json({ message: "No se encontró el contenido de esta consulta. Informe al Administrador." });
            }

            // Ver el comentario equivalente en HistoriaClinicaController.js. Dentro
            // de la misma especialidad, cualquier médico puede LEER el registro
            // de un colega para corroborar antecedentes (nunca editar).
            if (String(hc.id_cuenta_auditoria) !== String(id_medico_consulta)) {
                const rolConsultante = await RolModel.findByPk(req.user?.id_rol);
                const esAdministrador = rolConsultante && rolConsultante.rol === 'Administrador';
                const esMismaEspecialidad = rolConsultante && rolConsultante.rol === 'Rehabilitación Física';

                if (!esAdministrador && !esMismaEspecialidad) {
                    const hoy = fechaLocalISO();
                    const permisoActivo = await AsignacionModel.findOne({
                        where: {
                            id_medico_titular: hc.id_cuenta_auditoria,
                            id_medico_reemplazo: id_medico_consulta,
                            estado: true,
                            fecha_inicio: { [Op.lte]: hoy },
                            fecha_fin: { [Op.gte]: hoy }
                        }
                    });
                    if (!permisoActivo) return res.status(403).json({ message: "Acceso denegado: No cuenta con asignación o reemplazo legal vigente para auditar este registro." });
                }
            }

            const llavePrivadaInstitucional = obtenerLlavePrivadaInstitucional();
            const datosDescifradosStr = CryptoService.descifrarConECDH(hc.contenidoCifradoRF.payload_clinico_rf, llavePrivadaInstitucional);

            // Auditoría desencadenada (EGSI): trazabilidad del acceso al
            // expediente clínico de Rehabilitación Física.
            registrarAuditoria({
                req,
                id_cuenta: id_medico_consulta,
                tabla_afectada: 'historias_clinicas_rf',
                id_registro: hc.id_rf,
                operacion: 'ACCESO_HISTORIA_RF',
                resultado: true,
                detalle: `Lectura del expediente clínico RF #${hc.id_rf}`
            });

            return res.json({
                result: {
                    ...hc.toJSON(),
                    datos_sensibles: JSON.parse(datosDescifradosStr)
                }
            });
        } catch (error) {
            return res.status(500).json({ message: "Error al recuperar historia", error: error.message });
        }
    },

    // GET /historia-rf/paciente/:id
    ConsultasPacientesRF: async (req, res) => {
        try {
            const { id } = req.params;
            const datos = await HistoriaClinicaRFModel.findAll({
                where: { id_paciente: id },
                include: [
                    { model: PacienteModel, as: 'paciente' },
                    { model: DiagnosticoModel, as: 'diagnostico' },
                    { model: TratamientoModel, as: 'tratamientos' }
                ]
            });
            if (datos.length !== 0) {
                // Nunca exponer los criptogramas crudos del paciente al frontend.
                const resultado = datos.map((hc) => {
                    const hcJSON = hc.toJSON();
                    if (hcJSON.paciente) {
                        hcJSON.paciente = descifrarPaciente(hcJSON.paciente);
                    }
                    return hcJSON;
                });
                return res.json({ result: resultado, code: '201' });
            }
            return res.json({ result: "Datos vacios", code: '202' });
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    // GET /historia-rf/filtrar/fechas/:fechaInicial/:fechaFinal
    FiltradoFecha: async (req, res) => {
        try {
            const { fechaInicial, fechaFinal } = req.params;
            if (fechaInicial > fechaFinal) return res.json({ result: "Error en fechas", code: '203' });

            // "Mis consultas": solo las firmadas por este profesional (ver nota en MG).
            const condicion = {
                id_cuenta_auditoria: req.user.id_cuenta,
                ...(fechaInicial === fechaFinal ? { fecha: fechaInicial } : { fecha: { [Op.between]: [fechaInicial, fechaFinal] } })
            };

            const datos = await HistoriaClinicaRFModel.findAll({
                where: condicion,
                include: [
                    { model: PacienteModel, as: 'paciente' },
                    { model: TratamientoModel, as: 'tratamientos' },
                    { model: MedicoModel, as: 'medico', attributes: ['nombres'] }
                ]
            });

            const resultado = datos.map((hc) => {
                const hcJSON = hc.toJSON();
                if (hcJSON.paciente) {
                    hcJSON.paciente = descifrarPaciente(hcJSON.paciente);
                }
                return hcJSON;
            });

            if (resultado.length !== 0) return res.json({ result: resultado, code: '201' });
            return res.json({ result: "Datos vacios", code: '202' });
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    // GET /historia-rf/estadisticas/:fechaInicial/:fechaFinal/:especialidad
    DatosEstadisticos: async (req, res) => {
        try {
            const { fechaInicial, fechaFinal, especialidad } = req.params;
            const idMedico = req.user.id_cuenta;

            const historiasPropias = await HistoriaClinicaRFModel.findAll({
                where: { fecha: { [Op.between]: [fechaInicial, fechaFinal] }, id_cuenta_auditoria: idMedico }
            });

            let pacientesNuevos = 0, pacientesSeguimiento = 0;
            for (const h of historiasPropias) {
                const primeraConsulta = await HistoriaClinicaRFModel.findOne({
                    where: { id_paciente: h.id_paciente },
                    order: [['fecha', 'ASC'], ['id_rf', 'ASC']]
                });
                if (primeraConsulta && String(primeraConsulta.id_rf) === String(h.id_rf)) pacientesNuevos++;
                else pacientesSeguimiento++;
            }

            // En Rehabilitación Física no se despachan medicamentos de farmacia;
            // el equivalente es el plan terapéutico escrito en cada consulta —
            // ya se cuenta como parte de "pacientesNuevos + pacientesSeguimiento".
            const tratamientosAplicados = historiasPropias.length;

            let citasAtendidas = 0, citasPendientes = 0;
            const citas = await CitaModel.findAll({
                where: { fecha: { [Op.between]: [fechaInicial, fechaFinal] } },
                include: ['turno']
            });
            const roles = await RolModel.findAll();
            citas.forEach(cita => {
                if (cita.turno) {
                    const rol = roles.find(r => r.id_rol === cita.turno.id_rol);
                    if (rol?.rol === especialidad) {
                        if (String(cita.estado) === '1') citasAtendidas++;
                        else citasPendientes++;
                    }
                }
            });

            const hoyStr = fechaLocalISO();
            let proximaCita = null;
            if (fechaInicial <= hoyStr && hoyStr <= fechaFinal) {
                const citasHoy = citas
                    .filter(c => c.fecha === hoyStr && c.turno && roles.find(r => r.id_rol === c.turno.id_rol)?.rol === especialidad && String(c.estado) !== '1')
                    .sort((a, b) => (a.turno?.hora || '').localeCompare(b.turno?.hora || ''));
                if (citasHoy.length > 0) {
                    proximaCita = { hora: citasHoy[0].turno?.hora, nombres: citasHoy[0].nombres };
                }
            }

            return res.json({
                citasAtendidas,
                citasPendientes,
                pacientesNuevos,
                pacientesSeguimiento,
                tratamientosAplicados,
                proximaCita
            });
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    // GET /rf/historias/verificar/:id -> Verificación forense (hash + firma ECDSA real)
    verificarIntegridad: async (req, res) => {
        try {
            const { id } = req.params;
            const hc = await HistoriaClinicaRFModel.findByPk(id, {
                include: [
                    { model: ContenidoCifradoRFModel, as: 'contenidoCifradoRF' },
                    { model: PacienteModel, as: 'paciente', attributes: ['nombres', 'apellidos'] },
                    { model: MedicoModel, as: 'medico', attributes: ['nombres'] }
                ]
            });

            if (!hc) {
                return res.status(404).json({ message: "No se encontró la consulta para comprobarla. Informe al Administrador." });
            }

            // Verificación conjunta: checksum ASCII, hash SHA-256, firma ECDSA
            // v2->v1 y descifrado real con la llave institucional actual.
            const verificacion = verificarRegistroRF(hc);
            const integro = verificacion.estado === 'Íntegro';

            registrarAuditoria({
                req,
                id_cuenta: req.user?.id_cuenta,
                tabla_afectada: 'historias_clinicas_rf',
                id_registro: id,
                operacion: 'VERIFICAR_INTEGRIDAD_RF',
                resultado: integro,
                detalle: `${integro ? 'Íntegro' : verificacion.detalle}`
            });

            if (integro) {
                return res.json({
                    result: "La consulta está intacta: nadie la ha modificado desde que el profesional la firmó, y la firma corresponde a quien la registró.",
                    code: '201',
                    match: true,
                    detalle: { hash_integro: true, firma_valida: true, checksum_valido: true, cadena_ok: verificacion.cadena_ok }
                });
            } else {
                const motivo = verificacion.detalle;
                return res.status(400).json({
                    result: `Atención: ${motivo} Informe al Administrador.`,
                    code: '202',
                    match: false,
                    detalle: verificacion
                });
            }
        } catch (error) {
            return res.status(500).json({ message: "No se pudo comprobar la consulta. Intente de nuevo.", error: error.message });
        }
    },

    // GET /rf/historias/verificar-todas -> Auditoría masiva (solo Administrador)
    // Ver el comentario equivalente en HistoriaClinicaController.js
    verificarTodas: async (req, res) => {
        try {
            const historias = await HistoriaClinicaRFModel.findAll({
                include: [
                    { model: ContenidoCifradoRFModel, as: 'contenidoCifradoRF' },
                    { model: PacienteModel, as: 'paciente', attributes: ['nombres', 'apellidos'] },
                    { model: MedicoModel, as: 'medico', attributes: ['nombres'] }
                ],
                order: [['fecha', 'ASC'], ['id_rf', 'ASC']]
            });

            // Llave institucional cargada UNA sola vez para todo el barrido,
            // en vez de releerla del disco por cada historia clínica.
            const llaveInstitucional = cargarLlaveInstitucionalParaAuditoria();
            const resultado = historias.map((hc) => verificarRegistroRF(hc, llaveInstitucional));
            const resumen = resumir(resultado);

            // Cadena forense de hashes: continuidad de todos los eslabones.
            const cadena = verificarCadena(historias, 'rf');
            resultado.forEach((r) => {
                const id = String(r.id_rf);
                r.cadena_ok = cadena.porId.get(id) ?? null;
            });
            resumen.cadena_continua = cadena.continua;
            resumen.eslabones_verificados = cadena.porId.size;
            resumen.desviaciones_cadena = cadena.desviaciones;

            // Auditoría desencadenada del barrido masivo RF.
            registrarAuditoria({
                req,
                id_cuenta: req.user?.id_cuenta,
                tabla_afectada: 'historias_clinicas_rf',
                id_registro: 0,
                operacion: 'AUDITORIA_MASIVA_RF',
                resultado: resumen.alterados === 0 && resumen.noDescifrables === 0 && cadena.continua,
                detalle: `Barrido RF: ${resumen.total} registros, ${resumen.integros} íntegros, ${resumen.alterados} alterados, ${resumen.noDescifrables} no descifrables, ${resumen.sinContenido} sin contenido. Cadena forense: ${cadena.continua ? 'continua' : 'ROTA'} (${cadena.desviaciones.length} desviaciones).`
            });

            return res.json({ resumen, result: resultado });
        } catch (error) {
            return res.status(500).json({ message: "Error en la auditoría masiva", error: error.message });
        }
    }
};
