import { RolModel, MedicoModel } from "../Models/index.js";

// Debe usarse SIEMPRE después de verificarToken (depende de req.user).
// Restringe el endpoint EXACTAMENTE a los roles que se pasan (ya no se
// agrega "Administrador" automáticamente). Por diseño, el Administrador
// queda limitado a configuración del sistema y auditoría de solo lectura
// (LOPDP) — no tiene acceso operativo a pacientes, historias clínicas,
// farmacia, citas ni movimientos financieros, salvo que se lo incluya
// explícitamente en la lista de ese endpoint puntual.
//
// Uso: ApiRouter.post('/mg/historias', verificarToken, verificarRol(['Medicina General']), ...)
export function verificarRol(rolesPermitidos) {
  return async (req, res, next) => {
    try {
      // El rol se toma de la cuenta ACTUAL en la base de datos (no del token):
      // si el Administrador deshabilita la cuenta o le cambia el rol, el
      // cambio aplica de inmediato y no recién cuando expira el JWT (8 h).
      const cuenta = await MedicoModel.findByPk(req.user?.id_cuenta, {
        attributes: ["id_cuenta", "id_rol", "estado"],
      });
      if (!cuenta || cuenta.estado === false) {
        return res.status(401).json({
          code: "401",
          message: "La cuenta está deshabilitada o ya no existe. Inicie sesión nuevamente.",
        });
      }

      const rol = await RolModel.findByPk(cuenta.id_rol);
      if (!rol || rol.estado === false || !rolesPermitidos.includes(rol.rol)) {
        return res.status(403).json({
          code: "403",
          message: `Acceso denegado. Esta acción requiere uno de estos roles: ${rolesPermitidos.join(", ")}.`,
        });
      }
      // Los controladores que vuelven a consultar el rol usan el vigente.
      req.user.id_rol = cuenta.id_rol;
      req.user.rol_nombre = rol.rol;
      next();
    } catch (error) {
      return res.status(500).json({
        message: "Error al verificar permisos",
        error: error.message,
      });
    }
  };
}
