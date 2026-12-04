-- ============================================================
-- Migración: cifrado de la cédula en la tabla `citas`.
-- Aplica el mismo esquema que ya usa `pacientes`:
--   - `cedula`        -> almacena el CRIPTOGRAMA (iv:authTag:datos)
--   - `cedula_hash`   -> índice ciego (HMAC-SHA256) para búsquedas exactas
-- Segura de re-ejecutar (usa IF NOT EXISTS).
-- ============================================================

-- 1. Índice ciego: permite buscar citas por cédula SIN exponer el dato
ALTER TABLE citas ADD COLUMN IF NOT EXISTS cedula_hash VARCHAR(64);

-- Índices para acelerar las búsquedas por cédula cifrada y por fecha
CREATE INDEX IF NOT EXISTS idx_citas_cedula_hash ON citas(cedula_hash);
CREATE INDEX IF NOT EXISTS idx_citas_fecha ON citas(fecha);

-- 2. Verificación
SELECT 'citas.cedula_hash existe' AS chequeo WHERE EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='citas' AND column_name='cedula_hash'
);

-- 3. Re-cifrado del histórico (opcional, ejecutar UNA vez con la APP detenida):
--    Pone en `cedula` el criptograma de la cédula en texto plano usando la
--    clave DATOS_PERSONALES_SECRET_KEY. Antes de este paso la columna `cedula`
--    aún contiene texto plano; el controlador la descifra/ignora de forma
--    segura en ambos casos (ver descifrarCita en CitaController.js).
-- ============================================================
-- NOTA: este paso se ejecuta desde Node para reutilizar el CryptoService:
-- npm run migrar:citas  (script opcional, ver README/scripts)
-- ============================================================