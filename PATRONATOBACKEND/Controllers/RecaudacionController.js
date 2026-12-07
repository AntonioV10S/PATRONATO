import { RecaudacionModel, PacienteModel, RolModel, ParametroModel } from '../Models/index.js';
import { CryptoService } from '../utils/cryptoService.js';
import { descifrarPaciente } from './PacienteController.js';

function obtenerClavePersonal() {
    if (!process.env.DATOS_PERSONALES_SECRET_KEY) {
        throw new Error('DATOS_PERSONALES_SECRET_KEY no está configurada en las variables de entorno.');
    }
    return process.env.DATOS_PERSONALES_SECRET_KEY;
}

// Tarifas de cada especialidad en la tabla parametros, igual que el sistema
// original: V1 = tarifa normal, V2 = tarifa reducida.
const TARIFAS_POR_ESPECIALIDAD = {
    'Medicina General': { normal: 'MGV1', reducida: 'MGV2' },
    'Rehabilitación Física': { normal: 'RFV1', reducida: 'RFV2' }
};

// Valores vigentes de las tarifas, para mostrarle a Secretaría cuánto cobrar
// en cada cita: { 'Medicina General': { normal: 3, reducida: 1.5 }, ... }.
export async function obtenerTarifas() {
    const resultado = {};
    for (const [especialidad, codigos] of Object.entries(TARIFAS_POR_ESPECIALIDAD)) {
        resultado[especialidad] = {};
        for (const [tipo, codigo] of Object.entries(codigos)) {
            const p = await ParametroModel.findOne({ where: { nombres: codigo, estado: true } });
            const v = p ? parseFloat(p.valor) : NaN;
            resultado[especialidad][tipo] = Number.isNaN(v) ? null : v;
        }
    }
    return resultado;
}

// Registra un cobro. Lo usan la pantalla de Recaudación y el agendamiento de
// citas (cobro automático), para que ambos apliquen exactamente las mismas
// reglas:
//  - exonerado (paciente del GAD) -> valor 0;
//  - sin valor enviado -> tarifa normal vigente de la especialidad (Parámetros);
//    antes el frontend enviaba el CUPO del turno como si fuera el precio.
// Devuelve { valor } o { error } con un mensaje apto para el usuario.
export async function registrarCobro({ id_paciente, id_rol, fecha, valor, exonera, observaciones, id_cuenta, transaction, tarifa = 'normal' }) {
    let monto = valor;
    if (exonera) {
        monto = 0;
    } else if (monto === undefined || monto === null || monto === '') {
        const rol = await RolModel.findByPk(id_rol, { transaction });
        const codigo = TARIFAS_POR_ESPECIALIDAD[rol?.rol]?.[tarifa === 'reducida' ? 'reducida' : 'normal'];
        const parametroTarifa = codigo ? await ParametroModel.findOne({ where: { nombres: codigo, estado: true }, transaction }) : null;
        if (!parametroTarifa || parametroTarifa.valor === null || isNaN(parseFloat(parametroTarifa.valor))) {
            return { error: `No hay una tarifa vigente para ${rol?.rol || 'esta especialidad'}. Configúrela en Administración → Parámetros (${codigo || 'tarifa'}).` };
        }
        monto = parseFloat(parametroTarifa.valor);
    }
    if (isNaN(parseFloat(monto)) || parseFloat(monto) < 0) {
        return { error: 'El valor del cobro debe ser un número mayor o igual a cero.' };
    }

    const montoTexto = parseFloat(monto).toFixed(2);
    const creado = await RecaudacionModel.create({
        id_paciente,
        id_rol,
        id_cuenta_auditoria: id_cuenta ?? null,
        fecha,
        valor_enc: CryptoService.cifrarDatos(montoTexto, obtenerClavePersonal()),
        exonera: !!exonera,
        observaciones
    }, { transaction });
    return { valor: montoTexto, id_recaudacion: creado.id_recaudacion };
}

function descifrarRegistro(registroJSON) {
    const clave = obtenerClavePersonal();
    const resultado = { ...registroJSON };
    try {
        resultado.valor = resultado.valor_enc
            ? CryptoService.descifrarDatos(resultado.valor_enc, clave)
            : null;
    } catch (e) {
        resultado.valor = '[No se pudo descifrar]';
    }
    delete resultado.valor_enc;
    // El paciente incluido nunca debe exponer sus criptogramas crudos.
    if (resultado.paciente) {
        resultado.paciente = descifrarPaciente(resultado.paciente);
    }
    return resultado;
}

export const RecaudacionController = {
    // GET /recaudaciones
    listarRecaudaciones: async (req, res) => {
        try {
            const datos = await RecaudacionModel.findAll({
                include: [
                    { model: PacienteModel, as: 'paciente' },
                    { model: RolModel, as: 'rol' }
                ]
            });
            const num_rows = datos.length;

            if (num_rows !== 0) {
                return res.json({ result: datos.map((d) => descifrarRegistro(d.toJSON())), code: '201', total: num_rows });
            } else {
                return res.json({ mensaje: "No hay registros", code: '202' });
            }
        } catch (error) {
            res.status(500).json({ message: "Error al listar recaudaciones", error: error.message });
        }
    },

    // POST /recaudaciones
    crearRecaudacion: async (req, res) => {
        try {
            // LOPDP / ARCO+: un paciente que ejerció Cancelación u Oposición
            // (resuelta) queda bloqueado_datos=true — no se le puede cobrar,
            // aunque su expediente y su historial de recaudaciones previas
            // se conservan intactos.
            if (req.body.id_paciente) {
                const paciente = await PacienteModel.findByPk(req.body.id_paciente);
                if (paciente?.bloqueado_datos) {
                    return res.status(403).json({
                        message: `No se puede cobrar: el paciente tiene sus datos bloqueados por una solicitud ARCO+ (motivo: ${paciente.motivo_bloqueo || 'sin detalle'}).`
                    });
                }
            }

            const cobro = await registrarCobro({
                id_paciente: req.body.id_paciente,
                id_rol: req.body.id_rol,
                fecha: req.body.fecha,
                valor: req.body.valor,
                exonera: req.body.exonera === true,
                observaciones: req.body.observaciones,
                tarifa: req.body.tarifa,
                id_cuenta: req.user?.id_cuenta
            });
            if (cobro.error) {
                return res.status(400).json({ message: cobro.error });
            }

            return res.json({ result: "Datos guardados", code: '201', valor: cobro.valor });
        } catch (error) {
            res.status(400).json({ message: "Error al registrar recaudación", error: error.message });
        }
    },

    // GET /recaudaciones/:id_recaudacion
    obtenerRecaudacionPorId: async (req, res) => {
        try {
            const { id_recaudacion } = req.params;
            const datos = await RecaudacionModel.findOne({
                where: { id_recaudacion },
                include: [
                    { model: PacienteModel, as: 'paciente' },
                    { model: RolModel, as: 'rol' }
                ]
            });

            if (datos) {
                return res.json({ result: descifrarRegistro(datos.toJSON()), code: '201' });
            } else {
                return res.json({ result: "Registro no encontrado", code: '202' });
            }
        } catch (error) {
            res.status(500).json({ message: "Error al obtener recaudación", error: error.message });
        }
    },

    // DELETE /recaudaciones/:id_recaudacion
    eliminarRecaudacion: async (req, res) => {
        try {
            const { id_recaudacion } = req.params;
            const datos = await RecaudacionModel.findOne({ where: { id_recaudacion } });

            if (datos) {
                await datos.destroy();
                return res.json({ result: "Dato Eliminado", code: '201' });
            } else {
                return res.json({ result: "Registro no encontrado", code: '202' });
            }
        } catch (error) {
            res.status(500).json({ message: "Error al eliminar recaudación", error: error.message });
        }
    }
};
