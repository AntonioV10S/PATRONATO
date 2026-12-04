-- ============================================================================
-- MIGRACIÓN: BLOQUEO DE DATOS LOPDP (Módulo ARCO+ — Cancelación / Oposición)
--
-- Aplica el "Bloqueo de Datos" en lugar de la eliminación física:
--   * pacientes.bloqueado_datos   -> restricción operacional (no se elimina
--                                    el expediente: la historia clínica es
--                                    un registro de salud legalmente saneado
--                                    y NO puede borrarse).
--   * pacientes.fecha_bloqueo     -> cuándo se aplicó.
--   * pacientes.motivo_bloqueo    -> referencia a la solicitud ARCO+.
--   * solicitudes_arco.bloqueo_aplicado -> trazabilidad en la propia solicitud.
-- Segura de re-ejecutar (IF NOT EXISTS).
-- ============================================================================

ALTER TABLE pacientes ADD COLUMN IF NOT EXISTS bloqueado_datos BOOLEAN DEFAULT false;
ALTER TABLE pacientes ADD COLUMN IF NOT EXISTS fecha_bloqueo DATE;
ALTER TABLE pacientes ADD COLUMN IF NOT EXISTS motivo_bloqueo TEXT;

ALTER TABLE solicitudes_arco ADD COLUMN IF NOT EXISTS bloqueo_aplicado BOOLEAN DEFAULT false;

-- Índice para la gestión de pacientes bloqueados
CREATE INDEX IF NOT EXISTS idx_pacientes_bloqueo ON pacientes (bloqueado_datos);

COMMENT ON COLUMN pacientes.bloqueado_datos IS 'LOPDP Art. 16-17: bloqueo de datos (Cancelación/Oposición). true impide nuevas citas y cobros pero conserva el expediente clínico y la cadena forense.';
COMMENT ON COLUMN pacientes.fecha_bloqueo IS 'Fecha en que se aplicó el bloqueo de datos.';
COMMENT ON COLUMN pacientes.motivo_bloqueo IS 'Referencia a la solicitud ARCO+ que originó el bloqueo.';
COMMENT ON COLUMN solicitudes_arco.bloqueo_aplicado IS 'Indica si la resolución aplicó un bloqueo de datos sobre el paciente.';

SELECT 'bloqueado_datos existe' AS verificacion WHERE EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='pacientes' AND column_name='bloqueado_datos');
SELECT 'bloqueo_aplicado existe' AS verificacion WHERE EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='solicitudes_arco' AND column_name='bloqueo_aplicado');