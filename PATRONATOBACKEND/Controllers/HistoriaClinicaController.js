import {
    HistoriaClinicaMGModel,
    ContenidoCifradoMGModel,
    MedicoModel,
    PacienteModel,
    CitaModel,
    RolModel,
    EnfermedadModel,
    LlaveEccModel
} from '../Models/index.js';
import { AsignacionModel } from '../Models/asignaciones.js'; // Asegúrate de que este archivo exista en tu carpeta Models
import { descifrarPaciente } from './PacienteController.js';
import { EntregaModel } from '../Models/entrega.js';
import { CryptoService } from '../utils/cryptoService.js';
import {
    obtenerLlavePublicaInstitucional,
    obtenerLlavePrivadaInstitucional,
} from '../utils/institutionalKeys.js';
import { bloqueFirmaMG, comprobarFirmaCliente, validarContenidoCifrado } from '../utils/integridadHistoria.js';
import { marcarCitasAtendidasHoy } from './CitaController.js';
import { DetalleEntregaModel } from '../Models/detalleentrega.js';

// Error de datos del cliente lanzado dentro de la transacción (responde 400).
class ErrorValidacion extends Error {}
import { construirHashRegistro, obtenerEslabonPrevio } from '../utils/hashChain.js';
import { registrarAuditoria } from '../utils/auditoriaService.js';
import { verificarRegistroMG, resumir, verificarCadena, cargarLlaveInstitucionalParaAuditoria } from '../utils/integridadJob.js';
import { sequelize } from '../db/conexion.js';
import { Op } from 'sequelize';
import { fechaLocalISO } from '../utils/fecha.js';

export const HistoriaClinicaMGController = {

    // =========================================================================
    // GET /clinico/contexto-firma -> Datos que el navegador necesita para
    // cifrar y firmar una consulta SIN enviar la llave privada del médico:
    // la llave pública institucional (destinatario del ECDH) y la fecha de
    // atención oficial del servidor (forma parte del bloque firmado).
    // =========================================================================
    contextoFirma: async (req, res) => {
        try {
            return res.json({
                fecha: fechaLocalISO(),
                id_cuenta: req.user.id_cuenta,
                llave_publica_institucional: obtenerLlavePublicaInstitucional()
            });
        } catch (error) {
            return res.status(500).json({ message: "No se pudo preparar el contexto de firma", error: error.message });
        }
    },

    // =========================================================================
    // POST /mg/historias -> Registro de consulta firmada EN EL NAVEGADOR.
    // El cliente envía el criptograma (ECDH + AES-256-GCM contra la llave
    // institucional) y la firma ECDSA del bloque de metadatos; el servidor
    // valida ambos y persiste. La llave privada del médico nunca viaja.
    // =========================================================================
    crearHistoria: async (req, res) => {
        const t = await sequelize.transaction();
        try {
            const {
                id_paciente, id_enfermedad, lugar_atencion, certificado, edad,
                tipo_atencion, condicion_diagnostico, grupo_atencion,
                fecha, contenido_cifrado, firma_ecdsa, receta, llavePrivadaPem
            } = req.body;

            const id_medico = req.user.id_cuenta; // Extraído de forma segura del middleware verificarToken

            if (llavePrivadaPem) {
                await t.rollback();
                return res.status(400).json({
                    message: "Actualice la página (tecla F5) y vuelva a intentarlo."
                });
            }
            if (!id_paciente || !id_enfermedad || !lugar_atencion || !contenido_cifrado || !firma_ecdsa) {
                await t.rollback();
                return res.status(400).json({ message: "Faltan datos obligatorios de la consulta o su firma digital." });
            }

            // La fecha firmada debe ser la fecha oficial de hoy en el servidor
            // (la cadena forense se ordena por fecha). Si el médico firmó justo
            // antes de medianoche, se le pide volver a guardar.
            const fechaAtencion = fechaLocalISO();
            if (fecha !== fechaAtencion) {
                await t.rollback();
                return res.status(409).json({ message: "La fecha de atención cambió mientras se firmaba. Vuelva a guardar la consulta." });
            }

            // 1. El criptograma debe poder abrirse con la llave institucional
            //    y traer el contenido clínico obligatorio.
            const contenido = validarContenidoCifrado(contenido_cifrado, obtenerLlavePrivadaInstitucional(), ['motivo', 'diagnostico']);
            if (contenido.error) {
                await t.rollback();
                return res.status(400).json({ message: contenido.error });
            }

            // 2. Bloque de firma v2 reconstruido en el servidor con los mismos
            //    valores (y valores por defecto) que se van a persistir.
            const tipoAtencionFinal = tipo_atencion || 'Consulta General';
            const condicionDiagnosticoFinal = condicion_diagnostico || 'Presuntivo';
            const certificadoFinal = certificado || false;
            const hashIntegridad = CryptoService.calcularHashSHA256(contenido_cifrado);
            // Réplica de integridad ASCII (EGSI) para los jobs de comprobación.
            const checksumASCII = CryptoService.calcularChecksumASCII(contenido_cifrado);
            const bloqueFirma = bloqueFirmaMG({
                id_paciente, id_enfermedad, id_medico,
                fecha: fechaAtencion,
                tipo_atencion: tipoAtencionFinal,
                condicion_diagnostico: condicionDiagnosticoFinal,
                lugar_atencion,
                certificado: certificadoFinal,
                edad,
                hash_integridad: hashIntegridad
            });

            // Se guarda la llave PÚBLICA activa del médico junto con el registro
            // (no solo su id). Así, si la llave se rota más adelante (por
            // pérdida de la privada), este registro sigue siendo verificable
            // para siempre contra la llave que realmente se usó para firmarlo.
            const llaveActivaMedico = await LlaveEccModel.findOne({
                where: { creado_por: id_medico, activa: true },
                order: [['fecha_creacion', 'DESC']],
                transaction: t
            });

            // 3. La firma del navegador se verifica ANTES de guardar contra la
            //    llave pública registrada: un .pem equivocado o un bloque
            //    manipulado se rechazan en vez de quedar como registro "Alterado".
            const firmaECC = comprobarFirmaCliente(bloqueFirma, firma_ecdsa, llaveActivaMedico);
            if (firmaECC.error) {
                await t.rollback();
                return res.status(400).json({ message: firmaECC.error });
            }

            // 4. Cadena forense de hashes: este registro enlaza con el hash
            //    del eslabón previo de la cadena (ordenada por fecha+id).
            //    obtenerEslabonPrevio serializa este tramo con un advisory
            //    lock para que dos creaciones concurrentes no bifurquen la cadena.
            const hashAnterior = await obtenerEslabonPrevio({
                modelo: HistoriaClinicaMGModel,
                campoIdOrden: 'id_historia_mg',
                tipo: 'mg',
                sequelize,
                transaction: t
            });
            const hashRegistro = construirHashRegistro('mg', {
                id_paciente, id_medico,
                fecha: fechaAtencion,
                hash_integridad: hashIntegridad,
                hash_anterior: hashAnterior
            });

            const nuevaHC = await HistoriaClinicaMGModel.create({
                id_paciente,
                id_enfermedad,
                id_cuenta_auditoria: id_medico,
                fecha: fechaAtencion, // Formato YYYY-MM-DD
                tipo_atencion: tipoAtencionFinal,
                condicion_diagnostico: condicionDiagnosticoFinal,
                lugar_atencion,
                certificado: certificadoFinal,
                edad,
                firma_ecdsa: firmaECC.firma,
                hash_integridad: hashIntegridad,
                llave_publica_pem: llaveActivaMedico.llave_publica_pem,
                hash_anterior: hashAnterior,
                hash_registro: hashRegistro
            }, { transaction: t });

            // 5. Persistencia del Criptograma en Tabla Satélite (relación 1:1)
            await ContenidoCifradoMGModel.create({
                id_historia_mg: nuevaHC.id_historia_mg,
                payload_clinico_mg: contenido_cifrado,
                checksum_ascii: checksumASCII
            }, { transaction: t });

            // 6. Receta de farmacia en la MISMA transacción: antes se creaba
            //    con peticiones aparte después de guardar la consulta, y si
            //    fallaban quedaba una consulta sin su receta.
            let idEntrega = null;
            // Cada ítem es un medicamento del catálogo (id_medicamento) o, como en
            // el sistema original, uno no registrado (medicinasinrg, texto libre).
            const items = Array.isArray(receta?.items)
                ? receta.items.filter((i) => i && (i.id_medicamento || String(i.medicinasinrg || '').trim()))
                : [];
            if (items.length > 0) {
                const entrega = await EntregaModel.create({
                    id_paciente,
                    Fechaentrega: fechaAtencion,
                    peso: receta.peso || null,
                    talla: receta.talla || null,
                    ta: receta.ta || null,
                    subtotal: 0,
                    descuento: 0,
                    totalapagar: 0,
                    entregado: false
                }, { transaction: t });
                idEntrega = entrega.id_entrega;
                for (const item of items) {
                    const cantidad = Number(item.cantidad);
                    if (!Number.isInteger(cantidad) || cantidad <= 0) {
                        throw new ErrorValidacion('Cada medicamento de la receta debe tener una cantidad entera mayor que cero.');
                    }
                    await DetalleEntregaModel.create({
                        id_entrega: idEntrega,
                        id_medicamento: item.id_medicamento || null,
                        medicinasinrg: item.id_medicamento ? null : String(item.medicinasinrg).trim().slice(0, 191),
                        cantidadmedicamentos: cantidad,
                        indicaciones: String(item.indicaciones || '').slice(0, 191)
                    }, { transaction: t });
                }
            }

            // 7. Grupo prioritario del paciente y cierre de su cita de hoy en
            //    Medicina General (queda "Atendida" automáticamente).
            const paciente = await PacienteModel.findByPk(id_paciente, { transaction: t });
            if (paciente) {
                if (grupo_atencion) paciente.grupo_a_prioritaria = grupo_atencion;
                await paciente.save({ transaction: t });
                await marcarCitasAtendidasHoy(paciente.cedula_hash, 'Medicina General', t);
            }

            await t.commit();

            registrarAuditoria({
                req,
                id_cuenta: id_medico,
                tabla_afectada: 'historias_clinicas_mg',
                id_registro: nuevaHC.id_historia_mg,
                operacion: 'CREAR_HISTORIA_MG',
                resultado: true,
                detalle: `Consulta MG #${nuevaHC.id_historia_mg} firmada en el navegador (ECDSA P-256) para el paciente #${id_paciente}`
            });

            return res.status(201).json({
                result: "Datos guardados bajo resguardo criptográfico exitosamente.",
                code: '201',
                id_registro: nuevaHC.id_historia_mg,
                id_entrega: idEntrega
            });

        } catch (error) {
            await t.rollback();
            if (error instanceof ErrorValidacion) {
                return res.status(400).json({ message: error.message });
            }
            return res.status(500).json({ mensaje: "Error crítico al guardar expediente", error: error.message });
        }
    },

    // =========================================================================
    // GET /mg/historias/:id -> Descifrado en Tiempo de Ejecución y RBAC con Reemplazos
    // =========================================================================
    obtenerHistoria: async (req, res) => {
        try {
            const { id } = req.params;
            const id_medico_consulta = req.user.id_cuenta;

            const hc = await HistoriaClinicaMGModel.findByPk(id, {
                include: [{ model: ContenidoCifradoMGModel, as: 'contenidoCifrado' }]
            });

            if (!hc) return res.status(404).json({ message: "Registro clínico no encontrado en el sistema." });

            // Validación de Auditoría Interna: Comprobación de Médico Titular,
            // colega de la misma especialidad, Reemplazo Vigente, o Administrador.
            // Comparación normalizada a texto: aunque ambas columnas son BIGINT,
            // dependiendo de la capa (Sequelize, el driver de Postgres, la
            // serialización del JWT) uno de los dos valores puede llegar como
            // string y el otro como number — con "!==" (estricto) eso los
            // trataría como distintos aunque representen la misma cuenta.
            if (String(hc.id_cuenta_auditoria) !== String(id_medico_consulta)) {
                const rolConsultante = await RolModel.findByPk(req.user?.id_rol);
                const esAdministrador = rolConsultante && rolConsultante.rol === 'Administrador';
                // Dentro de la misma especialidad, cualquier médico puede LEER el
                // registro de un colega para corroborar antecedentes del paciente
                // (nunca editar — no existe endpoint de edición). Entre
                // especialidades distintas, se exige una asignación de reemplazo
                // formal, igual que antes.
                const esMismaEspecialidad = rolConsultante && rolConsultante.rol === 'Medicina General';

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

                    if (!permisoActivo) {
                        return res.status(403).json({
                            message: "Acceso denegado: No cuenta con asignación o reemplazo legal vigente para auditar este registro."
                        });
                    }
                }
            }

            if (!hc.contenidoCifrado) {
                return res.status(404).json({ message: "No se encontró el contenido de esta consulta. Informe al Administrador." });
            }

            // Descifrado dinámico del payload sensible (ECDH con la llave privada institucional)
            const llavePrivadaInstitucional = obtenerLlavePrivadaInstitucional();
            const datosDescifradosStr = CryptoService.descifrarConECDH(hc.contenidoCifrado.payload_clinico_mg, llavePrivadaInstitucional);
            const datosMedicos = JSON.parse(datosDescifradosStr);

            // Auditoría desencadenada (EGSI): todo acceso a historia clínica queda
            // registrado con quién, cuándo y desde qué IP. No bloquea el acceso.
            registrarAuditoria({
                req,
                id_cuenta: id_medico_consulta,
                tabla_afectada: 'historias_clinicas_mg',
                id_registro: hc.id_historia_mg,
                operacion: 'ACCESO_HISTORIA_MG',
                resultado: true,
                detalle: `Lectura del expediente clínico MG #${hc.id_historia_mg}`
            });

            return res.json({
                result: {
                    ...hc.toJSON(),
                    datos_sensibles: datosMedicos
                },
                code: '201'
            });
        } catch (error) {
            return res.status(500).json({ message: "Error al recuperar e interpretar el registro", error: error.message });
        }
    },

    // =========================================================================
    // GET /mg/pacientes/consultas/:id -> Historial Clínico de Medicina General
    // =========================================================================
    ConsultasPacientesMG: async (req, res) => {
        try {
            const { id } = req.params;
            const datos = await HistoriaClinicaMGModel.findAll({
                where: { id_paciente: id },
                include: [
                    { model: PacienteModel, as: 'paciente' },
                    { model: EnfermedadModel, as: 'enfermedad' }
                ]
            });

            if (datos.length !== 0) {
                // Nunca exponer los criptogramas crudos del paciente al frontend:
                // se descifran los campos personales y se eliminan los *_enc/hash.
                const resultado = datos.map((hc) => {
                    const hcJSON = hc.toJSON();
                    if (hcJSON.paciente) {
                        hcJSON.paciente = descifrarPaciente(hcJSON.paciente);
                    }
                    return hcJSON;
                });
                return res.json({ result: resultado, code: '201' });
            }
            return res.json({ result: "No se encontraron consultas registradas para este paciente.", code: '202' });
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    // =========================================================================
    // GET /rf/pacientes/consultas/:id -> Historial de Rehabilitación Física (Simulado / Espejo)
    // =========================================================================
    ConsultasPacientesRF: async (req, res) => {
        try {
            const { id } = req.params;
            return res.json({ result: "Hoja de ruta RF vacía.", code: '202' });
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    // =========================================================================
    // GET /mg/historias/rango/:fechaInicial/:fechaFinal -> Filtrado Temporal
    // =========================================================================
    FiltradoFechaMG: async (req, res) => {
        try {
            const { fechaInicial, fechaFinal } = req.params;
            if (fechaInicial > fechaFinal) {
                return res.json({ result: "Error semántico: La fecha inicial no puede ser superior a la final.", code: '203' });
            }

            // "Mis consultas": cada médico lista las consultas que ÉL firmó. La
            // historia completa de un paciente (de cualquier colega) se consulta
            // al atenderlo, y ese acceso queda auditado.
            const condicion = {
                id_cuenta_auditoria: req.user.id_cuenta,
                ...(fechaInicial === fechaFinal ? { fecha: fechaInicial } : { fecha: { [Op.between]: [fechaInicial, fechaFinal] } })
            };

            const datos = await HistoriaClinicaMGModel.findAll({
                where: condicion,
                include: [
                    { model: PacienteModel, as: 'paciente' },
                    { model: EnfermedadModel, as: 'enfermedad' },
                    { model: MedicoModel, as: 'medico', attributes: ['nombres'] }
                ]
            });

            // Se descifra la cédula de cada paciente para que la búsqueda por
            // número funcione en el frontend (la lista solo trae los campos
            // ya descifrados que necesita mostrar, nunca el criptograma crudo).
            const resultado = datos.map((hc) => {
                const hcJSON = hc.toJSON();
                if (hcJSON.paciente) {
                    hcJSON.paciente = descifrarPaciente(hcJSON.paciente);
                }
                return hcJSON;
            });

            if (resultado.length !== 0) return res.json({ result: resultado, code: '201' });
            return res.json({ result: "Sin registros clínicos dentro del rango temporal establecido.", code: '202' });
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    // =========================================================================
    // GET /mg/estadisticas/:fechaInicial/:fechaFinal/:especialidad -> Métricas Globales
    // =========================================================================
    DatosEstadisticosMG: async (req, res) => {
        try {
            const { fechaInicial, fechaFinal, especialidad } = req.params;
            const idMedico = req.user.id_cuenta;

            // Métricas PERSONALES (propias de este médico): pacientes nuevos vs
            // seguimiento, y recetas emitidas. Se filtran a lo que él mismo
            // atendió, no al total del sistema.
            const historiasPropias = await HistoriaClinicaMGModel.findAll({
                where: { fecha: { [Op.between]: [fechaInicial, fechaFinal] }, id_cuenta_auditoria: idMedico }
            });

            let pacientesNuevos = 0, pacientesSeguimiento = 0;
            for (const h of historiasPropias) {
                // "Nuevo" = esta es la primera consulta de este paciente en todo
                // el sistema (con cualquier médico); "seguimiento" = ya tenía
                // historial previo antes de esta fecha.
                const primeraConsulta = await HistoriaClinicaMGModel.findOne({
                    where: { id_paciente: h.id_paciente },
                    order: [['fecha', 'ASC'], ['id_historia_mg', 'ASC']]
                });
                if (primeraConsulta && String(primeraConsulta.id_historia_mg) === String(h.id_historia_mg)) pacientesNuevos++;
                else pacientesSeguimiento++;
            }

            const idsPacientesAtendidos = [...new Set(historiasPropias.map(h => h.id_paciente))];
            const recetasEmitidas = idsPacientesAtendidos.length === 0 ? 0 : await EntregaModel.count({
                where: {
                    id_paciente: idsPacientesAtendidos,
                    Fechaentrega: { [Op.between]: [fechaInicial, fechaFinal] }
                }
            });

            // Métricas de CITAS: la cola de turnos es compartida por especialidad
            // (cualquier médico de esa especialidad puede atenderlas), así que
            // aquí sí se cuenta el total de la especialidad, no solo de este médico.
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

            // Próxima cita del día de hoy para esta especialidad (informativo,
            // no exclusivo de este médico, ya que la cola es compartida).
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
                recetasEmitidas,
                proximaCita
            });
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    // =========================================================================
    // GET /mg/historias/verificar/:id -> Núcleo Forense: Verificación de Inmutabilidad
    // =========================================================================
    verificarIntegridad: async (req, res) => {
        try {
            const { id } = req.params;
            const hc = await HistoriaClinicaMGModel.findByPk(id, {
                include: [
                    { model: ContenidoCifradoMGModel, as: 'contenidoCifrado' },
                    { model: PacienteModel, as: 'paciente', attributes: ['nombres', 'apellidos'] },
                    { model: MedicoModel, as: 'medico', attributes: ['nombres'] }
                ]
            });

            if (!hc) {
                return res.status(404).json({ message: "No se encontró la consulta para comprobarla. Informe al Administrador." });
            }

            // Verificación conjunta: checksum ASCII (réplica), hash SHA-256,
            // firma ECDSA v2->v1 y descifrado real con la llave actual.
            const verificacion = verificarRegistroMG(hc);
            const integro = verificacion.estado === 'Íntegro';

            // Auditoría desencadenada: queda el resultado de la verificación.
            registrarAuditoria({
                req,
                id_cuenta: req.user?.id_cuenta,
                tabla_afectada: 'historias_clinicas_mg',
                id_registro: id,
                operacion: 'VERIFICAR_INTEGRIDAD_MG',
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

    // =========================================================================
    // GET /mg/historias/verificar-todas -> Auditoría masiva (solo Administrador)
    // Comprueba, para CADA historia clínica: (a) hash y firma intactos, y
    // (b) si el contenido realmente se puede DESCIFRAR con la llave privada
    // institucional actual. Este segundo punto es el que "verificarIntegridad"
    // individual no cubre — un registro puede tener hash y firma perfectos y
    // aun así ser ilegible si la llave institucional cambió después de crearlo
    // (ej. por pérdida del archivo .pem, como ya pasó en este proyecto).
    // No expone contenido clínico, solo el resultado de la auditoría por registro.
    // =========================================================================
    verificarTodas: async (req, res) => {
        try {
            const historias = await HistoriaClinicaMGModel.findAll({
                include: [
                    { model: ContenidoCifradoMGModel, as: 'contenidoCifrado' },
                    { model: PacienteModel, as: 'paciente', attributes: ['nombres', 'apellidos'] },
                    { model: MedicoModel, as: 'medico', attributes: ['nombres'] }
                ],
                order: [['fecha', 'ASC'], ['id_historia_mg', 'ASC']]
            });

            // Llave institucional cargada UNA sola vez para todo el barrido,
            // en vez de releerla del disco por cada historia clínica.
            const llaveInstitucional = cargarLlaveInstitucionalParaAuditoria();
            const resultado = historias.map((hc) => verificarRegistroMG(hc, llaveInstitucional));
            const resumen = resumir(resultado);

            // Cadena forense de hashes: se verifica la continuidad de TODOS los
            // eslabones (hash_anterior -> hash_registro) en orden cronológico.
            // Cualquier registro borrado o modificado rompe los eslabones vecinos.
            const cadena = verificarCadena(historias, 'mg');
            resultado.forEach((r) => {
                const id = String(r.id_historia_mg);
                r.cadena_ok = cadena.porId.get(id) ?? null;
            });
            resumen.cadena_continua = cadena.continua;
            resumen.eslabones_verificados = cadena.porId.size;
            resumen.desviaciones_cadena = cadena.desviaciones;

            // Auditoría desencadenada: queda constancia del barrido masivo.
            registrarAuditoria({
                req,
                id_cuenta: req.user?.id_cuenta,
                tabla_afectada: 'historias_clinicas_mg',
                id_registro: 0,
                operacion: 'AUDITORIA_MASIVA_MG',
                resultado: resumen.alterados === 0 && resumen.noDescifrables === 0 && cadena.continua,
                detalle: `Barrido MG: ${resumen.total} registros, ${resumen.integros} íntegros, ${resumen.alterados} alterados, ${resumen.noDescifrables} no descifrables, ${resumen.sinContenido} sin contenido. Cadena forense: ${cadena.continua ? 'continua' : 'ROTA'} (${cadena.desviaciones.length} desviaciones).`
            });

            return res.json({ resumen, result: resultado });
        } catch (error) {
            return res.status(500).json({ message: "Error en la auditoría masiva", error: error.message });
        }
    }
};
