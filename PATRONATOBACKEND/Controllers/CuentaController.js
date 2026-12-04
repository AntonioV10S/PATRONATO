import { MedicoModel as CuentaModel, RolModel, LlaveEccModel, AuditoriaCryptoModel } from "../Models/index.js";
import { fechaLocalISO } from '../utils/fecha.js';
import { huellaLlave, rolRequiereFirma, resumenFirma, validarLlavePublica, verificarPruebaPosesion } from "../utils/firmaMedico.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

const SALT_ROUNDS = 10;

// Nunca usar una contraseña por defecto en código: si falta la variable de
// entorno, la app debe fallar explícitamente en vez de operar insegura.
function obtenerJwtSecret() {
  if (!process.env.JWT_SECRET) {
    throw new Error(
      "JWT_SECRET no está configurado en las variables de entorno.",
    );
  }
  return process.env.JWT_SECRET;
}

export const CuentaController = {
  index: async (req, res) => {
    try {
      const cuentas = await CuentaModel.findAll({
        attributes: { exclude: ["password_enc", "token_sesion"] },
      });

      if (cuentas.length !== 0) {
        // Estado de firma de cada cuenta (activa / pendiente): nunca el PEM.
        const [roles, llavesActivas] = await Promise.all([
          RolModel.findAll(),
          LlaveEccModel.findAll({ where: { activa: true }, order: [["fecha_creacion", "DESC"]] }),
        ]);
        const result = cuentas.map((cuenta) => {
          const rol = roles.find((r) => String(r.id_rol) === String(cuenta.id_rol));
          const llave = llavesActivas.find((l) => String(l.creado_por) === String(cuenta.id_cuenta));
          return {
            ...cuenta.toJSON(),
            role: rol ? rol.toJSON() : null,
            firma: resumenFirma(rol, llave),
          };
        });
        return res.json({ result });
      } else {
        return res.json({
          mensaje: "No existen datos registrados",
          code: "202",
        });
      }
    } catch (error) {
      return res
        .status(500)
        .json({ mensaje: "Ocurrió un error. Intente de nuevo.", error: error.message });
    }
  },

  store: async (req, res) => {
    try {
      const { id_rol, nombres, correo, password, imagen, estado } = req.body;

      if (!password || password.length < 8) {
        return res.json({
          mensaje: "La contraseña debe tener al menos 8 caracteres",
          code: "202",
        });
      }

      const rolAsignado = await RolModel.findByPk(id_rol);
      if (!rolAsignado) {
        return res.json({
          mensaje: "El rol especificado no existe",
          code: "202",
        });
      }

      const correoExistente = await CuentaModel.findOne({ where: { correo } });
      if (correoExistente) {
        return res.json({
          mensaje: "Ya existe una cuenta registrada con ese correo",
          code: "202",
        });
      }

      // Contraseña: hash con bcrypt (irreversible), nunca cifrado reversible.
      const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

      const datos = await CuentaModel.create({
        id_rol,
        nombres,
        correo,
        password_enc: passwordHash,
        imagen: imagen || "/imagenes/undefined.png",
        estado: estado !== undefined ? estado : true,
        token_sesion: "",
      });

      // La cuenta NO recibe llaves aquí: el propio profesional genera su par
      // de llaves en su navegador al ingresar por primera vez (Mi cuenta >
      // Firma digital). El Administrador nunca ve ni maneja llaves privadas.
      return res.json({
        result: "Datos guardados",
        code: "201",
        id: datos.id_cuenta,
        requiere_firma: rolRequiereFirma(rolAsignado),
      });
    } catch (error) {
      return res
        .status(500)
        .json({ mensaje: "Error al guardar", error: error.message });
    }
  },

  // PUT /cuentas/:id/revocar-llave  (solo Administrador)
  // Desactiva la llave de firma activa de un profesional (dejó la
  // institución, perdió su archivo .pem o se sospecha que fue copiado).
  // Los registros ya firmados siguen siendo verificables: cada historia
  // guarda su propia copia de la llave pública con que se firmó. Tras revocar,
  // el profesional genera una llave nueva desde "Mi cuenta"; el Administrador
  // en ningún momento tiene acceso a la llave privada.
  revocarLlave: async (req, res) => {
    try {
      const { id } = req.params;
      const { motivo } = req.body || {};

      const cuenta = await CuentaModel.findByPk(id);
      if (!cuenta) {
        return res.status(404).json({ mensaje: "La cuenta no existe", code: "202" });
      }
      if (!motivo || !String(motivo).trim()) {
        return res.status(400).json({ mensaje: "Indique el motivo de la revocación (queda en la auditoría).", code: "400" });
      }

      const [revocadas] = await LlaveEccModel.update(
        { activa: false },
        { where: { creado_por: id, activa: true } }
      );
      if (!revocadas) {
        return res.json({ mensaje: "Esta cuenta no tiene una firma activa que anular.", code: "202" });
      }

      await AuditoriaCryptoModel.create({
        id_cuenta: req.user?.id_cuenta || null,
        tabla_afectada: "llaves_ecc",
        id_registro: id,
        operacion: "REVOCAR_LLAVE_ECC",
        resultado: true,
        detalle: `Llave de firma de la cuenta #${id} (${cuenta.nombres}) revocada. Motivo: ${String(motivo).slice(0, 500)}`,
      });

      return res.json({ result: "Firma anulada. El profesional deberá crear una nueva desde Mi cuenta.", code: "201" });
    } catch (error) {
      return res
        .status(500)
        .json({ mensaje: "No se pudo anular la firma", error: error.message });
    }
  },

  // GET /cuentas/mi-cuenta  (cualquier usuario autenticado, solo su cuenta)
  miCuenta: async (req, res) => {
    try {
      const cuenta = await CuentaModel.findByPk(req.user.id_cuenta, {
        attributes: ["id_cuenta", "nombres", "correo", "id_rol", "estado"],
      });
      if (!cuenta) return res.status(404).json({ mensaje: "Cuenta no encontrada" });
      const rol = await RolModel.findByPk(cuenta.id_rol);
      const llaveActiva = await LlaveEccModel.findOne({
        where: { creado_por: cuenta.id_cuenta, activa: true },
        order: [["fecha_creacion", "DESC"]],
      });
      return res.json({
        result: {
          id_cuenta: cuenta.id_cuenta,
          nombres: cuenta.nombres,
          correo: cuenta.correo,
          rol: rol?.rol || null,
          firma: resumenFirma(rol, llaveActiva),
          fecha_servidor: fechaLocalISO(),
        },
        code: "201",
      });
    } catch (error) {
      return res.status(500).json({ mensaje: "Error al consultar la cuenta", error: error.message });
    }
  },

  // POST /cuentas/mi-llave  (el propio profesional registra SU llave pública)
  // Body: { llave_publica_pem, prueba_posesion, fecha, password }
  //  - password: se vuelve a pedir la contraseña (una sesión abierta en un
  //    equipo ajeno no basta para cambiar la identidad de firma).
  //  - prueba_posesion: firma, con la llave privada NUEVA, de un mensaje que
  //    incluye la cuenta y la fecha. Demuestra que quien registra la llave
  //    pública tiene la privada correspondiente, sin enviarla.
  registrarMiLlave: async (req, res) => {
    try {
      const { llave_publica_pem, prueba_posesion, fecha, password } = req.body || {};
      const idCuenta = req.user.id_cuenta;

      const cuenta = await CuentaModel.findByPk(idCuenta);
      if (!cuenta) return res.status(404).json({ mensaje: "Cuenta no encontrada" });
      const rol = await RolModel.findByPk(cuenta.id_rol);
      if (!rolRequiereFirma(rol)) {
        return res.status(403).json({ mensaje: "Su cargo no firma consultas; no necesita archivo de firma." });
      }

      if (!password || !cuenta.password_enc || !(await bcrypt.compare(password, cuenta.password_enc))) {
        return res.status(400).json({ mensaje: "La contraseña no es correcta." });
      }

      const validacion = validarLlavePublica(llave_publica_pem);
      if (validacion.error) return res.status(400).json({ mensaje: validacion.error });

      if (fecha !== fechaLocalISO() || !verificarPruebaPosesion(validacion.llave, idCuenta, fecha, prueba_posesion)) {
        return res.status(400).json({ mensaje: "No se pudo comprobar el archivo de firma. Vuelva a intentarlo." });
      }

      // Una sola llave activa por profesional: la anterior queda como
      // historial (inactiva) y sus firmas pasadas siguen siendo verificables.
      await LlaveEccModel.update({ activa: false }, { where: { creado_por: idCuenta, activa: true } });
      const nueva = await LlaveEccModel.create({
        creado_por: idCuenta,
        nombre: `Llave de firma - ${cuenta.nombres} (${fechaLocalISO()})`,
        llave_publica_pem,
        algoritmo: "prime256v1",
        activa: true,
      });

      await AuditoriaCryptoModel.create({
        id_cuenta: idCuenta,
        tabla_afectada: "llaves_ecc",
        id_registro: nueva.id_llave,
        operacion: "REGISTRAR_LLAVE_PROPIA",
        resultado: true,
        detalle: `El profesional #${idCuenta} registró su llave de firma (huella ${huellaLlave(llave_publica_pem)}). La llave privada fue generada en su navegador y no se envió al servidor.`,
      });

      return res.json({
        result: "Firma activada. Guarde su archivo de firma en un lugar seguro: nadie más tiene una copia.",
        code: "201",
        firma: resumenFirma(rol, nueva),
      });
    } catch (error) {
      return res.status(500).json({ mensaje: "No se pudo activar la firma", error: error.message });
    }
  },

  showId: async (req, res) => {
    try {
      const { id } = req.params;
      const cuenta = await CuentaModel.findOne({
        where: { id_cuenta: id },
        attributes: { exclude: ["password_enc", "token_sesion"] },
      });

      if (cuenta !== null) {
        const rol = await RolModel.findByPk(cuenta.id_rol);
        const result = {
          ...cuenta.toJSON(),
          role: rol ? rol.toJSON() : null,
        };
        return res.json({ result });
      } else {
        return res.json({ mensaje: "Registro no encontrado", code: "202" });
      }
    } catch (error) {
      return res
        .status(500)
        .json({ mensaje: "Error al buscar", error: error.message });
    }
  },

  update: async (req, res) => {
    try {
      const { id } = req.params;
      const id_cuenta = id || req.body.id_cuenta;
      const { id_rol, nombres, correo, password, imagen, estado } = req.body;

      const datos = await CuentaModel.findOne({ where: { id_cuenta } });

      if (datos !== null) {
        datos.id_rol = id_rol;
        datos.nombres = nombres;
        datos.correo = correo;
        datos.imagen = imagen || datos.imagen;
        if (estado !== undefined) datos.estado = estado;

        if (password) {
          if (password.length < 8) {
            return res.json({
              mensaje: "La contraseña debe tener al menos 8 caracteres",
              code: "202",
            });
          }
          datos.password_enc = await bcrypt.hash(password, SALT_ROUNDS);
        }

        await datos.save();
        return res.json({ mensaje: "Dato Actualizado.", code: "201" });
      } else {
        return res.json({ mensaje: "Registro no encontrado", code: "202" });
      }
    } catch (error) {
      return res
        .status(500)
        .json({ mensaje: "Error al actualizar", error: error.message });
    }
  },

  // PUT /cuentas/mi-password
  // Self-service: cualquier cuenta autenticada cambia SU PROPIA contraseña.
  // Usa req.user.id_cuenta (del token), nunca un id de la URL, así que es
  // imposible que alguien cambie la contraseña de otra persona por aquí.
  // El admin nunca ve ni necesita escribir la contraseña de nadie más.
  cambiarMiPassword: async (req, res) => {
    try {
      const { passwordActual, passwordNueva } = req.body;
      const id_cuenta = req.user.id_cuenta;

      if (!passwordNueva || passwordNueva.length < 8) {
        return res.json({
          mensaje: "La nueva contraseña debe tener al menos 8 caracteres",
          code: "202",
        });
      }

      const cuenta = await CuentaModel.findByPk(id_cuenta);
      if (!cuenta) {
        return res.json({ mensaje: "Cuenta no encontrada", code: "202" });
      }

      const passwordValida = await bcrypt.compare(passwordActual || "", cuenta.password_enc);
      if (!passwordValida) {
        return res.json({ mensaje: "La contraseña actual no es correcta", code: "202" });
      }

      cuenta.password_enc = await bcrypt.hash(passwordNueva, SALT_ROUNDS);
      await cuenta.save();

      return res.json({ result: "Contraseña actualizada correctamente", code: "201" });
    } catch (error) {
      return res
        .status(500)
        .json({ mensaje: "Error al cambiar la contraseña", error: error.message });
    }
  },

  // PUT /cuentas/:id/resetear-password  (solo Administrador)
  // Para cuando alguien perdió su contraseña por completo y no puede usar el
  // cambio self-service (que exige conocer la actual). El admin fija una
  // contraseña temporal; se le debe comunicar a la persona por un canal
  // aparte (no queda visible en ningún lado del sistema después de esto).
  resetearPassword: async (req, res) => {
    try {
      const { id } = req.params;
      const { passwordTemporal } = req.body;

      if (!passwordTemporal || passwordTemporal.length < 8) {
        return res.json({
          mensaje: "La contraseña temporal debe tener al menos 8 caracteres",
          code: "202",
        });
      }

      const cuenta = await CuentaModel.findByPk(id);
      if (!cuenta) {
        return res.json({ mensaje: "Cuenta no encontrada", code: "202" });
      }

      cuenta.password_enc = await bcrypt.hash(passwordTemporal, SALT_ROUNDS);
      await cuenta.save();

      return res.json({ result: "Contraseña reseteada correctamente", code: "201" });
    } catch (error) {
      return res
        .status(500)
        .json({ mensaje: "Error al resetear la contraseña", error: error.message });
    }
  },

  delete: async (req, res) => {
    try {
      const { id } = req.params;
      const datos = await CuentaModel.findOne({ where: { id_cuenta: id } });

      if (datos === null) {
        return res.json({ result: "Registro no encontrado", code: "202" });
      }
      if (String(datos.id_cuenta) === String(req.user?.id_cuenta)) {
        return res.status(400).json({ mensaje: "No puede deshabilitar su propia cuenta.", code: "400" });
      }

      // Las cuentas NO se borran: sus firmas, historias clínicas, cobros y
      // eventos de auditoría las referencian (el borrado fallaba por llaves
      // foráneas y, de lograrse, rompería la trazabilidad). Se deshabilitan:
      // no pueden iniciar sesión y su sesión abierta deja de funcionar de
      // inmediato (verificarRol revisa el estado en cada petición).
      datos.estado = false;
      await datos.save();
      await LlaveEccModel.update({ activa: false }, { where: { creado_por: datos.id_cuenta, activa: true } });

      await AuditoriaCryptoModel.create({
        id_cuenta: req.user?.id_cuenta || null,
        tabla_afectada: "cuentas",
        id_registro: datos.id_cuenta,
        operacion: "DESHABILITAR_CUENTA",
        resultado: true,
        detalle: `Cuenta #${datos.id_cuenta} (${datos.nombres}) deshabilitada; sus llaves de firma quedan inactivas.`,
      });

      return res.json({ result: "Cuenta deshabilitada. Su historial y firmas se conservan.", code: "201" });
    } catch (error) {
      return res
        .status(500)
        .json({ mensaje: "Error al eliminar", error: error.message });
    }
  },

  // Consulta protegida de metadatos de una cuenta (ya no participa del login).
  validarUsuario: async (req, res) => {
    try {
      const { correo } = req.params;
      const cuenta = await CuentaModel.findOne({
        where: { correo },
        attributes: { exclude: ["password_enc", "token_sesion"] },
      });

      if (!cuenta) {
        return res.json({ mensaje: "Usuario no encontrado", code: "202" });
      }

      const rol = await RolModel.findByPk(cuenta.id_rol);
      return res.json({
        result: [{ ...cuenta.toJSON(), role: rol ? rol.toJSON() : null }],
        code: "201",
      });
    } catch (error) {
      return res
        .status(500)
        .json({ mensaje: "Error en la validación", error: error.message });
    }
  },

  // ÚNICO punto de entrada real de autenticación.
  // Verifica la contraseña contra el hash bcrypt y solo entonces emite el JWT.
  iniciarSesion: async (req, res) => {
    try {
      const { correo, password } = req.body;

      if (!correo || !password) {
        return res.json({
          mensaje: "Correo y contraseña son requeridos",
          code: "202",
        });
      }

      const cuenta = await CuentaModel.findOne({ where: { correo } });

      if (!cuenta) {
        // Mensaje genérico: no revelar si el correo existe o no.
        return res.json({ mensaje: "Credenciales inválidas", code: "202" });
      }

      const rolAsignado = await RolModel.findByPk(cuenta.id_rol);

      // Mensaje y código siempre genéricos e idénticos ante cualquier motivo
      // de rechazo (cuenta inexistente, deshabilitada o contraseña incorrecta).
      // Antes "Usuario deshabilitado" usaba un código distinto ("203") al de
      // credenciales inválidas ("202"), lo cual permitía a un atacante
      // enumerar qué correos existen en el sistema (aunque estén
      // deshabilitados) simplemente observando el código de respuesta.
      const credencialesInvalidas = () =>
        res.json({ mensaje: "Credenciales inválidas", code: "202" });

      if (
        cuenta.estado === false ||
        cuenta.estado == 0 ||
        (rolAsignado && (rolAsignado.estado === false || rolAsignado.estado == 0))
      ) {
        return credencialesInvalidas();
      }

      if (!cuenta.password_enc) {
        return credencialesInvalidas();
      }

      const passwordValida = await bcrypt.compare(password, cuenta.password_enc);
      if (!passwordValida) {
        return credencialesInvalidas();
      }

      const token = jwt.sign(
        {
          id_cuenta: cuenta.id_cuenta,
          correo: cuenta.correo,
          nombres: cuenta.nombres,
          id_rol: cuenta.id_rol,
        },
        obtenerJwtSecret(),
        { algorithm: "HS256", expiresIn: "8h" },
      );

      return res.json({
        code: "201",
        token,
        result: [
          {
            id_cuenta: cuenta.id_cuenta,
            nombres: cuenta.nombres,
            correo: cuenta.correo,
            role: { rol: rolAsignado ? rolAsignado.rol : "Sin Rol" },
          },
        ],
      });
    } catch (error) {
      return res.status(500).json({
        mensaje: "Error en el inicio de sesión",
        error: error.message,
      });
    }
  },

  obtenerCuentasPorRol: async (req, res) => {
    try {
      const { id_rol } = req.params;
      const datos = await CuentaModel.findAll({
        where: { id_rol, estado: true },
        attributes: { exclude: ["password_enc", "token_sesion"] },
      });

      if (datos.length > 0) {
        return res.json({ result: datos, code: "201" });
      } else {
        return res.json({ result: "No hay datos", code: "202" });
      }
    } catch (error) {
      return res
        .status(500)
        .json({ mensaje: "Error en la consulta", error: error.message });
    }
  },
};
