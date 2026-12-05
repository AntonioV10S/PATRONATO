--
-- PostgreSQL database dump
--

\restrict q0MS6lExOOfdzVCa6ND4b0rBHMPzE4kb0GEty53kvg71LN1wRlwLayLsBgVhK5g

-- Dumped from database version 18.1
-- Dumped by pg_dump version 18.1

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: bloquear_modificacion_contenido_cifrado(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bloquear_modificacion_contenido_cifrado() RETURNS trigger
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


--
-- Name: bloquear_modificacion_historia(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bloquear_modificacion_historia() RETURNS trigger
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


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: adquisicions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.adquisicions (
    id_adquisicion bigint NOT NULL,
    numeroadqui character varying(191),
    precioadqui double precision,
    descripcionadqui text,
    documento character varying(191),
    fechaadqui date,
    fecharegadqui date,
    tipoadqui boolean,
    estadoadqui boolean
);


--
-- Name: adquisicions_id_adquisicion_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.adquisicions_id_adquisicion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: adquisicions_id_adquisicion_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.adquisicions_id_adquisicion_seq OWNED BY public.adquisicions.id_adquisicion;


--
-- Name: antecedente_patologico_familiares; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.antecedente_patologico_familiares (
    id_a_p_familiar bigint NOT NULL,
    id_familiar bigint NOT NULL,
    id_paciente bigint NOT NULL
);


--
-- Name: antecedente_patologico_familiares_id_a_p_familiar_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.antecedente_patologico_familiares_id_a_p_familiar_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: antecedente_patologico_familiares_id_a_p_familiar_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.antecedente_patologico_familiares_id_a_p_familiar_seq OWNED BY public.antecedente_patologico_familiares.id_a_p_familiar;


--
-- Name: antecedentes_enfermedades; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.antecedentes_enfermedades (
    id_a_enfermedad bigint NOT NULL,
    descripcion character varying(191) NOT NULL
);


--
-- Name: antecedentes_enfermedades_id_a_enfermedad_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.antecedentes_enfermedades_id_a_enfermedad_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: antecedentes_enfermedades_id_a_enfermedad_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.antecedentes_enfermedades_id_a_enfermedad_seq OWNED BY public.antecedentes_enfermedades.id_a_enfermedad;


--
-- Name: antecedentes_ginecos_obstreticos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.antecedentes_ginecos_obstreticos (
    id_gineco bigint NOT NULL,
    "FUM" character varying(191),
    "FPP" character varying(191),
    edad_gestional character varying(191),
    menarquia character varying(191),
    flujo_genital character varying(191),
    gestas character varying(191),
    partos character varying(191),
    cesareas character varying(191),
    abortos character varying(191)
);


--
-- Name: antecedentes_ginecos_obstreticos_id_gineco_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.antecedentes_ginecos_obstreticos_id_gineco_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: antecedentes_ginecos_obstreticos_id_gineco_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.antecedentes_ginecos_obstreticos_id_gineco_seq OWNED BY public.antecedentes_ginecos_obstreticos.id_gineco;


--
-- Name: antecedentes_patologicos_personales; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.antecedentes_patologicos_personales (
    id_patologico bigint NOT NULL,
    id_gineco bigint,
    infancia character varying(191),
    adolecencia character varying(191),
    adultez character varying(191),
    "DBID" character varying(191),
    "HTA" character varying(191),
    "TbP" character varying(191),
    "DBI" character varying(191),
    quirujircos character varying(191),
    alergias_enc text,
    traumas_enc text
);


--
-- Name: antecedentes_patologicos_personales_id_patologico_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.antecedentes_patologicos_personales_id_patologico_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: antecedentes_patologicos_personales_id_patologico_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.antecedentes_patologicos_personales_id_patologico_seq OWNED BY public.antecedentes_patologicos_personales.id_patologico;


--
-- Name: asignaciones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.asignaciones (
    id_asignacion bigint NOT NULL,
    id_medico_titular bigint NOT NULL,
    id_medico_reemplazo bigint NOT NULL,
    fecha_inicio date NOT NULL,
    fecha_fin date NOT NULL,
    estado boolean DEFAULT true NOT NULL
);


--
-- Name: asignaciones_id_asignacion_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.asignaciones_id_asignacion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: asignaciones_id_asignacion_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.asignaciones_id_asignacion_seq OWNED BY public.asignaciones.id_asignacion;


--
-- Name: auditoria_crypto; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auditoria_crypto (
    id_auditoria bigint NOT NULL,
    id_cuenta bigint,
    tabla_afectada character varying(100) NOT NULL,
    id_registro bigint NOT NULL,
    operacion character varying(50) NOT NULL,
    resultado boolean NOT NULL,
    ip_origen character varying(45),
    fecha_hora timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    detalle text
);


--
-- Name: auditoria_crypto_id_auditoria_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.auditoria_crypto_id_auditoria_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: auditoria_crypto_id_auditoria_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.auditoria_crypto_id_auditoria_seq OWNED BY public.auditoria_crypto.id_auditoria;


--
-- Name: categoriamedicamentos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.categoriamedicamentos (
    id_categoriamedicamento bigint NOT NULL,
    tipo character varying(191),
    estado boolean
);


--
-- Name: categoriamedicamentos_id_categoriamedicamento_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.categoriamedicamentos_id_categoriamedicamento_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: categoriamedicamentos_id_categoriamedicamento_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.categoriamedicamentos_id_categoriamedicamento_seq OWNED BY public.categoriamedicamentos.id_categoriamedicamento;


--
-- Name: citas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.citas (
    id_cita bigint NOT NULL,
    id_turno bigint NOT NULL,
    nombres character varying(191) NOT NULL,
    cedula character varying(191) NOT NULL,
    fecha date NOT NULL,
    estado character varying(191) NOT NULL,
    abono boolean DEFAULT false NOT NULL,
    cedula_hash character varying(64),
    tarifa character varying(20) DEFAULT 'normal'::character varying,
    exonerada boolean DEFAULT false,
    observaciones_cobro character varying(191),
    id_recaudacion bigint
);


--
-- Name: COLUMN citas.tarifa; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.citas.tarifa IS 'Tarifa elegida al agendar (normal o reducida); se usa al registrar el pago.';


--
-- Name: COLUMN citas.exonerada; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.citas.exonerada IS 'La cita no se cobra (paciente del GAD o exonerada por Secretaría).';


--
-- Name: COLUMN citas.observaciones_cobro; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.citas.observaciones_cobro IS 'Observaciones del cobro anotadas al agendar.';


--
-- Name: COLUMN citas.id_recaudacion; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.citas.id_recaudacion IS 'Cobro registrado en Recaudación para esta cita (null si aún no pagó).';


--
-- Name: citas_id_cita_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.citas_id_cita_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: citas_id_cita_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.citas_id_cita_seq OWNED BY public.citas.id_cita;


--
-- Name: contenido_cifrado_mg; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.contenido_cifrado_mg (
    id_dato bigint NOT NULL,
    id_historia_mg bigint NOT NULL,
    payload_clinico_mg text NOT NULL,
    checksum_ascii bigint
);


--
-- Name: COLUMN contenido_cifrado_mg.checksum_ascii; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.contenido_cifrado_mg.checksum_ascii IS 'Suma de códigos ASCII del criptograma (réplica de integridad para jobs EGSI)';


--
-- Name: contenido_cifrado_mg_id_dato_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.contenido_cifrado_mg_id_dato_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: contenido_cifrado_mg_id_dato_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.contenido_cifrado_mg_id_dato_seq OWNED BY public.contenido_cifrado_mg.id_dato;


--
-- Name: contenido_cifrado_rf; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.contenido_cifrado_rf (
    id_dato bigint NOT NULL,
    id_rf bigint NOT NULL,
    payload_clinico_rf text NOT NULL,
    checksum_ascii bigint
);


--
-- Name: COLUMN contenido_cifrado_rf.checksum_ascii; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.contenido_cifrado_rf.checksum_ascii IS 'Suma de códigos ASCII del criptograma (réplica de integridad para jobs EGSI)';


--
-- Name: contenido_cifrado_rf_id_dato_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.contenido_cifrado_rf_id_dato_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: contenido_cifrado_rf_id_dato_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.contenido_cifrado_rf_id_dato_seq OWNED BY public.contenido_cifrado_rf.id_dato;


--
-- Name: cuentas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cuentas (
    id_cuenta bigint NOT NULL,
    id_rol bigint NOT NULL,
    nombres character varying(191) NOT NULL,
    correo character varying(191) NOT NULL,
    password_enc text,
    imagen character varying(191) NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    token_sesion text
);


--
-- Name: cuentas_id_cuenta_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.cuentas_id_cuenta_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: cuentas_id_cuenta_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.cuentas_id_cuenta_seq OWNED BY public.cuentas.id_cuenta;


--
-- Name: detalle_adquisicions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.detalle_adquisicions (
    id_detalle_adquisicion bigint NOT NULL,
    id_adquisicion bigint NOT NULL,
    id_medicamento bigint NOT NULL,
    cantidadmedicamentos integer,
    codigodebarra character varying(191),
    valoruni double precision,
    fechacre date,
    fechaexp date,
    fechareg date,
    estado boolean
);


--
-- Name: detalle_adquisicions_id_detalle_adquisicion_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.detalle_adquisicions_id_detalle_adquisicion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: detalle_adquisicions_id_detalle_adquisicion_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.detalle_adquisicions_id_detalle_adquisicion_seq OWNED BY public.detalle_adquisicions.id_detalle_adquisicion;


--
-- Name: detalle_entregas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.detalle_entregas (
    id_detalle_entrega bigint NOT NULL,
    id_medicamento bigint,
    id_inventario bigint,
    id_entrega bigint NOT NULL,
    cantidadmedicamentos integer,
    indicaciones character varying(191),
    medicinasinrg character varying(191)
);


--
-- Name: detalle_entregas_id_detalle_entrega_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.detalle_entregas_id_detalle_entrega_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: detalle_entregas_id_detalle_entrega_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.detalle_entregas_id_detalle_entrega_seq OWNED BY public.detalle_entregas.id_detalle_entrega;


--
-- Name: diagnosticos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.diagnosticos (
    id_diagnostico bigint NOT NULL,
    diagnostico character varying(191) NOT NULL,
    codigo_cie character varying(10)
);


--
-- Name: diagnosticos_id_diagnostico_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.diagnosticos_id_diagnostico_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: diagnosticos_id_diagnostico_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.diagnosticos_id_diagnostico_seq OWNED BY public.diagnosticos.id_diagnostico;


--
-- Name: egresos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.egresos (
    id_egreso bigint NOT NULL,
    descripcion character varying(191) NOT NULL,
    fecha date NOT NULL,
    valor character varying(191) NOT NULL
);


--
-- Name: egresos_id_egreso_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.egresos_id_egreso_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: egresos_id_egreso_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.egresos_id_egreso_seq OWNED BY public.egresos.id_egreso;


--
-- Name: enfermedades; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.enfermedades (
    id_enfermedad bigint NOT NULL,
    enfermedad character varying(191) NOT NULL,
    tipo_enfermedad character varying,
    codigo_cie character varying(10)
);


--
-- Name: enfermedades_id_enfermedad_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.enfermedades_id_enfermedad_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: enfermedades_id_enfermedad_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.enfermedades_id_enfermedad_seq OWNED BY public.enfermedades.id_enfermedad;


--
-- Name: entregas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.entregas (
    id_entrega bigint NOT NULL,
    id_paciente bigint NOT NULL,
    "Fechaentrega" date,
    peso character varying(191),
    talla character varying(191),
    ta character varying(191),
    subtotal double precision,
    descuento integer,
    totalapagar double precision,
    entregado boolean
);


--
-- Name: entregas_id_entrega_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.entregas_id_entrega_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: entregas_id_entrega_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.entregas_id_entrega_seq OWNED BY public.entregas.id_entrega;


--
-- Name: examen_fisicos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.examen_fisicos (
    id_e_fisico bigint NOT NULL,
    cabeza character varying(191),
    cuello character varying(191),
    torax character varying(191),
    abdomen character varying(191),
    miembros_superiores character varying(191),
    miembros_inferiores character varying(191),
    region_genital character varying(191),
    region_anal character varying(191)
);


--
-- Name: examen_fisicos_id_e_fisico_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.examen_fisicos_id_e_fisico_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: examen_fisicos_id_e_fisico_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.examen_fisicos_id_e_fisico_seq OWNED BY public.examen_fisicos.id_e_fisico;


--
-- Name: examen_organo_sistemas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.examen_organo_sistemas (
    id_e_organo_sistema bigint NOT NULL,
    sistema_digestivo character varying(191),
    sistema_respiratorio character varying(191),
    sistema_cardiaco character varying(191),
    sistema_genitourinarion character varying(191),
    sistema_osteomuscular character varying(191),
    sistema_nervioso character varying(191)
);


--
-- Name: examen_organo_sistemas_id_e_organo_sistema_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.examen_organo_sistemas_id_e_organo_sistema_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: examen_organo_sistemas_id_e_organo_sistema_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.examen_organo_sistemas_id_e_organo_sistema_seq OWNED BY public.examen_organo_sistemas.id_e_organo_sistema;


--
-- Name: examenes_complementarios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.examenes_complementarios (
    id_e_complementario bigint NOT NULL,
    laboratorio text,
    electrocardiograma text,
    radiografia_torax text,
    otros text
);


--
-- Name: examenes_complementarios_id_e_complementario_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.examenes_complementarios_id_e_complementario_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: examenes_complementarios_id_e_complementario_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.examenes_complementarios_id_e_complementario_seq OWNED BY public.examenes_complementarios.id_e_complementario;


--
-- Name: familiares; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.familiares (
    id_familiar bigint NOT NULL,
    nombres character varying(191),
    "union" character varying(191),
    vida boolean NOT NULL,
    causes character varying(191)
);


--
-- Name: familiares_id_familiar_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.familiares_id_familiar_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: familiares_id_familiar_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.familiares_id_familiar_seq OWNED BY public.familiares.id_familiar;


--
-- Name: habitos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.habitos (
    id_habito bigint NOT NULL,
    alcohol character varying(191),
    tabaco character varying(191),
    drogas character varying(191),
    alimentacion character varying(191),
    diuresis character varying(191),
    somnia character varying(191)
);


--
-- Name: habitos_id_habito_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.habitos_id_habito_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: habitos_id_habito_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.habitos_id_habito_seq OWNED BY public.habitos.id_habito;


--
-- Name: historias_clinicas_mg; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.historias_clinicas_mg (
    id_historia_mg bigint NOT NULL,
    id_paciente bigint NOT NULL,
    id_enfermedad bigint NOT NULL,
    id_cuenta_auditoria bigint,
    fecha date NOT NULL,
    tipo_atencion character varying(800),
    condicion_diagnostico character varying(800),
    lugar_atencion character varying(191),
    certificado boolean,
    edad character varying(191),
    firma_ecdsa text,
    llave_publica_pem text,
    hash_integridad text,
    hash_anterior text,
    hash_registro text
);


--
-- Name: COLUMN historias_clinicas_mg.hash_anterior; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.historias_clinicas_mg.hash_anterior IS 'SHA-256 del hash_registro del registro previo de la cadena forense (o NULL en el génesis).';


--
-- Name: COLUMN historias_clinicas_mg.hash_registro; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.historias_clinicas_mg.hash_registro IS 'SHA-256(tipo|id_paciente|id_medico|fecha|hash_integridad|hash_anterior). Enlaza el contenido del registro con el eslabón anterior.';


--
-- Name: historias_clinicas_mg_id_historia_mg_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.historias_clinicas_mg_id_historia_mg_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: historias_clinicas_mg_id_historia_mg_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.historias_clinicas_mg_id_historia_mg_seq OWNED BY public.historias_clinicas_mg.id_historia_mg;


--
-- Name: historias_clinicas_rf; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.historias_clinicas_rf (
    id_rf bigint NOT NULL,
    id_paciente bigint NOT NULL,
    id_tratamiento bigint NOT NULL,
    id_diagnostico bigint NOT NULL,
    id_cuenta_auditoria bigint,
    lugar_atencion character varying(191),
    certificado boolean,
    fecha date,
    edad character varying(191),
    firma_ecdsa text,
    llave_publica_pem text,
    hash_integridad text,
    hash_anterior text,
    hash_registro text
);


--
-- Name: COLUMN historias_clinicas_rf.hash_anterior; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.historias_clinicas_rf.hash_anterior IS 'SHA-256 del hash_registro del registro previo de la cadena forense (o NULL en el génesis).';


--
-- Name: COLUMN historias_clinicas_rf.hash_registro; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.historias_clinicas_rf.hash_registro IS 'SHA-256(tipo|id_paciente|id_medico|fecha|hash_integridad|hash_anterior). Enlaza el contenido del registro con el eslabón anterior.';


--
-- Name: historias_clinicas_rf_id_rf_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.historias_clinicas_rf_id_rf_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: historias_clinicas_rf_id_rf_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.historias_clinicas_rf_id_rf_seq OWNED BY public.historias_clinicas_rf.id_rf;


--
-- Name: incidentes_seguridad; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.incidentes_seguridad (
    id_incidente bigint NOT NULL,
    fecha_incidente date NOT NULL,
    tipo character varying(100) NOT NULL,
    descripcion text NOT NULL,
    datos_afectados text,
    accion_tomada text,
    notificado_autoridad boolean DEFAULT false,
    fecha_notificacion date,
    notificado_titulares boolean DEFAULT false,
    estado character varying(50) DEFAULT 'Abierto'::character varying,
    registrado_por bigint,
    fecha_registro timestamp without time zone DEFAULT now()
);


--
-- Name: incidentes_seguridad_id_incidente_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.incidentes_seguridad_id_incidente_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: incidentes_seguridad_id_incidente_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.incidentes_seguridad_id_incidente_seq OWNED BY public.incidentes_seguridad.id_incidente;


--
-- Name: inventarios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inventarios (
    id_inventario bigint NOT NULL,
    id_medicamento bigint NOT NULL,
    existencias integer,
    fechacre date,
    fechaexp date,
    fechareg date,
    valoruni double precision,
    codigodebarra character varying(191),
    estado boolean
);


--
-- Name: inventarios_id_inventario_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.inventarios_id_inventario_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: inventarios_id_inventario_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.inventarios_id_inventario_seq OWNED BY public.inventarios.id_inventario;


--
-- Name: laboratorios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.laboratorios (
    id_laboratorio bigint NOT NULL,
    nombre character varying(191),
    descripcion character varying(191),
    estado boolean
);


--
-- Name: laboratorios_id_laboratorio_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.laboratorios_id_laboratorio_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: laboratorios_id_laboratorio_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.laboratorios_id_laboratorio_seq OWNED BY public.laboratorios.id_laboratorio;


--
-- Name: llaves_ecc; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.llaves_ecc (
    id_llave bigint NOT NULL,
    creado_por bigint,
    nombre character varying(100) NOT NULL,
    llave_publica_pem text NOT NULL,
    algoritmo character varying(50) DEFAULT 'prime256v1'::character varying,
    activa boolean DEFAULT true,
    fecha_creacion timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: llaves_ecc_id_llave_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.llaves_ecc_id_llave_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: llaves_ecc_id_llave_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.llaves_ecc_id_llave_seq OWNED BY public.llaves_ecc.id_llave;


--
-- Name: medicamentos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.medicamentos (
    id_medicamento bigint NOT NULL,
    id_categoriamedicamento bigint NOT NULL,
    id_laboratorio bigint NOT NULL,
    nombre character varying(191),
    descripcion character varying(300),
    estado boolean
);


--
-- Name: medicamentos_id_medicamento_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.medicamentos_id_medicamento_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: medicamentos_id_medicamento_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.medicamentos_id_medicamento_seq OWNED BY public.medicamentos.id_medicamento;


--
-- Name: pacientes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pacientes (
    id_paciente bigint NOT NULL,
    id_patologico bigint,
    id_e_fisico bigint,
    id_e_organo_sistema bigint,
    id_e_complementario bigint,
    id_habito bigint,
    cedula_enc text NOT NULL,
    nombres character varying(191) NOT NULL,
    apellidos character varying(191) NOT NULL,
    edad character varying(191) NOT NULL,
    sexo character varying(191) NOT NULL,
    gad boolean,
    ocupacion character varying(191),
    residencia character varying(191),
    procedencia character varying(191),
    estado_civil character varying(191),
    raza character varying(191),
    religion character varying(191),
    fecha_nacimiento date NOT NULL,
    nivel_instruccion character varying(191),
    grupo_a_prioritaria character varying(50),
    telefono_enc text,
    email_enc text,
    cedula_hash character varying(64),
    fecha_registro date DEFAULT CURRENT_DATE,
    consentimiento_datos boolean DEFAULT false,
    fecha_consentimiento date,
    consentimiento_registrado_por bigint,
    bloqueado_datos boolean DEFAULT false,
    fecha_bloqueo date,
    motivo_bloqueo text,
    consentimiento_documento character varying(191),
    consentimiento_hoja character varying(20)
);


--
-- Name: COLUMN pacientes.bloqueado_datos; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pacientes.bloqueado_datos IS 'LOPDP Art. 16-17: bloqueo de datos (Cancelación/Oposición). true impide nuevas citas y cobros pero conserva el expediente clínico y la cadena forense.';


--
-- Name: COLUMN pacientes.fecha_bloqueo; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pacientes.fecha_bloqueo IS 'Fecha en que se aplicó el bloqueo de datos.';


--
-- Name: COLUMN pacientes.motivo_bloqueo; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pacientes.motivo_bloqueo IS 'Referencia a la solicitud ARCO+ que originó el bloqueo.';


--
-- Name: COLUMN pacientes.consentimiento_documento; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pacientes.consentimiento_documento IS 'Nombre del archivo del consentimiento informado firmado por el paciente (escaneado/fotografiado), subido vía POST /upload. Evidencia documental, complementaria al booleano consentimiento_datos.';


--
-- Name: COLUMN pacientes.consentimiento_hoja; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pacientes.consentimiento_hoja IS 'Número de hoja (folio) con el que se archivó en físico el consentimiento informado firmado por el paciente.';


--
-- Name: pacientes_id_paciente_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pacientes_id_paciente_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pacientes_id_paciente_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pacientes_id_paciente_seq OWNED BY public.pacientes.id_paciente;


--
-- Name: parametros; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.parametros (
    id_parametros bigint NOT NULL,
    nombres character varying(191),
    cargo character varying(191),
    profesion character varying(191),
    valor character varying(191),
    resolucion character varying(191),
    pexistenciasmin integer,
    pfechaexp integer,
    estado boolean,
    llave_publica_pem text,
    firma_configuracion text,
    ultima_auditoria timestamp without time zone
);


--
-- Name: parametros_id_parametros_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.parametros_id_parametros_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: parametros_id_parametros_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.parametros_id_parametros_seq OWNED BY public.parametros.id_parametros;


--
-- Name: recaudaciones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.recaudaciones (
    id_recaudacion bigint NOT NULL,
    id_paciente bigint NOT NULL,
    id_rol bigint NOT NULL,
    id_cuenta_auditoria bigint,
    fecha date,
    valor_enc text NOT NULL,
    exonera boolean NOT NULL,
    observaciones character varying(191) NOT NULL,
    firma_ecdsa text
);


--
-- Name: recaudaciones_id_recaudacion_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.recaudaciones_id_recaudacion_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: recaudaciones_id_recaudacion_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.recaudaciones_id_recaudacion_seq OWNED BY public.recaudaciones.id_recaudacion;


--
-- Name: roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.roles (
    id_rol bigint NOT NULL,
    rol character varying(191) NOT NULL,
    estado boolean DEFAULT true NOT NULL,
    atencion boolean NOT NULL,
    atiende_medico boolean
);


--
-- Name: roles_id_rol_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.roles_id_rol_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: roles_id_rol_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.roles_id_rol_seq OWNED BY public.roles.id_rol;


--
-- Name: solicitudes_arco; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solicitudes_arco (
    id_solicitud bigint NOT NULL,
    id_paciente bigint NOT NULL,
    tipo_solicitud character varying(50) NOT NULL,
    descripcion text NOT NULL,
    fecha_solicitud date NOT NULL,
    estado character varying(50) DEFAULT 'Pendiente'::character varying,
    resolucion text,
    fecha_resolucion date,
    registrado_por bigint NOT NULL,
    fecha_registro timestamp without time zone DEFAULT now(),
    bloqueo_aplicado boolean DEFAULT false
);


--
-- Name: COLUMN solicitudes_arco.bloqueo_aplicado; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.solicitudes_arco.bloqueo_aplicado IS 'Indica si la resolución aplicó un bloqueo de datos sobre el paciente.';


--
-- Name: solicitudes_arco_id_solicitud_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solicitudes_arco_id_solicitud_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solicitudes_arco_id_solicitud_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solicitudes_arco_id_solicitud_seq OWNED BY public.solicitudes_arco.id_solicitud;


--
-- Name: tratamientos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tratamientos (
    id_tratamiento bigint NOT NULL,
    estimulacion_temprana character varying(191),
    magnetoterapia character varying(191),
    electroestimulacion character varying(191),
    ultrasonido character varying(191),
    "C_Q_C_O_H" character varying(191),
    masaje character varying(191),
    ejercicios_pasivos_resistidos character varying(191),
    laser character varying(191),
    otros character varying(191)
);


--
-- Name: tratamientos_id_tratamiento_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tratamientos_id_tratamiento_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tratamientos_id_tratamiento_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tratamientos_id_tratamiento_seq OWNED BY public.tratamientos.id_tratamiento;


--
-- Name: turnos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.turnos (
    id_turno bigint NOT NULL,
    id_rol bigint NOT NULL,
    hora character varying(191),
    amount integer,
    estado boolean
);


--
-- Name: turnos_id_turno_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.turnos_id_turno_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: turnos_id_turno_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.turnos_id_turno_seq OWNED BY public.turnos.id_turno;


--
-- Name: adquisicions id_adquisicion; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adquisicions ALTER COLUMN id_adquisicion SET DEFAULT nextval('public.adquisicions_id_adquisicion_seq'::regclass);


--
-- Name: antecedente_patologico_familiares id_a_p_familiar; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.antecedente_patologico_familiares ALTER COLUMN id_a_p_familiar SET DEFAULT nextval('public.antecedente_patologico_familiares_id_a_p_familiar_seq'::regclass);


--
-- Name: antecedentes_enfermedades id_a_enfermedad; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.antecedentes_enfermedades ALTER COLUMN id_a_enfermedad SET DEFAULT nextval('public.antecedentes_enfermedades_id_a_enfermedad_seq'::regclass);


--
-- Name: antecedentes_ginecos_obstreticos id_gineco; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.antecedentes_ginecos_obstreticos ALTER COLUMN id_gineco SET DEFAULT nextval('public.antecedentes_ginecos_obstreticos_id_gineco_seq'::regclass);


--
-- Name: antecedentes_patologicos_personales id_patologico; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.antecedentes_patologicos_personales ALTER COLUMN id_patologico SET DEFAULT nextval('public.antecedentes_patologicos_personales_id_patologico_seq'::regclass);


--
-- Name: asignaciones id_asignacion; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.asignaciones ALTER COLUMN id_asignacion SET DEFAULT nextval('public.asignaciones_id_asignacion_seq'::regclass);


--
-- Name: auditoria_crypto id_auditoria; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auditoria_crypto ALTER COLUMN id_auditoria SET DEFAULT nextval('public.auditoria_crypto_id_auditoria_seq'::regclass);


--
-- Name: categoriamedicamentos id_categoriamedicamento; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categoriamedicamentos ALTER COLUMN id_categoriamedicamento SET DEFAULT nextval('public.categoriamedicamentos_id_categoriamedicamento_seq'::regclass);


--
-- Name: citas id_cita; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.citas ALTER COLUMN id_cita SET DEFAULT nextval('public.citas_id_cita_seq'::regclass);


--
-- Name: contenido_cifrado_mg id_dato; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contenido_cifrado_mg ALTER COLUMN id_dato SET DEFAULT nextval('public.contenido_cifrado_mg_id_dato_seq'::regclass);


--
-- Name: contenido_cifrado_rf id_dato; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contenido_cifrado_rf ALTER COLUMN id_dato SET DEFAULT nextval('public.contenido_cifrado_rf_id_dato_seq'::regclass);


--
-- Name: cuentas id_cuenta; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cuentas ALTER COLUMN id_cuenta SET DEFAULT nextval('public.cuentas_id_cuenta_seq'::regclass);


--
-- Name: detalle_adquisicions id_detalle_adquisicion; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.detalle_adquisicions ALTER COLUMN id_detalle_adquisicion SET DEFAULT nextval('public.detalle_adquisicions_id_detalle_adquisicion_seq'::regclass);


--
-- Name: detalle_entregas id_detalle_entrega; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.detalle_entregas ALTER COLUMN id_detalle_entrega SET DEFAULT nextval('public.detalle_entregas_id_detalle_entrega_seq'::regclass);


--
-- Name: diagnosticos id_diagnostico; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.diagnosticos ALTER COLUMN id_diagnostico SET DEFAULT nextval('public.diagnosticos_id_diagnostico_seq'::regclass);


--
-- Name: egresos id_egreso; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.egresos ALTER COLUMN id_egreso SET DEFAULT nextval('public.egresos_id_egreso_seq'::regclass);


--
-- Name: enfermedades id_enfermedad; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.enfermedades ALTER COLUMN id_enfermedad SET DEFAULT nextval('public.enfermedades_id_enfermedad_seq'::regclass);


--
-- Name: entregas id_entrega; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entregas ALTER COLUMN id_entrega SET DEFAULT nextval('public.entregas_id_entrega_seq'::regclass);


--
-- Name: examen_fisicos id_e_fisico; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.examen_fisicos ALTER COLUMN id_e_fisico SET DEFAULT nextval('public.examen_fisicos_id_e_fisico_seq'::regclass);


--
-- Name: examen_organo_sistemas id_e_organo_sistema; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.examen_organo_sistemas ALTER COLUMN id_e_organo_sistema SET DEFAULT nextval('public.examen_organo_sistemas_id_e_organo_sistema_seq'::regclass);


--
-- Name: examenes_complementarios id_e_complementario; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.examenes_complementarios ALTER COLUMN id_e_complementario SET DEFAULT nextval('public.examenes_complementarios_id_e_complementario_seq'::regclass);


--
-- Name: familiares id_familiar; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.familiares ALTER COLUMN id_familiar SET DEFAULT nextval('public.familiares_id_familiar_seq'::regclass);


--
-- Name: habitos id_habito; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.habitos ALTER COLUMN id_habito SET DEFAULT nextval('public.habitos_id_habito_seq'::regclass);


--
-- Name: historias_clinicas_mg id_historia_mg; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historias_clinicas_mg ALTER COLUMN id_historia_mg SET DEFAULT nextval('public.historias_clinicas_mg_id_historia_mg_seq'::regclass);


--
-- Name: historias_clinicas_rf id_rf; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historias_clinicas_rf ALTER COLUMN id_rf SET DEFAULT nextval('public.historias_clinicas_rf_id_rf_seq'::regclass);


--
-- Name: incidentes_seguridad id_incidente; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.incidentes_seguridad ALTER COLUMN id_incidente SET DEFAULT nextval('public.incidentes_seguridad_id_incidente_seq'::regclass);


--
-- Name: inventarios id_inventario; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventarios ALTER COLUMN id_inventario SET DEFAULT nextval('public.inventarios_id_inventario_seq'::regclass);


--
-- Name: laboratorios id_laboratorio; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.laboratorios ALTER COLUMN id_laboratorio SET DEFAULT nextval('public.laboratorios_id_laboratorio_seq'::regclass);


--
-- Name: llaves_ecc id_llave; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llaves_ecc ALTER COLUMN id_llave SET DEFAULT nextval('public.llaves_ecc_id_llave_seq'::regclass);


--
-- Name: medicamentos id_medicamento; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicamentos ALTER COLUMN id_medicamento SET DEFAULT nextval('public.medicamentos_id_medicamento_seq'::regclass);


--
-- Name: pacientes id_paciente; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pacientes ALTER COLUMN id_paciente SET DEFAULT nextval('public.pacientes_id_paciente_seq'::regclass);


--
-- Name: parametros id_parametros; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parametros ALTER COLUMN id_parametros SET DEFAULT nextval('public.parametros_id_parametros_seq'::regclass);


--
-- Name: recaudaciones id_recaudacion; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recaudaciones ALTER COLUMN id_recaudacion SET DEFAULT nextval('public.recaudaciones_id_recaudacion_seq'::regclass);


--
-- Name: roles id_rol; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles ALTER COLUMN id_rol SET DEFAULT nextval('public.roles_id_rol_seq'::regclass);


--
-- Name: solicitudes_arco id_solicitud; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitudes_arco ALTER COLUMN id_solicitud SET DEFAULT nextval('public.solicitudes_arco_id_solicitud_seq'::regclass);


--
-- Name: tratamientos id_tratamiento; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tratamientos ALTER COLUMN id_tratamiento SET DEFAULT nextval('public.tratamientos_id_tratamiento_seq'::regclass);


--
-- Name: turnos id_turno; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.turnos ALTER COLUMN id_turno SET DEFAULT nextval('public.turnos_id_turno_seq'::regclass);


--
-- Data for Name: adquisicions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.adquisicions (id_adquisicion, numeroadqui, precioadqui, descripcionadqui, documento, fechaadqui, fecharegadqui, tipoadqui, estadoadqui) FROM stdin;
1	\N	\N	\N	\N	\N	\N	\N	t
2	\N	\N	\N	\N	\N	\N	\N	t
3	\N	\N	\N	\N	\N	\N	\N	t
\.


--
-- Data for Name: antecedente_patologico_familiares; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.antecedente_patologico_familiares (id_a_p_familiar, id_familiar, id_paciente) FROM stdin;
\.


--
-- Data for Name: antecedentes_enfermedades; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.antecedentes_enfermedades (id_a_enfermedad, descripcion) FROM stdin;
\.


--
-- Data for Name: antecedentes_ginecos_obstreticos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.antecedentes_ginecos_obstreticos (id_gineco, "FUM", "FPP", edad_gestional, menarquia, flujo_genital, gestas, partos, cesareas, abortos) FROM stdin;
\.


--
-- Data for Name: antecedentes_patologicos_personales; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.antecedentes_patologicos_personales (id_patologico, id_gineco, infancia, adolecencia, adultez, "DBID", "HTA", "TbP", "DBI", quirujircos, alergias_enc, traumas_enc) FROM stdin;
\.


--
-- Data for Name: asignaciones; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.asignaciones (id_asignacion, id_medico_titular, id_medico_reemplazo, fecha_inicio, fecha_fin, estado) FROM stdin;
\.


--
-- Data for Name: auditoria_crypto; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.auditoria_crypto (id_auditoria, id_cuenta, tabla_afectada, id_registro, operacion, resultado, ip_origen, fecha_hora, detalle) FROM stdin;
\.


--
-- Data for Name: categoriamedicamentos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.categoriamedicamentos (id_categoriamedicamento, tipo, estado) FROM stdin;
1	Analgésico / Antipirético	t
2	Antiinflamatorio	t
3	Suplemento Vitamínico	t
4	Antianémico	t
5	Antihistamínico	t
\.


--
-- Data for Name: citas; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.citas (id_cita, id_turno, nombres, cedula, fecha, estado, abono, cedula_hash, tarifa, exonerada, observaciones_cobro, id_recaudacion) FROM stdin;
\.


--
-- Data for Name: contenido_cifrado_mg; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.contenido_cifrado_mg (id_dato, id_historia_mg, payload_clinico_mg, checksum_ascii) FROM stdin;
\.


--
-- Data for Name: contenido_cifrado_rf; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.contenido_cifrado_rf (id_dato, id_rf, payload_clinico_rf, checksum_ascii) FROM stdin;
\.


--
-- Data for Name: cuentas; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.cuentas (id_cuenta, id_rol, nombres, correo, password_enc, imagen, estado, token_sesion) FROM stdin;
70	1	Administrador del Sistema	administrador@juninpatronato.gob.ec	$2b$10$gtAbQaJautEQqb1/qxDffuAC6pEpnIysSjcjkewI7WSZMc7EVgF6m	/imagenes/undefined.png	t	
71	4	Secretaría del Patronato	secretaria@juninpatronato.gob.ec	$2b$10$7pN2uCZUxcFadyRK3TqxGemB22SAa9WI4ZiyT/zVD/itoDV6TszIO	/imagenes/undefined.png	t	
72	2	Médico General	medicina.general@juninpatronato.gob.ec	$2b$10$R/6S8Bnqx7V.aXDet93uaeMO/.SSUaA1Gq2NHsFc9iZtAto5YGxDm	/imagenes/undefined.png	t	
73	3	Terapista de Rehabilitación Física	terapia.fisica@juninpatronato.gob.ec	$2b$10$9uA.77LXqWiKLijMZ8q7duxMBTJWeNNP5WyX.Q4LRuoI1s1CRTPBy	/imagenes/undefined.png	t	
74	5	Responsable de Farmacia	farmacia.patronato@juninpatronato.gob.ec	$2b$10$bqWaQeLcerAzyD4x6cY1JenERvdtxhwtMU.BQnEcrqmSIgWZrN2je	/imagenes/undefined.png	t	
\.


--
-- Data for Name: detalle_adquisicions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.detalle_adquisicions (id_detalle_adquisicion, id_adquisicion, id_medicamento, cantidadmedicamentos, codigodebarra, valoruni, fechacre, fechaexp, fechareg, estado) FROM stdin;
\.


--
-- Data for Name: detalle_entregas; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.detalle_entregas (id_detalle_entrega, id_medicamento, id_inventario, id_entrega, cantidadmedicamentos, indicaciones, medicinasinrg) FROM stdin;
\.


--
-- Data for Name: diagnosticos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.diagnosticos (id_diagnostico, diagnostico, codigo_cie) FROM stdin;
6	MENISCOPATIA DERECHA	M23.2
7	HEMIPLEJIA DERECHA	G81.9
8	TENDINITIS DEL MANGUITO ROTADOR IZQUIERDO MAS BURSITIS SUBACROMIAL	M75.5
9	CERVICALGIA	M54.2
10	PARALISIS FACIAL IZQUIERDA	G51.0
11	ANQUILOSIS RADIOCARPIANA DERECHA	M24.63
12	OSTEOARTRITIS CERVICAL	M47.81
13	HOFFITIS DERECHA	M22.4
14	CIFOSIS	M40.2
15	PARAPLEJIA	G82.2
16	HEMIPARESIA	G81.9
17	HEMIPARESIA DERECHA	G81.9
18	GONARTROSIS IZQUIERDA	M17.3
19	LUMBOCIATALGIA IZQUIERDA	M54.4
20	DISCOPATIA LUMBAR	M51.3
21	MENISCECTOMIA DERECHA	Z98.8
22	ANQUILOSIS DE RODILLA IZQUIERDA	M24.66
23	NEUROPATIA CERVICAL	M54.12
24	GONALGIA IZQUIERDA	M25.56
25	DISCOPATIA CERVICAL	M50.3
26	ANQUILOSIS TIBIOASTRAGALINA IZQUIERDA	M24.67
27	MENISCECTOMIA IZQUIERDA	Z98.8
28	GONARTROSIS BILATERAL	M17.0
29	MICRODESGARRO DEL TRICEPS SURAL	M62.17
30	CERVICOBRAQUIALGIA	M53.1
31	MICRODESGARRO DEL RECTO ANTERIOR DERECHO	S76.1
32	MENISCOPATIA IZQUIERDA	M23.2
33	AGUJETA DEL VASTO EXTERNO	M79.1
34	HEMIPLEJIA IZQUIERDA	G81.9
35	MICRODESGARRO RECTO ANTERIOR IZQUIERDO	S76.1
36	ROTURA DE LIGAMENTO DEL MANGUITO ROTADOR	M75.1
37	CIRUGIA DE ROTULA IZQUIERDA	Z98.8
38	ENDOPROTESIS DE RODILLA IZQUIERDA	Z96.65
39	PIES GENU VARUM	M21.16
40	MICRODESGARRO DEL TRICEPS SURAL IZQUIERDO	S86.1
41	POLIRADICULOPATIA	M54.1
42	NEURALGIA	M79.2
43	PARALISIS DEL NERVIO RADIAL IZQUIERDO	G56.3
44	OSTEOSINTESIS ACROMIOCLAVICULAR DERECHA	Z98.8
45	ANQUILOSIS TARSOFALANGICA DERECHA	M24.67
46	LUMBALGIA	M54.5
47	ANQUILOSIS HUMEROCUBITAL IZQUIERDA	M24.62
48	OSTEOSINTESIS RODILLA IZQUIERDA	Z98.8
49	MACROCEFALIA	Q75.3
50	TIBIA VARA	M21.16
51	CERVICODORSOLUMBALGIA	M54.6
52	ARTRITIS	M13.9
53	ESGUINCE RADIOCARPIANO DERECHO	S63.5
54	ANTEVERSION FEMORAL EXCESIVA	Q65.8
55	ANQUILOSIS TIBIOASTRAGALINA DERECHA	M24.67
56	PINZAMIENTO MANGUITO ROTADOR DERECHO MAS BURSITIS SUBACROMIAL	M75.4
57	PARALISIS DEL TIBIAL ANTERIOR IZQUIERDO	G57.6
58	HERNIA DISCAL L4-L5	M51.1
59	PARALISIS FACIAL DERECHA	G51.0
60	TORTICOLIS ESPASMODICA	G24.3
61	HIDRARTROSIS IZQUIERDA	M25.46
62	OSTEOSINTESIS RODILLA DERECHA	Z98.8
63	ANQUILOSIS DE RODILLA DERECHA	M24.66
64	ANTEVERSION FEMORAL	Q65.8
65	PARAPARESIA	G82.0
66	HIDRARTROSIS DERECHA	M25.46
67	OSTEOSINTESIS LUMBAR	Z98.8
68	PARALISIS DEL NERVIO CUBITAL	G56.2
69	CERVICODORSALGIA	M54.6
70	GONARTROSIS DERECHA	M17.1
71	POLITRAUMATISMO	T07
72	DISTENSION DE LIGAMENTO COLATERAL RODILLA DERECHA	S83.4
73	ENDOPROTESIS DE CADERA DERECHA	Z96.64
74	CONTUSION	T14.0
75	NEURALGIA INTERCOSTAL	G58.0
76	SINDROME DE MALFORMACIONES CONGENITAS	Q89.9
77	ANQUILOSIS RADIOCARPIANA IZQUIERDA	M24.63
78	EPICONDILITIS DERECHA	M77.1
79	DISFUNCION TEMPOROMAXILAR DERECHA	M26.6
80	ESGUINCE DE TOBILLO DERECHO	S93.4
81	ESCOLIOSIS	M41.9
82	MIOPATIA	G71.9
83	ESGUINCE DE TOBILLO IZQUIERDO	S93.4
84	ESGUINCE PERONEO DERECHO	S93.4
85	CONTRACTURA DEL TRICEPS SURAL	M62.47
86	ESGUINCE PERONEO IZQUIERDO	S93.4
87	ENDOPROTESIS DE RODILLA DERECHA	Z96.65
88	SINDROME GUILLAIN-BARRE	G61.0
89	ARTROPLASTIA DE CADERA DERECHA	Z47.32
90	POLIRRADICULONEUROPATIA DESMIELINIZANTE INFLAMATORIA AGUDA	G61.0
91	ARTROPLASTIA DE RODILLA IZQUIERDA	Z47.33
92	ESPOLON CALCANEO IZQUIERDO	M77.3
93	TENDINITIS PSOAS ILIACO	M76.1
94	DORSALGIA	M54.8
95	SINDROME COMPARTIMENTAL	M79.A
96	CONTUSION L.C.I.R. IZQUIERDA	S80.0
97	TENDINITIS MANGUITO ROTADOR IZQUIERDO MAS BURSITIS SUBACROMIAL DERECHA	M75.5
98	DISTENSION DE LIGAMENTO COLATERAL RODILLA IZQUIERDA	S83.4
99	TENDINITIS MANGUITO ROTADOR DERECHA MAS BURSITIS SUBACROMIAL	M75.5
100	POLIARTROSIS	M15.9
101	LUMBOCIATALGIA DERECHA	M54.4
102	OSTEOSINTESIS PLANTAR	Z98.8
103	ENFERMEDAD DEGENERATIVA CERVICAL	M50.3
104	ESGUINCE DE RODILLA Y TOBILLO	T14.3
105	OSTEOSINTESIS PERONEO	Z98.8
106	SINDROME PIRAMIDAL DERECHO	G57.0
107	OSTEOSINTESIS ANQUILIANA	Z98.8
108	CUADRIPARESIA	G82.5
109	SACROILEITIS	M46.1
110	ENFERMEDAD DE RAYNAUD	I73.0
111	ANQUILOSIS HUMEROCUBITAL DERECHA	M24.62
112	TENDINOPATIA DEL CUADRICEPS	M76.5
113	QUISTE SINOVIAL PIE IZQUIERDO	M71.3
114	SINDROME DEL TUNEL CARPIANO	G56.0
115	CRURALGIA	M54.1
116	GONALGIA DERECHA	M25.56
117	HIPOTONIA MUSCULAR	P94.2
118	OMALGIA DEL HOMBRO DERECHO	M25.51
119	RETARDO PSICOMOTOR	F82
120	ACV	I64
121	ARTROPLASTIA DE RODILLA DERECHA	Z47.33
122	LUXACION FEMOROPATELAR DERECHA	S83.0
123	CONTUSION COSTAL IZQUIERDA	S20.2
124	MICRODESGARRO DEL MUSCULO PERONEO LARGO	S86.3
125	MICRODESGARRO DEL PERONEO LARGO DERECHO	S86.3
126	HOFFITIS IZQUIERDA	M22.4
127	PARALISIS CEREBRAL INFANTIL	G80.9
128	LUMBOCRURALGIA IZQUIERDA	M54.1
129	ESGUINCE DEL DEDO GORDO	S93.5
130	CONTUSION COXOFEMORAL	S70.0
131	TENDINITIS FEMUROPATELAR	M76.5
132	MIELOMENINGOCELE	Q05.9
133	ESPONDILOARTROSIS DORSOLUMBAR	M47.85
134	DESGARRO DE LOS MUSCULOS ISQUIOTIBIALES	S76.3
135	DORSOLUMBALGIA	M54.6
136	CONTRACTURA PARAVERTEBRAL	M62.4
137	FASCITIS PLANTAR	M72.2
138	TENDINITIS DEL TRICEPS	M75.2
139	LESION DE SLAP	M75.8
140	FRACTURA DE LA CABEZA HUMERAL	S42.2
141	DEDO DE GATILLO	M65.3
142	CONTUSION RODILLA	S80.0
143	ANQUILOSIS CARPOFALANGICA	M24.64
144	DISQUINESIA ESCAPULAR	M21.82
145	COXARTROSIS IZQUIERDA	M16.3
146	MICRODESGARRO DEL BICEPS FEMORAL	S76.3
147	TALALGIA DERECHA	M79.67
148	TORTICOLIS CONGENITA	Q68.0
149	LUXACION GLENOHUMERAL	S43.0
150	TENDINITIS DE QUERVAIN DERECHA	M65.4
151	TENDINITIS DEL TENSOR DE LA FASCIA LATA	M76.3
152	TENDINITIS POPLITEA	M76.8
153	ALZHEIMER	G30.9
154	DESGARRO DEL VASTO EXTERNO DERECHO	S76.1
155	BURSITIS FEMUROPATELAR	M70.4
156	CUADRIPLEJIA	G82.5
157	OSTEOSINTESIS FEMUROPATELAR	Z98.8
158	BURSITIS TROCANTERA	M70.6
159	PARESTESIAS	R20.2
160	TENDINITIS DE QUERVAIN IZQUIERDA	M65.4
161	SINDROME DEL CANAL DE GUYON	G56.2
162	OMALGIA DERECHA	M25.51
163	PIES EQUINO VALGO	Q66.6
164	LESION DEL NERVIO CIATICO POPLITEO EXTERNO	G57.3
165	PARALISIS DEL NERVIO CIATICO POPLITEO EXTERNO	G57.3
166	PIES EQUINO VARO	Q66.0
167	CONTRACTURA DE LOS ADUCTORES DERECHO	M62.45
168	SINDROME PIRAMIDAL IZQUIERDO	G57.0
169	ARTROPLASTIA DE CADERA IZQUIERDA	Z47.32
170	CONTUSION DEL DEDO GORDO	S90.1
171	CIRUGIA DE GIRDLESTONE	Z98.8
172	OSTEOSINTESIS GLENOHUMERAL IZQUIERDA	Z98.8
173	CONTRACTURA DEL CUADRICEPS DERECHO	M62.45
174	CONTUSION DE CADERA	S70.0
175	HOMBRO DOLOROSO IZQUIERDO	M75.9
176	LESION DEL PLEXO BRAQUIAL IZQUIERDO	G54.0
177	PARESTESIA DEL PIE IZQUIERDO	R20.2
178	ESGUINCE DEL LIGAMENTO DELTOIDEO	S93.4
179	LUMBOCRURALGIA DERECHA	M54.1
180	ESGUINCE FEMUROPATELAR	S83.2
181	LUXACION FEMOROPATELAR IZQUIERDA	S83.0
182	TRASTORNO DE RODILLA IZQUIERDA	M23.9
183	FRACTURA DEL ESCAFOIDES	S62.0
184	ENFERMEDAD DE OSGOOD-SCHLATTER	M92.5
185	TENDINITIS EXTENSORES DEL PIE DERECHO	M76.8
186	TENDINITIS PATELOFEMORAL	M76.5
187	LUXACION PATELOFEMORAL	S83.0
188	NEURALGIA DE ARNOLD	M54.81
189	TENDINITIS PATA DE GANSO	M76.4
190	FRACTURA DE JONES	S92.3
191	DISTENSION ISQUIOTIBIALES	S76.3
192	DISTENSION DEL RECTO ANTERIOR	S76.1
193	EPICONDILITIS IZQUIERDA	M77.1
194	TENDINITIS TROCANTERA	M70.6
195	ENFERMEDAD DE PARKINSON	G20
196	LUXACION ESTERNOCLAVICULAR	S43.2
197	PUBALGIAS	M76.7
198	NEURALGIA DEL TRIGEMINO	G50.0
199	LUXACION ANTERIOR DE HOMBRO DERECHO	S43.0
200	HALLUX VALGUS DERECHA	M20.1
201	BURSITIS SUBDELTOIDEA	M75.5
202	DESGARROS DEL TENDON DE AQUILES	S86.0
203	FRACTURA DEL OMOPLATO	S42.1
204	BURSITIS SUPRAPATELAR	M70.4
205	ANQUILOSIS INTERFALANGICA DISTAL	M24.64
206	ESGUINCE INTERFALANGICO DISTAL	S63.6
207	ESPOLON CALCANEO BILATERAL	M77.3
208	TENDINITIS PERONEA	M76.7
209	FRACTURA TRANSCERVICAL	S72.0
210	CONDROMALACIA ROTULIANA	M22.4
211	COXALGIA	M25.55
212	OSTEOSINTESIS DEL LOS EXTENSORES COMUN DE LOS DEDOS	Z98.8
213	NEURALGIA DE MORTON	G57.6
214	CONTUSIONES OSEAS	M89.8
215	DISTENSION DE LOS ABDUCTORES	S76.2
216	CONTRACTURA DEL PSOAS	M62.45
217	AGUJETAS	M79.1
218	DISFUNCION CIRCULATORIA	I99
219	SINDROME DE LATIGAZO	S13.4
220	DOLOR MIOFASCIAL DEL ROMBOIDES	M79.12
221	ESGUINCE COXOFEMORAL	S73.1
222	LUXACION COXOFEMORAL	S73.0
223	LESION DEL PLEXO BRAQUIAL	G54.0
224	COXARTROSIS DERECHA	M16.1
225	MONONEUROPATIA DEL NERVIO MOTOR OCULAR EXTERNO	G55.1
226	TENOSINOVITIS DEL TENDON LARGO DEL BICEPS	M75.2
227	NEUROPATIA	G62.9
228	ESGUINCE HUMEROCUBITAL IZQUIERDO	S53.4
229	TENOSINOVITIS AQUILIANA	M76.6
230	DOLOR SUBESTERNAL	R07.2
231	CONTUSION DEL CUADRICEPS	S70.1
232	TENDINITIS EXTENSORES DEL PIE IZQUIERDO	M76.8
233	LUXACION CARPOMETACARPIANA	S63.0
234	TENDINITIS FEMUROPATELAR MAS INFLAMACION DE MENISCO	M76.5
235	GONALGIA BILATERAL	M25.56
236	ESGUINCE CARPOMETACARPIANO	S63.5
237	ESGUINCE HUMEROCUBITAL DERECHO	S53.4
238	TENDINITIS SUPRAESPINOSO + BURSITIS SUBACROMIAL	M75.1
239	ESGUINCE TARSOMETATARSIANA	S93.4
240	LUXACION HUMEROCUBITAL	S53.1
241	ESGUINCE INTERFALANGICO DEL 4 DEDO	S63.6
242	GONALGIA TRAUMATICA	M25.56
243	TENDINITIS MAS BURSITIS TROCANTERA	M70.6
244	DEGARRO DE LABRUM	M75.8
245	REPARACION DEL TENDON ROTULIANO	Z47.8
246	NEUROPATIA DIABETICA	E14.4
247	ENFERMEDAD DEGENERATIVA GLENOHUMERAL	M19.0
248	PLASTIA DE LIGAMENTO CRUZADO ANTERIOR	Z47.8
249	FRACTURA DEL QUINTO METACARPIANO	S62.3
250	FIBROMIALGIA	M79.7
251	MONOPARESIA POR ACCIDENTE	G83.3
252	FRACTURA EN TALLO VERDE	M96.6
253	FRACTURA DE LA EPIFISIS INFERIOR DE LA TIBIA	S82.3
254	DETERIORO COGNITIVO	G31.8
255	REPARACION DEL MANGUITO ROTADOR	Z47.8
256	ROTURA DE GEMELOS	M62.17
257	COCCIGODINIA	M53.3
258	ARTRITIS IDIOPATICA JUVENIL	M08.0
259	MIEMBRO FANTASMA	G54.6
260	DISFUNCION DEL NERVIO RADIAL	G56.3
261	SINDROME DE LA FASCIA LATA	M76.3
262	SINDROME DEL TUNEL DEL TARSO	G57.5
263	TDAH	F90.0
264	PERIOSTITIS TIBIAL	M76.8
265	ENFERMEDAD VENOSA	I87.2
266	INFLAMACION CARTILAGO DE CRECIMIENTO	M92.9
267	PECTUS EXCAVATUM	Q67.6
268	MASTECTOMIA	Z90.1
269	BURSITIS CALCANEA	M77.3
270	SINDROME DEL INFRAESPINOSO	M75.8
271	BRONQUITIS AGUDA	J20.9
272	QUISTE DE BAKER	M71.2
273	ARTROGRIPOSIS MULTIPLE CONGENITA	Q74.3
274	PAPILITIS OPTICA	H46.0
275	FRACTURA DE DIAFISIS DE TIBIA	S82.2
276	ARTRITIS PIOGENA DE LA RODILLA	M00.9
277	FRACTURA DE LA CABEZA DEL RADIO	S52.1
278	COMPRESION MEDULAR	G95.2
279	BURSITIS PRERROTULIANA	M70.4
280	MERALGIA PARESTESICA	G57.1
281	FRACTURA TRANSVERSAL DE DIAFISIS DE HUMERO	S42.3
282	PTOSIS DEL PARPADO	H02.4
283	OSTEOCONDROPATIA	M93.9
284	TRISOMIA 21	Q90.9
285	HERPES ZOSTER	B02.2
286	VERTIGO PAROXISTICO BENIGNO	H81.1
287	SINDROME DE ARNOLD-CHIARI	Q07.0
\.


--
-- Data for Name: egresos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.egresos (id_egreso, descripcion, fecha, valor) FROM stdin;
\.


--
-- Data for Name: enfermedades; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.enfermedades (id_enfermedad, enfermedad, tipo_enfermedad, codigo_cie) FROM stdin;
1	RINOFARINGITIS AGUDA (RESFRIADO COMUN)	MORBILIDAD	J00
2	DISPEPSIA	MORBILIDAD	K30
3	LUMBAGO	MORBILIDAD	M54.5
4	DESNUTRICION PROTEICOCALORICA	MORBILIDAD	E46
5	ANEMIA POR DEFICIENCIA DE HIERRO	MORBILIDAD	D50
6	EXAMEN GENERAL E INVESTIGACION DE PERSONAS SIN QUEJAS O SIN DX INFORMADO	PREVENTIVO	Z00
7	OTROS TRASTORNOS MENOPAUSICOS Y PERIMENOPAUSICOS	MORBILIDAD	N95
8	PARASITOSIS INTESTINAL	MORBILIDAD	B82
9	ESTOMATITIS Y LESIONES AFINES	MORBILIDAD	K12
10	CONTACTO PARA EXPEDICION DE CERTIFICADO MEDICO	PREVENTIVO	Z02.7
11	FIEBRE DEL DENGUE	MORBILIDAD	A90
12	BURSITIS TROCANTEREA, CADERA NO ESPECIFICADA	MORBILIDAD	M70.60
13	GONARTROSIS	MORBILIDAD	M17.9
14	GASTROENTERITIS DE PRESUNTO ORIGEN INFECCIOSO	MORBILIDAD	A09
15	DERMATITIS INFECCIOSA	MORBILIDAD	L30.3
16	CONTROL GENERAL DE SALUD DE RUTINA DE SUBPOBLACIONES DEFINIDAS	PREVENTIVO	Z10
17	AMIGDALITIS AGUDA	MORBILIDAD	J03
18	INFECCION DE TRACTO URINARIO, LOCALIZACION NO ESPECIFICADA	MORBILIDAD	N39.0
19	ESTREÑIMIENTO, NO ESPECIFICADO	MORBILIDAD	K59.00
20	HIPERCOLESTEROLEMIA PURA	MORBILIDAD	E78.01
21	TENDINITIS MANGUITO ROTADOR	MORBILIDAD	M75.2
22	FIEBRE, NO ESPECIFICADA	MORBILIDAD	R50.9
23	COLITIS INDETERMINADA	MORBILIDAD	K52.3
24	ARTROSIS PRIMARIA GENERALIZADA	MORBILIDAD	M15.0
25	ELEVACIÓN DE NIVELES DE TRANSAMINASAS HEPÁTICAS	MORBILIDAD	R74.01
26	OTROS TIPOS DE ALERGIA	MORBILIDAD	T78.49
27	HIPERGLICERIDEMIA PURA	MORBILIDAD	E78.1
28	TRASTORNO DE ANSIEDAD, NO ESPECIFICADO	MORBILIDAD	F41.9
29	MICOSIS SUPERFICIAL, NO ESPECIFICADA	MORBILIDAD	B36.9
30	OTITIS EXTERNA	MORBILIDAD	H60
31	HIDRARTROSIS INTERMITENTE, RODILLA	MORBILIDAD	M12.46
32	CONTRACTURA, RODILLA NO ESPECIFICADA	MORBILIDAD	M24.569
33	DORSALGIA NO ESPECIFICADA	MORBILIDAD	M54.9
34	MIGRAÑA	MORBILIDAD	G43
35	ESCABIOSIS	MORBILIDAD	B86
36	DERMATITIS DEL PAÑAL	MORBILIDAD	L22
37	ESPOLÓN CALCÁNEO	MORBILIDAD	M77.3
38	NEURALGIA Y NEURITIS, NO ESPECIFICADAS	MORBILIDAD	M79.2
39	HERIDA DE OTRAS PARTES DE LA PIERNA	MORBILIDAD	S81.8
40	CERUMEN IMPACTADO	MORBILIDAD	H61.2
41	PICADURA DE INSECTO (NO VENENOSO) EN MAMA	MORBILIDAD	S20.16
42	FORÚNCULO DE OTROS SITIOS	MORBILIDAD	L02.82
43	HIPERTENSION ARTERIAL ESENCIAL PRIMARIA	MORBILIDAD	I10
44	HERPES ZOSTER	MORBILIDAD	B02
45	CONJUNTIVITIS	MORBILIDAD	H10
46	HELICOBACTER PYLORI COMO CAUSA DE ENFERMEDADES CLASIFICADAS BAJO OTRO CONCEPTO	MORBILIDAD	B96.81
47	ORZUELO INTERNO	MORBILIDAD	H00.02
48	ESTADOS DE MENOPAUSIA Y CLIMATERIO FEMENINOS	MORBILIDAD	N95.1
49	CÁLCULO URINARIO, NO ESPECIFICADO	MORBILIDAD	N20.9
50	SÍNDROME DE OVARIO POLIQUÍSTICO	MORBILIDAD	E28.2
51	DIABETES MELLITUS NO INSULINODEPENDIENTE	MORBILIDAD	E11
52	OTRO TIPO ESPECIFICADO DE ARTRITIS REUMATOIDE	MORBILIDAD	M06.8
53	CERVICALGIA	MORBILIDAD	M54.2
54	INSOMNIO, NO ESPECIFICADO	MORBILIDAD	G47.00
55	CONTRACTURA, TOBILLO Y PIE	MORBILIDAD	M24.57
56	VENAS VARICOSAS DE EXTREMIDADES INFERIORES CON INFLAMACIÓN	MORBILIDAD	I83.1
57	ERITEMA MULTIFORME, NO ESPECIFICADO	MORBILIDAD	L51.9
58	HÍGADO GRASO, NO CLASIFICADO BAJO OTRO CONCEPTO	MORBILIDAD	K76.0
59	HEMORROIDES NO ESPECIFICADAS	MORBILIDAD	K64.9
60	GASTRITIS AGUDA	MORBILIDAD	K29.0
61	CONTUSIÓN DE DEDO DEL PIE, SIN DAÑOS EN LA UÑA	MORBILIDAD	S90.1
62	EDEMA LOCALIZADO	MORBILIDAD	R60.0
63	TIÑA DE LA BARBA Y DEL CUERO CABELLUDO	MORBILIDAD	B35.0
64	ENFERMEDAD INFLAMATORIA PÉLVICA FEMENINA, NO ESPECIFICADA	MORBILIDAD	N73.9
65	CONTUSIÓN DE PIERNA	MORBILIDAD	S80.1
66	UÑA ENCARNADA	MORBILIDAD	L60.0
67	FRACTURA DE UNA COSTILLA	MORBILIDAD	S22.3
68	VAGINITIS AGUDA	MORBILIDAD	N76.0
69	PARÁLISIS DE BELL	MORBILIDAD	G51.0
70	CONTACTO PARA CAMBIO O RETIRADA DE VENDAJE DE HERIDA QUIRÚRGICA	MORBILIDAD	Z48.01
71	TENOSINOVITIS DE ESTILOIDES RADIAL DE DE QUERVAIN	MORBILIDAD	M65.4
72	EXANTEMA Y OTRAS ERUPCIONES CUTÁNEAS NO ESPECIFICADAS	MORBILIDAD	R21
73	HIPERURICEMIA SIN SIGNOS DE ARTRITIS INFLAMATORIA Y ENFERMEDAD TOFÁCEA	MORBILIDAD	E79.0
74	OSTEOPENIA, OTROS TRASTORNOS ESPECIFICADOS DE DENSIDAD Y ESTRUCTURA ÓSEA	MORBILIDAD	M85.80
75	LINFADENITIS INESPECÍFICA	MORBILIDAD	I88
76	ENFERMEDAD RENAL CRÓNICA, NO ESPECIFICADA	MORBILIDAD	N18.9
77	VÓMITOS, NO ESPECIFICADOS	MORBILIDAD	R11.10
78	PTERIGIÓN NO ESPECIFICADO, BILATERAL	MORBILIDAD	H11.003
79	ASTENIA	MORBILIDAD	R53.1
80	DERMATOFITOSIS	MORBILIDAD	B35
81	RINITIS ALÉRGICA, NO ESPECIFICADA	MORBILIDAD	J30.9
82	FIEBRE REUMÁTICA SIN AFECTACIÓN CARDIACA	MORBILIDAD	I00
83	PAROTIDITIS INFECCIOSA	MORBILIDAD	B26
84	OTITIS EXTERNA EN MICOSIS	MORBILIDAD	H62.2
85	HIPERPLASIA PROSTÁTICA BENIGNA	MORBILIDAD	N40
86	ASMA	MORBILIDAD	J45
87	OTROS TRAUMATISMOS SUPERFICIALES DE RODILLA	MORBILIDAD	S80.2
88	BLEFARITIS	MORBILIDAD	H01.0
89	HERNIA UMBILICAL	MORBILIDAD	K42
90	MENSTRUACIÓN EXCESIVA Y FRECUENTE CON CICLO REGULAR	MORBILIDAD	N92.0
91	HEPATITIS AGUDA TIPO A	MORBILIDAD	B15
92	MENSTRUACIÓN IRREGULAR, NO ESPECIFICADA	MORBILIDAD	N92.6
93	ESGUINCE DE TOBILLO	MORBILIDAD	S93.4
94	DERMATITIS DE CONTACTO NO ESPECIFICADA DEBIDA A PRODUCTOS QUÍMICOS	MORBILIDAD	L25.3
95	CONTACTO PARA SUPERVISIÓN DE UN EMBARAZO NORMAL	PREVENTIVO	Z34
96	DOLOR EN MIEMBRO	PREVENTIVO	M79.6
97	OTROS TRASTORNOS DE MENISCO	MORBILIDAD	M23.3
98	FIBROMATOSIS DE FASCIA PLANTAR	MORBURA/FISIOTERAPIA	M72.2
99	TENDINITIS DEL PSOAS, CADERA NO ESPECIFICADA	MORBILIDAD	M76.10
100	SÍNDROMES VERTIGINOSOS EN ENFERMEDADES CLASIFICADAS BAJO OTRO CONCEPTO	MORBILIDAD	H82
101	LIPOMATOSIS, NO CLASIFICADA BAJO OTRO CONCEPTO	MORBILIDAD	E88.2
102	ESPOLÓN CALCÁNEO, PIE NO ESPECIFICADO	MORBILIDAD	M77.30
103	ESTOMATITIS VESICULAR POR ENTEROVIRUS CON EXANTEMA	MORBILIDAD	B08.4
104	GINGIVITIS Y ENFERMEDADES PERIODONTALES	MORBILIDAD	K05
105	TRAUMATISMO SUPERFICIAL DE LA CABEZA	MORBILIDAD	S00
106	EFECTO TÓXICO DE VENENO DE ABEJAS, ACCIDENTAL	MORBILIDAD	T63.441
107	QUEMADURA DE SEGUNDO GRADO DE MUÑECA Y MANO	MORBILIDAD	T23.2
108	TRAUMATISMO NO ESPECIFICADO DE CARA Y CABEZA	MORBILIDAD	S09.9
109	EFECTO TÓXICO DE PLAGUICIDA NO ESPECIFICADO	MORBILIDAD	T60.9
110	TENDINITIS PERONEAL	MORBILIDAD	M76.7
111	TRAUMATISMO NO ESPECIFICADO DE CADERA Y MUSLO	MORBILIDAD	S79.9
112	LEIOMIOMA DE ÚTERO	MORBILIDAD	D25
113	HERIDA ABIERTA DE MUÑECA, MANO Y DEDOS DE LA MANO	MORBILIDAD	S61
114	FIBROADENOSIS DE MAMA	MORBILIDAD	N60.2
115	VARICELA	MORBILIDAD	B01
116	CONTUSIÓN DE MANO DERECHA	MORBILIDAD	S60.221
117	MOTOCICLISTA LESIONADO EN ACCIDENTE DE TRANSPORTE SIN COLISIÓN	MORBILIDAD	V28
118	TRAUMATISMO NO ESPECIFICADO DEL TÓRAX	MORBILIDAD	S29.9
119	TENDINITIS ROTULIANA	MORBILIDAD	M76.5
120	QUEMADURA DE SEGUNDO GRADO DE PARTE INFERIOR DE PIERNA	MORBILIDAD	T24.23
121	COVID-19	MORBILIDAD	U07.1
122	SINDROME GRIPAL	MORBILIDAD	J11
123	EDA (ENFERMEDAD DIARREICA AGUDA)	MORBILIDAD	A04
124	IRA (INFECCION RESPIRATORIA AGUDA)	MORBILIDAD	J22
125	GINGIVOESTOMATITIS	MORBILIDAD	A69.1
126	LITIASIS RENAL	MORBILIDAD	N20.0
127	ARTROSIS	MORBILIDAD	M19.9
128	FORUNCULITIS	MORBILIDAD	L02
129	ORDEN ECOGRAFIA	PREVENTIVO	Z01.6
130	LACERACION RODILLA IZQUIERDA	MORBILIDAD	T14.1
131	PARASITOSIS INTESTINAL BASICA	MORBILIDAD	B82.9
132	ORDEN EXAMENES	PREVENTIVO	Z01.7
133	CONJUNTIVITIS BASICA	MORBILIDAD	H11
134	SINDROME EMETICO	MORBILIDAD	R11.1
135	DISLIPIDEMIA	MORBILIDAD	E78.5
136	SINDROME HEMORROIDAL	MORBILIDAD	K64
137	CONTROL MEDICO GENERAL	PREVENTIVO	Z00.0
138	LUMBOCIATALGIA / LUMBALGIA	MORBILIDAD	M54.4
139	TRAUMATISMO RODILLA IZQUIERDA	MORBILIDAD	T14.3
140	MONILIASIS BUCAL	MORBILIDAD	B37.0
141	VAGINOSIS	MORBILIDAD	N76
142	DERMATOMICOSIS	MORBILIDAD	B36
143	MIALGIA GENERAL	MORBILIDAD	M79.1
144	ESTEATOSIS HEPATICA BASICA	MORBILIDAD	K76.01
145	EDEMA MIEMBROS INFERIORES	MORBILIDAD	R60
146	SINDROME DEPRESIVO	MORBILIDAD	F32
147	SINDROME DE ANSIEDAD GENERAL	MORBILIDAD	F41
148	TRAUMATISMO COSTAL / TORAX	MORBILIDAD	T14.0
149	EPISTAXIS	MORBILIDAD	R04.0
150	CIRROSIS HEPATICA CARDINAL	MORBILIDAD	K74.6
151	LIPOTIMIA	MORBILIDAD	R55
152	SINDROME DE BIPOLARIDAD	MORBILIDAD	F31
153	ALOPECIA	MORBILIDAD	L63
154	CONTROL EMBARAZO PREVENTIVO	PREVENTIVO	Z35
155	DORSALGIA GENERAL	MORBILIDAD	M54.6
156	ESCABIOSIS CUTANEA	MORBILIDAD	B86.0
157	ORDEN CULTIVO	PREVENTIVO	Z01.8
158	ESCOLIOSIS LUMBAR	MORBILIDAD	M41
159	CEFALEA BASICA	MORBILIDAD	R51.9
160	POLITRAUMATISMOS	MORBILIDAD	T07
161	HERNIA INGUINAL DERECHA	MORBILIDAD	K40
162	NEURITIS INTERCOSTAL	MORBILIDAD	G54
163	SINDROME HOMBRO DOLOROSO	MORBILIDAD	M75.9
164	DISTENSION LIGAMENTO RODILLA	MORBILIDAD	M23
165	EPITROCLEITIS	MORBILIDAD	M77.4
166	EPOC	MORBILIDAD	J44
167	PSORIASIS	MORBILIDAD	L40
168	ACV ISQUEMICO	MORBILIDAD	G45
169	BALANITIS	MORBILIDAD	N52
170	ESGUINCE TOBILLO GRADO II	MORBILIDAD	S93
171	CONTROL NIÑO SANO	PREVENTIVO	Z00.1
172	SINDROME ASTENICO	MORBILIDAD	R53
173	ORDEN RX	MORBILIDAD	Z01.5
174	CRISIS NERVIOSA	MORBILIDAD	F43
175	ONICOMICOSIS	MORBILIDAD	B35.1
176	DESGARRO / CONTRACTURA MUSCULAR	MORBILIDAD	T14.6
177	INTERCONSULTA ESPECIALISTA	MORBILIDAD	Z01.9
178	DISFUNCION TEMPOROMANDIBULAR	MORBILIDAD	K14
179	HEMOPTISIS	MORBILIDAD	R04.2
180	CONSEJERIA MEDICA	PREVENTIVO	Z71
181	COXALGIA	MORBILIDAD	M25.50
182	LARINGITIS AGUDA	MORBILIDAD	J04
183	DISMENORREA BASICA	MORBILIDAD	N94.6
184	BAJO PESO / DESNUTRICION	MORBILIDAD	R62.5
185	ORZUELO GENERAL	MORBILIDAD	H10.1
186	SINUSITIS AGUDA	MORBURA	J01
\.


--
-- Data for Name: entregas; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.entregas (id_entrega, id_paciente, "Fechaentrega", peso, talla, ta, subtotal, descuento, totalapagar, entregado) FROM stdin;
\.


--
-- Data for Name: examen_fisicos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.examen_fisicos (id_e_fisico, cabeza, cuello, torax, abdomen, miembros_superiores, miembros_inferiores, region_genital, region_anal) FROM stdin;
\.


--
-- Data for Name: examen_organo_sistemas; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.examen_organo_sistemas (id_e_organo_sistema, sistema_digestivo, sistema_respiratorio, sistema_cardiaco, sistema_genitourinarion, sistema_osteomuscular, sistema_nervioso) FROM stdin;
\.


--
-- Data for Name: examenes_complementarios; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.examenes_complementarios (id_e_complementario, laboratorio, electrocardiograma, radiografia_torax, otros) FROM stdin;
\.


--
-- Data for Name: familiares; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.familiares (id_familiar, nombres, "union", vida, causes) FROM stdin;
\.


--
-- Data for Name: habitos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.habitos (id_habito, alcohol, tabaco, drogas, alimentacion, diuresis, somnia) FROM stdin;
\.


--
-- Data for Name: historias_clinicas_mg; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.historias_clinicas_mg (id_historia_mg, id_paciente, id_enfermedad, id_cuenta_auditoria, fecha, tipo_atencion, condicion_diagnostico, lugar_atencion, certificado, edad, firma_ecdsa, llave_publica_pem, hash_integridad, hash_anterior, hash_registro) FROM stdin;
\.


--
-- Data for Name: historias_clinicas_rf; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.historias_clinicas_rf (id_rf, id_paciente, id_tratamiento, id_diagnostico, id_cuenta_auditoria, lugar_atencion, certificado, fecha, edad, firma_ecdsa, llave_publica_pem, hash_integridad, hash_anterior, hash_registro) FROM stdin;
\.


--
-- Data for Name: incidentes_seguridad; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.incidentes_seguridad (id_incidente, fecha_incidente, tipo, descripcion, datos_afectados, accion_tomada, notificado_autoridad, fecha_notificacion, notificado_titulares, estado, registrado_por, fecha_registro) FROM stdin;
\.


--
-- Data for Name: inventarios; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.inventarios (id_inventario, id_medicamento, existencias, fechacre, fechaexp, fechareg, valoruni, codigodebarra, estado) FROM stdin;
2	2	350	2026-01-10	2028-11-30	2026-01-11	0.12	7861001201027	t
3	3	200	2026-01-15	2029-06-15	2026-01-16	0.25	7861001201034	t
4	4	400	2026-02-01	2028-02-28	2026-02-02	0.08	7861001201041	t
5	5	600	2026-02-10	2030-01-01	2026-02-11	0.1	7861001201058	t
1	1	483	2026-01-01	2029-12-31	2026-01-02	0.05	7861001201010	t
\.


--
-- Data for Name: laboratorios; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.laboratorios (id_laboratorio, nombre, descripcion, estado) FROM stdin;
1	Genfar	Medicamentos genéricos de calidad	t
2	Bago	Línea de especialidades farmacéuticas	t
3	MK	Línea genérica económica	t
4	Sanas	Productos fitofármacos y vitaminas	t
5	Kronos	Medicamentos de distribución nacional	t
\.


--
-- Data for Name: llaves_ecc; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.llaves_ecc (id_llave, creado_por, nombre, llave_publica_pem, algoritmo, activa, fecha_creacion) FROM stdin;
\.


--
-- Data for Name: medicamentos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.medicamentos (id_medicamento, id_categoriamedicamento, id_laboratorio, nombre, descripcion, estado) FROM stdin;
1	1	1	Paracetamol 500mg (Tabletas)	Para el dolor de cabeza y fiebre	t
2	2	2	Ibuprofeno 400mg (Cápsulas)	Antiinflamatorio no esteroideo	t
3	3	4	Complejo B (Ámpulas/Tabletas)	Suplemento de vitaminas B1, B6 y B12	t
4	4	3	Sulfato Ferroso 300mg (Tabletas)	Tratamiento y prevención de la anemia	t
5	5	5	Loratadina 10mg (Tabletas)	Antialérgico de segunda generación	t
\.


--
-- Data for Name: pacientes; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.pacientes (id_paciente, id_patologico, id_e_fisico, id_e_organo_sistema, id_e_complementario, id_habito, cedula_enc, nombres, apellidos, edad, sexo, gad, ocupacion, residencia, procedencia, estado_civil, raza, religion, fecha_nacimiento, nivel_instruccion, grupo_a_prioritaria, telefono_enc, email_enc, cedula_hash, fecha_registro, consentimiento_datos, fecha_consentimiento, consentimiento_registrado_por, bloqueado_datos, fecha_bloqueo, motivo_bloqueo, consentimiento_documento, consentimiento_hoja) FROM stdin;
1	\N	\N	\N	\N	\N	52c65a05c7d356b124b8c660:bfa33b2361dd90d9119704f7ef0b1433:5d67ab397cf39686be67	Rosa Elvira	Zambrano Mendoza	74	Mujer	f	Ama de casa	Junín	Junín	Viudo/a	Montubio	Católica	1952-03-14	Educación básica	\N	ed570831b72a30df63b55a53:780576c4736fceb49256e09f6dbe141b:52a93fd5c701c75f6f14	650677e68d4a87de96a9f584:76d8767c8c848c34c598149088a3a15c:9f055779ac52f5c296ec858322aad8f42c43f7762f	d1c569212abe2ab4ee0530da938902a954b64710df3c1fa201eaa6875c862c17	2026-12-03	t	2026-12-03	71	f	\N	\N	\N	\N
2	\N	\N	\N	\N	\N	913c4840507304441d2fc361:34dc2c16659182ea02c05e8950c37f8d:bffd1264b3db8d774e8f	Luis Alberto	Cedeño Vera	48	Hombre	t	Agricultor	Junín	Junín	Casado/a	Mestizo	Católica	1978-07-22	Educación media / Bachillerato	\N	aa1f3dc3c22aef6357fc52a3:b3477e1eb7b64eb209b304dc4c2588b8:7578f2819dba1e48684f	9a2fb836169cc029705a0fe0:e4ecdae0ebc62fcf751039efe180d5a5:dfaa4cb29db3d58283f9adc4310a1d108971ba7683	1f7eae89ef3183cf51b0a88a5ef0b9803fabf89d35898d171839778e7937edfd	2026-12-03	t	2026-12-03	71	f	\N	\N	\N	\N
3	\N	\N	\N	\N	\N	3df762d63ccd26db14b3c60d:2a2007aae95302372ec392a465aae4dd:c4f7040e8f78f385ff18	Pedro Andrés	Loor Zambrano	35	Hombre	t	Guardia municipal	Junín	Junín	Soltero/a	Mestizo	Católica	1990-12-05	Educación media / Bachillerato	\N	dd535636a644f5a2cd764128:f61db8592cab7a3807689c702bbd65eb:8e5cc89b33589d438215	efabadbc19aca54ddc971751:38b868a6af738e890ed0c077b22fbe00:d38332e79c659d0e27608ddc7b5eb072088717bd2257	73197ab09e8e76cc788a42610a551830b92a2c3418c51cee502d2817dd7a69d5	2026-12-03	t	2026-12-03	71	f	\N	\N	\N	\N
4	\N	\N	\N	\N	\N	501a13570b64cb09821c2eb3:080286390b999dc9d54e4a7f37de6457:b56c4294409c831d9f16	Valentina Isabel	Mendoza Loor	7	Mujer	f	Estudiante	Junín	Junín	Soltero/a	Mestizo	Católica	2019-04-08	Educación básica	\N	a1762e298a755d0e7718440b:53f3d2fc70257c79f84cb1f43436ab78:21b340dd4c997c36c31e	8efd725caa1cb0a90e80b3a3:233dc51fea9f9919028eae47e1233c67:10a1d7258987c0f2400866cee13c38bd4645c803f11d57dc22b8	5be0b27e7e2eea2113d7de8279073f349de9e11f7b305d861b8e9928f0364f71	2026-12-03	t	2026-12-03	71	f	\N	\N	\N	\N
5	\N	\N	\N	\N	\N	b0a25fe2681c587eb3613d18:5e021ab7039f190f14b1787f8e909d03:07b943fdae0619bf9934	Juana Patricia	Mero Cedeño	30	Mujer	f	Comerciante	Junín	Junín	Casado/a	Mestizo	Católica	1996-05-10	Educación media / Bachillerato	\N	52074af7fc87745b32608808:b2c5a744aac09732f1160cdf136935d2:7c922c52e1fb101e83dd	75e87b5626e3c7ceee4c7014:48561a36b086b2c15a12219f4323ab19:750cfb3394c0d407231e888a6eae4edd040b3037b764	948602d073d7ff91373b1e95871d9a6ea937d2ec4887ea1fa7f2a3d64d809dee	2026-12-03	t	2026-12-03	71	f	\N	\N	\N	\N
6	\N	\N	\N	\N	\N	ea521aba3d52b5fc14f1f68b:2e9637a16c3d80920a2c121d546a14d2:d516414f82d0ab4025f1	Carlos Eduardo	Zambrano Vélez	41	Hombre	t	Chofer municipal	Junín	Junín	Casado/a	Mestizo	Católica	1985-11-02	Educación media / Bachillerato	\N	ce2f0c394661c35eb54aa813:c0c669ef9f3c3cab5e05dce9a42fc797:c2e4fe4291c2cde0a225	7b61e224bc3ad0c196f65645:1a90f64c7bf8acfc7810d5caefb725d7:e599386d74452a7bacd6283f8a411db474aacce032676c	73948ac28f22f496fa2706fb95ff5513a549b86746007df5ae7305f1a775a357	2026-12-03	t	2026-12-03	71	f	\N	\N	\N	\N
7	\N	\N	\N	\N	\N	e484c4b1e987b5b6c9760c86:7195d6480da94e9e40462f79bf542875:49be9fe3b8f9274bd95f	Mateo Sebastián	Loor Intriago	11	Hombre	f	Estudiante	Junín	Junín	Soltero/a	Mestizo	Católica	2015-02-18	Educación básica	\N	7c09e2b4b7579eb181bc6e28:f63e0f88c4a70a253aedaf0f5b89487d:b5681927676cc4f9db5d	b6c85dbe0ff5df9e3f69fa74:f6e99f964a8270ce782e0dd5bbe8c1cf:c3d96bdf0965f4556945a5bb2788b5329d6f50cd85d4	cec5fa78059bb299a78846bc068e4b4de7bd07d4b0a969a3fabd25fcdb3d440c	2026-12-03	t	2026-12-03	71	f	\N	\N	\N	\N
8	\N	\N	\N	\N	\N	faf93324ea56454e3115aadc:b26089e31a957585a52b21693e45dc67:9e24d0ab5b7000ffd605	Gloria Esperanza	Alcívar Macías	78	Mujer	f	Jubilada	Junín	Junín	Viudo/a	Montubio	Católica	1948-09-25	Educación básica	\N	81907c3fdfc6a9ee29ebb7b0:dac924d40156de0743e08879340e702e:fb6199ec2590438bde92	2f3e17beefe0c22551b49d18:10762e673347f20e34cf2eb7ca71e195:5f784757cf2f7011505ecba61c089aee7a8802ed747f88	2c22adff65efc97f43bac08072ce133195a618761e890b1599a3feea0db0458d	2026-12-03	t	2026-12-03	71	f	\N	\N	\N	\N
9	\N	\N	\N	\N	\N	73371d2d3877787dbc8a31f8:0ad9f4a157924f86b80d4bf46c20aec1:b2daa54d9dc1fc18866a	Ramón Antonio	Cevallos Bravo	56	Hombre	f	Agricultor	Junín	Junín	Unión libre	Montubio	Evangélica	1970-01-30	Educación básica	\N	ff0fdd30e5d195db1d53d149:f5b5518cc37bdb755685813b94a92455:334568cdcb6434ca7b43	700f1387cb63afc433666110:b6000ce5367218a8efd6624da2ea5d6d:c8c2b52097af4ec45225f560e26656b95f18ecd6bb8e9a	43e229633b35b7e672feca01a893535e7cb0993a99510be1f5bdf794c7fe7d54	2026-12-03	t	2026-12-03	71	f	\N	\N	\N	\N
10	\N	\N	\N	\N	\N	a9e34a6e589f19ec275d569a:b6fdfc157d6b78a973182e77bcddd77c:7c7b8bc4b23099847acb	Daniela Fernanda	Vera Moreira	25	Mujer	t	Asistente administrativa	Junín	Junín	Soltero/a	Mestizo	Católica	2001-07-14	Educación superior	\N	5452cfcafd8ba7086d16dccb:8ed507c70182b605c5e35e4a8ed39cb3:05338325a23fd16e62c6	764dcf6bad2b2d53ea24f75d:35fc2268a05fa0fd8a5078ddfd332f7b:cd75a660c7411bd2b009a1cf8f0fcfc14708fa35d812e5e7	7817bcaa14727b1d26fdbf5a46d1c4fb8c8b94373e75d140ec1bcc9a50b294fa	2026-12-03	t	2026-12-03	71	f	\N	\N	\N	\N
\.


--
-- Data for Name: parametros; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.parametros (id_parametros, nombres, cargo, profesion, valor, resolucion, pexistenciasmin, pfechaexp, estado, llave_publica_pem, firma_configuracion, ultima_auditoria) FROM stdin;
1	\N	\N	\N	x	\N	\N	\N	f	\N	\N	\N
2	\N	\N	\N	x	\N	\N	\N	f	\N	\N	\N
3	\N	\N	\N	x	\N	\N	\N	f	\N	\N	\N
4	MGV1	Tarifa normal Medicina General (EJEMPLO)	\N	3.00	\N	\N	\N	t	\N	\N	\N
5	MGV2	Tarifa reducida Medicina General (EJEMPLO)	\N	1.50	\N	\N	\N	t	\N	\N	\N
6	RFV1	Tarifa normal Rehabilitación Física (EJEMPLO)	\N	2.00	\N	\N	\N	t	\N	\N	\N
7	RFV2	Tarifa reducida Rehabilitación Física (EJEMPLO)	\N	1.00	\N	\N	\N	t	\N	\N	\N
\.


--
-- Data for Name: recaudaciones; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.recaudaciones (id_recaudacion, id_paciente, id_rol, id_cuenta_auditoria, fecha, valor_enc, exonera, observaciones, firma_ecdsa) FROM stdin;
\.


--
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.roles (id_rol, rol, estado, atencion, atiende_medico) FROM stdin;
1	Administrador	t	f	f
2	Medicina General	t	t	f
3	Rehabilitación Física	t	t	f
4	Secretaría	t	f	f
5	Farmacia	t	f	f
7	Terapia de Lenguaje	t	t	t
\.


--
-- Data for Name: solicitudes_arco; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.solicitudes_arco (id_solicitud, id_paciente, tipo_solicitud, descripcion, fecha_solicitud, estado, resolucion, fecha_resolucion, registrado_por, fecha_registro, bloqueo_aplicado) FROM stdin;
\.


--
-- Data for Name: tratamientos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.tratamientos (id_tratamiento, estimulacion_temprana, magnetoterapia, electroestimulacion, ultrasonido, "C_Q_C_O_H", masaje, ejercicios_pasivos_resistidos, laser, otros) FROM stdin;
\.


--
-- Data for Name: turnos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.turnos (id_turno, id_rol, hora, amount, estado) FROM stdin;
1	2	11:50	1	f
2	2	12:00	1	f
6	2	08:00	1	t
7	2	08:30	1	t
8	2	09:00	1	t
9	2	09:30	1	t
10	2	10:00	1	t
11	2	10:30	1	t
12	2	11:00	1	t
13	2	11:30	1	t
14	2	14:00	1	t
15	2	14:30	1	t
16	2	15:00	1	t
17	2	15:30	1	t
18	3	08:00	3	t
19	3	08:30	3	t
20	3	09:00	3	t
21	3	09:30	3	t
22	3	10:00	3	t
23	3	10:30	3	t
24	3	11:00	3	t
25	3	11:30	3	t
26	3	14:00	3	t
27	3	14:30	3	t
28	3	15:00	3	t
29	3	15:30	3	t
\.


--
-- Name: adquisicions_id_adquisicion_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.adquisicions_id_adquisicion_seq', 3, true);


--
-- Name: antecedente_patologico_familiares_id_a_p_familiar_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.antecedente_patologico_familiares_id_a_p_familiar_seq', 1, false);


--
-- Name: antecedentes_enfermedades_id_a_enfermedad_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.antecedentes_enfermedades_id_a_enfermedad_seq', 1, false);


--
-- Name: antecedentes_ginecos_obstreticos_id_gineco_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.antecedentes_ginecos_obstreticos_id_gineco_seq', 1, false);


--
-- Name: antecedentes_patologicos_personales_id_patologico_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.antecedentes_patologicos_personales_id_patologico_seq', 1, false);


--
-- Name: asignaciones_id_asignacion_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.asignaciones_id_asignacion_seq', 1, false);


--
-- Name: auditoria_crypto_id_auditoria_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.auditoria_crypto_id_auditoria_seq', 1, false);


--
-- Name: categoriamedicamentos_id_categoriamedicamento_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.categoriamedicamentos_id_categoriamedicamento_seq', 5, true);


--
-- Name: citas_id_cita_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.citas_id_cita_seq', 1, false);


--
-- Name: contenido_cifrado_mg_id_dato_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.contenido_cifrado_mg_id_dato_seq', 1, false);


--
-- Name: contenido_cifrado_rf_id_dato_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.contenido_cifrado_rf_id_dato_seq', 1, false);


--
-- Name: cuentas_id_cuenta_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.cuentas_id_cuenta_seq', 74, true);


--
-- Name: detalle_adquisicions_id_detalle_adquisicion_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.detalle_adquisicions_id_detalle_adquisicion_seq', 1, false);


--
-- Name: detalle_entregas_id_detalle_entrega_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.detalle_entregas_id_detalle_entrega_seq', 1, false);


--
-- Name: diagnosticos_id_diagnostico_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.diagnosticos_id_diagnostico_seq', 290, true);


--
-- Name: egresos_id_egreso_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.egresos_id_egreso_seq', 1, false);


--
-- Name: enfermedades_id_enfermedad_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.enfermedades_id_enfermedad_seq', 188, true);


--
-- Name: entregas_id_entrega_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.entregas_id_entrega_seq', 1, false);


--
-- Name: examen_fisicos_id_e_fisico_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.examen_fisicos_id_e_fisico_seq', 1, false);


--
-- Name: examen_organo_sistemas_id_e_organo_sistema_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.examen_organo_sistemas_id_e_organo_sistema_seq', 1, false);


--
-- Name: examenes_complementarios_id_e_complementario_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.examenes_complementarios_id_e_complementario_seq', 1, false);


--
-- Name: familiares_id_familiar_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.familiares_id_familiar_seq', 1, false);


--
-- Name: habitos_id_habito_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.habitos_id_habito_seq', 1, false);


--
-- Name: historias_clinicas_mg_id_historia_mg_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.historias_clinicas_mg_id_historia_mg_seq', 1, false);


--
-- Name: historias_clinicas_rf_id_rf_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.historias_clinicas_rf_id_rf_seq', 1, false);


--
-- Name: incidentes_seguridad_id_incidente_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.incidentes_seguridad_id_incidente_seq', 1, false);


--
-- Name: inventarios_id_inventario_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.inventarios_id_inventario_seq', 5, true);


--
-- Name: laboratorios_id_laboratorio_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.laboratorios_id_laboratorio_seq', 5, true);


--
-- Name: llaves_ecc_id_llave_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.llaves_ecc_id_llave_seq', 1, false);


--
-- Name: medicamentos_id_medicamento_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.medicamentos_id_medicamento_seq', 5, true);


--
-- Name: pacientes_id_paciente_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.pacientes_id_paciente_seq', 10, true);


--
-- Name: parametros_id_parametros_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.parametros_id_parametros_seq', 7, true);


--
-- Name: recaudaciones_id_recaudacion_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.recaudaciones_id_recaudacion_seq', 1, false);


--
-- Name: roles_id_rol_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.roles_id_rol_seq', 7, true);


--
-- Name: solicitudes_arco_id_solicitud_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.solicitudes_arco_id_solicitud_seq', 1, false);


--
-- Name: tratamientos_id_tratamiento_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.tratamientos_id_tratamiento_seq', 1, false);


--
-- Name: turnos_id_turno_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.turnos_id_turno_seq', 29, true);


--
-- Name: adquisicions adquisicions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adquisicions
    ADD CONSTRAINT adquisicions_pkey PRIMARY KEY (id_adquisicion);


--
-- Name: antecedente_patologico_familiares antecedente_patologico_familiares_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.antecedente_patologico_familiares
    ADD CONSTRAINT antecedente_patologico_familiares_pkey PRIMARY KEY (id_a_p_familiar);


--
-- Name: antecedentes_enfermedades antecedentes_enfermedades_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.antecedentes_enfermedades
    ADD CONSTRAINT antecedentes_enfermedades_pkey PRIMARY KEY (id_a_enfermedad);


--
-- Name: antecedentes_ginecos_obstreticos antecedentes_ginecos_obstreticos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.antecedentes_ginecos_obstreticos
    ADD CONSTRAINT antecedentes_ginecos_obstreticos_pkey PRIMARY KEY (id_gineco);


--
-- Name: antecedentes_patologicos_personales antecedentes_patologicos_personales_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.antecedentes_patologicos_personales
    ADD CONSTRAINT antecedentes_patologicos_personales_pkey PRIMARY KEY (id_patologico);


--
-- Name: asignaciones asignaciones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.asignaciones
    ADD CONSTRAINT asignaciones_pkey PRIMARY KEY (id_asignacion);


--
-- Name: auditoria_crypto auditoria_crypto_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auditoria_crypto
    ADD CONSTRAINT auditoria_crypto_pkey PRIMARY KEY (id_auditoria);


--
-- Name: categoriamedicamentos categoriamedicamentos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categoriamedicamentos
    ADD CONSTRAINT categoriamedicamentos_pkey PRIMARY KEY (id_categoriamedicamento);


--
-- Name: citas citas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.citas
    ADD CONSTRAINT citas_pkey PRIMARY KEY (id_cita);


--
-- Name: contenido_cifrado_mg contenido_cifrado_mg_id_historia_mg_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contenido_cifrado_mg
    ADD CONSTRAINT contenido_cifrado_mg_id_historia_mg_key UNIQUE (id_historia_mg);


--
-- Name: contenido_cifrado_mg contenido_cifrado_mg_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contenido_cifrado_mg
    ADD CONSTRAINT contenido_cifrado_mg_pkey PRIMARY KEY (id_dato);


--
-- Name: contenido_cifrado_rf contenido_cifrado_rf_id_rf_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contenido_cifrado_rf
    ADD CONSTRAINT contenido_cifrado_rf_id_rf_key UNIQUE (id_rf);


--
-- Name: contenido_cifrado_rf contenido_cifrado_rf_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contenido_cifrado_rf
    ADD CONSTRAINT contenido_cifrado_rf_pkey PRIMARY KEY (id_dato);


--
-- Name: cuentas cuentas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cuentas
    ADD CONSTRAINT cuentas_pkey PRIMARY KEY (id_cuenta);


--
-- Name: detalle_adquisicions detalle_adquisicions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.detalle_adquisicions
    ADD CONSTRAINT detalle_adquisicions_pkey PRIMARY KEY (id_detalle_adquisicion);


--
-- Name: detalle_entregas detalle_entregas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.detalle_entregas
    ADD CONSTRAINT detalle_entregas_pkey PRIMARY KEY (id_detalle_entrega);


--
-- Name: diagnosticos diagnosticos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.diagnosticos
    ADD CONSTRAINT diagnosticos_pkey PRIMARY KEY (id_diagnostico);


--
-- Name: egresos egresos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.egresos
    ADD CONSTRAINT egresos_pkey PRIMARY KEY (id_egreso);


--
-- Name: enfermedades enfermedades_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.enfermedades
    ADD CONSTRAINT enfermedades_pkey PRIMARY KEY (id_enfermedad);


--
-- Name: entregas entregas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entregas
    ADD CONSTRAINT entregas_pkey PRIMARY KEY (id_entrega);


--
-- Name: examen_fisicos examen_fisicos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.examen_fisicos
    ADD CONSTRAINT examen_fisicos_pkey PRIMARY KEY (id_e_fisico);


--
-- Name: examen_organo_sistemas examen_organo_sistemas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.examen_organo_sistemas
    ADD CONSTRAINT examen_organo_sistemas_pkey PRIMARY KEY (id_e_organo_sistema);


--
-- Name: examenes_complementarios examenes_complementarios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.examenes_complementarios
    ADD CONSTRAINT examenes_complementarios_pkey PRIMARY KEY (id_e_complementario);


--
-- Name: familiares familiares_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.familiares
    ADD CONSTRAINT familiares_pkey PRIMARY KEY (id_familiar);


--
-- Name: habitos habitos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.habitos
    ADD CONSTRAINT habitos_pkey PRIMARY KEY (id_habito);


--
-- Name: historias_clinicas_mg historias_clinicas_mg_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historias_clinicas_mg
    ADD CONSTRAINT historias_clinicas_mg_pkey PRIMARY KEY (id_historia_mg);


--
-- Name: historias_clinicas_rf historias_clinicas_rf_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historias_clinicas_rf
    ADD CONSTRAINT historias_clinicas_rf_pkey PRIMARY KEY (id_rf);


--
-- Name: incidentes_seguridad incidentes_seguridad_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.incidentes_seguridad
    ADD CONSTRAINT incidentes_seguridad_pkey PRIMARY KEY (id_incidente);


--
-- Name: inventarios inventarios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventarios
    ADD CONSTRAINT inventarios_pkey PRIMARY KEY (id_inventario);


--
-- Name: laboratorios laboratorios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.laboratorios
    ADD CONSTRAINT laboratorios_pkey PRIMARY KEY (id_laboratorio);


--
-- Name: llaves_ecc llaves_ecc_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llaves_ecc
    ADD CONSTRAINT llaves_ecc_pkey PRIMARY KEY (id_llave);


--
-- Name: medicamentos medicamentos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicamentos
    ADD CONSTRAINT medicamentos_pkey PRIMARY KEY (id_medicamento);


--
-- Name: pacientes pacientes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pacientes
    ADD CONSTRAINT pacientes_pkey PRIMARY KEY (id_paciente);


--
-- Name: parametros parametros_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parametros
    ADD CONSTRAINT parametros_pkey PRIMARY KEY (id_parametros);


--
-- Name: recaudaciones recaudaciones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recaudaciones
    ADD CONSTRAINT recaudaciones_pkey PRIMARY KEY (id_recaudacion);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id_rol);


--
-- Name: solicitudes_arco solicitudes_arco_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitudes_arco
    ADD CONSTRAINT solicitudes_arco_pkey PRIMARY KEY (id_solicitud);


--
-- Name: tratamientos tratamientos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tratamientos
    ADD CONSTRAINT tratamientos_pkey PRIMARY KEY (id_tratamiento);


--
-- Name: turnos turnos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.turnos
    ADD CONSTRAINT turnos_pkey PRIMARY KEY (id_turno);


--
-- Name: idx_citas_cedula_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_citas_cedula_hash ON public.citas USING btree (cedula_hash);


--
-- Name: idx_citas_fecha; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_citas_fecha ON public.citas USING btree (fecha);


--
-- Name: idx_hcmg_orden_cadena; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_hcmg_orden_cadena ON public.historias_clinicas_mg USING btree (fecha, id_historia_mg);


--
-- Name: idx_hcrf_orden_cadena; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_hcrf_orden_cadena ON public.historias_clinicas_rf USING btree (fecha, id_rf);


--
-- Name: idx_mg_cadena; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mg_cadena ON public.historias_clinicas_mg USING btree (fecha, id_historia_mg);


--
-- Name: idx_pacientes_bloqueo; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pacientes_bloqueo ON public.pacientes USING btree (bloqueado_datos);


--
-- Name: idx_pacientes_cedula_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pacientes_cedula_hash ON public.pacientes USING btree (cedula_hash);


--
-- Name: idx_rf_cadena; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rf_cadena ON public.historias_clinicas_rf USING btree (fecha, id_rf);


--
-- Name: contenido_cifrado_mg trg_inmutabilidad_contenido_mg; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_inmutabilidad_contenido_mg BEFORE DELETE OR UPDATE ON public.contenido_cifrado_mg FOR EACH ROW EXECUTE FUNCTION public.bloquear_modificacion_contenido_cifrado();


--
-- Name: contenido_cifrado_rf trg_inmutabilidad_contenido_rf; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_inmutabilidad_contenido_rf BEFORE DELETE OR UPDATE ON public.contenido_cifrado_rf FOR EACH ROW EXECUTE FUNCTION public.bloquear_modificacion_contenido_cifrado();


--
-- Name: historias_clinicas_mg trg_inmutabilidad_mg; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_inmutabilidad_mg BEFORE DELETE OR UPDATE ON public.historias_clinicas_mg FOR EACH ROW EXECUTE FUNCTION public.bloquear_modificacion_historia();


--
-- Name: historias_clinicas_rf trg_inmutabilidad_rf; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_inmutabilidad_rf BEFORE DELETE OR UPDATE ON public.historias_clinicas_rf FOR EACH ROW EXECUTE FUNCTION public.bloquear_modificacion_historia();


--
-- Name: antecedente_patologico_familiares fk_ap_familiar_id_familiar; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.antecedente_patologico_familiares
    ADD CONSTRAINT fk_ap_familiar_id_familiar FOREIGN KEY (id_familiar) REFERENCES public.familiares(id_familiar) ON DELETE CASCADE;


--
-- Name: antecedente_patologico_familiares fk_ap_familiar_id_paciente; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.antecedente_patologico_familiares
    ADD CONSTRAINT fk_ap_familiar_id_paciente FOREIGN KEY (id_paciente) REFERENCES public.pacientes(id_paciente) ON DELETE CASCADE;


--
-- Name: antecedentes_patologicos_personales fk_app_id_gineco; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.antecedentes_patologicos_personales
    ADD CONSTRAINT fk_app_id_gineco FOREIGN KEY (id_gineco) REFERENCES public.antecedentes_ginecos_obstreticos(id_gineco) ON DELETE CASCADE;


--
-- Name: asignaciones fk_asignaciones_reemplazo; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.asignaciones
    ADD CONSTRAINT fk_asignaciones_reemplazo FOREIGN KEY (id_medico_reemplazo) REFERENCES public.cuentas(id_cuenta) ON DELETE CASCADE;


--
-- Name: asignaciones fk_asignaciones_titular; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.asignaciones
    ADD CONSTRAINT fk_asignaciones_titular FOREIGN KEY (id_medico_titular) REFERENCES public.cuentas(id_cuenta) ON DELETE CASCADE;


--
-- Name: auditoria_crypto fk_auditoria_id_cuenta; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auditoria_crypto
    ADD CONSTRAINT fk_auditoria_id_cuenta FOREIGN KEY (id_cuenta) REFERENCES public.cuentas(id_cuenta) ON DELETE SET NULL;


--
-- Name: citas fk_citas_id_turno; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.citas
    ADD CONSTRAINT fk_citas_id_turno FOREIGN KEY (id_turno) REFERENCES public.turnos(id_turno) ON DELETE CASCADE;


--
-- Name: cuentas fk_cuentas_id_rol; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cuentas
    ADD CONSTRAINT fk_cuentas_id_rol FOREIGN KEY (id_rol) REFERENCES public.roles(id_rol);


--
-- Name: detalle_adquisicions fk_det_adqui_id_adquisicion; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.detalle_adquisicions
    ADD CONSTRAINT fk_det_adqui_id_adquisicion FOREIGN KEY (id_adquisicion) REFERENCES public.adquisicions(id_adquisicion) ON DELETE CASCADE;


--
-- Name: detalle_adquisicions fk_det_adqui_id_medicamento; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.detalle_adquisicions
    ADD CONSTRAINT fk_det_adqui_id_medicamento FOREIGN KEY (id_medicamento) REFERENCES public.medicamentos(id_medicamento) ON DELETE CASCADE;


--
-- Name: detalle_entregas fk_det_entregas_id_entrega; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.detalle_entregas
    ADD CONSTRAINT fk_det_entregas_id_entrega FOREIGN KEY (id_entrega) REFERENCES public.entregas(id_entrega) ON DELETE CASCADE;


--
-- Name: detalle_entregas fk_det_entregas_id_inventario; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.detalle_entregas
    ADD CONSTRAINT fk_det_entregas_id_inventario FOREIGN KEY (id_inventario) REFERENCES public.inventarios(id_inventario) ON DELETE CASCADE;


--
-- Name: detalle_entregas fk_det_entregas_id_medicamento; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.detalle_entregas
    ADD CONSTRAINT fk_det_entregas_id_medicamento FOREIGN KEY (id_medicamento) REFERENCES public.medicamentos(id_medicamento) ON DELETE CASCADE;


--
-- Name: entregas fk_entregas_id_paciente; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entregas
    ADD CONSTRAINT fk_entregas_id_paciente FOREIGN KEY (id_paciente) REFERENCES public.pacientes(id_paciente) ON DELETE CASCADE;


--
-- Name: historias_clinicas_mg fk_hcmg_id_cuenta_auditoria; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historias_clinicas_mg
    ADD CONSTRAINT fk_hcmg_id_cuenta_auditoria FOREIGN KEY (id_cuenta_auditoria) REFERENCES public.cuentas(id_cuenta) ON DELETE SET NULL;


--
-- Name: historias_clinicas_mg fk_hcmg_id_enfermedad; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historias_clinicas_mg
    ADD CONSTRAINT fk_hcmg_id_enfermedad FOREIGN KEY (id_enfermedad) REFERENCES public.enfermedades(id_enfermedad) ON DELETE CASCADE;


--
-- Name: historias_clinicas_mg fk_hcmg_id_paciente; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historias_clinicas_mg
    ADD CONSTRAINT fk_hcmg_id_paciente FOREIGN KEY (id_paciente) REFERENCES public.pacientes(id_paciente) ON DELETE CASCADE;


--
-- Name: historias_clinicas_rf fk_hcrf_id_cuenta_auditoria; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historias_clinicas_rf
    ADD CONSTRAINT fk_hcrf_id_cuenta_auditoria FOREIGN KEY (id_cuenta_auditoria) REFERENCES public.cuentas(id_cuenta) ON DELETE SET NULL;


--
-- Name: historias_clinicas_rf fk_hcrf_id_diagnostico; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historias_clinicas_rf
    ADD CONSTRAINT fk_hcrf_id_diagnostico FOREIGN KEY (id_diagnostico) REFERENCES public.diagnosticos(id_diagnostico) ON DELETE CASCADE;


--
-- Name: historias_clinicas_rf fk_hcrf_id_paciente; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historias_clinicas_rf
    ADD CONSTRAINT fk_hcrf_id_paciente FOREIGN KEY (id_paciente) REFERENCES public.pacientes(id_paciente) ON DELETE CASCADE;


--
-- Name: historias_clinicas_rf fk_hcrf_id_tratamiento; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.historias_clinicas_rf
    ADD CONSTRAINT fk_hcrf_id_tratamiento FOREIGN KEY (id_tratamiento) REFERENCES public.tratamientos(id_tratamiento) ON DELETE CASCADE;


--
-- Name: inventarios fk_inventarios_id_medicamento; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventarios
    ADD CONSTRAINT fk_inventarios_id_medicamento FOREIGN KEY (id_medicamento) REFERENCES public.medicamentos(id_medicamento) ON DELETE CASCADE;


--
-- Name: llaves_ecc fk_llaves_ecc_creado_por; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llaves_ecc
    ADD CONSTRAINT fk_llaves_ecc_creado_por FOREIGN KEY (creado_por) REFERENCES public.cuentas(id_cuenta) ON DELETE SET NULL;


--
-- Name: medicamentos fk_medicamentos_id_cat_med; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicamentos
    ADD CONSTRAINT fk_medicamentos_id_cat_med FOREIGN KEY (id_categoriamedicamento) REFERENCES public.categoriamedicamentos(id_categoriamedicamento) ON DELETE CASCADE;


--
-- Name: medicamentos fk_medicamentos_id_laboratorio; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medicamentos
    ADD CONSTRAINT fk_medicamentos_id_laboratorio FOREIGN KEY (id_laboratorio) REFERENCES public.laboratorios(id_laboratorio) ON DELETE CASCADE;


--
-- Name: pacientes fk_pacientes_id_e_complementario; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pacientes
    ADD CONSTRAINT fk_pacientes_id_e_complementario FOREIGN KEY (id_e_complementario) REFERENCES public.examenes_complementarios(id_e_complementario) ON DELETE CASCADE;


--
-- Name: pacientes fk_pacientes_id_e_fisico; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pacientes
    ADD CONSTRAINT fk_pacientes_id_e_fisico FOREIGN KEY (id_e_fisico) REFERENCES public.examen_fisicos(id_e_fisico) ON DELETE CASCADE;


--
-- Name: pacientes fk_pacientes_id_e_organo_sistema; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pacientes
    ADD CONSTRAINT fk_pacientes_id_e_organo_sistema FOREIGN KEY (id_e_organo_sistema) REFERENCES public.examen_organo_sistemas(id_e_organo_sistema) ON DELETE CASCADE;


--
-- Name: pacientes fk_pacientes_id_habito; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pacientes
    ADD CONSTRAINT fk_pacientes_id_habito FOREIGN KEY (id_habito) REFERENCES public.habitos(id_habito) ON DELETE CASCADE;


--
-- Name: pacientes fk_pacientes_id_patologico; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pacientes
    ADD CONSTRAINT fk_pacientes_id_patologico FOREIGN KEY (id_patologico) REFERENCES public.antecedentes_patologicos_personales(id_patologico) ON DELETE CASCADE;


--
-- Name: recaudaciones fk_recaudaciones_id_cuenta_auditoria; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recaudaciones
    ADD CONSTRAINT fk_recaudaciones_id_cuenta_auditoria FOREIGN KEY (id_cuenta_auditoria) REFERENCES public.cuentas(id_cuenta) ON DELETE SET NULL;


--
-- Name: recaudaciones fk_recaudaciones_id_paciente; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recaudaciones
    ADD CONSTRAINT fk_recaudaciones_id_paciente FOREIGN KEY (id_paciente) REFERENCES public.pacientes(id_paciente) ON DELETE CASCADE;


--
-- Name: recaudaciones fk_recaudaciones_id_rol; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.recaudaciones
    ADD CONSTRAINT fk_recaudaciones_id_rol FOREIGN KEY (id_rol) REFERENCES public.roles(id_rol) ON DELETE CASCADE;


--
-- Name: contenido_cifrado_mg fk_satelite_id_historia_mg; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contenido_cifrado_mg
    ADD CONSTRAINT fk_satelite_id_historia_mg FOREIGN KEY (id_historia_mg) REFERENCES public.historias_clinicas_mg(id_historia_mg) ON DELETE CASCADE;


--
-- Name: contenido_cifrado_rf fk_satelite_id_rf; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contenido_cifrado_rf
    ADD CONSTRAINT fk_satelite_id_rf FOREIGN KEY (id_rf) REFERENCES public.historias_clinicas_rf(id_rf) ON DELETE CASCADE;


--
-- Name: turnos fk_turnos_id_rol; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.turnos
    ADD CONSTRAINT fk_turnos_id_rol FOREIGN KEY (id_rol) REFERENCES public.roles(id_rol) ON DELETE CASCADE;


--
-- Name: incidentes_seguridad incidentes_seguridad_registrado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.incidentes_seguridad
    ADD CONSTRAINT incidentes_seguridad_registrado_por_fkey FOREIGN KEY (registrado_por) REFERENCES public.cuentas(id_cuenta);


--
-- Name: solicitudes_arco solicitudes_arco_id_paciente_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitudes_arco
    ADD CONSTRAINT solicitudes_arco_id_paciente_fkey FOREIGN KEY (id_paciente) REFERENCES public.pacientes(id_paciente);


--
-- Name: solicitudes_arco solicitudes_arco_registrado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitudes_arco
    ADD CONSTRAINT solicitudes_arco_registrado_por_fkey FOREIGN KEY (registrado_por) REFERENCES public.cuentas(id_cuenta);


--
-- PostgreSQL database dump complete
--

\unrestrict q0MS6lExOOfdzVCa6ND4b0rBHMPzE4kb0GEty53kvg71LN1wRlwLayLsBgVhK5g

