-- ============================================================================
-- MIGRACIÓN: NÚMERO DE HOJA DEL CONSENTIMIENTO LOPDP ARCHIVADO EN FÍSICO
--
-- Alternativa simple a subir la foto del formulario firmado: Secretaría
-- anota el número de la hoja (folio) con el que archivó el consentimiento
-- firmado por el paciente, para poder ubicarlo en el archivo físico.
--
-- Segura de re-ejecutar (IF NOT EXISTS).
-- ============================================================================

ALTER TABLE pacientes ADD COLUMN IF NOT EXISTS consentimiento_hoja VARCHAR(20);

COMMENT ON COLUMN pacientes.consentimiento_hoja IS 'Número de hoja (folio) con el que se archivó en físico el consentimiento informado firmado por el paciente.';

SELECT 'consentimiento_hoja existe' AS verificacion WHERE EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='pacientes' AND column_name='consentimiento_hoja');
