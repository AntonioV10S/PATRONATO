-- ============================================================================
-- INMUTABILIDAD_FORENSE.SQL
-- Sistema Web de Gestión del Patronato del GAD Municipal del Cantón Junín
--
-- Garantías aplicadas:
--   1) Cadena de hashes (Hash Chain) sobre las historias clínicas MG y RF:
--      cada registro almacena `hash_anterior` (SHA-256 del hash_registro del
--      registro previo en la cadena ordenada por fecha+id) y su propio
--      `hash_registro`, formando una cadena verificable e inmutable.
--   2) TRIGGER a nivel de base de datos que BLOQUEA categóricamente
--      UPDATE y DELETE sobre historias_clinicas_mg y historias_clinicas_rf.
--      Incluso si alguien obtiene acceso directo a PostgreSQL (psql, DBeaver,
--      otro ORM), las historias clínicas son de solo lectura.
--
-- VENTANA ADMINISTRADA (respaldos / backfill inicial):
--   El trigger admite la reescritura del hash de cadena SOLO en mantenimiento
--   programado y con la bandera explícita:
--     BEGIN;
--       SET LOCAL app.bypass_inmutabilidad = 'on';
--       UPDATE historias_clinicas_mg SET hash_registro = '...' WHERE ...;
--     COMMIT;
--   El DELETE se bloquea SIEMPRE (ni siquiera con la bandera).
--
-- Requiere: scripts/backfillHashChain.js para poblar la cadena de registros
-- históricos existentes ANTES de volcar datos reales (este archivo se encarga
-- únicamente de la estructura y del trigger).
-- ============================================================================

-- 1. COLUMNAS DE CADENA DE HASHES (seguras de re-ejecutar)
ALTER TABLE historias_clinicas_mg ADD COLUMN IF NOT EXISTS hash_anterior TEXT;
ALTER TABLE historias_clinicas_mg ADD COLUMN IF NOT EXISTS hash_registro  TEXT;

ALTER TABLE historias_clinicas_rf ADD COLUMN IF NOT EXISTS hash_anterior TEXT;
ALTER TABLE historias_clinicas_rf ADD COLUMN IF NOT EXISTS hash_registro  TEXT;

-- Orden estable para la cadena: por fecha de atención y, en empate, por id.
CREATE INDEX IF NOT EXISTS idx_hcmg_orden_cadena
    ON historias_clinicas_mg (fecha, id_historia_mg);
CREATE INDEX IF NOT EXISTS idx_hcrf_orden_cadena
    ON historias_clinicas_rf (fecha, id_rf);

COMMENT ON COLUMN historias_clinicas_mg.hash_anterior IS 'SHA-256 del hash_registro del registro previo de la cadena forense (o NULL en el génesis).';
COMMENT ON COLUMN historias_clinicas_mg.hash_registro  IS 'SHA-256(tipo|id_paciente|id_medico|fecha|hash_integridad|hash_anterior). Enlaza el contenido del registro con el eslabón anterior.';
COMMENT ON COLUMN historias_clinicas_rf.hash_anterior IS 'SHA-256 del hash_registro del registro previo de la cadena forense (o NULL en el génesis).';
COMMENT ON COLUMN historias_clinicas_rf.hash_registro  IS 'SHA-256(tipo|id_paciente|id_medico|fecha|hash_integridad|hash_anterior). Enlaza el contenido del registro con el eslabón anterior.';

-- 2. FUNCIÓN DE INMUTABILIDAD (categórica para UPDATE y DELETE; el DELETE
--    se bloquea siempre, el UPDATE solo admite la ventana administrada)
CREATE OR REPLACE FUNCTION public.bloquear_modificacion_historia()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    permite_mantenimiento text := current_setting('app.bypass_inmutabilidad', true);
BEGIN
    IF TG_OP = 'UPDATE' AND permite_mantenimiento = 'on' THEN
        RETURN NEW;
    END IF;

    RAISE EXCEPTION
        'INMUTABILIDAD_FORENSE: no se permite % en la tabla %. Los expedientes clínicos son de solo lectura (integridad criptográfica LOPDP).',
        TG_OP, TG_TABLE_NAME
        USING ERRCODE = 'P0001';
END;
$$;

-- 3. TRIGGERS SOBRE LAS DOS TABLAS DE HISTORIAS CLÍNICAS
DROP TRIGGER IF EXISTS trg_inmutabilidad_mg ON historias_clinicas_mg;
CREATE TRIGGER trg_inmutabilidad_mg
BEFORE UPDATE OR DELETE ON historias_clinicas_mg
FOR EACH ROW EXECUTE FUNCTION public.bloquear_modificacion_historia();

DROP TRIGGER IF EXISTS trg_inmutabilidad_rf ON historias_clinicas_rf;
CREATE TRIGGER trg_inmutabilidad_rf
BEFORE UPDATE OR DELETE ON historias_clinicas_rf
FOR EACH ROW EXECUTE FUNCTION public.bloquear_modificacion_historia();

-- 4. VERIFICACIÓN DE LA MIGRACIÓN
SELECT 'hash_anterior mg' AS verificacion WHERE EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='historias_clinicas_mg' AND column_name='hash_anterior');
SELECT 'hash_registro mg' AS verificacion WHERE EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='historias_clinicas_mg' AND column_name='hash_registro');
SELECT 'hash_anterior rf' AS verificacion WHERE EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='historias_clinicas_rf' AND column_name='hash_anterior');
SELECT 'hash_registro rf' AS verificacion WHERE EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='historias_clinicas_rf' AND column_name='hash_registro');
SELECT 'trigger mg' AS verificacion WHERE EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname='trg_inmutabilidad_mg');
SELECT 'trigger rf' AS verificacion WHERE EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname='trg_inmutabilidad_rf');