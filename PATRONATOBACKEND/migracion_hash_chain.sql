-- =============================================================================
-- EGSI: cadena forense de hashes (hash chain) para historias clínicas MG y RF.
-- Agrega hash_anterior y hash_registro a las tablas de historias clínicas.
-- Seguro de re-ejecutar (IF NOT EXISTS).
-- El backfill de los registros existentes lo hace el job:
--   node scripts/jobComprobacionIntegridad.js --encadenar-hash
-- =============================================================================

ALTER TABLE historias_clinicas_mg ADD COLUMN IF NOT EXISTS hash_anterior TEXT;
ALTER TABLE historias_clinicas_mg ADD COLUMN IF NOT EXISTS hash_registro TEXT;

ALTER TABLE historias_clinicas_rf ADD COLUMN IF NOT EXISTS hash_anterior TEXT;
ALTER TABLE historias_clinicas_rf ADD COLUMN IF NOT EXISTS hash_registro TEXT;

COMMENT ON COLUMN historias_clinicas_mg.hash_anterior IS 'Hash SHA-256 del eslabón previo de la cadena forense (NULL en el génesis).';
COMMENT ON COLUMN historias_clinicas_mg.hash_registro  IS 'Hash SHA-256 del eslabón actual (amarra contenido + metadatos + eslabón previo).';
COMMENT ON COLUMN historias_clinicas_rf.hash_anterior IS 'Hash SHA-256 del eslabón previo de la cadena forense (NULL en el génesis).';
COMMENT ON COLUMN historias_clinicas_rf.hash_registro  IS 'Hash SHA-256 del eslabón actual (amarra contenido + metadatos + eslabón previo).';

-- Índices para recorrer la cadena en orden cronológico.
CREATE INDEX IF NOT EXISTS idx_mg_cadena ON historias_clinicas_mg (fecha ASC, id_historia_mg ASC);
CREATE INDEX IF NOT EXISTS idx_rf_cadena ON historias_clinicas_rf (fecha ASC, id_rf ASC);

SELECT 'hash_anterior mg ok' AS verificacion WHERE EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='historias_clinicas_mg' AND column_name='hash_anterior');
SELECT 'hash_registro rf ok' AS verificacion WHERE EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='historias_clinicas_rf' AND column_name='hash_registro');