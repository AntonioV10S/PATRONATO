import { CitaModel, PacienteModel, TurnoModel, RolModel } from '../Models/index.js';
import { CryptoService } from '../utils/cryptoService.js';
import { descifrarPaciente } from './PacienteController.js';
import { fechaLocalISO, horaLocal } from '../utils/fecha.js';
import { Op } from 'sequelize';
import { registrarCobro, obtenerTarifas } from './RecaudacionController.js';
import { RecaudacionModel } from '../Models/recaudacion.js';

function obtenerClavePersonal() {
    if (!process.env.DATOS_PERSONALES_SECRET_KEY) {
        throw new Error('DATOS_PERSONALES_SECRET_KEY no está configurada en las variables de entorno.');
    }
    return process.env.DATOS_PERSONALES_SECRET_KEY;
}

async function buscarPacientePorCedula(cedula) {
    const clave = obtenerClavePersonal();
    const hash = CryptoService.calcularIndiceCiego(cedula, clave);
    return PacienteModel.findOne({ where: { cedula_hash: hash } });
}

function cifrarCedula(cedula) {
    const clave = obtenerClavePersonal();
    return {
        cedula: CryptoService.cifrarDatos(String(cedula), clave),
        cedula_hash: CryptoService.calcularIndiceCiego(cedula, clave)
    };
}

function descifrarCita(citaJSON) {
    const clave = obtenerClavePersonal();
    const resultado = { ...citaJSON };
    try {
        // Los registros antiguos (pre-migración) tienen la cédula en texto
        // plano; el criptograma siempre empieza por un IV hexadecimal (24).
        if (resultado.cedula && !/^[0-9a-f]{24}:/.test(resultado.cedula)) {
            return resultado;
        }
        resultado.cedula = CryptoService.descifrarDatos(resultado.cedula, clave);
    } catch (e) {
        // En este punto resultado.cedula TODAVÍA contiene el criptograma
        // original (la línea de arriba, que lo reemplazaría, es justo la que
        // lanzó la excepción) — por eso el reemplazo debe ser incondicional,
        // no `resultado.cedula ?? '...'` (que nunca actúa porque el valor
        // sigue siendo un string truthy, y termina devolviendo el criptograma
        // crudo al cliente en vez del mensaje de error).
        resultado.cedula = '[No se pudo descifrar]';
    }
    delete resultado.cedula_hash;
    return resultado;
}

// "estado" de la cita significa SOLO si fue atendida ('1') o no ('0').
// Antes también se ponía en 1 al agendar si el paciente ya existía, y las
// pantallas mostraban como "Atendida" una cita que ni siquiera había ocurrido.
// Que el paciente esté registrado se calcula aparte (paciente_registrado),
// comparando el índice ciego de la cédula con la tabla de pacientes.
async function descifrarListaCitas(lista) {
    const hashes = [...new Set(lista.map((c) => c.cedula_hash).filter(Boolean))];
    const registrados = hashes.length === 0 ? new Set() : new Set(
        (await PacienteModel.findAll({ where: { cedula_hash: hashes }, attributes: ['cedula_hash'] }))
            .map((p) => p.cedula_hash)
    );
    return lista.map((c) => ({
        ...descifrarCita(c.toJSON()),
        paciente_registrado: registrados.has(c.cedula_hash)
    }));
}

// Marca como atendidas las citas de HOY del paciente en esa especialidad.
// Se llama al guardar la consulta (MG o RF), dentro de su transacción.
export async function marcarCitasAtendidasHoy(cedulaHash, especialidad, transaction) {
    if (!cedulaHash) return;
    const citas = await CitaModel.findAll({
        where: { cedula_hash: cedulaHash, fecha: fechaLocalISO() },
        include: [{ model: TurnoModel, as: 'turno', include: [{ model: RolModel, as: 'rol' }] }],
        transaction
    });
    const ids = citas.filter((c) => c.turno?.rol?.rol === especialidad).map((c) => c.id_cita);
    if (ids.length > 0) {
        await CitaModel.update({ estado: '1' }, { where: { id_cita: ids }, transaction });
    }
}

// Misma regla de cupo que validarHora: en Rehabilitación Física cada turno
// admite `amount` pacientes (sin límite si no está configurado); en el resto
// de especialidades, un único paciente por turno.
async function verificarCupoTurno(id_turno, fecha, idCitaExcluida = null) {
    const turno = await TurnoModel.findByPk(id_turno, { include: [{ model: RolModel, as: 'rol' }] });
    if (!turno) return { error: 'El turno seleccionado no existe.' };

    const esRF = turno.rol?.rol === 'Rehabilitación Física';
    const capacidad = esRF ? (turno.amount > 0 ? turno.amount : Infinity) : 1;

    const where = { id_turno, fecha };
    if (idCitaExcluida) where.id_cita = { [Op.ne]: idCitaExcluida };
    const ocupadas = await CitaModel.count({ where });

    if (ocupadas >= capacidad) {
        return { error: 'El turno seleccionado ya no tiene cupo para esa fecha. Elija otro horario.' };
    }
    return { turno };
}

// Un turno de HOY se considera vencido cuando empezó hace más de 30 minutos
// (se deja ese margen para el paciente que llega sin cita y se le asigna el
// turno que está en curso).
const MARGEN_TURNO_MIN = 30;
function turnoYaPaso(hora) {
    const [h, m] = String(hora || '').split(':').map(Number);
    if (Number.isNaN(h)) return false;
    const { horas, minutos } = horaLocal();
    return h * 60 + (m || 0) + MARGEN_TURNO_MIN < horas * 60 + minutos;
}

// Reglas de agenda que antes solo cuidaba la pantalla (y no siempre):
//  - no se agenda ni se reprograma a una fecha pasada, ni a un horario de
//    hoy que ya pasó;
//  - un paciente no puede tener dos citas de la misma especialidad el mismo día.
async function validarFechaYDuplicado(turno, fecha, cedula, idCitaExcluida = null) {
    const hoy = fechaLocalISO();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha)) || fecha < hoy) {
        return { status: 400, mensaje: 'No se puede agendar en una fecha pasada. Elija hoy o una fecha posterior.' };
    }
    if (fecha === hoy && turno?.hora && turnoYaPaso(turno.hora)) {
        return { status: 400, mensaje: 'Ese horario de hoy ya pasó. Elija otro horario.' };
    }
    const { cedula_hash } = cifrarCedula(String(cedula).trim());
    const where = { cedula_hash, fecha };
    if (idCitaExcluida) where.id_cita = { [Op.ne]: idCitaExcluida };
    const otra = await CitaModel.findOne({
        where,
        include: [{ model: TurnoModel, as: 'turno', where: { id_rol: turno.id_rol }, include: [{ model: RolModel, as: 'rol' }] }]
    });
    if (otra) {
        return { status: 409, mensaje: `Este paciente ya tiene una cita de ${otra.turno?.rol?.rol || 'esa especialidad'} ese día (${otra.turno?.hora || ''}).`.replace(' ()', '') };
    }
    return null;
}

export const CitaController = {
    async index(req, res) {
        try {
            const datos = await CitaModel.findAll({
                include: [{ model: TurnoModel, as: 'turno', include: [{ model: RolModel, as: 'rol' }] }]
            });
            const num_rows = datos.length;
            if (num_rows !== 0) {
                // valor_cobro: cuánto debe cobrar Secretaría (0 si está exonerada).
                const tarifas = await obtenerTarifas();
                const lista = (await descifrarListaCitas(datos)).map((c) => ({
                    ...c,
                    valor_cobro: c.exonerada ? 0 : (tarifas[c.turno?.rol?.rol]?.[c.tarifa === 'reducida' ? 'reducida' : 'normal'] ?? null)
                }));
                return res.status(200).json({ result: lista });
            } else {
                return res.status(200).json({ mensaje: "No hay registros", code: '202' });
            }
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    async validarMGandRF(req, res) {
        try {
            const { especialidad, fechaActual } = req.params;

            const datos = await CitaModel.findAll({
                where: { fecha: fechaActual },
                include: [{ model: TurnoModel, as: 'turno' }]
            });
            const roles = await RolModel.findOne({ where: { rol: especialidad } });

            if (!roles) {
                return res.status(200).json({ result: "Registro no encontrado", code: '202' });
            }

            const idrol = roles.id_rol;
            const data = [];
            const cont = datos.length;

            if (cont > 0) {
                for (const tur of datos) {
                    if (tur.turno && tur.turno.id_rol === idrol) {
                        data.push(tur);
                    }
                }
                const contD = data.length;
                if (contD > 0) {
                    data.sort((a, b) => a.turno.hora.localeCompare(b.turno.hora));
                }
                return res.status(200).json({ result: await descifrarListaCitas(data), code: '201' });
            } else {
                return res.status(200).json({ result: "Registro no encontrado", code: '202' });
            }
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    async store(req, res) {
        try {
            let edad = 0;
            const { nombres, cedula, fecha, id_turno, abono, tarifa, exonerar, observaciones } = req.body;

            let abonoValue = (abono === "DOADBA");
            let estado = 0;

            if (!cedula || !fecha || !id_turno) {
                return res.status(400).json({ mensaje: 'Cédula, fecha y turno son obligatorios para agendar la cita.' });
            }

            // El cupo del turno se valida también en el servidor: la pantalla
            // solo oculta los turnos llenos al cargarse, así que dos usuarios
            // agendando a la vez podían asignar el mismo turno dos veces.
            const cupo = await verificarCupoTurno(id_turno, fecha);
            if (cupo.error) {
                return res.status(409).json({ mensaje: cupo.error });
            }
            const reglaAgenda = await validarFechaYDuplicado(cupo.turno, fecha, cedula);
            if (reglaAgenda) {
                return res.status(reglaAgenda.status).json({ mensaje: reglaAgenda.mensaje });
            }

            const datosP = await buscarPacientePorCedula(cedula);

            // LOPDP / ARCO+: un paciente que ejerció Cancelación u Oposición
            // (resuelta) queda bloqueado_datos=true — no se le pueden agendar
            // nuevas citas ni cobrar, pero su expediente clínico ya existente
            // se conserva intacto para trazabilidad.
            if (datosP !== null && datosP.bloqueado_datos) {
                return res.status(403).json({
                    mensaje: `No se puede agendar: el paciente tiene sus datos bloqueados por una solicitud ARCO+ (motivo: ${datosP.motivo_bloqueo || 'sin detalle'}).`
                });
            }

            if (datosP !== null) {
                const hoy = fecha;
                const valoresH = hoy.split('-');
                const ahora_dia = parseInt(valoresH[2]);
                const ahora_mes = parseInt(valoresH[1]);
                const ahora_ano = parseInt(valoresH[0]);

                const cumpleanos = datosP.fecha_nacimiento;
                const valoresC = String(cumpleanos).split('-');
                const ano = parseInt(valoresC[0]);
                const mes = parseInt(valoresC[1]);
                const dia = parseInt(valoresC[2]);

                edad = ahora_ano - ano;
                if (ahora_mes < mes) {
                    edad--;
                }
                if ((mes === ahora_mes) && (ahora_dia < dia)) {
                    edad--;
                }

                let meses = 0;
                if (ahora_mes > mes && dia > ahora_dia) {
                    meses = ahora_mes - mes - 1;
                } else if (ahora_mes > mes) {
                    meses = ahora_mes - mes;
                }
                if (ahora_mes < mes && dia <= ahora_dia) {
                    meses = 12 - (mes - ahora_mes);
                } else if (ahora_mes < mes) {
                    meses = 12 - (mes - ahora_mes + 1);
                }
                if (ahora_mes === mes && dia > ahora_dia) {
                    meses = 11;
                }

                let dias = 0;
                if (ahora_dia > dia) {
                    dias = ahora_dia - dia;
                }
                if (ahora_dia < dia) {
                    const ultimoDiaMes = new Date(ahora_ano, ahora_mes, 0).getDate();
                    dias = ultimoDiaMes - (dia - ahora_dia);
                }

                let edadFinal;
                if (edad === 0 && meses === 0) {
                    edadFinal = `0.0${dias}`;
                } else if (edad === 0 && meses !== 0) {
                    edadFinal = `0.${meses}`;
                } else {
                    edadFinal = edad.toString();
                }
                edad = edadFinal;
                await PacienteModel.update({ edad: edadFinal }, { where: { id_paciente: datosP.id_paciente } });
            }

            // Secretaría elige la tarifa (normal o reducida), puede exonerar y
            // anotar observaciones; los pacientes del GAD se exoneran siempre.
            const exonerada = datosP?.gad === true || exonerar === true;
            const tarifaElegida = tarifa === 'reducida' ? 'reducida' : 'normal';
            const obsCobro = String(observaciones || '').trim().slice(0, 191) || null;

            const nuevaCita = await CitaModel.create({
                nombres,
                ...cifrarCedula(cedula),
                fecha,
                id_turno,
                abono: abonoValue && !exonerada,
                estado,
                tarifa: tarifaElegida,
                exonerada,
                observaciones_cobro: obsCobro
            });

            // El cobro se registra en Recaudación SOLO cuando hay pago: si el
            // paciente pagó al agendar, o si está exonerado (valor $0). Si aún
            // no paga, la cita queda «pendiente de pago» y NO se suma en la
            // recaudación hasta que Secretaría pulse «Registrar pago».
            let aviso = null;
            let cobro = null;
            let pendientePago = false;
            if (datosP === null) {
                aviso = 'La cita se agendó. El paciente aún no tiene ficha: regístrelo para poder registrar su pago y su historia clínica.';
            } else if (exonerada || abonoValue) {
                cobro = await registrarCobro({
                    id_paciente: datosP.id_paciente,
                    id_rol: cupo.turno.id_rol,
                    fecha: fechaLocalISO(),
                    tarifa: tarifaElegida,
                    exonera: exonerada,
                    observaciones: obsCobro || (exonerada ? 'Cita exonerada de pago.' : 'Pago recibido al agendar la cita.'),
                    id_cuenta: req.user?.id_cuenta
                });
                if (cobro.error) {
                    aviso = `La cita se agendó, pero no se pudo registrar el cobro: ${cobro.error}`;
                    await nuevaCita.update({ abono: false });
                } else {
                    await nuevaCita.update({ id_recaudacion: cobro.id_recaudacion });
                }
            } else {
                pendientePago = true;
            }

            return res.status(201).json({ result: "Datos guardados", code: '201', valor: edad, cobro: cobro?.valor ?? null, exonerado: datosP !== null && exonerada, pendientePago, aviso });
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    async show(req, res) {
        try {
            const { id } = req.params;
            const datos = await CitaModel.findOne({
                where: { id_cita: id },
                include: [{ model: TurnoModel, as: 'turno', include: [{ model: RolModel, as: 'rol' }] }]
            });

            if (datos !== null) {
                return res.status(200).json({ result: (await descifrarListaCitas([datos]))[0], code: '201' });
            } else {
                return res.status(200).json({ result: "Registro no encontrado", code: '202' });
            }
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    async validarHora(req, res) {
        try {
            const { fecha, tipo } = req.params;
            const datos = await CitaModel.findAll({ where: { fecha }, include: [{ model: TurnoModel, as: 'turno' }] });
            const turno = await TurnoModel.findAll({
                where: { estado: true },
                include: [{ model: RolModel, as: 'rol' }],
                order: [['hora', 'ASC']]
            });
            const roles = await RolModel.findOne({ where: { rol: tipo } });

            if (!roles) return res.status(200).json({ result: "Sin Turnos ", code: '202' });
            const idrol = roles.id_rol;

            const turnoFiltrado = [];
            for (const tur of turno) {
                if (tipo === "Rehabilitación Física") {
                    if (tur.id_rol === idrol) {
                        let pase = 0;
                        let excluir = false;
                        for (const cita of datos) {
                            if (tur.id_turno === cita.id_turno) {
                                pase++;
                            }
                            if (pase === tur.amount) {
                                excluir = true;
                                break;
                            }
                        }
                        if (!excluir) turnoFiltrado.push(tur);
                    }
                } else {
                    if (tur.id_rol === idrol) {
                        let excluir = false;
                        for (const cita of datos) {
                            if (tur.id_turno === cita.id_turno) {
                                excluir = true;
                                break;
                            }
                        }
                        if (!excluir) turnoFiltrado.push(tur);
                    }
                }
            }

            const turnoVal = [];
            let posicion2 = 0;

            // Fecha y hora locales de Ecuador. Antes se convertía la hora local
            // a UTC con toISOString(), por lo que en la noche "hoy" pasaba a
            // ser el día siguiente y el filtro de turnos de hoy no se aplicaba.
            // Antes ambas ramas del if agregaban el turno, así que hoy se
            // ofrecían también horarios que ya habían pasado.
            const fechaActualStr = fechaLocalISO();

            if (fecha === fechaActualStr) {
                for (const item of turnoFiltrado) {
                    if (!turnoYaPaso(item.hora)) {
                        turnoVal[posicion2] = item;
                        posicion2++;
                    }
                }
            } else {
                return res.status(200).json({ result: turnoFiltrado, code: '201' });
            }

            if (turnoVal.length !== 0) {
                return res.status(200).json({ result: turnoVal, code: '201' });
            } else {
                return res.status(200).json({ result: "Sin Turnos ", code: '202' });
            }
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    async validarHoraUser(req, res) {
        try {
            const { fecha, tipo } = req.params;
            const datos = await CitaModel.findAll({ where: { fecha }, include: [{ model: TurnoModel, as: 'turno' }] });
            const turno = await TurnoModel.findAll({
                where: { estado: true },
                include: [{ model: RolModel, as: 'rol' }],
                order: [['hora', 'ASC']]
            });
            const roles = await RolModel.findOne({ where: { rol: tipo } });

            if (!roles) return res.status(200).json({ result: "Sin Turnos ", code: '202' });
            const idrol = roles.id_rol;

            const turnoFiltrado = [];
            for (const tur of turno) {
                if (tipo === "Rehabilitación Física") {
                    if (tur.id_rol === idrol) {
                        let pase = 0;
                        let excluir = false;
                        for (const cita of datos) {
                            if (tur.id_turno === cita.id_turno) {
                                pase++;
                            }
                            if (pase === tur.amount) {
                                excluir = true;
                                break;
                            }
                        }
                        if (!excluir) turnoFiltrado.push(tur);
                    }
                } else {
                    if (tur.id_rol === idrol) {
                        let excluir = false;
                        for (const cita of datos) {
                            if (tur.id_turno === cita.id_turno) {
                                excluir = true;
                                break;
                            }
                        }
                        if (!excluir) turnoFiltrado.push(tur);
                    }
                }
            }

            const turnoVal = [];
            let posicion2 = 0;

            // Fecha y hora locales de Ecuador (ver nota en validarHora). Se
            // mantiene el margen de 1 hora de anticipación para agendar.
            const { horas, minutos: minActual } = horaLocal();
            const horaActual = horas + 1;
            const fechaActualStr = fechaLocalISO();

            if (fecha === fechaActualStr) {
                for (const item of turnoFiltrado) {
                    const horaminDB = item.hora.split(':');
                    const horaDB = parseInt(horaminDB[0]);
                    const minDB = parseInt(horaminDB[1]);

                    // Se conservan los turnos cuya hora aún no ha pasado (o que
                    // comienzan dentro del mismo bloque horario). El turno en
                    // curso con minutos ya vencidos se descarta.
                    const horaNoVencida = horaActual < horaDB ||
                        (horaActual === horaDB && minActual <= minDB);

                    if (horaNoVencida) {
                        turnoVal[posicion2] = item;
                        posicion2++;
                    }
                }
            } else {
                return res.status(200).json({ result: turnoFiltrado, code: '201' });
            }

            if (turnoVal.length !== 0) {
                return res.status(200).json({ result: turnoVal, code: '201' });
            } else {
                return res.status(200).json({ result: "Sin Turnos ", code: '202' });
            }
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    async update(req, res) {
        try {
            const { id } = req.params;
            const { nombres, cedula, fecha, id_turno, abono } = req.body;

            // Sin esta validación, una petición que omite "cedula" (p. ej. un
            // formulario parcial que solo cambia el turno) hacía que
            // cifrarCedula(undefined) cifrara y guardara el texto literal
            // "undefined" como cédula del paciente, corrompiendo en silencio
            // las búsquedas exactas posteriores por cédula de esta cita.
            if (!cedula || typeof cedula !== 'string' || !cedula.trim()) {
                return res.status(400).json({ mensaje: 'La cédula es obligatoria para actualizar la cita.' });
            }

            const datos = await CitaModel.findByPk(id);

            if (datos !== null) {
                if (String(datos.estado) === '1') {
                    return res.status(409).json({ mensaje: 'No se puede modificar una cita que ya fue atendida.' });
                }
                if (String(datos.id_turno) !== String(id_turno) || datos.fecha !== fecha) {
                    const cupo = await verificarCupoTurno(id_turno, fecha, id);
                    if (cupo.error) {
                        return res.status(409).json({ mensaje: cupo.error });
                    }
                    const reglaAgenda = await validarFechaYDuplicado(cupo.turno, fecha, cedula, id);
                    if (reglaAgenda) {
                        return res.status(reglaAgenda.status).json({ mensaje: reglaAgenda.mensaje });
                    }
                }

                const datosP = await buscarPacientePorCedula(cedula);

                // LOPDP / ARCO+: ver nota equivalente en store().
                if (datosP !== null && datosP.bloqueado_datos) {
                    return res.status(403).json({
                        mensaje: `No se puede modificar: el paciente tiene sus datos bloqueados por una solicitud ARCO+ (motivo: ${datosP.motivo_bloqueo || 'sin detalle'}).`
                    });
                }

                // El pago ya no se cambia desde aquí: se registra con
                // «Registrar pago» (PUT /citas/:id/pago), que además crea el
                // cobro en Recaudación. Una cita atendida no se reprograma.
                if (String(datos.estado) === '1') {
                    return res.status(409).json({ mensaje: 'No se puede modificar una cita que ya fue atendida.' });
                }
                await CitaModel.update({
                    nombres,
                    ...cifrarCedula(cedula),
                    fecha,
                    id_turno
                }, { where: { id_cita: id } });

                return res.status(200).json({ result: "Datos actualizados", code: '201' });
            } else {
                return res.status(200).json({ result: "Registro no encontrado", code: '202' });
            }
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    async destroy(req, res) {
        try {
            const { id } = req.params;
            const datos = await CitaModel.findOne({ where: { id_cita: id } });
            if (datos !== null) {
                // Una cita atendida o ya pagada es un registro que debe
                // conservarse: solo se puede quitar una cita pendiente y sin pago
                // (por ejemplo, si el paciente avisa que no vendrá).
                if (String(datos.estado) === '1') {
                    return res.status(409).json({ mensaje: 'No se puede eliminar una cita que ya fue atendida.' });
                }
                if (datos.abono) {
                    return res.status(409).json({ mensaje: 'No se puede eliminar una cita que ya tiene un pago registrado.' });
                }
                // Si era exonerada, se quita también su registro de $0.
                if (datos.id_recaudacion) {
                    await RecaudacionModel.destroy({ where: { id_recaudacion: datos.id_recaudacion } });
                }
                await CitaModel.destroy({ where: { id_cita: id } });
                return res.status(200).json({ result: "Dato Eliminado", code: '201' });
            } else {
                return res.status(200).json({ result: "Registro no encontrado", code: '202' });
            }
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    async ValidarCita(req, res) {
        try {
            const { cedula, fechaActual } = req.params;
            const { cedula_hash } = cifrarCedula(cedula);
            const datos = await CitaModel.findAll({ where: { cedula_hash, fecha: fechaActual } });
            if (datos.length !== 0) {
                return res.status(200).json({ code: '201' });
            } else {
                return res.status(200).json({ result: "Proceda con el registro", code: '202' });
            }
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    // PUT /citas/:id/atendida -> marca UNA cita como atendida. Antes se
    // marcaban todas las citas de esa cédula (incluidas las futuras).
    // PUT /citas/:id/pago -> Secretaría registra que el paciente pagó la cita.
    // Recién aquí se crea el cobro en Recaudación (con la tarifa elegida al
    // agendar), así la recaudación solo suma dinero realmente recibido.
    async registrarPago(req, res) {
        try {
            const cita = await CitaModel.findByPk(req.params.id, { include: [{ model: TurnoModel, as: 'turno' }] });
            if (!cita) return res.status(404).json({ mensaje: 'Cita no encontrada.' });
            if (cita.abono) return res.status(409).json({ mensaje: 'Esta cita ya tiene el pago registrado.' });
            if (cita.exonerada) return res.status(409).json({ mensaje: 'Esta cita está exonerada de pago.' });

            const paciente = cita.cedula_hash ? await PacienteModel.findOne({ where: { cedula_hash: cita.cedula_hash } }) : null;
            if (!paciente) {
                return res.status(400).json({ mensaje: 'El paciente aún no tiene ficha. Regístrelo en «Pacientes» antes de registrar el pago.' });
            }
            if (paciente.bloqueado_datos) {
                return res.status(403).json({ mensaje: 'No se puede cobrar: el paciente tiene sus datos bloqueados por una solicitud ARCO+.' });
            }

            const cobro = await registrarCobro({
                id_paciente: paciente.id_paciente,
                id_rol: cita.turno?.id_rol,
                fecha: fechaLocalISO(),
                tarifa: cita.tarifa === 'reducida' ? 'reducida' : 'normal',
                exonera: false,
                observaciones: cita.observaciones_cobro || 'Pago de la cita registrado por Secretaría.',
                id_cuenta: req.user?.id_cuenta
            });
            if (cobro.error) return res.status(400).json({ mensaje: cobro.error });

            await cita.update({ abono: true, id_recaudacion: cobro.id_recaudacion });
            return res.status(200).json({ result: `Pago registrado: $${cobro.valor}.`, valor: cobro.valor, code: '201' });
        } catch (error) {
            return res.status(500).json({ mensaje: 'No se pudo registrar el pago.', error: error.message });
        }
    },

    async marcarAtendida(req, res) {
        try {
            const { id } = req.params;
            const cita = await CitaModel.findByPk(id, { include: [{ model: TurnoModel, as: 'turno', include: [{ model: RolModel, as: 'rol' }] }] });
            if (!cita) {
                return res.status(404).json({ mensaje: 'Cita no encontrada', code: '202' });
            }
            // Cada profesional marca solo las citas de SU especialidad y solo
            // las de hoy (no se puede dar por atendida una cita futura).
            const especialidad = cita.turno?.rol?.rol;
            if (req.user?.rol_nombre && especialidad && especialidad !== req.user.rol_nombre) {
                return res.status(403).json({ mensaje: `Esta cita es de ${especialidad}; solo ese profesional puede marcarla como atendida.` });
            }
            if (cita.fecha !== fechaLocalISO()) {
                return res.status(400).json({ mensaje: 'Solo se pueden marcar como atendidas las citas de hoy.' });
            }
            await cita.update({ estado: '1' });
            return res.status(200).json({ result: "Cita marcada como atendida", code: '201' });
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    },

    async buscedu(req, res) {
        try {
            const { ced } = req.params;
            const datosced = await buscarPacientePorCedula(ced);
            if (datosced !== null) {
                // Se devuelve el paciente descifrado (sin criptogramas crudos).
                return res.status(200).json({ result: descifrarPaciente(datosced.toJSON()), code: '201' });
            } else {
                return res.status(200).json({ result: "Registro no encontrado", code: '202' });
            }
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
};
