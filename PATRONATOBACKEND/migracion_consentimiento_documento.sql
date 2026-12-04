-- ============================================================================
-- MIGRACIÓN: EVIDENCIA DOCUMENTAL DEL CONSENTIMIENTO LOPDP
--
-- El campo pacientes.consentimiento_datos (booleano) documenta que el
-- personal AFIRMA haber obtenido el consentimiento del paciente, pero no es
-- evidencia de que el paciente mismo lo firmó. Este campo guarda el nombre
-- del archivo (formulario de consentimiento firmado, escaneado o
-- fotografiado y subido vía POST /upload) que sí constituye esa evidencia.
--
-- Segura de re-ejecutar (IF NOT EXISTS).
-- ============================================================================

ALTER TABLE pacientes ADD COLUMN IF NOT EXISTS consentimiento_documento VARCHAR(191);

COMMENT ON COLUMN pacientes.consentimiento_documento IS 'Nombre del archivo del consentimiento informado firmado por el paciente (escaneado/fotografiado), subido vía POST /upload. Evidencia documental, complementaria al booleano consentimiento_datos.';

SELECT 'consentimiento_documento existe' AS verificacion WHERE EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='pacientes' AND column_name='consentimiento_documento');
