import { verificarRol } from "./verificarRol.js";

// Debe usarse SIEMPRE después de verificarToken (depende de req.user).
// Restringe el endpoint a cuentas cuyo rol se llama exactamente "Administrador".
// Se busca la cuenta y el rol en la BD en cada petición (no se confía en un
// id_rol fijo, que podría variar entre despliegues según el orden en que se
// sembraron los roles), con las mismas reglas que verificarRol: cuenta
// deshabilitada -> 401, rol distinto -> 403.
export const verificarAdmin = verificarRol(["Administrador"]);
