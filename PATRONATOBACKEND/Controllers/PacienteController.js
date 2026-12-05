import { PacienteModel } from '../Models/paciente.js';
import { RolModel } from '../Models/rol.js';
import { fechaLocalISO } from '../utils/fecha.js';
import { registrarAuditoria } from '../utils/auditoriaService.js';
import { CryptoService } from '../utils/cryptoService.js';
import { Op } from 'sequelize';

// Clave simétrica dedicada a datos personales de contacto (cédula, teléfono,
// correo). Es distinta de la llave institucional ECC: aquí no hay un
// "destinatario" asimétrico natural, así que se usa AES-256-GCM con una
// clave del servidor. Debe existir en .env, sin valor por defecto.
function obtenerClavePersonal() {
  if (!process.env.DATOS_PERSONALES_SECRET_KEY) {
    throw new Error(
      'DATOS_PERSONALES_SECRET_KEY no está configurada en las variables de entorno.'
    );
  }
  return process.env.DATOS_PERSONALES_SECRET_KEY;
}

function cifrarCamposPersonales({ cedula, telefono, email }) {
  const clave = obtenerClavePersonal();
  const datos = {};
  if (cedula !== undefined && cedula !== null && cedula !== '') {
    datos.cedula_enc = CryptoService.cifrarDatos(String(cedula), clave);
    datos.cedula_hash = CryptoService.calcularIndiceCiego(cedula, clave);
  }
  if (telefono !== undefined && telefono !== null && telefono !== '') {
    datos.telefono_enc = CryptoService.cifrarDatos(String(telefono), clave);
  }
  if (email !== undefined && email !== null && email !== '') {
    datos.email_enc = CryptoService.cifrarDatos(String(email), clave);
  }
  return datos;
}

export function descifrarPaciente(pacienteJSON) {
  const clave = obtenerClavePersonal();
  const resultado = { ...pacienteJSON };
  // Cada campo se descifra por separado: si algo fue cifrado con una clave
  // anterior o está corrupto, solo ese campo se marca como ilegible (antes un
  // fallo en la cédula marcaba también teléfono y correo aunque estuvieran bien).
  const descifrarCampo = (valorCifrado) => {
    if (!valorCifrado) return null;
    try {
      return CryptoService.descifrarDatos(valorCifrado, clave);
    } catch (e) {
      return '[No se pudo descifrar]';
    }
  };
  resultado.cedula = descifrarCampo(resultado.cedula_enc);
  resultado.telefono = descifrarCampo(resultado.telefono_enc);
  resultado.email = descifrarCampo(resultado.email_enc);
  // Nunca reenviar los criptogramas crudos ni el hash al frontend.
  delete resultado.cedula_enc;
  delete resultado.telefono_enc;
  delete resultado.email_enc;
  delete resultado.cedula_hash;
  return resultado;
}

// Cuántos registros dependen de este paciente (historias, entregas, cobros,
// solicitudes ARCO+ y citas por su cédula).
async function contarRegistrosAsociados(idPaciente) {
  const { HistoriaClinicaMGModel, HistoriaClinicaRFModel, EntregaModel, RecaudacionModel, SolicitudArcoModel, CitaModel } =
    await import('../Models/index.js');
  const paciente = await PacienteModel.findByPk(idPaciente, { attributes: ['cedula_hash'] });
  const where = { id_paciente: idPaciente };
  const conteos = await Promise.all([
    HistoriaClinicaMGModel.count({ where }),
    HistoriaClinicaRFModel.count({ where }),
    EntregaModel.count({ where }),
    RecaudacionModel.count({ where }),
    SolicitudArcoModel.count({ where }),
    paciente?.cedula_hash ? CitaModel.count({ where: { cedula_hash: paciente.cedula_hash } }) : 0,
  ]);
  return conteos.reduce((a, b) => a + b, 0);
}

// Cédula ecuatoriana: exactamente 10 dígitos.
const CEDULA_VALIDA = /^\d{10}$/;

// Los reportes oficiales cuentan hombres y mujeres comparando con
// "Hombre" / "Mujer": cualquier variante (Masculino, F, ...) se guarda
// normalizada para que nunca se cuente en el grupo equivocado.
function normalizarSexo(sexo) {
  const s = String(sexo || '').trim().toLowerCase();
  if (['hombre', 'masculino', 'm'].includes(s)) return 'Hombre';
  if (['mujer', 'femenino', 'f'].includes(s)) return 'Mujer';
  return sexo;
}

// N.º de hoja del consentimiento archivado: texto corto, sin espacios sobrantes.
function limpiarHoja(valor) {
  if (valor === null || valor === undefined) return null;
  const texto = String(valor).trim().slice(0, 20);
  return texto || null;
}

const ROLES_FICHA_COMPLETA = ['Secretaría', 'Medicina General', 'Rehabilitación Física'];

const INCLUDES_LISTADO = [
  { association: 'historias_clinicas_mg' },
  { association: 'historias_clinicas_rf' },
  { association: 'habitos' },
  { association: 'familiares' },
  { association: 'examen_organo_sistemas' },
  { association: 'examen_fisicos' },
  { association: 'examene_complementarios' },
  { association: 'antecedentes_patologicos_personales', include: [{ association: 'antecedentes_ginecos_obstretico' }] },
];

const INCLUDES_DETALLE = [
  { association: 'habitos' },
  { association: 'antecedentes_patologicos_personales', include: [{ association: 'antecedentes_ginecos_obstretico' }] },
  { association: 'familiares' },
  { association: 'examen_fisicos' },
  { association: 'examen_organo_sistemas' },
  { association: 'examene_complementarios' },
];

export const PacienteController = {
  // GET /pacientes
  listarPacientes: async (req, res) => {
    try {
      const pacientes = await PacienteModel.findAll({ include: INCLUDES_LISTADO });
      const total = pacientes.length;

      if (total !== 0) {
        const result = pacientes.map((p) => descifrarPaciente(p.toJSON()));
        return res.json({ result, code: '201', total });
      } else {
        return res.json({ mensaje: 'No hay registros', code: '202' });
      }
    } catch (error) {
      res.status(500).json({ message: 'Error al obtener pacientes', error: error.message });
    }
  },

  // POST /pacientes
  crearPaciente: async (req, res) => {
    try {
      const { cedula, consentimiento_datos } = req.body;
      if (!cedula) {
        return res.status(400).json({ message: 'La cédula es requerida' });
      }
      if (!CEDULA_VALIDA.test(String(cedula).trim())) {
        return res.status(400).json({ message: 'La cédula debe tener 10 dígitos.' });
      }
      // LOPDP: no se registra un paciente sin su consentimiento informado
      // para el tratamiento de datos personales y de salud.
      if (consentimiento_datos !== true) {
        return res.status(400).json({ message: 'Debe registrarse el consentimiento informado del paciente para el tratamiento de sus datos.' });
      }

      const clave = obtenerClavePersonal();
      const cedulaHash = CryptoService.calcularIndiceCiego(cedula, clave);

      const existe = await PacienteModel.findOne({ where: { cedula_hash: cedulaHash } });
      if (existe) return res.status(400).json({ message: 'La cédula ya está registrada' });

      const camposPersonales = cifrarCamposPersonales({
        cedula: req.body.cedula,
        telefono: req.body.telefono,
        email: req.body.email,
      });

      const nuevo = await PacienteModel.create({
        id_patologico: req.body.id_patologico,
        id_e_fisico: req.body.id_e_fisico,
        id_e_organo_sistema: req.body.id_e_organo_sistema,
        id_e_complementario: req.body.id_e_complementario,
        id_habito: req.body.id_habito,
        nombres: req.body.nombres,
        apellidos: req.body.apellidos,
        edad: req.body.edad,
        sexo: normalizarSexo(req.body.sexo),
        gad: req.body.gad,
        ocupacion: req.body.ocupacion,
        residencia: req.body.residencia,
        procedencia: req.body.procedencia,
        estado_civil: req.body.estado_civil,
        raza: req.body.raza,
        religion: req.body.religion,
        fecha_nacimiento: req.body.fecha_nacimiento,
        nivel_instruccion: req.body.nivel_instruccion,
        grupo_a_prioritaria: req.body.grupo_atencion, // Mapeo de tu front
        fecha_registro: fechaLocalISO(),
        consentimiento_datos: true,
        fecha_consentimiento: fechaLocalISO(),
        consentimiento_registrado_por: req.user?.id_cuenta || null,
        // Evidencia documental opcional: si Secretaría ya subió el formulario
        // firmado en el momento del registro, se guarda de una vez. Si no,
        // puede agregarse después al editar el paciente.
        consentimiento_documento: req.body.consentimiento_documento || null,
        consentimiento_hoja: limpiarHoja(req.body.consentimiento_hoja),
        ...camposPersonales,
      });

      return res.status(201).json({ result: 'Datos guardados', code: '201', id: nuevo.id_paciente });
    } catch (error) {
      res.status(400).json({ message: 'Error al registrar', error: error.message });
    }
  },

  // GET /pacientes/:id
  obtenerPacientePorId: async (req, res) => {
    try {
      const { id } = req.params;
      const paciente = await PacienteModel.findByPk(id, { include: INCLUDES_DETALLE });

      if (paciente) {
        // LOPDP: trazabilidad de accesos a datos de salud — queda registro
        // de quién consultó el expediente completo de un paciente, no solo
        // quién lo creó. No bloquea el acceso, solo lo documenta. Se usa el
        // servicio central que además captura la IP de origen.
        await registrarAuditoria({
          req,
          id_cuenta: req.user?.id_cuenta || null,
          tabla_afectada: 'pacientes',
          id_registro: id,
          operacion: 'CONSULTA_EXPEDIENTE',
          resultado: true,
          detalle: `Consulta del expediente completo del paciente #${id}`
        });

        return res.json({ result: descifrarPaciente(paciente.toJSON()), code: '201' });
      } else {
        return res.json({ result: 'Registro no encontrado', code: '202' });
      }
    } catch (error) {
      res.status(500).json({ message: 'Error en la búsqueda por ID', error: error.message });
    }
  },

  // PUT /pacientes/:id
  actualizarPaciente: async (req, res) => {
    try {
      const { id } = req.params;
      const paciente = await PacienteModel.findByPk(id);

      if (!paciente) return res.status(404).json({ result: 'Registro no encontrado', code: '202' });

      // Los datos de un paciente ya registrado solo se pueden corregir si
      // existe una solicitud de Rectificación APROBADA por el Administrador.
      // Al guardar, esa aprobación se consume (la solicitud pasa a «Resuelta»),
      // así cada corrección queda respaldada por su propia solicitud.
      const { SolicitudArcoModel } = await import('../Models/index.js');
      const aprobacion = await SolicitudArcoModel.findOne({
        where: { id_paciente: paciente.id_paciente, tipo_solicitud: 'Rectificación', estado: 'Aprobada' },
        order: [['id_solicitud', 'ASC']]
      });
      if (!aprobacion) {
        return res.status(403).json({
          message: 'Para cambiar los datos de este paciente primero registre una solicitud de corrección (Rectificación) en «Solicitudes ARCO+» y espere a que el Administrador la apruebe.'
        });
      }

      // Si la cédula viene, debe ser válida: antes el formulario podía reenviar
      // el texto "[No se pudo descifrar]" y se cifraba como si fuera la cédula.
      if (req.body.cedula && !CEDULA_VALIDA.test(String(req.body.cedula).trim())) {
        return res.status(400).json({ message: 'La cédula debe tener 10 dígitos.' });
      }

      // La cédula no puede quedar repetida con la de OTRO paciente (al crear
      // ya se comprobaba; al editar no, y dos fichas podían quedar con la
      // misma cédula, mezclando sus citas y cobros).
      if (req.body.cedula) {
        const hashNuevo = CryptoService.calcularIndiceCiego(String(req.body.cedula).trim(), obtenerClavePersonal());
        const otro = await PacienteModel.findOne({
          where: { cedula_hash: hashNuevo, id_paciente: { [Op.ne]: paciente.id_paciente } },
          attributes: ['id_paciente']
        });
        if (otro) {
          return res.status(400).json({ message: 'Esa cédula ya pertenece a otro paciente registrado. Revise el número.' });
        }
      }

      const camposPersonales = cifrarCamposPersonales({
        cedula: req.body.cedula,
        telefono: req.body.telefono,
        email: req.body.email,
      });

      await paciente.update({
        nombres: req.body.nombres,
        apellidos: req.body.apellidos,
        edad: req.body.edad,
        sexo: normalizarSexo(req.body.sexo),
        gad: req.body.gad,
        ocupacion: req.body.ocupacion,
        residencia: req.body.residencia,
        procedencia: req.body.procedencia,
        estado_civil: req.body.estado_civil,
        raza: req.body.raza,
        religion: req.body.religion,
        fecha_nacimiento: req.body.fecha_nacimiento,
        nivel_instruccion: req.body.nivel_instruccion,
        grupo_a_prioritaria: req.body.grupo_atencion, // Mapeo de tu front (mismo que en crearPaciente)
        id_patologico: req.body.id_patologico,
        id_e_fisico: req.body.id_e_fisico,
        id_e_organo_sistema: req.body.id_e_organo_sistema,
        id_e_complementario: req.body.id_e_complementario,
        id_habito: req.body.id_habito,
        // Solo se sobrescribe si viene un valor real en el body — evita que
        // un cliente que no envíe este campo borre por accidente un
        // documento ya adjuntado (el formulario del frontend sí reenvía
        // siempre el valor actual, igual que con el resto de los campos).
        ...(req.body.consentimiento_documento !== undefined
          ? { consentimiento_documento: req.body.consentimiento_documento }
          : {}),
        ...(req.body.consentimiento_hoja !== undefined
          ? { consentimiento_hoja: limpiarHoja(req.body.consentimiento_hoja) }
          : {}),
        ...camposPersonales,
      });

      // LOPDP: si la solicitud trae el campo de consentimiento, se registra.
      // Permite capturar retroactivamente el consentimiento informado de
      // pacientes existentes (p. ej. previos a la migración LOPDP) cuando
      // Secretaría los edita. Si el campo no viene, no se toca nada.
      // Si el paciente YA tenía consentimiento registrado, se conservan la
      // fecha y quién lo registró: el formulario reenvía el checkbox en cada
      // edición, y antes cada edición sobrescribía la fecha original.
      const consentimiento = req.body.consentimiento_datos;
      if (consentimiento !== undefined) {
        const yaConsentido = paciente.consentimiento_datos === true && consentimiento === true;
        if (!yaConsentido) {
          await paciente.update({
            consentimiento_datos: consentimiento === true,
            fecha_consentimiento: consentimiento === true ? fechaLocalISO() : null,
            consentimiento_registrado_por: consentimiento === true ? req.user?.id_cuenta || null : null,
          });
        }
      }

      await aprobacion.update({
        estado: 'Resuelta',
        fecha_resolucion: fechaLocalISO(),
        resolucion: `${aprobacion.resolucion ? aprobacion.resolucion + ' ' : ''}Datos corregidos por Secretaría el ${fechaLocalISO()}.`
      });

      return res.json({ result: 'Datos actualizados', code: '201' });
    } catch (error) {
      res.status(400).json({ message: 'Error al actualizar', error: error.message });
    }
  },

  // DELETE /pacientes/:id
  eliminarPaciente: async (req, res) => {
    try {
      const { id } = req.params;
      const paciente = await PacienteModel.findByPk(id);

      if (!paciente) {
        return res.status(404).json({ result: 'Registro no encontrado', code: '202' });
      }

      // Un paciente con historial clínico, entregas o cobros NO se borra: las
      // historias son inmutables (trigger + cadena forense) y la base rechaza
      // el borrado por las llaves foráneas. Para la LOPDP, la vía correcta es
      // una solicitud ARCO+ de Cancelación/Oposición, que BLOQUEA los datos.
      // Solo se permite borrar un registro creado por error y sin uso.
      const conteo = await contarRegistrosAsociados(id);
      if (conteo > 0) {
        return res.status(409).json({
          message: 'Este paciente tiene historial clínico, citas, entregas o cobros registrados y no puede eliminarse. Si el paciente pidió dejar de usar sus datos, registre una solicitud ARCO+ de Cancelación u Oposición: el sistema bloqueará sus datos sin perder el historial.',
          code: '409'
        });
      }

      await paciente.destroy();
      registrarAuditoria({
        req,
        id_cuenta: req.user?.id_cuenta || null,
        tabla_afectada: 'pacientes',
        id_registro: id,
        operacion: 'ELIMINAR_PACIENTE',
        resultado: true,
        detalle: `Eliminación del paciente #${id} (registro sin historial asociado)`
      });
      return res.json({ result: 'Dato Eliminado', code: '201' });
    } catch (error) {
      if (error.name === 'SequelizeForeignKeyConstraintError') {
        return res.status(409).json({ message: 'El paciente tiene registros asociados y no puede eliminarse. Use una solicitud ARCO+ para bloquear sus datos.' });
      }
      res.status(500).json({ message: 'Error al eliminar', error: error.message });
    }
  },

  // GET /pacientes/cedula/:cedula
  buscarPorCedula: async (req, res) => {
    try {
      const { cedula } = req.params;
      const clave = obtenerClavePersonal();
      const cedulaHash = CryptoService.calcularIndiceCiego(cedula, clave);

      const paciente = await PacienteModel.findOne({ where: { cedula_hash: cedulaHash } });

      if (paciente) {
        const completo = descifrarPaciente(paciente.toJSON());
        // Minimización de datos (LOPDP): solo los roles de atención reciben la
        // ficha completa. Farmacia y Administrador usan esta búsqueda solo para
        // identificar al paciente, así que reciben lo mínimo (sin teléfono,
        // correo, residencia, ocupación, etc.).
        const rol = await RolModel.findByPk(req.user?.id_rol);
        if (!ROLES_FICHA_COMPLETA.includes(rol?.rol)) {
          const { id_paciente, nombres, apellidos, cedula, edad, sexo, bloqueado_datos } = completo;
          return res.json({ result: { id_paciente, nombres, apellidos, cedula, edad, sexo, bloqueado_datos }, code: '201' });
        }
        return res.json({ result: completo, code: '201' });
      } else {
        return res.json({ result: 'Registro no encontrado', code: '202' });
      }
    } catch (error) {
      res.status(500).json({ message: 'Error al buscar por cédula', error: error.message });
    }
  },

  // GET /filtroFecha/:fecha
  filtro: async (req, res) => {
    try {
      const { fecha } = req.params;
      const pacientes = await PacienteModel.findAll({
        where: { fecha_registro: fecha },
      });

      if (pacientes.length > 0) {
        const result = pacientes.map((p) => descifrarPaciente(p.toJSON()));
        return res.json({ result, code: '201' });
      } else {
        return res.json({ result: 'Registro no encontrado', code: '202' });
      }
    } catch (error) {
      res.status(500).json({ message: 'Error al filtrar por fecha', error: error.message });
    }
  },

  // GET /atender/:cedula
  Atender: async (req, res) => {
    try {
      const { cedula } = req.params;
      const clave = obtenerClavePersonal();
      const cedulaHash = CryptoService.calcularIndiceCiego(cedula, clave);

      const paciente = await PacienteModel.findOne({
        where: { cedula_hash: cedulaHash },
        include: [
          ...INCLUDES_DETALLE,
          {
            association: 'historias_clinicas_rf',
            include: [
              { association: 'tratamientos' },
              { association: 'diagnostico' },
            ],
          },
        ],
      });

      if (paciente) {
        const pacienteJSON = paciente.toJSON();
        // Sin ORDER BY, Postgres no garantiza el orden de las filas incluidas:
        // se ordena explícitamente para tomar de verdad la consulta más reciente.
        const hRF = [...(pacienteJSON.historias_clinicas_rf || [])].sort((a, b) =>
          String(a.fecha).localeCompare(String(b.fecha)) || Number(a.id_rf) - Number(b.id_rf)
        );
        const ultimaRF = hRF.length > 0 ? hRF[hRF.length - 1] : null;

        return res.json({
          result: descifrarPaciente(pacienteJSON),
          result2: ultimaRF,
          code: '201',
        });
      } else {
        return res.json({ result: 'Registro no encontrado', code: '202' });
      }
    } catch (error) {
      res.status(500).json({ message: 'Error en el proceso de atención', error: error.message });
    }
  },
};
