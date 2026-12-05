-- ============================================================================
-- MIGRACIÓN: COBRO DE LA CITA SOLO CUANDO EL PACIENTE PAGA
--
-- Antes el cobro se registraba en Recaudación al AGENDAR la cita, aunque el
-- paciente todavía no hubiera pagado, y se sumaba en los reportes.
-- Ahora la cita guarda la tarifa elegida al agendar y el cobro se registra
-- recién cuando Secretaría marca el pago («Registrar pago» en Mostrar Citas)
-- o si el paciente pagó en el momento de agendar.
-- Segura de re-ejecutar (IF NOT EXISTS).
-- ============================================================================

ALTER TABLE citas ADD COLUMN IF NOT EXISTS tarifa VARCHAR(20) DEFAULT 'normal';
ALTER TABLE citas ADD COLUMN IF NOT EXISTS exonerada BOOLEAN DEFAULT false;
ALTER TABLE citas ADD COLUMN IF NOT EXISTS observaciones_cobro VARCHAR(191);
ALTER TABLE citas ADD COLUMN IF NOT EXISTS id_recaudacion BIGINT;

COMMENT ON COLUMN citas.tarifa IS 'Tarifa elegida al agendar (normal o reducida); se usa al registrar el pago.';
COMMENT ON COLUMN citas.exonerada IS 'La cita no se cobra (paciente del GAD o exonerada por Secretaría).';
COMMENT ON COLUMN citas.observaciones_cobro IS 'Observaciones del cobro anotadas al agendar.';
COMMENT ON COLUMN citas.id_recaudacion IS 'Cobro registrado en Recaudación para esta cita (null si aún no pagó).';

SELECT 'columnas de pago en citas creadas' AS verificacion WHERE EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='citas' AND column_name='id_recaudacion');
