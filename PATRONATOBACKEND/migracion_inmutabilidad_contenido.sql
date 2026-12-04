-- ============================================================================
-- MIGRACION_INMUTABILIDAD_CONTENIDO.SQL
--
-- inmutabilidad.sql protege las tablas de METADATOS de las historias
-- (historias_clinicas_mg / _rf), pero el CONTENIDO cifrado vive en tablas
-- satélite (contenido_cifrado_mg / _rf) que quedaban sin trigger: con acceso
-- directo a PostgreSQL se podía reemplazar o borrar el criptograma. La
-- auditoría lo detectaba después (hash y firma), pero no lo impedía.
--
-- Este trigger:
--   * bloquea SIEMPRE el DELETE;
--   * bloquea el UPDATE del criptograma y de la relación con su historia;
--   * permite UNA sola cosa: completar checksum_ascii cuando está vacío
--     (lo hace scripts/jobComprobacionIntegridad.js --backfill-checksum en
--     registros anteriores a esa migración), o la ventana administrada con
--     SET LOCAL app.bypass_inmutabilidad = 'on' (igual que inmutabilidad.sql).
--
-- Seguro de re-ejecutar.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.bloquear_modificacion_contenido_cifrado()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    permite_mantenimiento text := current_setting('app.bypass_inmutabilidad', true);
    payload_viejo text;
    payload_nuevo text;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION
            'INMUTABILIDAD_FORENSE: no se permite DELETE en la tabla %. El contenido clínico cifrado es de solo lectura (LOPDP).',
            TG_TABLE_NAME USING ERRCODE = 'P0001';
    END IF;

    IF permite_mantenimiento = 'on' THEN
        RETURN NEW;
    END IF;

    IF TG_TABLE_NAME = 'contenido_cifrado_mg' THEN
        payload_viejo := OLD.payload_clinico_mg::text;
        payload_nuevo := NEW.payload_clinico_mg::text;
        IF NEW.id_historia_mg IS DISTINCT FROM OLD.id_historia_mg THEN
            RAISE EXCEPTION 'INMUTABILIDAD_FORENSE: no se puede reasignar el contenido cifrado a otra historia.' USING ERRCODE = 'P0001';
        END IF;
    ELSE
        payload_viejo := OLD.payload_clinico_rf::text;
        payload_nuevo := NEW.payload_clinico_rf::text;
        IF NEW.id_rf IS DISTINCT FROM OLD.id_rf THEN
            RAISE EXCEPTION 'INMUTABILIDAD_FORENSE: no se puede reasignar el contenido cifrado a otra historia.' USING ERRCODE = 'P0001';
        END IF;
    END IF;

    IF payload_nuevo IS DISTINCT FROM payload_viejo THEN
        RAISE EXCEPTION
            'INMUTABILIDAD_FORENSE: no se permite modificar el contenido clínico cifrado de %.', TG_TABLE_NAME
            USING ERRCODE = 'P0001';
    END IF;

    -- Única excepción: completar la réplica ASCII de un registro antiguo.
    IF OLD.checksum_ascii IS NOT NULL AND NEW.checksum_ascii IS DISTINCT FROM OLD.checksum_ascii THEN
        RAISE EXCEPTION
            'INMUTABILIDAD_FORENSE: la réplica ASCII ya registrada no se puede cambiar en %.', TG_TABLE_NAME
            USING ERRCODE = 'P0001';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inmutabilidad_contenido_mg ON contenido_cifrado_mg;
CREATE TRIGGER trg_inmutabilidad_contenido_mg
BEFORE UPDATE OR DELETE ON contenido_cifrado_mg
FOR EACH ROW EXECUTE FUNCTION public.bloquear_modificacion_contenido_cifrado();

DROP TRIGGER IF EXISTS trg_inmutabilidad_contenido_rf ON contenido_cifrado_rf;
CREATE TRIGGER trg_inmutabilidad_contenido_rf
BEFORE UPDATE OR DELETE ON contenido_cifrado_rf
FOR EACH ROW EXECUTE FUNCTION public.bloquear_modificacion_contenido_cifrado();

-- Verificación
SELECT tgname AS trigger_instalado FROM pg_trigger
WHERE tgname IN ('trg_inmutabilidad_contenido_mg', 'trg_inmutabilidad_contenido_rf');
