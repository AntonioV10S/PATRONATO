import jwt from "jsonwebtoken";
import fs from "fs";
import path from "path";

export function verificarToken(req, res, next) {
  // 1. Extraer el header de autorización
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1]; // Separar 'Bearer' del token

  if (!token) {
    return res.status(401).json({
      code: "401",
      message: "Su sesión no es válida. Inicie sesión nuevamente.",
    });
  }

  try {
    // 2. Cargar la llave de verificación según la configuración.
    //    IMPORTANTE: se permite SOLO UNA familia de algoritmos por modo de
    //    operación. Mezclar ES256 y HS256 con la misma llave de verificación
    //    abriría la puerta al ataque de "algorithm confusion": si la llave es
    //    pública (ECC) y HS256 está permitido, cualquier atacante podría firmar
    //    tokens falsos usando esa llave pública como secreto HMAC.
    const usaLlaveECC = !!process.env.ECC_PUBLIC_KEY_PATH;

    let llaveVerificacion;
    let algoritmos;

    if (usaLlaveECC) {
      const rutaLlave = path.resolve(process.env.ECC_PUBLIC_KEY_PATH);
      llaveVerificacion = fs.readFileSync(rutaLlave, "utf8");
      algoritmos = ["ES256"];
    } else {
      if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET no está configurado en el servidor.");
      }
      llaveVerificacion = process.env.JWT_SECRET;
      algoritmos = ["HS256"];
    }

    // 3. Verificar el token con la familia de algoritmos correspondiente
    const verificado = jwt.verify(token, llaveVerificacion, {
      algorithms: algoritmos,
    });

    // 4. Inyectar los datos del usuario procesado en la petición
    req.user = verificado;
    next();
  } catch (error) {
    console.error("Error en verificación de token:", error.message);
    // 401 (no 403): el problema es la sesión, no los permisos del rol. Así el
    // frontend puede distinguir "sesión vencida -> volver al login" de
    // "rol sin permiso para esta acción" (403 de verificarRol/verificarAdmin).
    return res.status(401).json({
      code: "401",
      message: "Sesión inválida o expirada. Inicie sesión nuevamente.",
    });
  }
}
