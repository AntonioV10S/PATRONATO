-- =============================================================================
-- EGSI: réplica de integridad ASCII para "jobs" de comprobación de datos.
-- Agrega checksum_ascii a los criptogramas clínicos (MG y RF).
-- Seguro de re-ejecutar (IF NOT EXISTS).
-- El backfill de los registros existentes lo hace el job:
--   node scripts/jobComprobacionIntegridad.js --backfill-checksum
-- =============================================================================

ALTER TABLE contenido_cifrado_mg ADD COLUMN IF NOT EXISTS checksum_ascii BIGINT;
ALTER TABLE contenido_cifrado_rf ADD COLUMN IF NOT EXISTS checksum_ascii BIGINT;

COMMENT ON COLUMN contenido_cifrado_mg.checksum_ascii IS 'Suma de códigos ASCII del criptograma (réplica de integridad para jobs EGSI)';
COMMENT ON COLUMN contenido_cifrado_rf.checksum_ascii IS 'Suma de códigos ASCII del criptograma (réplica de integridad para jobs EGSI)';