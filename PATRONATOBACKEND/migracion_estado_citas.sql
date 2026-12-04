-- =============================================================================
-- Migración de datos: significado único de citas.estado
--
-- Antes, al AGENDAR una cita se guardaba estado = 1 si la cédula ya existía en
-- pacientes (además de usar estado = 1 para "atendida"). Desde esta versión
-- estado = '1' significa SOLO "atendida"; si el paciente tiene ficha se
-- calcula aparte (paciente_registrado).
--
-- Las citas de HOY en adelante que quedaron en 1 no pueden haber sido
-- atendidas todavía: vuelven a "pendiente". Las citas pasadas no se tocan
-- (no hay forma de saber si fueron atendidas o solo tenían ficha).
--
-- Revise el SELECT primero y ejecute el UPDATE dentro de la transacción.
-- =============================================================================

SELECT id_cita, fecha, estado
FROM citas
WHERE fecha > CURRENT_DATE AND estado = '1';

BEGIN;
UPDATE citas SET estado = '0'
WHERE fecha > CURRENT_DATE AND estado = '1';
COMMIT;
