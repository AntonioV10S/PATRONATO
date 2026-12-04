import { SolicitudArcoModel, PacienteModel, MedicoModel } from '../Models/index.js';
import { fechaLocalISO } from '../utils/fecha.js';

export const SolicitudArcoController = {

    // GET /solicitudes-arco
    listar: async (req, res) => {
        try {
            const datos = await SolicitudArcoModel.findAll({
                include: [
                    { model: PacienteModel, as: 'paciente', attributes: ['nombres', 'apellidos'] },
                    { model: MedicoModel, as: 'cuenta', attributes: ['nombres'] }
                ],
                order: [['fecha_solicitud', 'DESC']]
            });
            return res.json({ result: datos });
        } catch (error) {
            return res.status(500).json({ mensaje: 'Error al listar solicitudes', error: error.message });
        }
    },

    // POST /solicitudes-arco
    crear: async (req, res) => {
        try {
            const { id_paciente, tipo_solicitud, descripcion, fecha_solicitud } = req.body;

            if (!id_paciente || !tipo_solicitud || !descripcion || !fecha_solicitud) {
                return res.status(400).json({ mensaje: 'Paciente, tipo de solicitud, descripción y fecha son obligatorios.' });
            }

            const nuevo = await SolicitudArcoModel.create({
                id_paciente, tipo_solicitud, descripcion, fecha_solicitud,
                estado: 'Pendiente',
                registrado_por: req.user?.id_cuenta
            });

            return res.status(201).json({ result: 'Solicitud registrada', code: '201', id: nuevo.id_solicitud });
        } catch (error) {
            return res.status(400).json({ mensaje: 'Error al registrar la solicitud', error: error.message });
        }
    },

    // PUT /solicitudes-arco/:id
    resolver: async (req, res) => {
        try {
            const { id } = req.params;
            const { estado, resolucion } = req.body;
            const datos = await SolicitudArcoModel.findByPk(id);
            if (!datos) return res.status(404).json({ mensaje: 'Solicitud no encontrada' });

            const nuevoEstado = estado || datos.estado;

            // Corrección de datos (Rectificación): la Secretaría registra la
            // solicitud, pero SOLO el Administrador puede aprobarla o
            // rechazarla. Mientras no esté «Aprobada», la Secretaría no puede
            // modificar los datos del paciente (ver PacienteController).
            if (datos.tipo_solicitud === 'Rectificación' && req.user?.rol_nombre !== 'Administrador') {
                return res.status(403).json({ mensaje: 'Las solicitudes de corrección de datos solo las aprueba o rechaza el Administrador.' });
            }
            if (nuevoEstado === 'Aprobada' && datos.tipo_solicitud !== 'Rectificación') {
                return res.status(400).json({ mensaje: 'Solo las solicitudes de corrección de datos (Rectificación) se aprueban.' });
            }

            await datos.update({
                estado: nuevoEstado,
                resolucion: resolucion ?? datos.resolucion,
                fecha_resolucion: fechaLocalISO()
            });

            // LOPDP / ARCO+: al RESOLVER (aprobar) una solicitud de Cancelación
            // u Oposición se bloquean nuevas citas y cobros del paciente —
            // su expediente clínico ya existente se conserva intacto para
            // trazabilidad, solo se impide seguir operando sobre sus datos.
            // Antes estos campos existían en el esquema pero ningún
            // controlador los leía ni escribía: la solicitud quedaba
            // "resuelta" sin que el bloqueo aplicara realmente en el sistema.
            const tiposQueBloquean = ['Cancelación', 'Oposición'];
            if (nuevoEstado === 'Resuelta' && tiposQueBloquean.includes(datos.tipo_solicitud) && !datos.bloqueo_aplicado) {
                await PacienteModel.update({
                    bloqueado_datos: true,
                    fecha_bloqueo: fechaLocalISO(),
                    motivo_bloqueo: `Solicitud ARCO+ #${datos.id_solicitud} (${datos.tipo_solicitud}) resuelta el ${fechaLocalISO()}.`
                }, { where: { id_paciente: datos.id_paciente } });

                await datos.update({ bloqueo_aplicado: true });
            }

            return res.json({ mensaje: 'Solicitud actualizada', code: '201' });
        } catch (error) {
            return res.status(400).json({ mensaje: 'Error al actualizar la solicitud', error: error.message });
        }
    }
};
