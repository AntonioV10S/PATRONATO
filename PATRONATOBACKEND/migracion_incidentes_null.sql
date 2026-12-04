-- EGSI: los incidentes pueden abrirse automáticamente por el job de
-- comprobación (sin usuario). Se permite NULL en registrado_por manteniendo
-- la FK (un NULL no viola la FK). La auditoría de quién lo abrió queda en
-- auditoria_crypto con el operador humano cuando aplique.
ALTER TABLE incidentes_seguridad DROP CONSTRAINT IF EXISTS incidentes_seguridad_registrado_por_not_null;
ALTER TABLE incidentes_seguridad ALTER COLUMN registrado_por DROP NOT NULL;