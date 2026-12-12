--
-- PostgreSQL database dump
--

\restrict iU1OU9c66WIlA1N6wrowbKSccbf7TgAYeq5mAmOQ8SWGnUchRAFu8Hv4WfLpjBm

-- Dumped from database version 17.12
-- Dumped by pg_dump version 17.12

-- Started on 2026-12-09 00:43:43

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
-- TOC entry 8 (class 2615 OID 17529)
-- Name: sehatlink; Type: SCHEMA; Schema: -; Owner: postgres
--

CREATE SCHEMA sehatlink;


ALTER SCHEMA sehatlink OWNER TO postgres;

--
-- TOC entry 13 (class 2615 OID 18319)
-- Name: sehatlink_research; Type: SCHEMA; Schema: -; Owner: postgres
--

CREATE SCHEMA sehatlink_research;


ALTER SCHEMA sehatlink_research OWNER TO postgres;

--
-- TOC entry 3 (class 3079 OID 18006)
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- TOC entry 6275 (class 0 OID 0)
-- Dependencies: 3
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- TOC entry 2 (class 3079 OID 16442)
-- Name: postgis; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA public;


--
-- TOC entry 6276 (class 0 OID 0)
-- Dependencies: 2
-- Name: EXTENSION postgis; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION postgis IS 'PostGIS geometry and geography spatial types and functions';


--
-- TOC entry 997 (class 1255 OID 17989)
-- Name: update_facility_location(); Type: FUNCTION; Schema: sehatlink; Owner: postgres
--

CREATE FUNCTION sehatlink.update_facility_location() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.latitude IS NOT NULL
       AND NEW.longitude IS NOT NULL THEN

        NEW.location := ST_SetSRID(
            ST_MakePoint(
                NEW.longitude,
                NEW.latitude
            ), 4326
        )::geography;

    ELSE
        NEW.location := NULL;
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION sehatlink.update_facility_location() OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- TOC entry 247 (class 1259 OID 17672)
-- Name: app_user; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.app_user (
    user_id integer NOT NULL,
    role_id integer NOT NULL,
    full_name character varying(150) NOT NULL,
    email character varying(250) NOT NULL,
    phone character varying(30),
    password_hash text NOT NULL,
    is_active boolean DEFAULT true,
    is_mock boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE sehatlink.app_user OWNER TO postgres;

--
-- TOC entry 246 (class 1259 OID 17671)
-- Name: app_user_user_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.app_user_user_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.app_user_user_id_seq OWNER TO postgres;

--
-- TOC entry 6277 (class 0 OID 0)
-- Dependencies: 246
-- Name: app_user_user_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.app_user_user_id_seq OWNED BY sehatlink.app_user.user_id;


--
-- TOC entry 268 (class 1259 OID 17959)
-- Name: audit_log; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.audit_log (
    audit_id bigint NOT NULL,
    actor_user_id integer,
    action character varying(100) NOT NULL,
    entity_type character varying(100),
    entity_id character varying(100),
    outcome character varying(30) NOT NULL,
    description text,
    is_mock boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT audit_log_outcome_check CHECK (((outcome)::text = ANY ((ARRAY['Success'::character varying, 'Denied'::character varying, 'Failed'::character varying])::text[])))
);


ALTER TABLE sehatlink.audit_log OWNER TO postgres;

--
-- TOC entry 267 (class 1259 OID 17958)
-- Name: audit_log_audit_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.audit_log_audit_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.audit_log_audit_id_seq OWNER TO postgres;

--
-- TOC entry 6278 (class 0 OID 0)
-- Dependencies: 267
-- Name: audit_log_audit_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.audit_log_audit_id_seq OWNED BY sehatlink.audit_log.audit_id;


--
-- TOC entry 259 (class 1259 OID 17821)
-- Name: consent; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.consent (
    consent_id integer NOT NULL,
    patient_id integer NOT NULL,
    recipient_facility_id character varying(30) NOT NULL,
    purpose text,
    status character varying(20) DEFAULT 'Active'::character varying,
    granted_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamp with time zone,
    revoked_at timestamp with time zone,
    is_mock boolean DEFAULT false,
    CONSTRAINT consent_check CHECK ((expires_at > granted_at)),
    CONSTRAINT consent_check1 CHECK ((revoked_at >= granted_at)),
    CONSTRAINT consent_status_check CHECK (((status)::text = ANY ((ARRAY['Active'::character varying, 'Revoked'::character varying, 'Expired'::character varying])::text[])))
);


ALTER TABLE sehatlink.consent OWNER TO postgres;

--
-- TOC entry 258 (class 1259 OID 17820)
-- Name: consent_consent_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.consent_consent_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.consent_consent_id_seq OWNER TO postgres;

--
-- TOC entry 6279 (class 0 OID 0)
-- Dependencies: 258
-- Name: consent_consent_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.consent_consent_id_seq OWNED BY sehatlink.consent.consent_id;


--
-- TOC entry 260 (class 1259 OID 17847)
-- Name: consent_record; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.consent_record (
    consent_id integer NOT NULL,
    record_id integer NOT NULL,
    patient_id integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE sehatlink.consent_record OWNER TO postgres;

--
-- TOC entry 236 (class 1259 OID 17559)
-- Name: department; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.department (
    department_id integer NOT NULL,
    department_name character varying(150) NOT NULL,
    description text
);


ALTER TABLE sehatlink.department OWNER TO postgres;

--
-- TOC entry 235 (class 1259 OID 17558)
-- Name: department_department_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.department_department_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.department_department_id_seq OWNER TO postgres;

--
-- TOC entry 6280 (class 0 OID 0)
-- Dependencies: 235
-- Name: department_department_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.department_department_id_seq OWNED BY sehatlink.department.department_id;


--
-- TOC entry 243 (class 1259 OID 17638)
-- Name: doctor; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.doctor (
    doctor_id integer NOT NULL,
    facility_id character varying(30) NOT NULL,
    specialty_id integer,
    doctor_name character varying(150) NOT NULL,
    qualification character varying(250),
    experience_years integer,
    consultation_fee numeric(10,2),
    opd_days character varying(150),
    opd_timings character varying(150),
    source_url text,
    verification_status character varying(30) DEFAULT 'Pending'::character varying,
    is_mock boolean DEFAULT false,
    CONSTRAINT doctor_consultation_fee_check CHECK ((consultation_fee >= (0)::numeric)),
    CONSTRAINT doctor_experience_years_check CHECK ((experience_years >= 0))
);


ALTER TABLE sehatlink.doctor OWNER TO postgres;

--
-- TOC entry 242 (class 1259 OID 17637)
-- Name: doctor_doctor_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.doctor_doctor_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.doctor_doctor_id_seq OWNER TO postgres;

--
-- TOC entry 6281 (class 0 OID 0)
-- Dependencies: 242
-- Name: doctor_doctor_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.doctor_doctor_id_seq OWNED BY sehatlink.doctor.doctor_id;


--
-- TOC entry 273 (class 1259 OID 18069)
-- Name: doctor_schedule; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.doctor_schedule (
    schedule_id bigint NOT NULL,
    doctor_id integer NOT NULL,
    day_name character varying(15) NOT NULL,
    timings character varying(100) NOT NULL,
    venue text NOT NULL,
    source_url text NOT NULL,
    verification_status character varying(30) DEFAULT 'Pending Review'::character varying NOT NULL,
    collected_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE sehatlink.doctor_schedule OWNER TO postgres;

--
-- TOC entry 272 (class 1259 OID 18068)
-- Name: doctor_schedule_schedule_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.doctor_schedule_schedule_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.doctor_schedule_schedule_id_seq OWNER TO postgres;

--
-- TOC entry 6282 (class 0 OID 0)
-- Dependencies: 272
-- Name: doctor_schedule_schedule_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.doctor_schedule_schedule_id_seq OWNED BY sehatlink.doctor_schedule.schedule_id;


--
-- TOC entry 240 (class 1259 OID 17599)
-- Name: facility_department; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.facility_department (
    facility_id character varying(30) NOT NULL,
    department_id integer NOT NULL,
    verification_status character varying(30) DEFAULT 'Pending'::character varying,
    source_url text,
    is_mock boolean DEFAULT false
);


ALTER TABLE sehatlink.facility_department OWNER TO postgres;

--
-- TOC entry 274 (class 1259 OID 18101)
-- Name: facility_published_detail; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.facility_published_detail (
    facility_id character varying(30) NOT NULL,
    field_name text NOT NULL,
    field_value text,
    source_url text NOT NULL,
    collected_at timestamp with time zone DEFAULT now()
);


ALTER TABLE sehatlink.facility_published_detail OWNER TO postgres;

--
-- TOC entry 241 (class 1259 OID 17618)
-- Name: facility_service; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.facility_service (
    facility_id character varying(30) NOT NULL,
    service_id integer NOT NULL,
    verification_status character varying(30) DEFAULT 'Pending'::character varying,
    source_url text,
    is_mock boolean DEFAULT false
);


ALTER TABLE sehatlink.facility_service OWNER TO postgres;

--
-- TOC entry 239 (class 1259 OID 17580)
-- Name: facility_specialty; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.facility_specialty (
    facility_id character varying(30) NOT NULL,
    specialty_id integer NOT NULL,
    verification_status character varying(30) DEFAULT 'Pending'::character varying,
    source_url text,
    is_mock boolean DEFAULT false
);


ALTER TABLE sehatlink.facility_specialty OWNER TO postgres;

--
-- TOC entry 232 (class 1259 OID 17530)
-- Name: healthcare_facility; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.healthcare_facility (
    facility_id character varying(30) NOT NULL,
    facility_name character varying(250) NOT NULL,
    facility_type character varying(100) NOT NULL,
    ownership character varying(100),
    country character varying(100) DEFAULT 'Pakistan'::character varying,
    province character varying(100) DEFAULT 'Sindh'::character varying,
    city character varying(100) DEFAULT 'Karachi'::character varying,
    district character varying(100),
    area character varying(150),
    address text,
    phone character varying(150),
    email character varying(250),
    website text,
    latitude double precision,
    longitude double precision,
    location public.geography(Point,4326),
    source_url text,
    source_type character varying(150),
    source_document_date character varying(150),
    verification_status text,
    location_verification character varying(30) DEFAULT 'Pending'::character varying,
    last_checked date,
    research_notes text,
    is_mock boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    published_specialties text,
    published_emergency text,
    published_timings text,
    original_directory_record jsonb,
    location_source_url text,
    location_checked_at timestamp with time zone,
    CONSTRAINT healthcare_facility_latitude_check CHECK (((latitude >= ('-90'::integer)::double precision) AND (latitude <= (90)::double precision))),
    CONSTRAINT healthcare_facility_longitude_check CHECK (((longitude >= ('-180'::integer)::double precision) AND (longitude <= (180)::double precision)))
);


ALTER TABLE sehatlink.healthcare_facility OWNER TO postgres;

--
-- TOC entry 262 (class 1259 OID 17864)
-- Name: hospital_operational_info; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.hospital_operational_info (
    operational_id integer NOT NULL,
    facility_id character varying(30) NOT NULL,
    service_id integer,
    operational_status character varying(30) NOT NULL,
    total_capacity integer,
    available_capacity integer,
    updated_by integer,
    source_url text,
    verification_status character varying(30) DEFAULT 'Pending'::character varying,
    last_updated timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    notes text,
    is_mock boolean DEFAULT false,
    CONSTRAINT hospital_operational_info_available_capacity_check CHECK ((available_capacity >= 0)),
    CONSTRAINT hospital_operational_info_check CHECK ((available_capacity <= total_capacity)),
    CONSTRAINT hospital_operational_info_operational_status_check CHECK (((operational_status)::text = ANY ((ARRAY['Available'::character varying, 'Limited'::character varying, 'Under Pressure'::character varying, 'Unavailable'::character varying, 'Unknown'::character varying])::text[]))),
    CONSTRAINT hospital_operational_info_total_capacity_check CHECK ((total_capacity >= 0))
);


ALTER TABLE sehatlink.hospital_operational_info OWNER TO postgres;

--
-- TOC entry 261 (class 1259 OID 17863)
-- Name: hospital_operational_info_operational_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.hospital_operational_info_operational_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.hospital_operational_info_operational_id_seq OWNER TO postgres;

--
-- TOC entry 6283 (class 0 OID 0)
-- Dependencies: 261
-- Name: hospital_operational_info_operational_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.hospital_operational_info_operational_id_seq OWNED BY sehatlink.hospital_operational_info.operational_id;


--
-- TOC entry 255 (class 1259 OID 17755)
-- Name: hospital_patient_link; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.hospital_patient_link (
    link_id integer NOT NULL,
    patient_id integer NOT NULL,
    facility_id character varying(30) NOT NULL,
    local_mrn character varying(50) NOT NULL,
    verification_status character varying(30) DEFAULT 'Pending'::character varying,
    verified_by integer,
    is_mock boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE sehatlink.hospital_patient_link OWNER TO postgres;

--
-- TOC entry 254 (class 1259 OID 17754)
-- Name: hospital_patient_link_link_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.hospital_patient_link_link_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.hospital_patient_link_link_id_seq OWNER TO postgres;

--
-- TOC entry 6284 (class 0 OID 0)
-- Dependencies: 254
-- Name: hospital_patient_link_link_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.hospital_patient_link_link_id_seq OWNED BY sehatlink.hospital_patient_link.link_id;


--
-- TOC entry 251 (class 1259 OID 17708)
-- Name: hospital_staff; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.hospital_staff (
    staff_id integer NOT NULL,
    user_id integer NOT NULL,
    facility_id character varying(30) NOT NULL,
    designation character varying(150),
    employee_code character varying(50),
    is_authorized boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE sehatlink.hospital_staff OWNER TO postgres;

--
-- TOC entry 250 (class 1259 OID 17707)
-- Name: hospital_staff_staff_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.hospital_staff_staff_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.hospital_staff_staff_id_seq OWNER TO postgres;

--
-- TOC entry 6285 (class 0 OID 0)
-- Dependencies: 250
-- Name: hospital_staff_staff_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.hospital_staff_staff_id_seq OWNED BY sehatlink.hospital_staff.staff_id;


--
-- TOC entry 257 (class 1259 OID 17784)
-- Name: medical_record; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.medical_record (
    record_id integer NOT NULL,
    patient_id integer NOT NULL,
    uploaded_by integer NOT NULL,
    source_facility_id character varying(30),
    record_title character varying(250) NOT NULL,
    record_category character varying(100) NOT NULL,
    record_date date,
    description text,
    file_name character varying(250),
    file_type character varying(100),
    file_size_bytes bigint,
    blob_reference text,
    storage_status character varying(30) DEFAULT 'Pending'::character varying,
    source_type character varying(30) DEFAULT 'Patient'::character varying,
    is_mock boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT medical_record_check CHECK ((((storage_status)::text <> 'Uploaded'::text) OR (blob_reference IS NOT NULL))),
    CONSTRAINT medical_record_file_size_bytes_check CHECK ((file_size_bytes >= 0)),
    CONSTRAINT medical_record_source_type_check CHECK (((source_type)::text = ANY ((ARRAY['Patient'::character varying, 'Hospital'::character varying])::text[]))),
    CONSTRAINT medical_record_storage_status_check CHECK (((storage_status)::text = ANY ((ARRAY['Pending'::character varying, 'Uploaded'::character varying, 'Failed'::character varying])::text[])))
);


ALTER TABLE sehatlink.medical_record OWNER TO postgres;

--
-- TOC entry 256 (class 1259 OID 17783)
-- Name: medical_record_record_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.medical_record_record_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.medical_record_record_id_seq OWNER TO postgres;

--
-- TOC entry 6286 (class 0 OID 0)
-- Dependencies: 256
-- Name: medical_record_record_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.medical_record_record_id_seq OWNED BY sehatlink.medical_record.record_id;


--
-- TOC entry 249 (class 1259 OID 17692)
-- Name: patient; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.patient (
    patient_id integer NOT NULL,
    user_id integer NOT NULL,
    date_of_birth date,
    gender character varying(30),
    blood_group character varying(10),
    city character varying(100) DEFAULT 'Karachi'::character varying,
    district character varying(100),
    area character varying(150),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE sehatlink.patient OWNER TO postgres;

--
-- TOC entry 253 (class 1259 OID 17734)
-- Name: patient_identity; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.patient_identity (
    identity_id integer NOT NULL,
    patient_id integer NOT NULL,
    identity_type character varying(30),
    identity_reference text,
    verification_status character varying(30) DEFAULT 'Pending'::character varying,
    verified_at timestamp without time zone,
    is_mock boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE sehatlink.patient_identity OWNER TO postgres;

--
-- TOC entry 252 (class 1259 OID 17733)
-- Name: patient_identity_identity_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.patient_identity_identity_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.patient_identity_identity_id_seq OWNER TO postgres;

--
-- TOC entry 6287 (class 0 OID 0)
-- Dependencies: 252
-- Name: patient_identity_identity_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.patient_identity_identity_id_seq OWNED BY sehatlink.patient_identity.identity_id;


--
-- TOC entry 248 (class 1259 OID 17691)
-- Name: patient_patient_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.patient_patient_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.patient_patient_id_seq OWNER TO postgres;

--
-- TOC entry 6288 (class 0 OID 0)
-- Dependencies: 248
-- Name: patient_patient_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.patient_patient_id_seq OWNED BY sehatlink.patient.patient_id;


--
-- TOC entry 264 (class 1259 OID 17895)
-- Name: referral; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.referral (
    referral_id integer NOT NULL,
    patient_id integer NOT NULL,
    sending_facility_id character varying(30) NOT NULL,
    receiving_facility_id character varying(30) NOT NULL,
    created_by integer NOT NULL,
    specialty_id integer,
    referral_reason text NOT NULL,
    status character varying(30) DEFAULT 'Created'::character varying,
    rejection_reason text,
    request_reference character varying(100) NOT NULL,
    is_mock boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT referral_check CHECK (((sending_facility_id)::text <> (receiving_facility_id)::text)),
    CONSTRAINT referral_check1 CHECK ((((status)::text <> 'Rejected'::text) OR (rejection_reason IS NOT NULL))),
    CONSTRAINT referral_status_check CHECK (((status)::text = ANY ((ARRAY['Created'::character varying, 'Submitted'::character varying, 'Received'::character varying, 'Under Review'::character varying, 'Accepted'::character varying, 'Rejected'::character varying])::text[])))
);


ALTER TABLE sehatlink.referral OWNER TO postgres;

--
-- TOC entry 263 (class 1259 OID 17894)
-- Name: referral_referral_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.referral_referral_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.referral_referral_id_seq OWNER TO postgres;

--
-- TOC entry 6289 (class 0 OID 0)
-- Dependencies: 263
-- Name: referral_referral_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.referral_referral_id_seq OWNED BY sehatlink.referral.referral_id;


--
-- TOC entry 266 (class 1259 OID 17938)
-- Name: referral_status_history; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.referral_status_history (
    history_id integer NOT NULL,
    referral_id integer NOT NULL,
    previous_status character varying(30),
    new_status character varying(30) NOT NULL,
    changed_by integer,
    remarks text,
    changed_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT referral_status_history_new_status_check CHECK (((new_status)::text = ANY ((ARRAY['Created'::character varying, 'Submitted'::character varying, 'Received'::character varying, 'Under Review'::character varying, 'Accepted'::character varying, 'Rejected'::character varying])::text[])))
);


ALTER TABLE sehatlink.referral_status_history OWNER TO postgres;

--
-- TOC entry 265 (class 1259 OID 17937)
-- Name: referral_status_history_history_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.referral_status_history_history_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.referral_status_history_history_id_seq OWNER TO postgres;

--
-- TOC entry 6290 (class 0 OID 0)
-- Dependencies: 265
-- Name: referral_status_history_history_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.referral_status_history_history_id_seq OWNED BY sehatlink.referral_status_history.history_id;


--
-- TOC entry 245 (class 1259 OID 17661)
-- Name: role; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.role (
    role_id integer NOT NULL,
    role_name character varying(50) NOT NULL,
    description text
);


ALTER TABLE sehatlink.role OWNER TO postgres;

--
-- TOC entry 244 (class 1259 OID 17660)
-- Name: role_role_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.role_role_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.role_role_id_seq OWNER TO postgres;

--
-- TOC entry 6291 (class 0 OID 0)
-- Dependencies: 244
-- Name: role_role_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.role_role_id_seq OWNED BY sehatlink.role.role_id;


--
-- TOC entry 238 (class 1259 OID 17570)
-- Name: service; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.service (
    service_id integer NOT NULL,
    service_name character varying(150) NOT NULL,
    description text
);


ALTER TABLE sehatlink.service OWNER TO postgres;

--
-- TOC entry 237 (class 1259 OID 17569)
-- Name: service_service_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.service_service_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.service_service_id_seq OWNER TO postgres;

--
-- TOC entry 6292 (class 0 OID 0)
-- Dependencies: 237
-- Name: service_service_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.service_service_id_seq OWNED BY sehatlink.service.service_id;


--
-- TOC entry 234 (class 1259 OID 17548)
-- Name: specialty; Type: TABLE; Schema: sehatlink; Owner: postgres
--

CREATE TABLE sehatlink.specialty (
    specialty_id integer NOT NULL,
    specialty_name character varying(150) NOT NULL,
    description text
);


ALTER TABLE sehatlink.specialty OWNER TO postgres;

--
-- TOC entry 233 (class 1259 OID 17547)
-- Name: specialty_specialty_id_seq; Type: SEQUENCE; Schema: sehatlink; Owner: postgres
--

CREATE SEQUENCE sehatlink.specialty_specialty_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink.specialty_specialty_id_seq OWNER TO postgres;

--
-- TOC entry 6293 (class 0 OID 0)
-- Dependencies: 233
-- Name: specialty_specialty_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink; Owner: postgres
--

ALTER SEQUENCE sehatlink.specialty_specialty_id_seq OWNED BY sehatlink.specialty.specialty_id;


--
-- TOC entry 278 (class 1259 OID 18250)
-- Name: provisional_facility_location; Type: TABLE; Schema: sehatlink_research; Owner: postgres
--

CREATE TABLE sehatlink_research.provisional_facility_location (
    facility_id character varying(30) NOT NULL,
    osm_name text NOT NULL,
    latitude double precision NOT NULL,
    longitude double precision NOT NULL,
    source_url text NOT NULL,
    osm_address text,
    review_status text DEFAULT 'Pending Review'::text NOT NULL,
    collected_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT provisional_facility_location_latitude_check CHECK (((latitude >= ('-90'::integer)::double precision) AND (latitude <= (90)::double precision))),
    CONSTRAINT provisional_facility_location_longitude_check CHECK (((longitude >= ('-180'::integer)::double precision) AND (longitude <= (180)::double precision)))
);


ALTER TABLE sehatlink_research.provisional_facility_location OWNER TO postgres;

--
-- TOC entry 279 (class 1259 OID 18266)
-- Name: vw_healthcare_discovery; Type: VIEW; Schema: sehatlink; Owner: postgres
--

CREATE VIEW sehatlink.vw_healthcare_discovery AS
 SELECT h.facility_id,
    h.facility_name,
    h.facility_type,
    h.area,
    h.address,
    h.phone,
    h.email,
    h.website,
    h.published_timings,
    h.latitude,
    h.longitude,
        CASE
            WHEN (h.location IS NOT NULL) THEN 'Mapped - Review Required'::text
            WHEN (pl.facility_id IS NOT NULL) THEN 'Provisional'::text
            ELSE 'Not Collected'::text
        END AS location_status,
    ( SELECT count(*) AS count
           FROM sehatlink.facility_department fd
          WHERE ((fd.facility_id)::text = (h.facility_id)::text)) AS total_departments,
    ( SELECT count(*) AS count
           FROM sehatlink.facility_specialty fs
          WHERE ((fs.facility_id)::text = (h.facility_id)::text)) AS total_specialties,
    ( SELECT count(*) AS count
           FROM sehatlink.facility_service fs
          WHERE ((fs.facility_id)::text = (h.facility_id)::text)) AS total_services,
    ( SELECT count(*) AS count
           FROM sehatlink.doctor d
          WHERE ((d.facility_id)::text = (h.facility_id)::text)) AS total_doctors,
    ( SELECT count(*) AS count
           FROM (sehatlink.doctor_schedule ds
             JOIN sehatlink.doctor d ON ((ds.doctor_id = d.doctor_id)))
          WHERE ((d.facility_id)::text = (h.facility_id)::text)) AS total_opd_slots,
    h.verification_status
   FROM (sehatlink.healthcare_facility h
     LEFT JOIN sehatlink_research.provisional_facility_location pl ON (((h.facility_id)::text = (pl.facility_id)::text)));


ALTER VIEW sehatlink.vw_healthcare_discovery OWNER TO postgres;

--
-- TOC entry 276 (class 1259 OID 18216)
-- Name: bulk_location_review_stage; Type: TABLE; Schema: sehatlink_research; Owner: postgres
--

CREATE TABLE sehatlink_research.bulk_location_review_stage (
    facility_id character varying(30) NOT NULL,
    osm_name text,
    latitude double precision,
    longitude double precision,
    source_url text NOT NULL,
    database_address text,
    osm_address text,
    review_hint text
);


ALTER TABLE sehatlink_research.bulk_location_review_stage OWNER TO postgres;

--
-- TOC entry 270 (class 1259 OID 17976)
-- Name: demo_location; Type: TABLE; Schema: sehatlink_research; Owner: postgres
--

CREATE TABLE sehatlink_research.demo_location (
    location_id integer NOT NULL,
    location_name character varying(150) NOT NULL,
    city character varying(100) DEFAULT 'Karachi'::character varying,
    district character varying(100),
    area character varying(150),
    latitude double precision NOT NULL,
    longitude double precision NOT NULL,
    location public.geography(Point,4326) GENERATED ALWAYS AS ((public.st_setsrid(public.st_makepoint(longitude, latitude), 4326))::public.geography) STORED,
    is_mock boolean DEFAULT true NOT NULL,
    description text,
    CONSTRAINT demo_location_latitude_check CHECK (((latitude >= ('-90'::integer)::double precision) AND (latitude <= (90)::double precision))),
    CONSTRAINT demo_location_longitude_check CHECK (((longitude >= ('-180'::integer)::double precision) AND (longitude <= (180)::double precision)))
);


ALTER TABLE sehatlink_research.demo_location OWNER TO postgres;

--
-- TOC entry 269 (class 1259 OID 17975)
-- Name: demo_location_location_id_seq; Type: SEQUENCE; Schema: sehatlink_research; Owner: postgres
--

CREATE SEQUENCE sehatlink_research.demo_location_location_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE sehatlink_research.demo_location_location_id_seq OWNER TO postgres;

--
-- TOC entry 6294 (class 0 OID 0)
-- Dependencies: 269
-- Name: demo_location_location_id_seq; Type: SEQUENCE OWNED BY; Schema: sehatlink_research; Owner: postgres
--

ALTER SEQUENCE sehatlink_research.demo_location_location_id_seq OWNED BY sehatlink_research.demo_location.location_id;


--
-- TOC entry 271 (class 1259 OID 17991)
-- Name: directory_research_source; Type: TABLE; Schema: sehatlink_research; Owner: postgres
--

CREATE TABLE sehatlink_research.directory_research_source (
    source_url text NOT NULL,
    source_details jsonb NOT NULL
);


ALTER TABLE sehatlink_research.directory_research_source OWNER TO postgres;

--
-- TOC entry 275 (class 1259 OID 18137)
-- Name: facility_location_candidate; Type: TABLE; Schema: sehatlink_research; Owner: postgres
--

CREATE TABLE sehatlink_research.facility_location_candidate (
    facility_id character varying(30) NOT NULL,
    osm_name text,
    osm_area text,
    osm_address text,
    latitude double precision,
    longitude double precision,
    match_score numeric,
    source_url text NOT NULL,
    review_status text DEFAULT 'Pending Review'::text
);


ALTER TABLE sehatlink_research.facility_location_candidate OWNER TO postgres;

--
-- TOC entry 277 (class 1259 OID 18233)
-- Name: osm_published_fact; Type: TABLE; Schema: sehatlink_research; Owner: postgres
--

CREATE TABLE sehatlink_research.osm_published_fact (
    facility_id character varying(30) NOT NULL,
    field_name text NOT NULL,
    field_value text NOT NULL,
    source_url text NOT NULL,
    source_tag text NOT NULL,
    review_status text DEFAULT 'Pending Review'::text NOT NULL,
    collected_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE sehatlink_research.osm_published_fact OWNER TO postgres;

--
-- TOC entry 5854 (class 2604 OID 17675)
-- Name: app_user user_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.app_user ALTER COLUMN user_id SET DEFAULT nextval('sehatlink.app_user_user_id_seq'::regclass);


--
-- TOC entry 5895 (class 2604 OID 17962)
-- Name: audit_log audit_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.audit_log ALTER COLUMN audit_id SET DEFAULT nextval('sehatlink.audit_log_audit_id_seq'::regclass);


--
-- TOC entry 5879 (class 2604 OID 17824)
-- Name: consent consent_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.consent ALTER COLUMN consent_id SET DEFAULT nextval('sehatlink.consent_consent_id_seq'::regclass);


--
-- TOC entry 5842 (class 2604 OID 17562)
-- Name: department department_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.department ALTER COLUMN department_id SET DEFAULT nextval('sehatlink.department_department_id_seq'::regclass);


--
-- TOC entry 5850 (class 2604 OID 17641)
-- Name: doctor doctor_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.doctor ALTER COLUMN doctor_id SET DEFAULT nextval('sehatlink.doctor_doctor_id_seq'::regclass);


--
-- TOC entry 5902 (class 2604 OID 18072)
-- Name: doctor_schedule schedule_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.doctor_schedule ALTER COLUMN schedule_id SET DEFAULT nextval('sehatlink.doctor_schedule_schedule_id_seq'::regclass);


--
-- TOC entry 5884 (class 2604 OID 17867)
-- Name: hospital_operational_info operational_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_operational_info ALTER COLUMN operational_id SET DEFAULT nextval('sehatlink.hospital_operational_info_operational_id_seq'::regclass);


--
-- TOC entry 5869 (class 2604 OID 17758)
-- Name: hospital_patient_link link_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_patient_link ALTER COLUMN link_id SET DEFAULT nextval('sehatlink.hospital_patient_link_link_id_seq'::regclass);


--
-- TOC entry 5862 (class 2604 OID 17711)
-- Name: hospital_staff staff_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_staff ALTER COLUMN staff_id SET DEFAULT nextval('sehatlink.hospital_staff_staff_id_seq'::regclass);


--
-- TOC entry 5873 (class 2604 OID 17787)
-- Name: medical_record record_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.medical_record ALTER COLUMN record_id SET DEFAULT nextval('sehatlink.medical_record_record_id_seq'::regclass);


--
-- TOC entry 5859 (class 2604 OID 17695)
-- Name: patient patient_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.patient ALTER COLUMN patient_id SET DEFAULT nextval('sehatlink.patient_patient_id_seq'::regclass);


--
-- TOC entry 5865 (class 2604 OID 17737)
-- Name: patient_identity identity_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.patient_identity ALTER COLUMN identity_id SET DEFAULT nextval('sehatlink.patient_identity_identity_id_seq'::regclass);


--
-- TOC entry 5888 (class 2604 OID 17898)
-- Name: referral referral_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.referral ALTER COLUMN referral_id SET DEFAULT nextval('sehatlink.referral_referral_id_seq'::regclass);


--
-- TOC entry 5893 (class 2604 OID 17941)
-- Name: referral_status_history history_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.referral_status_history ALTER COLUMN history_id SET DEFAULT nextval('sehatlink.referral_status_history_history_id_seq'::regclass);


--
-- TOC entry 5853 (class 2604 OID 17664)
-- Name: role role_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.role ALTER COLUMN role_id SET DEFAULT nextval('sehatlink.role_role_id_seq'::regclass);


--
-- TOC entry 5843 (class 2604 OID 17573)
-- Name: service service_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.service ALTER COLUMN service_id SET DEFAULT nextval('sehatlink.service_service_id_seq'::regclass);


--
-- TOC entry 5841 (class 2604 OID 17551)
-- Name: specialty specialty_id; Type: DEFAULT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.specialty ALTER COLUMN specialty_id SET DEFAULT nextval('sehatlink.specialty_specialty_id_seq'::regclass);


--
-- TOC entry 5898 (class 2604 OID 17979)
-- Name: demo_location location_id; Type: DEFAULT; Schema: sehatlink_research; Owner: postgres
--

ALTER TABLE ONLY sehatlink_research.demo_location ALTER COLUMN location_id SET DEFAULT nextval('sehatlink_research.demo_location_location_id_seq'::regclass);


--
-- TOC entry 5833 (class 0 OID 16761)
-- Dependencies: 228
-- Data for Name: spatial_ref_sys; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.spatial_ref_sys (srid, auth_name, auth_srid, srtext, proj4text) FROM stdin;
\.


--
-- TOC entry 6238 (class 0 OID 17672)
-- Dependencies: 247
-- Data for Name: app_user; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.app_user (user_id, role_id, full_name, email, phone, password_hash, is_active, is_mock, created_at, updated_at) FROM stdin;
1	1	Ahmed Raza	patient1@example.invalid	\N	$2a$10$HSjfiqSaNTkstaFo4LjPm.YS5NZg9jrC0nPeUAqy1tt7DWU1LykES	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
2	1	Fatima Khan	patient2@example.invalid	\N	$2a$10$uu.hHTIpB5aHXxfMM//hSuvpWs.by.f0DYOCwhYS9PdQZBFccj46O	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
3	1	Muhammad Hamza	patient3@example.invalid	\N	$2a$10$iO2GRlyfcpi5wlprR7UHVu4qOqTuL2k5ueRLkPNJidcgLGOtWswQq	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
4	1	Sara Ali	patient4@example.invalid	\N	$2a$10$IlCy7visXz8ymYFcI6/.I.I1oAVEAmKbo1N3P/Iq6QrZTfI.nFzCK	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
5	1	Usman Siddiqui	patient5@example.invalid	\N	$2a$10$OpP25mWXBqVRhRbH6dpM/OZrznkCcEr4NOxF5ToaqUTRfY4L/JLw.	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
6	1	Zainab Hassan	patient6@example.invalid	\N	$2a$10$j2hUv9CDIma1g/syECSCeeYrM.5R/5VtHNUb7MzFQ2n.OD1XzASyq	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
7	1	Bilal Ahmed	patient7@example.invalid	\N	$2a$10$eJO9Dy55mgQLulV0kGdugeWa4XGQhMpEQLyLIobXq1wnr6lZJzfc6	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
8	1	Maryam Sheikh	patient8@example.invalid	\N	$2a$10$r7DVGRYQioOrmQQCo13zdOv220XEyr5g.BdHH0ChcbdikS./ndgI6	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
9	2	Kamran Malik	hospitaladmin1@example.invalid	\N	$2a$10$WTNEPG/9U3Jw6giArzEcO.rziQb7SEx3LnseU2BMDfATuQApsIn3e	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
10	2	Sana Qureshi	hospitaladmin2@example.invalid	\N	$2a$10$x.rtMqAZphSxYVZpxwrUzu6zqHNrrtxTpKMo1NJvLBr46g7E/3nDu	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
11	2	Faisal Ahmed	hospitaladmin3@example.invalid	\N	$2a$10$5Lnaoveuwqgl/bMjfiGmiugwU5fBR8FCB6ITp1lwkKSltbMXoQHMm	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
14	3	Areeba Khan	staff3@example.invalid	\N	$2a$10$1s1y3Uk5EpghjX4QnL1alu39tgTQRlgpmjkbz.kMv.ciksFlHbiSi	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
15	4	Hassan Raza	sysadmin@example.invalid	\N	$2a$10$Of.wTORMuRht6G5zGowzRubD1PjAv4YxYIyTfAuSvHz74TXuaoTim	f	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
16	1	Test Patient	patient.1796495911@example.test	\N	$2b$12$DoDaTCX9hxM8LLiyo//5lO5vprRedHXyNc1IAskBQqJEkqEQmvk8u	t	t	2026-12-05 23:38:36.932753	2026-12-05 23:38:36.932753
17	1	Test Patient 2	patient.1796496742@example.test	\N	$2b$12$9HqR7uYgBrespQvS1.b11O.PGfaII6Ex2Xs7TD4F8OGUmLhKLGGie	t	t	2026-12-05 23:52:24.949582	2026-12-06 00:10:19.698168
12	3	Hira Siddiqui	staff1@example.invalid	\N	$2b$12$Uf2.k9ROh6e5DOCA3ouQwu2Z7exIvYWWgoWISqOADOmbK1YgocPnK	f	t	2026-11-29 02:52:11.50761	2026-12-06 00:30:15.195729
13	3	Ali Hassan	staff2@example.invalid	\N	$2b$12$y5e7wqeFez3Rv45hlBhgte1GUCG7up8Wlmn.wdF9cyoAQDyN/1JEC	f	t	2026-11-29 02:52:11.50761	2026-12-06 01:10:20.745113
\.


--
-- TOC entry 6259 (class 0 OID 17959)
-- Dependencies: 268
-- Data for Name: audit_log; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.audit_log (audit_id, actor_user_id, action, entity_type, entity_id, outcome, description, is_mock, created_at) FROM stdin;
1	1	DEMO_TEST_EVENT	patient	1	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
2	1	DEMO_TEST_EVENT	patient	1	Denied	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
3	1	DEMO_TEST_EVENT	patient	1	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
4	1	DEMO_TEST_EVENT	patient	1	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
5	1	DEMO_TEST_EVENT	patient	1	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
6	2	DEMO_TEST_EVENT	patient	2	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
7	2	DEMO_TEST_EVENT	patient	2	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
8	2	DEMO_TEST_EVENT	patient	2	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
9	2	DEMO_TEST_EVENT	patient	2	Denied	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
10	2	DEMO_TEST_EVENT	patient	2	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
11	3	DEMO_TEST_EVENT	patient	3	Denied	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
12	3	DEMO_TEST_EVENT	patient	3	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
13	3	DEMO_TEST_EVENT	patient	3	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
14	3	DEMO_TEST_EVENT	patient	3	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
15	3	DEMO_TEST_EVENT	patient	3	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
16	4	DEMO_TEST_EVENT	patient	4	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
17	4	DEMO_TEST_EVENT	patient	4	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
18	4	DEMO_TEST_EVENT	patient	4	Denied	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
19	4	DEMO_TEST_EVENT	patient	4	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
20	4	DEMO_TEST_EVENT	patient	4	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
21	5	DEMO_TEST_EVENT	patient	5	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
22	5	DEMO_TEST_EVENT	patient	5	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
23	5	DEMO_TEST_EVENT	patient	5	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
24	5	DEMO_TEST_EVENT	patient	5	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
25	5	DEMO_TEST_EVENT	patient	5	Denied	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
26	6	DEMO_TEST_EVENT	patient	6	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
27	6	DEMO_TEST_EVENT	patient	6	Denied	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
28	6	DEMO_TEST_EVENT	patient	6	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
29	6	DEMO_TEST_EVENT	patient	6	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
30	6	DEMO_TEST_EVENT	patient	6	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
31	7	DEMO_TEST_EVENT	patient	7	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
32	7	DEMO_TEST_EVENT	patient	7	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
33	7	DEMO_TEST_EVENT	patient	7	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
34	7	DEMO_TEST_EVENT	patient	7	Denied	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
35	7	DEMO_TEST_EVENT	patient	7	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
36	8	DEMO_TEST_EVENT	patient	8	Denied	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
37	8	DEMO_TEST_EVENT	patient	8	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
38	8	DEMO_TEST_EVENT	patient	8	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
39	8	DEMO_TEST_EVENT	patient	8	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
40	8	DEMO_TEST_EVENT	patient	8	Success	Synthetic audit fixture, not an actual event	t	2026-11-29 02:52:11.50761+05
41	16	REGISTER	USER	16	Success	\N	t	2026-12-05 23:38:36.932753+05
42	17	REGISTER	USER	17	Success	\N	t	2026-12-05 23:52:24.949582+05
43	17	UPDATE_PROFILE	PATIENT	10	Success	\N	t	2026-12-06 00:10:19.698168+05
44	17	CREATE_RECORD	MEDICAL_RECORD	26	Success	\N	t	2026-12-06 00:10:28.827466+05
45	17	GRANT_CONSENT	CONSENT	13	Success	\N	t	2026-12-06 00:19:08.098001+05
46	17	REVOKE_CONSENT	CONSENT	13	Success	\N	t	2026-12-06 00:19:31.164695+05
47	12	VIEW_SHARED_RECORDS	HEALTHCARE_FACILITY	KHI-0050	Success	\N	t	2026-12-06 00:32:33.034286+05
48	17	GRANT_CONSENT	CONSENT	14	Success	\N	t	2026-12-06 00:33:05.901962+05
49	12	VIEW_SHARED_RECORDS	HEALTHCARE_FACILITY	KHI-0050	Success	\N	t	2026-12-06 00:33:22.53637+05
50	17	REVOKE_CONSENT	CONSENT	14	Success	\N	t	2026-12-06 00:34:36.671274+05
51	12	VIEW_SHARED_RECORDS	HEALTHCARE_FACILITY	KHI-0050	Success	\N	t	2026-12-06 00:34:50.718417+05
52	12	CREATE_REFERRAL	REFERRAL	7	Success	\N	t	2026-12-06 01:24:02.224014+05
53	12	UPDATE_REFERRAL_STATUS	REFERRAL	7	Success	\N	t	2026-12-06 01:24:18.52192+05
54	13	UPDATE_REFERRAL_STATUS	REFERRAL	7	Success	\N	t	2026-12-06 01:24:33.677381+05
55	13	UPDATE_REFERRAL_STATUS	REFERRAL	7	Success	\N	t	2026-12-06 01:24:40.233786+05
56	13	UPDATE_REFERRAL_STATUS	REFERRAL	7	Success	\N	t	2026-12-06 01:24:49.399831+05
\.


--
-- TOC entry 6250 (class 0 OID 17821)
-- Dependencies: 259
-- Data for Name: consent; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.consent (consent_id, patient_id, recipient_facility_id, purpose, status, granted_at, expires_at, revoked_at, is_mock) FROM stdin;
1	1	KHI-0006	DEMO consent only	Expired	2026-11-19 02:52:11.50761+05	2026-11-28 02:52:11.50761+05	\N	t
2	1	KHI-0050	DEMO consent only	Active	2026-11-19 02:52:11.50761+05	2026-12-09 02:52:11.50761+05	\N	t
3	2	KHI-0050	DEMO consent only	Expired	2026-11-19 02:52:11.50761+05	2026-11-28 02:52:11.50761+05	\N	t
4	2	KHI-0075	DEMO consent only	Active	2026-11-19 02:52:11.50761+05	2026-12-09 02:52:11.50761+05	\N	t
5	3	KHI-0075	DEMO consent only	Expired	2026-11-19 02:52:11.50761+05	2026-11-28 02:52:11.50761+05	\N	t
6	3	KHI-0006	DEMO consent only	Active	2026-11-19 02:52:11.50761+05	2026-12-09 02:52:11.50761+05	\N	t
7	4	KHI-0006	DEMO consent only	Expired	2026-11-19 02:52:11.50761+05	2026-11-28 02:52:11.50761+05	\N	t
8	4	KHI-0050	DEMO consent only	Active	2026-11-19 02:52:11.50761+05	2026-12-09 02:52:11.50761+05	\N	t
9	5	KHI-0075	DEMO consent only	Revoked	2026-11-19 02:52:11.50761+05	2026-12-09 02:52:11.50761+05	2026-11-27 02:52:11.50761+05	t
10	6	KHI-0006	DEMO consent only	Revoked	2026-11-19 02:52:11.50761+05	2026-12-09 02:52:11.50761+05	2026-11-27 02:52:11.50761+05	t
11	7	KHI-0050	DEMO consent only	Revoked	2026-11-19 02:52:11.50761+05	2026-12-09 02:52:11.50761+05	2026-11-27 02:52:11.50761+05	t
12	8	KHI-0075	DEMO consent only	Revoked	2026-11-19 02:52:11.50761+05	2026-12-09 02:52:11.50761+05	2026-11-27 02:52:11.50761+05	t
13	10	KHI-0022	Synthetic consent access testing	Revoked	2026-12-06 00:19:08.098001+05	2026-12-13 00:19:08.098001+05	2026-12-06 00:19:31.164695+05	t
14	10	KHI-0050	Synthetic hospital access testing	Revoked	2026-12-06 00:33:05.901962+05	2026-12-13 00:33:05.901962+05	2026-12-06 00:34:36.671274+05	t
\.


--
-- TOC entry 6251 (class 0 OID 17847)
-- Dependencies: 260
-- Data for Name: consent_record; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.consent_record (consent_id, record_id, patient_id, created_at) FROM stdin;
1	1	1	2026-11-29 02:52:11.50761
2	1	1	2026-11-29 02:52:11.50761
3	5	2	2026-11-29 02:52:11.50761
4	5	2	2026-11-29 02:52:11.50761
5	8	3	2026-11-29 02:52:11.50761
6	8	3	2026-11-29 02:52:11.50761
7	11	4	2026-11-29 02:52:11.50761
8	11	4	2026-11-29 02:52:11.50761
9	14	5	2026-11-29 02:52:11.50761
10	17	6	2026-11-29 02:52:11.50761
11	20	7	2026-11-29 02:52:11.50761
12	23	8	2026-11-29 02:52:11.50761
13	26	10	2026-12-06 00:19:08.098001
14	26	10	2026-12-06 00:33:05.901962
\.


--
-- TOC entry 6227 (class 0 OID 17559)
-- Dependencies: 236
-- Data for Name: department; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.department (department_id, department_name, description) FROM stdin;
1	Anaesthesiology	Hospital department category: Anaesthesiology. Check the facility listing for published availability.
2	Audiology	Hospital department category: Audiology. Check the facility listing for published availability.
3	Breast Surgery	Hospital department category: Breast Surgery. Check the facility listing for published availability.
4	Burns & Plastic Surgery	Hospital department category: Burns & Plastic Surgery. Check the facility listing for published availability.
5	Cardiac Surgery	Hospital department category: Cardiac Surgery. Check the facility listing for published availability.
6	Cardiology	Hospital department category: Cardiology. Check the facility listing for published availability.
7	Clinical Nutritionists	Hospital department category: Clinical Nutritionists. Check the facility listing for published availability.
8	Dental Surgery	Hospital department category: Dental Surgery. Check the facility listing for published availability.
9	Dermatology	Hospital department category: Dermatology. Check the facility listing for published availability.
10	Endocrinology	Hospital department category: Endocrinology. Check the facility listing for published availability.
11	ENT Surgery	Hospital department category: ENT Surgery. Check the facility listing for published availability.
12	Gastroenterology	Hospital department category: Gastroenterology. Check the facility listing for published availability.
13	General Physicians	Hospital department category: General Physicians. Check the facility listing for published availability.
14	General Surgery	Hospital department category: General Surgery. Check the facility listing for published availability.
15	Hematology	Hospital department category: Hematology. Check the facility listing for published availability.
16	Infectious Disease	Hospital department category: Infectious Disease. Check the facility listing for published availability.
17	Interventional Radiology	Hospital department category: Interventional Radiology. Check the facility listing for published availability.
18	Nephrology	Hospital department category: Nephrology. Check the facility listing for published availability.
19	Neurology	Hospital department category: Neurology. Check the facility listing for published availability.
20	Neurosurgery	Hospital department category: Neurosurgery. Check the facility listing for published availability.
21	Obstetrics & Gynaecology	Hospital department category: Obstetrics & Gynaecology. Check the facility listing for published availability.
22	Oncology	Hospital department category: Oncology. Check the facility listing for published availability.
23	Ophthalmology	Hospital department category: Ophthalmology. Check the facility listing for published availability.
24	Orthopaedic Surgery	Hospital department category: Orthopaedic Surgery. Check the facility listing for published availability.
25	Paediatric Surgery	Hospital department category: Paediatric Surgery. Check the facility listing for published availability.
26	Paediatrics	Hospital department category: Paediatrics. Check the facility listing for published availability.
27	Paeds Cardiology	Hospital department category: Paeds Cardiology. Check the facility listing for published availability.
28	Pediatric Nephrology	Hospital department category: Pediatric Nephrology. Check the facility listing for published availability.
29	Pediatric Neurology	Hospital department category: Pediatric Neurology. Check the facility listing for published availability.
30	Physiotherapy and Rehabilitation	Hospital department category: Physiotherapy and Rehabilitation. Check the facility listing for published availability.
31	Psychiatry	Hospital department category: Psychiatry. Check the facility listing for published availability.
32	Psychology	Hospital department category: Psychology. Check the facility listing for published availability.
33	Pulmonology	Hospital department category: Pulmonology. Check the facility listing for published availability.
34	Rheumatology	Hospital department category: Rheumatology. Check the facility listing for published availability.
35	Surgical Oncology	Hospital department category: Surgical Oncology. Check the facility listing for published availability.
36	Thoracic Surgery	Hospital department category: Thoracic Surgery. Check the facility listing for published availability.
37	Urology	Hospital department category: Urology. Check the facility listing for published availability.
38	Clinical Support Services	Hospital department category: Clinical Support Services. Check the facility listing for published availability.
39	Emergency Services	Hospital department category: Emergency Services. Check the facility listing for published availability.
40	OutPatient Clinics	Hospital department category: OutPatient Clinics. Check the facility listing for published availability.
41	Accident & Emergency	Hospital department category: Accident & Emergency. Check the facility listing for published availability.
42	Burn Emergency	Hospital department category: Burn Emergency. Check the facility listing for published availability.
43	Gynae & Obstetrics	Hospital department category: Gynae & Obstetrics. Check the facility listing for published availability.
44	Pediatric Emergency	Hospital department category: Pediatric Emergency. Check the facility listing for published availability.
45	AIDS Clinic	Hospital department category: AIDS Clinic. Check the facility listing for published availability.
46	Burns	Hospital department category: Burns. Check the facility listing for published availability.
49	Critical Care	Hospital department category: Critical Care. Check the facility listing for published availability.
51	Dentistry	Hospital department category: Dentistry. Check the facility listing for published availability.
52	Diabetes	Hospital department category: Diabetes. Check the facility listing for published availability.
53	Drug & Poison Information Center	Hospital department category: Drug & Poison Information Center. Check the facility listing for published availability.
54	Ear, Nose & Throat (ENT)	Hospital department category: Ear, Nose & Throat (ENT). Check the facility listing for published availability.
57	Hepatitis	Hospital department category: Hepatitis. Check the facility listing for published availability.
58	Medicine	Hospital department category: Medicine. Check the facility listing for published availability.
59	Neuro Surgery	Hospital department category: Neuro Surgery. Check the facility listing for published availability.
61	Orthopedic	Hospital department category: Orthopedic. Check the facility listing for published availability.
62	Opthalmology	Hospital department category: Opthalmology. Check the facility listing for published availability.
65	Pediatrics	Hospital department category: Pediatrics. Check the facility listing for published availability.
66	Pediatrics Surgery	Hospital department category: Pediatrics Surgery. Check the facility listing for published availability.
67	Physio	Hospital department category: Physio. Check the facility listing for published availability.
68	Plastic Surgery	Hospital department category: Plastic Surgery. Check the facility listing for published availability.
69	Pain	Hospital department category: Pain. Check the facility listing for published availability.
70	Radiology	Hospital department category: Radiology. Check the facility listing for published availability.
71	Rabies Prevention Management Centre	Hospital department category: Rabies Prevention Management Centre. Check the facility listing for published availability.
72	Surgery	Hospital department category: Surgery. Check the facility listing for published availability.
74	Vascular Surgery	Hospital department category: Vascular Surgery. Check the facility listing for published availability.
80	Chest Medicine	Hospital department category: Chest Medicine. Check the facility listing for published availability.
81	Clinical Biochemistry	Hospital department category: Clinical Biochemistry. Check the facility listing for published availability.
82	Dental and Maxillofacial Surgery	Hospital department category: Dental and Maxillofacial Surgery. Check the facility listing for published availability.
84	Diabetes, Endocrinology and Metabolism	Hospital department category: Diabetes, Endocrinology and Metabolism. Check the facility listing for published availability.
85	E.N.T-Head and Neck Surgery	Hospital department category: E.N.T-Head and Neck Surgery. Check the facility listing for published availability.
86	Family Medicine	Hospital department category: Family Medicine. Check the facility listing for published availability.
92	Obstetrics and Gynaecology	Hospital department category: Obstetrics and Gynaecology. Check the facility listing for published availability.
95	Orthopedics	Hospital department category: Orthopedics. Check the facility listing for published availability.
97	Pathology	Hospital department category: Pathology. Check the facility listing for published availability.
98	Pharmacy	Hospital department category: Pharmacy. Check the facility listing for published availability.
99	Physiotherapy	Hospital department category: Physiotherapy. Check the facility listing for published availability.
103	Diabetes & Endocrinology	Hospital department category: Diabetes & Endocrinology. Check the facility listing for published availability.
104	ENT	Hospital department category: ENT. Check the facility listing for published availability.
106	Cardiac Emergency	Hospital department category: Cardiac Emergency. Check the facility listing for published availability.
108	Family Medicine and Community Health	Hospital department category: Family Medicine and Community Health. Check the facility listing for published availability.
110	Paediatric Cardiology	Hospital department category: Paediatric Cardiology. Check the facility listing for published availability.
112	Pediatric Emergency Medicine	Hospital department category: Pediatric Emergency Medicine. Check the facility listing for published availability.
115	Diagnostic Radiology	Hospital department category: Diagnostic Radiology. Check the facility listing for published availability.
116	Pediatric Oncology	Hospital department category: Pediatric Oncology. Check the facility listing for published availability.
119	Interventional Cardiology	Hospital department category: Interventional Cardiology. Check the facility listing for published availability.
120	Internal Medicine	Hospital department category: Internal Medicine. Check the facility listing for published availability.
123	Adult Emergency Medicine	Hospital department category: Adult Emergency Medicine. Check the facility listing for published availability.
124	Patient Relations	Hospital department category: Patient Relations. Check the facility listing for published availability.
128	Clinical Pathology	Hospital department category: Clinical Pathology. Check the facility listing for published availability.
135	Medicine ICU	Hospital department category: Medicine ICU. Check the facility listing for published availability.
146	Radiotherapy	Hospital department category: Radiotherapy. Check the facility listing for published availability.
151	Clinical Laboratory	Hospital department category: Clinical Laboratory. Check the facility listing for published availability.
152	Emergency	Hospital department category: Emergency. Check the facility listing for published availability.
155	Medicine and Allied	Hospital department category: Medicine and Allied. Check the facility listing for published availability.
156	Neonatology	Hospital department category: Neonatology. Check the facility listing for published availability.
161	Outpatient Department	Hospital department category: Outpatient Department. Check the facility listing for published availability.
163	Pediatrics and Neonatology	Hospital department category: Pediatrics and Neonatology. Check the facility listing for published availability.
166	Surgery and Allied	Hospital department category: Surgery and Allied. Check the facility listing for published availability.
170	Nursing	Hospital department category: Nursing. Check the facility listing for published availability.
186	Cardiac Care	Hospital department category: Cardiac Care. Check the facility listing for published availability.
187	Clinical Chemistry	Hospital department category: Clinical Chemistry. Check the facility listing for published availability.
189	General Medicine	Hospital department category: General Medicine. Check the facility listing for published availability.
191	Hematology and Blood Bank	Hospital department category: Hematology and Blood Bank. Check the facility listing for published availability.
192	Microbiology	Hospital department category: Microbiology. Check the facility listing for published availability.
193	Neuro Care	Hospital department category: Neuro Care. Check the facility listing for published availability.
198	Anesthesiology	Hospital department category: Anesthesiology. Check the facility listing for published availability.
199	Blood Bank	Hospital department category: Blood Bank. Check the facility listing for published availability.
200	Bone Marrow Transplantation	Hospital department category: Bone Marrow Transplantation. Check the facility listing for published availability.
204	Clinical Haematology and Bone Marrow Transplantation	Hospital department category: Clinical Haematology and Bone Marrow Transplantation. Check the facility listing for published availability.
205	Cornea	Hospital department category: Cornea. Check the facility listing for published availability.
208	Emergency Department	Hospital department category: Emergency Department. Check the facility listing for published availability.
215	Haematology and Oncology	Hospital department category: Haematology and Oncology. Check the facility listing for published availability.
217	Hepatobiliary Surgery	Hospital department category: Hepatobiliary Surgery. Check the facility listing for published availability.
218	Histopathology	Hospital department category: Histopathology. Check the facility listing for published availability.
220	Laboratory	Hospital department category: Laboratory. Check the facility listing for published availability.
221	Medical Oncology	Hospital department category: Medical Oncology. Check the facility listing for published availability.
222	Molecular Pathology	Hospital department category: Molecular Pathology. Check the facility listing for published availability.
235	Radiation Oncology	Hospital department category: Radiation Oncology. Check the facility listing for published availability.
237	Renal Transplant	Hospital department category: Renal Transplant. Check the facility listing for published availability.
243	Vitreo-Retina	Hospital department category: Vitreo-Retina. Check the facility listing for published availability.
261	Thalassemia	Hospital department category: Thalassemia. Check the facility listing for published availability.
262	Dental Care	Hospital department category: Dental Care. Check the facility listing for published availability.
265	General OPD	Hospital department category: General OPD. Check the facility listing for published availability.
266	Nuclear Medicine	Hospital department category: Nuclear Medicine. Check the facility listing for published availability.
270	Cardiology and Internal Medicine	Hospital department category: Cardiology and Internal Medicine. Check the facility listing for published availability.
271	General and Laparoscopic Surgery	Hospital department category: General and Laparoscopic Surgery. Check the facility listing for published availability.
272	Obstetrics and Gynecology	Hospital department category: Obstetrics and Gynecology. Check the facility listing for published availability.
\.


--
-- TOC entry 6234 (class 0 OID 17638)
-- Dependencies: 243
-- Data for Name: doctor; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.doctor (doctor_id, facility_id, specialty_id, doctor_name, qualification, experience_years, consultation_fee, opd_days, opd_timings, source_url, verification_status, is_mock) FROM stdin;
1	KHI-0075	20	Dr. Syed Muhammad Nadeem	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
2	KHI-0075	20	Dr. S.M. Nadeem Naqvi	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
3	KHI-0075	20	Dr. Ali Asgher	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
4	KHI-0075	20	Dr. Arif Iftikhar Mallhi	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
5	KHI-0075	20	Dr. Muhammad Amim Anwar	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
6	KHI-0075	20	Dr. Sabahat Tariq	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
7	KHI-0075	20	Dr. Sarosh Rifaqat	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
8	KHI-0075	20	Dr. Muhammad Arshed	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
9	KHI-0075	20	Dr. Shehrum Bughio	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
10	KHI-0075	20	Dr. Aqil Qayoom Khanzada	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
11	KHI-0075	20	Dr. Arsala Rehman	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
12	KHI-0075	21	Dr. Rabia Niaz	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
14	KHI-0075	16	Dr. Mohammad Qaiser Aziz Khan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
15	KHI-0075	16	Dr. Iqbal Hussain Pathan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
16	KHI-0075	1	Dr. Ifrah Uroos	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
17	KHI-0075	1	Dr. M. Adeel Qamar	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
18	KHI-0075	1	Dr. Hafeez Ahmed	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
19	KHI-0075	1	Dr. Abeer Sarfaraz	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
20	KHI-0075	1	Dr. Faisal Ahmed	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
21	KHI-0075	1	Dr. Imran Khan Sandeelo	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
22	KHI-0075	1	Dr. Kaleem Ullah Shaikh	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
23	KHI-0075	1	Dr. Najia Aslam Soomro	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
24	KHI-0075	13	Dr. Zafar Ahmad	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
25	KHI-0075	13	Dr. Syed Tabish Rehman	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
26	KHI-0075	13	Dr. Mehreen Umair	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
27	KHI-0075	22	Dr. Tauqir Ul Islam	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
28	KHI-0075	22	Dr. Sheikh Haroon Shah	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
29	KHI-0075	22	Dr. Syed Tahir Husain	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
30	KHI-0075	22	Dr. Aiza Suhail Khan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
31	KHI-0075	22	Dr. Aisha Majid	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
32	KHI-0075	22	Dr. Muhammad Ashfaq Younus	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
33	KHI-0075	22	Dr. Sana Khan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
34	KHI-0075	4	Dr. Muhammad Rizwan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
35	KHI-0075	4	Dr. Ramla Moughal	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
36	KHI-0075	4	Dr. Syed Hatim Ali Shah	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
37	KHI-0075	4	Dr. Ayesha Hina	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
38	KHI-0075	4	Dr. Syed Jafar Imam	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
39	KHI-0075	12	Dr. Aqiba Sarfaraz	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
42	KHI-0075	12	Dr. Muhammad Naeem Khan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
43	KHI-0075	19	Dr. Sidra Karimi	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
45	KHI-0075	19	Dr. Saeed Akhtar	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
47	KHI-0075	23	Dr. Sehrish Habib	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
49	KHI-0075	23	Dr. Eraj Fatima	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
50	KHI-0075	23	Dr. Farrukh Ahmed	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
51	KHI-0075	23	Dr. Muneera Muneer	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
52	KHI-0075	23	Dr. Munnawer Anjum	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
53	KHI-0075	23	Dr. Sabeen Nadeem	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
54	KHI-0075	23	Dr. Seema Salim	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
55	KHI-0075	23	Dr. Uzma Faisal	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
56	KHI-0075	23	Dr. Nausheen Haroon Ahmed	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
57	KHI-0075	23	Dr. Pardeep Kumar	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
58	KHI-0075	5	Dr. Shanil Kadir	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
13	KHI-0075	21	Dr. Qurat Ul Ain Ali	MBBS, FCPS (General Surgery), Fellowship in Breast Surgery (LNH)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
48	KHI-0075	23	Dr. Noor E Sahar	MBBS, FCPS (Family Medicine)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
41	KHI-0075	12	Dr. Muhammad Owais Rashid	MBBS, FCPS	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
59	KHI-0075	5	Dr. Sajjad Jamil	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
60	KHI-0075	5	Dr. Shahid Karim	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
61	KHI-0075	5	Dr. Baseer Sultan Ahmed	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
62	KHI-0075	5	Dr. Muhammad Tanweer Khalid	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
63	KHI-0075	5	Dr. Pervez Ashraf	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
64	KHI-0075	5	Dr. Rajesh Kumar Wadhwa	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
67	KHI-0075	15	Dr. Anila Malik	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
68	KHI-0075	15	Dr. Mirza Arshad Beg	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
69	KHI-0075	15	Dr. Zahid Habib	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
71	KHI-0075	15	Dr. Madiha Haroon	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
72	KHI-0075	15	Dr. Omer Bin Khalid Jamil	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
73	KHI-0075	15	Dr. Batool Zehra	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
74	KHI-0075	24	Dr. Izza Hussain	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
75	KHI-0075	25	Dr. Muhammad Owais Khan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
76	KHI-0075	25	Dr. Samar Abbas Jaffri	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
77	KHI-0075	25	Dr. Syeda Nosheen Zehra	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
78	KHI-0075	25	Dr. Miray Hassan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
79	KHI-0075	25	Dr. Shameem Behram Khan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
80	KHI-0075	25	Dr. Sidra Rauf	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
81	KHI-0075	25	Dr. Shamim Kausar	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
82	KHI-0075	25	Dr. Hira Saleem	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
83	KHI-0075	26	Dr. Iqtidar Taufiq	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
84	KHI-0075	26	Dr. Natasha Kersi Billia	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
85	KHI-0075	26	Dr. Zaib Un Nisa	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
86	KHI-0075	3	Dr. Naila Asif	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
87	KHI-0075	3	Dr. Fahad Nasim	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
88	KHI-0075	3	Dr. Farzana Adnan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
89	KHI-0075	2	Dr. Syed Ahmed Asif	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
90	KHI-0075	2	Dr. Hazim M. Yousuf Brohi	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
91	KHI-0075	2	Dr. Feroza Saleem	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
92	KHI-0075	2	Dr. Naveed Uddin Ahmed	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
93	KHI-0075	2	Dr. Rajesh Kumar	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
94	KHI-0075	2	Dr. Saba Zaidi	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
95	KHI-0075	18	Dr. Rabia Rind	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
97	KHI-0075	18	Dr. Qurat Ul Aman Siddiqui	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
98	KHI-0075	18	Dr. Salma Batool Naqvi	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
99	KHI-0075	18	Dr. Maria Jabeen	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
100	KHI-0075	18	Dr. Tahira Yasmeen	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
101	KHI-0075	18	Dr. Brig. Mubushra Samina	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
102	KHI-0075	18	Dr. Uzma Shabab	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
103	KHI-0075	18	Dr. Shaheen Zafar	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
104	KHI-0075	18	Dr. Shahnaz Hussaini	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
105	KHI-0075	18	Dr. Rabia Farooqui	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
106	KHI-0075	8	Dr. Hira Khan Afridi	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
107	KHI-0075	8	Dr. Aiman Majid	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
108	KHI-0075	8	Dr. Falak Shahab	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
109	KHI-0075	10	Dr. Muhammad Hamza Khan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
110	KHI-0075	10	Dr. Ataur Rehman	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
111	KHI-0075	10	Dr. Khalid Ahmed Bhambha	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
112	KHI-0075	10	Dr. Tanveer Chaudhry	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
113	KHI-0075	10	Dr. Shahab Ul Hasan Siddiqui	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
114	KHI-0075	10	Dr. Zaheer Sultan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
115	KHI-0075	10	Dr. Burhan Abdul Majid	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
116	KHI-0075	10	Dr. Uzma Naz	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
66	KHI-0075	15	Dr. Faisal Siddiqi	MBBS, FCPS (General Surgery), FRCS (General Surgery)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
70	KHI-0075	15	Dr. Ayisha Kanwal	MBBS, FCPS (General Surgery)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
117	KHI-0075	6	Dr. Saad Iqbal	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
118	KHI-0075	6	Dr. Muhammad Sufyan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
119	KHI-0075	6	Dr. Muhammad Asif Peracha	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
120	KHI-0075	6	Dr. Muhammad Kazim Rahim	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
121	KHI-0075	6	Dr. Nasir Ahmed	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
122	KHI-0075	6	Dr. Khalil Farooque Khatri	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
125	KHI-0075	7	Dr. Atika Sher	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
126	KHI-0075	7	Dr. Kashif Abbas	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
127	KHI-0075	7	Dr. Falak Abro	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
128	KHI-0075	7	Dr. Mehtab Hussain	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
129	KHI-0075	7	Dr. Raman Kumar	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
130	KHI-0075	7	Dr. Shabbir Ahmed Mallick	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
131	KHI-0075	7	Dr. Amir Yousuf	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
132	KHI-0075	7	Dr. Asma Danish	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
133	KHI-0075	7	Dr. Bushra Memon	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
134	KHI-0075	7	Dr. Farida Jan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
135	KHI-0075	7	Dr. Muhammad Salman Khoso	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
136	KHI-0075	7	Dr. Sadaf Asim Awan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
137	KHI-0075	7	Dr. Versha Rani	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
138	KHI-0075	28	Dr. Hina Yousuf	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
139	KHI-0075	28	Dr. Taimur Iftikhar Qureshi	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
141	KHI-0075	29	Dr. Mabroor Ahmed Bhatti	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
142	KHI-0075	29	Dr. Muhammad Shahab Ghani	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
143	KHI-0075	29	Dr. Obaid Ur Rehman	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
144	KHI-0075	29	Dr. Fahad Hanif Khan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
146	KHI-0075	14	Dr. Tahira Perveen Umer	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
147	KHI-0075	14	Dr. Syed Mahfooz Alam	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
148	KHI-0075	14	Dr. Tabe Rasool	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
149	KHI-0075	14	Dr. Amir Riaz	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
150	KHI-0075	14	Dr. Lubna Nazir	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
151	KHI-0075	14	Dr. Syeda Rida E Zehra	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
152	KHI-0075	14	Dr. Hamza Afroze Alam	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
153	KHI-0075	30	Dr. Amanullah Khan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
154	KHI-0075	30	Dr. Afifa Afsar	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
155	KHI-0075	30	Dr. Muhammad Aamir Saghir	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
156	KHI-0075	30	Dr. Muhammad Imran	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
157	KHI-0075	30	Dr. Muhammad Rafay	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
159	KHI-0075	30	Dr. Saad Akhter Khan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
160	KHI-0075	30	Dr. Ahmed Irfan	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
161	KHI-0075	30	Dr. Farhan Gulzar	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
162	KHI-0075	31	Dr. Syed Mahmood Ul Haq	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
163	KHI-0075	31	Dr. Jawed Ahmed Memon	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
164	KHI-0075	11	Dr. Adeel Ahmed	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
165	KHI-0075	11	Dr. Aziz Abdullah	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
166	KHI-0075	11	Dr. Iqbal Shahzad	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
167	KHI-0075	11	Dr. Syed Farhan Ahmed	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
168	KHI-0075	11	Dr. Agha Ghulam Mustafa	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
169	KHI-0075	11	Dr. Muhammad Rashid	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
170	KHI-0075	11	Dr. Shahab Javid	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
171	KHI-0075	11	Dr. Waqas Ahmed	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
173	KHI-0075	11	Dr. Ali Raza	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
174	KHI-0075	11	Dr. Atif Javed	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
123	KHI-0075	6	Dr. Abdul Rafay Qazi	MBBS, FCPS (Orthopaedic Surgery)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
124	KHI-0075	27	Dr. Abdul Ahad	MBBS, FCPS (Paeds Medicine), Fellowship Training in Paeds Cardiology (LNH)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
175	KHI-0075	11	Dr. Hira Anis Bumbia	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
176	KHI-0075	11	Dr. Ishrat Saleem	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
177	KHI-0075	11	Dr. Muhammad Ali	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
178	KHI-0075	11	Dr. Mohammad Asim	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
179	KHI-0075	11	Dr. S M Sajid Ali	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
180	KHI-0075	32	Dr. Syed Muhammad Hammad Alam	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
181	KHI-0075	32	Dr. Rabia Gilani	\N	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
182	KHI-0007	3	Faiza Saeed	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
183	KHI-0007	71	Fareeha Adnan	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
184	KHI-0007	55	Fatima Ambreen Imran	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
185	KHI-0007	67	Fatima Zehra	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
186	KHI-0007	23	Fouzia Akhtar	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
187	KHI-0007	66	Fouzia Lateef	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
188	KHI-0007	15	Ghina Awais	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
189	KHI-0007	15	Ghina Shamim Shamsi	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
190	KHI-0007	55	Ghulam Qadir Pathan	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
191	KHI-0007	14	Hamza Afroze Alam	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
192	KHI-0007	24	Hamza Khan	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
193	KHI-0007	28	Hana Arbab	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
194	KHI-0007	23	Hiba Ashraf	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
195	KHI-0007	75	Humaira Jurair	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
196	KHI-0007	15	Ihsan Ahmed	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
197	KHI-0006	18	Dr. Nazish Ali	\N	\N	\N	Tue, Thu, Sat	03:00 PM to 05:00 PM	https://mmi.edu.pk/find-a-doctor/	Pending Review	f
198	KHI-0006	72	Dr. Nazish Arshad	\N	\N	\N	Mon	03:00 PM to 04:00 PM	https://mmi.edu.pk/find-a-doctor/	Pending Review	f
199	KHI-0006	15	Dr. Qamaruddin Baloch	\N	\N	\N	Mon, Tue, Wed, Thu, Fri, Sat	05:30 PM to 07:30 PM	https://mmi.edu.pk/find-a-doctor/	Pending Review	f
200	KHI-0006	18	Dr. Rabea Hasan	\N	\N	\N	Mon, Tue, Wed, Thu, Fri	09:00 AM to 01:00 PM & 03:00 PM to 05:00 PM	https://mmi.edu.pk/find-a-doctor/	Pending Review	f
201	KHI-0006	19	Dr. Rehana Babar	\N	\N	\N	Tue, Fri	07:00 PM to 09:00 PM	https://mmi.edu.pk/find-a-doctor/	Pending Review	f
202	KHI-0006	32	Dr. Rizwan Khan Shaikh	MBBS, FCPS, FACS, CHPE	\N	\N	Thu	02:00 PM to 06:00 PM	https://mmi.edu.pk/find-a-doctor/	Pending Review	f
203	KHI-0050	1	Dr. Sehran Bhatti	FCPS (Medicine), FCPS (Cardiology)	\N	1950.00	\N	\N	https://patel-hospital.org.pk/doctor/dr-sehran-bhatti	Pending Review	f
204	KHI-0050	1	Dr. Shamim Siddiqui	FCPS (Medicine), FCPS (Cardiology)	\N	1500.00	\N	\N	https://patel-hospital.org.pk/doctor/dr-shamim-siddiqui	Pending Review	f
205	KHI-0050	1	Dr. Muhammad Yasir Paracha	FCPS (Cardiology)	\N	1500.00	\N	\N	https://patel-hospital.org.pk/doctor/dr-muhammad-yasir-paracha	Pending Review	f
206	KHI-0050	1	Dr. Muhammad Tariq Farman	MBBS, FCPS (Cardiology), FESC, FSCAI	\N	1950.00	\N	\N	https://patel-hospital.org.pk/doctor/dr-muhammad-tariq-farman	Pending Review	f
207	KHI-0013	1	Dr. Bashir Hanif	MD, FACC, FSCAI	\N	\N	\N	\N	https://tabbaheart.org/doctors/dr-bashir-hanif/	Pending Review	f
208	KHI-0013	1	Dr. Asma Ashique	FCPS (Cardiology)	\N	\N	\N	\N	https://tabbaheart.org/doctors/dr-asma-ashique/	Pending Review	f
209	KHI-0013	2	Dr. Asad Akram Faruqi	FCPS (Neurology)	\N	\N	\N	\N	https://tabbaheart.org/doctors/dr-asad-akram-faruqi/	Pending Review	f
210	KHI-0013	5	Dr. Asma Bandhani	FCPS (Gastroenterology)	\N	\N	\N	\N	https://tabbaheart.org/doctors/dr-asma-bandhani/	Pending Review	f
211	KHI-0013	12	Dr. M. Yaqoob Ahmedani	FCPS (Medicine)	\N	\N	\N	\N	https://tabbaheart.org/doctors/dr-m-yaqoob-ahmedani/	Pending Review	f
212	KHI-0013	1	Dr. Batool Javed	FCPS (Cardiology)	\N	\N	\N	\N	https://tabbaheart.org/doctors/dr-batool-javed/	Pending Review	f
213	KHI-0022	1	Dr. Javed Majid Tai	MBBS, FCPS (Medicine), FCPS (Cardiology)	\N	\N	\N	\N	https://hospitals.aku.edu/pakistan/doctor/bfd9908f-fd53-4203-8b5d-9a764f207bcf	Pending Review	f
214	KHI-0022	1	Dr. Aiysha Nasir	MBBS, FCPS (Cardiology), FACC	\N	\N	\N	\N	https://hospitals.aku.edu/pakistan/doctor/07586f19-a5be-48f5-83c0-34de89725b9c	Pending Review	f
215	KHI-0022	1	Dr. Ghulam Hussain Soomro	MBBS, FRCP, FCPS (Cardiology), FCPS (Interventional Cardiology)	\N	\N	\N	\N	https://hospitals.aku.edu/pakistan/doctor/58ce5116-f4c3-41c1-b923-a8272cd2a9a2	Pending Review	f
216	KHI-0022	1	Dr. Abdul Baqi	MBBS, FCPS (Cardiology), FACC, FSCAI	\N	\N	\N	\N	https://hospitals.aku.edu/pakistan/doctor/51b7a939-5109-4b4e-81d5-8479d482727b	Pending Review	f
217	KHI-0022	1	Dr. Abid Hussain Laghari	MBBS, FCPS (Cardiology)	\N	\N	\N	\N	https://hospitals.aku.edu/pakistan/doctor/18b6b249-447f-4273-8f76-cbfddbc14106	Pending Review	f
218	KHI-0022	1	Dr. Osman Faheem	MBBS, ABIM Cardiovascular Diseases, ABIM Interventional Cardiology	\N	\N	\N	\N	https://hospitals.aku.edu/pakistan/doctor/ce03484f-ac2b-49f0-bfb7-234bf53ba9f1	Pending Review	f
219	KHI-0036	1	Dr. Javaid Akbar Sial	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
220	KHI-0036	1	Dr. Haroon Ishaq	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
221	KHI-0036	16	Dr. Asad Bilal Awan	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
222	KHI-0036	16	Dr. Aminullah	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
223	KHI-0036	78	Dr. Ghazala Irfan	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
224	KHI-0036	84	Dr. Saad Badar	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
225	KHI-0036	27	Dr. Abdul Sattar Shaikh	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
226	KHI-0036	1	Dr. Kamran Ahmed Khan	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
227	KHI-0036	1	Dr. Atif Sher	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
228	KHI-0036	1	Dr. Muhammad Naeem Mengal	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
229	KHI-0036	1	Dr. Faiza Farooq	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
230	KHI-0036	1	Dr. Khalid Naseeb	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
231	KHI-0036	16	Dr. Hassan Mushtaq	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
232	KHI-0036	1	Dr. Muhammad Noman Khan	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
233	KHI-0036	1	Dr. Parveen Akhter	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
234	KHI-0036	20	Dr. Rabia Iqtidar	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
235	KHI-0036	16	Dr. Suhyab Ahmed Khushk	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
236	KHI-0036	16	Dr. Ikram Hassan	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
237	KHI-0036	78	Dr. Reema Qayoom	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
238	KHI-0036	1	Dr. Tahir Saghir	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
239	KHI-0036	1	Dr. Aziz Ur Rehman Memon	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
240	KHI-0036	1	Dr. Kanwal Fatima	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
241	KHI-0036	1	Dr. Ali Ammar	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
242	KHI-0036	1	Dr. Naveed Ullah	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
243	KHI-0036	16	Dr. Ali Raza Mangi	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
244	KHI-0036	16	Dr. Osama Bin Sohail	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
245	KHI-0036	78	Dr. Maqsood Alam	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
246	KHI-0036	27	Dr. Hussain Buksh Khorejo	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
247	KHI-0036	84	Dr. Sohail Bangash	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
248	KHI-0036	1	Dr. Rajesh Kumar	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
249	KHI-0036	1	Dr. Hina Sohail	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
250	KHI-0036	16	Dr. Irum Tareen	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
251	KHI-0036	1	Dr. Nehrish Patel	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
252	KHI-0036	16	Dr. Muhammad Ishaq Khan	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
253	KHI-0036	27	Dr. Nida Rafique	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
254	KHI-0036	2	Dr. Sana Ghous	\N	\N	\N	\N	\N	https://nicvd.org/opd-schedule	Pending Review	f
255	KHI-0047	25	Dr. Rashid Qadeer	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
256	KHI-0047	15	Dr. Muhammad Zubair	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
257	KHI-0047	6	Dr. Badaruddin Sahito	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
258	KHI-0047	18	Dr. Riffat Jalil	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
259	KHI-0047	7	Dr. Ammara Jamal	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
260	KHI-0047	28	Dr. Arif Mateen	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
261	KHI-0047	19	Dr. Zeba Ahmed	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
262	KHI-0047	19	Dr. Abdul Rasheed Khokhar	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
263	KHI-0047	1	Dr. Muhammad Nawaz Lashari	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
264	KHI-0047	16	Dr. Sanaullah	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
265	KHI-0047	17	Dr. Atique Ahmed Khan	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
266	KHI-0047	57	Dr. Faisal Ikhlaque Khan	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
267	KHI-0047	60	Dr. Saba Sohail	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
268	KHI-0047	9	Dr. Syed Haider Ali Naqvi	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
269	KHI-0047	25	Dr. Tasneem Khanam	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
270	KHI-0047	15	Dr. Ali Haider	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
271	KHI-0047	20	Dr. Nazeer Jatoi	\N	\N	\N	\N	\N	https://chk.gov.pk/doctors.php	Pending Review	f
272	KHI-0007	19	Dr. Asif Ali Arain	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
273	KHI-0007	6	Dr. Ayaz Mansoor	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
274	KHI-0007	19	Dr. Imran Ali	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
275	KHI-0007	44	Dr. Imran Iftikhar	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
276	KHI-0007	90	Dr. Javeria Aijaz	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
277	KHI-0007	3	Dr. Javeria Chughtai	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
278	KHI-0007	20	Dr. Kamal Kumar	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
279	KHI-0007	20	Dr. Kashif Naeem	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
280	KHI-0007	93	Dr. Komal Baloch	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
281	KHI-0007	25	Dr. Lubna Abbasi	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
282	KHI-0007	5	Dr. Manzoor Hussain	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
283	KHI-0007	28	Dr. Maryam Aftab	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
284	KHI-0007	11	Dr. Mazhar Ali	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
285	KHI-0007	71	Dr. Moiz Ahmed	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
286	KHI-0007	5	Dr. Muhammad Fahad	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
287	KHI-0007	1	Dr. Muhammad Faisal Aslam	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
288	KHI-0007	7	Dr. Muhammad Fareeduddin	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
289	KHI-0007	25	Dr. Muhammad Junaid Patel	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
290	KHI-0007	55	Dr. Muhammad Rafie Raza	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
291	KHI-0007	95	Dr. Muhammad Saqib Qamar Ishaqi	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
292	KHI-0007	93	Dr. Muhammad Sarfaraz Alam	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
293	KHI-0007	24	Dr. Muhammad Zulqurnain Imran	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
294	KHI-0007	13	Dr. Mujahid Hussain	\N	\N	\N	\N	\N	https://indushospital.org.pk/doctor-category/korangi-campus/	Pending Review	f
295	OSM-node-4740117260	25	Dr. Muhammad Kamil	\N	\N	\N	\N	\N	https://oladoc.com/pakistan/karachi/dr/internal-medicine-specialist/muhammad-kamil/484032	Pending Review	f
296	OSM-node-4740117260	25	Dr. Sana Ansar	\N	\N	\N	\N	\N	https://oladoc.com/pakistan/karachi/dr/internal-medicine-specialist/sana-ansar-internal-medicine-specialist/645824	Pending Review	f
297	OSM-node-4740117260	5	Dr. Ayesha Zia	\N	\N	\N	\N	\N	https://oladoc.com/pakistan/karachi/dr/gastroenterologist/ayesha-zia-gastroenterology/2707609	Pending Review	f
298	KHI-0055	15	Dr. Mazhar Iqbal	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
299	KHI-0055	15	Dr. Muhammad Naeem	MBBS, FCPS (GS), MRCS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
300	KHI-0055	15	Dr. S. M. Shafqatullah	MBBS, FCPS (General Surgery)	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
301	KHI-0055	15	Dr. Zahid Mehmood	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
302	KHI-0055	15	Dr. Mariyah Anwar	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
303	KHI-0055	15	Dr. Hazrat Bilal	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
304	KHI-0055	15	Dr. Mansab Ali	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
305	KHI-0055	15	Dr. Surrendar Dewani	MBBS, MRCS, FCPS (GS), FRCS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
306	KHI-0055	15	Dr. Syeda Zareen Raza	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
307	KHI-0055	15	Dr. Madiha Masood Khan	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
308	KHI-0055	143	Dr. Ghulam Haider	MBBS, FCPS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
309	KHI-0055	143	Dr. Shumaila Beg	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
310	KHI-0055	25	Dr. Muhammad Inam Khan	MBBS, FCPS (Medicine)	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
311	KHI-0055	25	Dr. M. Umer Sultan	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
312	KHI-0055	25	Dr. Rakhshanda Jabeen	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
313	KHI-0055	25	Dr. Urooj Lal Rehman	MBBS, FCPS(MS), FCPS (endocrinology)	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
314	KHI-0055	25	Dr. Erum Aziz	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
315	KHI-0055	25	Dr. Furqan Khan	MBBS, FCPS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
316	KHI-0055	25	Dr. Paras Jamal	MBBS, FCPS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
317	KHI-0055	25	Dr. Shabnum Naveed	MBBS, FCPS(MS), MCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
318	KHI-0055	25	Dr. Saleem Shahzad	MBBS, FCPS (Medicines)	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
319	KHI-0055	25	Dr. Muhammad Masood	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
320	KHI-0055	25	Dr. Adil Hassan	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
321	KHI-0055	18	Dr. Haleema Yasmin	MBBS, MCPS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
322	KHI-0055	18	Dr. Shazia Naseeb	MBBS, MCPS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
323	KHI-0055	18	Dr. Shafaq Ismail Makhdoom	MBBS, MCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
324	KHI-0055	18	Dr. Mahrukh Hyder	MBBS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
325	KHI-0055	18	Dr. Nasreen Fatima	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
326	KHI-0055	18	Dr. Memoona Rehman	MBBS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
327	KHI-0055	18	Dr. Nighat Shah	MBBS, MCPS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
328	KHI-0055	18	Dr. Erum Naz Laghari	MBBS, MCPS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
329	KHI-0055	18	Dr. Saba Khan	MBBS, MCPS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
330	KHI-0055	4	Dr. Rabia Ghafoor	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
331	KHI-0055	4	Dr. Faryal	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
332	KHI-0055	10	Dr. Israr Ahmed	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
333	KHI-0055	10	Dr. Ali Tahir	MBBS, FCPS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
334	KHI-0055	10	Dr. Vajay Kumar	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
335	KHI-0055	10	Dr. Rabia Choudhary	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
336	KHI-0055	13	Dr. Kamran Khan	MBBS, DTCD, MCPS, MD (Pulmonology)	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
337	KHI-0055	13	Dr. Saifullah	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
338	KHI-0055	13	Dr. Rashid Ali	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
339	KHI-0055	6	Dr. Saeed Ahmed	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
340	KHI-0055	6	Dr. Nadeem Ahmed	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
341	KHI-0055	19	Dr. Hurtamina Khan	MBBS, FCPS, FRCS(GLAS), DLO, CHPE	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
342	KHI-0055	19	Dr. Razzaq Dogar	MBBS, FCPS, DLO	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
343	KHI-0055	19	Dr. Naseer Ahmad	MBBS, DLO	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
344	KHI-0055	17	Dr. Erum Bokhari	MBBS, FCPS(GS), FCPS (Neuro Surgery)	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
345	KHI-0055	17	Dr. Furrukh Javed	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
346	KHI-0055	17	Dr. Adil Khatri	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
347	KHI-0055	17	Dr. Rabail Akbar	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
348	KHI-0055	11	Dr. Naresh Kumar Valecha	MBBS, MCPS, FCPS (Urology), FRCS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
349	KHI-0055	11	Dr. Arif Ali	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
350	KHI-0055	11	Dr. Sohail Dilawar	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
351	KHI-0055	11	Dr. Ayesha Khan	MBBS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
352	KHI-0055	9	Dr. Chooni Lal	MBBS, MCPS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
353	KHI-0055	9	Dr. Anil Kumar	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
354	KHI-0055	9	Dr. Kulsoom Lashari	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
355	KHI-0055	9	Dr. Zaib-un-Nisa	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
356	KHI-0055	3	Dr. Muhammad Ali	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
357	KHI-0055	5	Dr. Nazish Butt	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
358	KHI-0055	5	Dr. Ali Akbar	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
359	KHI-0055	57	Dr. Iqra Khan	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
360	KHI-0055	57	Dr. Maryam Noor	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
361	KHI-0055	36	Dr. Jehan Alam	BDS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
362	KHI-0055	36	Dr. Requya Shah	BDS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
363	KHI-0055	36	Dr. Sara Jameel	BDS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
364	KHI-0055	31	Dr. Tanveer Ahmed	MBBS, FCPS(MS), FCPS(S) FRCP	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
365	KHI-0055	31	Dr. Nazish Sikander	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
366	KHI-0055	2	Dr. Khalid Sher	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
367	KHI-0055	2	Dr. Salma Haji	MBBS, M.D. (Neurology)	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
368	KHI-0055	2	Dr. Naeemullah	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
369	KHI-0055	2	Dr. Munir Afzal	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
370	KHI-0055	2	Dr. Junaid Ahmed Shaikh	MBBS, FCPS (Neurology)	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
371	KHI-0055	32	Dr. Khalil ur Rehman	MBBS, FCPS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
372	KHI-0055	32	Dr. Najam ud Din	MBBS, FCPS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
373	KHI-0055	60	Dr. Shaista Nizam	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
374	KHI-0055	60	Dr. Sumaira Tabassum	MBBS, FCPS, European Diploma	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
375	KHI-0055	60	Dr. Fayyaz Ahmad	MBBS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
376	KHI-0055	20	Dr. Shoaib Malik	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
377	KHI-0055	20	Dr. Shahneela Raza	MBBS, FCPS	\N	\N	\N	\N	https://jpmc.edu.pk/composition-of-jpmc.php	Pending Review	f
378	KHI-0079	18	Dr. Sidrah Nausheen	MBBS, FCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
379	KHI-0079	18	Dr. Salva Nadeem	MBBS, FCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
380	KHI-0079	18	Dr. Zubaida Taj	MBBS, FCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
381	KHI-0079	7	Dr. Huma Aman	MBBS, FCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
382	KHI-0079	7	Dr. Rozina Lassi	MBBS, DCH, FCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
383	KHI-0079	7	Dr. Mushtaq Memon	MBBS, DCH	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
384	KHI-0079	7	Dr. Saeed Ismail	MBBS, FCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
385	KHI-0079	15	Dr. Munawar Hussain Mangi	MBBS, FCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
386	KHI-0079	23	Dr. Syed Riaz Ali Shah	MBBS, MRCGP	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
387	KHI-0079	25	Dr. Nasira Sohail	MBBS, FCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
388	KHI-0079	19	Dr. Deepak Rai	MBBS, FCPS, CHPE	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
389	KHI-0079	2	Dr. Jai Prakash Dayaram	MBBS, FCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
390	KHI-0079	9	Dr. Yahya Aamir	MBBS, MCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
391	KHI-0079	4	Dr. Vijay Anand	MBBS, MCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
392	KHI-0079	4	Dr. Asma Bilal Gardezi	MBBS, FCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
393	KHI-0079	5	Dr. Rajesh Kumar Bansari	MBBS, FCPS	\N	\N	\N	\N	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	f
394	KHI-0046	18	Dr. Shagufta Shaheen	\N	\N	\N	Wed, Thu; Mon, Thu, Sat	8 AM–1 PM; 2 PM–5 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
395	KHI-0046	18	Dr. Naveera Agha	\N	\N	\N	Friday	8 AM–1 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
396	KHI-0046	18	Dr. Farkhanda Yasmeen	\N	\N	\N	Mon, Fri; Wed, Sat	8 AM–1 PM; 3 PM–6 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
397	KHI-0046	18	Dr. Imrana Nayyer	\N	\N	\N	Saturday	8 AM–1 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
398	KHI-0046	18	Dr. Rabia Arif	\N	\N	\N	Tue, Thu, Sat; Mon, Tue, Fri, Sat	8 AM–1 PM; 3 PM–6 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
399	KHI-0046	18	Dr. Ramna Devi	\N	\N	\N	Tue, Thu, Fri	3 PM–6 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
400	KHI-0046	18	Dr. Mehwish Lakhani	\N	\N	\N	Mon, Tue; Wed, Fri	8 AM–1 PM; 3 PM–6 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
401	KHI-0046	18	Dr. Rakshana Mahpara	\N	\N	\N	Mon–Sat	8 AM–1 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
402	KHI-0046	18	Dr. Husna Syed Ali	\N	\N	\N	Mon–Sat	8 AM–1 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
403	KHI-0046	175	Dr. Saba Aslam	\N	\N	\N	Wednesday	8 AM–1 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
404	KHI-0046	5	Dr. Faiza Sadaqat Ali	\N	\N	\N	Tue, Sat	1:30 PM–2:30 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
405	KHI-0046	1	Dr. Ghulam Abbas	\N	\N	\N	Mon, Wed, Fri	3 PM–5 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
406	KHI-0046	171	Dr. Humera Aziz	\N	\N	\N	Fri; Wed	8 AM–1 PM; noon–2 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
407	KHI-0046	117	Dr. Murtaza Ali	\N	\N	\N	Mon, Tue, Wed, Thu, Sat	Noon–2 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
408	KHI-0046	117	Dr. Fatima Rafiq	\N	\N	\N	Mon–Fri	9 AM–noon	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
409	KHI-0046	7	Dr. Ashraf Umer	\N	\N	\N	Mon–Sat	11 AM–1 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
410	KHI-0046	7	Dr. Gobind Ram	\N	\N	\N	Mon–Sat	4 PM–6 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
411	KHI-0046	7	Dr. Mehmood Shaikh	\N	\N	\N	Mon–Fri	3 PM–5 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
412	KHI-0046	15	Dr. Bashir Sheikh	\N	\N	\N	Tue, Thu, Sat	11 AM–1 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
413	KHI-0046	15	Dr. Shafaq Naseer	\N	\N	\N	Mon–Wed (source wording)	1:30 PM–2:30 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
414	KHI-0046	24	Dr. Humaira Ghous	\N	\N	\N	Wednesday	9 AM–noon	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
415	KHI-0046	165	Dr. Asma Maqsood	\N	\N	\N	Wed; Sat	1 PM–3 PM; 11 AM–1 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
416	KHI-0046	11	Dr. Shahab	\N	\N	\N	2nd and 4th Saturday	8 AM–9 AM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
417	KHI-0046	11	Dr. M. Ali Yousaf	\N	\N	\N	Tuesday	10 AM–noon	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
418	KHI-0046	12	Dr. Sabiha Bano	\N	\N	\N	Mon, Wed, Sat	4 PM–6 PM	https://ladydufferinhospital.org/our-doctors/	Pending Review	f
419	KHI-0054	195	Prof. Shaheen Bhatty	FCPS, PhD	\N	\N	Mon-Fri	5 PM - 8 PM	https://mamjihospital.com/general-physician/	Pending Review	f
420	KHI-0054	195	Dr. Maimona Sadia	MBBS, FCPS	\N	\N	Mon-Sat	11 AM - 1 PM	https://mamjihospital.com/general-physician/	Pending Review	f
421	KHI-0054	195	Dr. Muhammad Ubaid	MBBS, FCPS	\N	\N	Mon-Sat	8 PM - 9 PM	https://mamjihospital.com/general-physician/	Pending Review	f
422	KHI-0054	195	Prof. Syed Tehseen Akhter	MBBS, FCPS	\N	\N	Sat, Mon-Thu	2:30 PM - 3:30 PM	https://mamjihospital.com/general-physician/	Pending Review	f
423	KHI-0054	195	Dr. Asif Raza	MBBS, FCPS	\N	\N	Tue, Thu, Sat	6 PM - 8 PM	https://mamjihospital.com/general-physician/	Pending Review	f
424	KHI-0054	195	Dr. Maryam Khursheed	MBBS, FCPS	\N	\N	Mon-Sat	3 PM - 6 PM	https://mamjihospital.com/general-physician/	Pending Review	f
425	KHI-0054	195	Dr. Nadeem Asad	MBBS, MD, MRCP (UK)	\N	\N	Mon-Sat	4 PM - 6 PM	https://mamjihospital.com/general-physician/	Pending Review	f
426	KHI-0054	195	Dr. Fajar Baqer	MBBS, FCPS	\N	\N	Mon-Sat	9 PM - 10 PM	https://mamjihospital.com/general-physician/	Pending Review	f
427	KHI-0054	195	Dr. Munir Ahmed	MBBS, FCPS	\N	\N	Mon-Sat	1:30 PM - 3 PM	https://mamjihospital.com/general-physician/	Pending Review	f
428	KHI-0054	195	Dr. Haris Alvi	MBBS, MD, MCPS, FCPS	\N	\N	Sun-Thu	3 PM - 5 PM	https://mamjihospital.com/general-physician/	Pending Review	f
429	KHI-0054	195	Dr. Masood Ahmed	MBBS, FCPS	\N	\N	Mon, Tue, Wed, Fri	6 PM - 8 PM	https://mamjihospital.com/general-physician/	Pending Review	f
430	KHI-0025	15	Naveed Ali Khan	MBBS, FCPS	\N	\N	\N	\N	https://kgh.org.pk/doctors/	Pending Review	f
431	KHI-0023	1	Dr. Sajid Dhakam	\N	\N	\N	\N	\N	https://southcityhospital.org/category/treatments-and-specialties/	Pending Review	f
432	KHI-0023	1	Prof. Dr. Syed Nadeem Rizvi	\N	\N	\N	\N	\N	https://southcityhospital.org/category/treatments-and-specialties/	Pending Review	f
433	KHI-0023	1	Dr. Azam Shafquat	\N	\N	\N	\N	\N	https://southcityhospital.org/category/treatments-and-specialties/	Pending Review	f
434	KHI-0023	1	Dr. Imran Iftikhar	\N	\N	\N	\N	\N	https://southcityhospital.org/category/treatments-and-specialties/	Pending Review	f
435	KHI-0023	1	Dr. Waseem Jaffrani	\N	\N	\N	\N	\N	https://southcityhospital.org/category/treatments-and-specialties/	Pending Review	f
436	KHI-0023	1	Dr. Khalid Khalil	\N	\N	\N	\N	\N	https://southcityhospital.org/category/treatments-and-specialties/	Pending Review	f
437	KHI-0023	1	Prof Dr. Faisal Ahmed	\N	\N	\N	\N	\N	https://southcityhospital.org/category/treatments-and-specialties/	Pending Review	f
438	KHI-0023	1	Dr. Ramesh Kumar	\N	\N	\N	Daily except holidays	10 AM - 7 PM	https://southcityhospital.org/category/treatments-and-specialties/	Pending Review	f
439	KHI-0023	197	Dr. Prem Chand	\N	\N	\N	\N	\N	https://southcityhospital.org/category/treatments-and-specialties/	Pending Review	f
440	KHI-0023	197	Dr. Raman Kumar	\N	\N	\N	\N	\N	https://southcityhospital.org/category/treatments-and-specialties/	Pending Review	f
441	KHI-0033	60	Dr. Muhammad Asad	MBBS	\N	\N	Mon-Sat	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
442	KHI-0033	235	Dr. Maria Anum	MBBS FCPS	\N	\N	Mon-Sat	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
443	KHI-0033	235	Dr. Neelofar Awan	MBBS	\N	\N	Mon-Sat	2 PM - 8 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
444	KHI-0033	11	Dr. Mahmood Ahmed	MBBS, MS, FCPS	\N	\N	Mon, Wed, Thu, Fri	5 PM - 7 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
445	KHI-0033	195	Dr. Salma Khan	MBBS, MD	\N	\N	Tue, Wed, Fri, Sat	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
446	KHI-0033	22	Dr. Hassan Mehdi	BDS, FCPS	\N	\N	Tue	2 PM - 4 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
447	KHI-0033	15	Dr. Shazia Khan	MBBS, FCPS (Surgery)	\N	\N	Mon-Thu, Sat	4 PM - 6 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
448	KHI-0033	195	Dr. Khalil Ur Rehman	MBBS, FCPS	\N	\N	Tue, Thu, Sat	4 PM - 6 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
449	KHI-0033	195	Dr. Hamid Ali Syed	MBBS, FCPS	\N	\N	Mon, Wed, Fri	5 PM - 7 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
450	KHI-0033	15	Dr. Mumtaz Manzoor	MBBS, FCPS	\N	\N	Tue, Thu, Sat	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
451	KHI-0033	7	Dr. Bushra Mushtaq	MBBS, FCPS	\N	\N	Mon-Sat	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
452	KHI-0033	15	Dr. Hira Ashfaq	MBBS, FCPS (Surgery)	\N	\N	Mon, Wed, Fri	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
453	KHI-0033	6	Dr. Shakeel Gul Shaikh	MBBS, FCPS (Orthopedics)	\N	\N	Tue, Thu, Sat	2 PM - 5 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
454	KHI-0033	6	Dr. Sadam Hussain	MBBS, FCPS	\N	\N	Mon, Wed, Fri	9 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
455	KHI-0033	19	Dr. Ashok Kumar	MBBS, FCPS (ENT)	\N	\N	Tue, Thu, Sat	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
456	KHI-0033	6	Dr. Safdar Ali	MBBS, FCPS (Orthopaedic)	\N	\N	Tue, Thu, Sat	7 PM - 9 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
457	KHI-0033	6	Dr. Musab Zarar	MBBS, FCPS	\N	\N	Mon, Wed	2 PM - 4 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
458	KHI-0033	6	Dr. Javed Hussain	MBBS, FCPS (Ortho)	\N	\N	Mon, Wed, Fri	7 PM - 9 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
459	KHI-0033	18	Dr. Quratulain Zahid	\N	\N	\N	Tue, Thu, Sat	5 PM - 8 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
460	KHI-0033	1	Dr. M. Danish Iqbal	\N	\N	\N	Mon-Sat	1 PM - 5 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
461	KHI-0033	13	Dr. Rabia Sehar Alvi	MBBS, FCPS	\N	\N	Mon-Sat	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
462	KHI-0033	11	Dr. Muhammad Mansoor	FRCS, FCPS (Urology), FCPS (Surgery)	\N	\N	Mon, Wed, Thu, Fri	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
463	KHI-0033	3	Dr. Shahzad Ahmed Shaikh	\N	\N	\N	Mon, Wed, Fri	5 PM - 7 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
464	KHI-0033	6	Dr. Nazir Ahmed	MBBS, FCPS	\N	\N	Wed, Sat	5 PM - 7 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
465	KHI-0033	9	Dr. Saleem Ahmed	MBBS, DPM	\N	\N	Sat	5 PM - 7 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
466	KHI-0033	36	Dr. Maria Zahid	BDS, RDS	\N	\N	Mon-Sat	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
467	KHI-0033	36	Dr. Syed Ahsan Ali	BDS, RDS	\N	\N	Mon-Sat	2:30 PM - 5 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
468	KHI-0033	4	Dr. Junaid Rabbani	MBBS, D-Derma	\N	\N	Mon-Sat	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
469	KHI-0033	4	Dr. Rukhsana Tariq	MBBS, MCPS	\N	\N	Mon, Wed, Thu	2 PM - 3:30 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
470	KHI-0033	19	Dr. Nand Lal	MBBS, DLO	\N	\N	Mon, Wed, Sat	4 PM - 5:30 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
471	KHI-0033	5	Dr. Waqar Uddin	MBBS, MD	\N	\N	Sat	10 AM - 12 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
472	KHI-0033	5	Dr. Manzoor Hussain	MBBS, FCPS	\N	\N	Mon, Wed, Thu, Fri	4 PM - 6 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
473	KHI-0033	5	Dr. Farhan Haleem	MBBS, FCPS	\N	\N	Tue, Thu, Sat	6 PM - 8 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
474	KHI-0033	195	Dr. Habib Mustafa	MBBS, MCPS, FCPS	\N	\N	Tue, Thu, Sat	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
475	KHI-0033	195	Dr. Sumera Nawaz	MBBS, MCPS, MD	\N	\N	Mon-Fri	3 PM - 5 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
476	KHI-0033	18	Dr. Rafia Saleem Ansari	MBBS, MCPS, FCPS	\N	\N	Mon, Wed, Fri, Sat	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
477	KHI-0033	18	Dr. Asma Haque	MBBS, FCPS	\N	\N	Tue, Wed, Thu, Sat	10 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
478	KHI-0033	18	Dr. Sareeka Rathore	MBBS, MCPS, FCPS	\N	\N	Mon, Tue, Thu, Fri	1 PM - 4 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
479	KHI-0033	18	Dr. Syeda Najmusahar	MBBS, FCPS	\N	\N	Mon, Wed, Fri	5 PM - 7 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
480	KHI-0033	2	Dr. Shakil Ahmed	MBBS, DSN, MD	\N	\N	Mon-Sat	10 AM - 12:30 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
481	KHI-0033	6	Dr. Irfan Ashraf	MBBS, FCPS	\N	\N	Tue, Thu, Sat	11 AM - 2 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
482	KHI-0033	6	Dr. Vikash Kumar	MBBS, FCPS	\N	\N	Tue, Thu, Sat	5 PM - 7 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
483	KHI-0033	53	Dr. Arif Jamil	MBBS, MCPS	\N	\N	Mon-Sat	9:30 AM - 1:30 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
484	KHI-0033	7	Dr. Usha Khatri	MBBS, DCH	\N	\N	Mon-Sat	2 PM - 6 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
485	KHI-0033	57	Dr. Nasir Uddin Khan	MBBS, FCPS	\N	\N	Wed, Sat	1 PM - 3 PM	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	Pending Review	f
486	KHI-0066	53	Dr. Erum Salim	MBBS, MCPS, FCPS	\N	\N	\N	\N	https://lab.ziauddinhospital.com/clifton-campus-pathalogists.php	Pending Review	f
487	KHI-0066	53	Dr. Sehrish Khurshid	MBBS, FCPS	\N	\N	\N	\N	https://lab.ziauddinhospital.com/clifton-campus-pathalogists.php	Pending Review	f
488	KHI-0066	53	Dr. Asad Diwan	MBBS, FCPS	\N	\N	\N	\N	https://lab.ziauddinhospital.com/clifton-campus-pathalogists.php	Pending Review	f
489	KHI-0035	53	Dr. Bisma Ahmed Soomro	MBBS, MCPS	\N	\N	\N	\N	https://lab.ziauddinhospital.com/keamari-campus-pathalogists.php	Pending Review	f
490	KHI-0035	53	Dr. Haresh Kumar	MBBS, MPHIL	\N	\N	\N	\N	https://lab.ziauddinhospital.com/keamari-campus-pathalogists.php	Pending Review	f
491	KHI-0057	3	Dr. Bilal Jamil	Fellowship in Medicine (CPSP); fellowship in Nephrology	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
492	KHI-0057	11	Dr. Sherjeel Saulat	MBBS; DLU; FEAPU	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
493	KHI-0057	3	Dr. Asif Mehdi	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
494	KHI-0057	3	Dr. Kulsoom	MBBS	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
495	KHI-0057	376	Dr. Lubna Razzak	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
496	KHI-0057	11	Dr. Jehanzeb Shaikh	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
497	KHI-0057	3	Dr. Ameen Zubair	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
498	KHI-0057	11	Dr. Dur-e-Ameen	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
499	KHI-0057	173	Dr. Ayesha Ilyas	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
500	KHI-0057	12	Dr. Wajid Ali	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
501	KHI-0057	2	Dr. Asad Akram Faruqi	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
502	KHI-0057	15	Dr. Mirza Arshad Beg	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
503	KHI-0057	5	Dr. Muhammad Danish	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
504	KHI-0057	8	Dr. Amir Maqbool	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
505	KHI-0057	13	Dr. Ibrahim Ali Khan	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
506	KHI-0057	3	Dr. Tahir Ilyas	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
507	KHI-0057	3	Dr. Sadaf Asim	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
508	KHI-0057	373	Dr. Hana Arbab	\N	\N	\N	\N	\N	https://tabbakidney.org/our-doctors/	Pending Review	f
509	KHI-0052	15	Dr. Abid Jamal	MBBS; Diplomate American Board of Surgery	\N	2000.00	Tuesday, Thursday, Saturday	Tue/Thu 2–4 PM; Sat 10 AM–12 PM	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	f
510	KHI-0052	15	Dr. Syed Muhammad Raza	MBBS; FCPS General Surgery; FCPS transplant and HPB surgery	\N	2000.00	\N	\N	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	f
511	KHI-0052	15	Dr. Humaid Ahmad	MBBS; MCPS; MRCS; FCPS Surgery	\N	2000.00	Monday, Wednesday, Friday	3–4 PM	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	f
512	KHI-0052	21	Dr. Mehwish Mooghal	MBBS; FCPS General Surgery; FCPS Oncoplastic Breast Surgery; FEBS	\N	2000.00	Monday, Wednesday, Saturday	11 AM–1 PM	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	f
513	KHI-0052	374	Dr. Hassan Ahmed	FCPS Surgery; FCPS Surgical Oncology	\N	2000.00	Wednesday, Saturday	2–4 PM	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	f
514	KHI-0052	15	Dr. Asad Ali	\N	\N	2000.00	Tuesday	1–3 PM	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	f
515	KHI-0052	371	Dr. Yumna Ahmed	MBBS; FCPS	\N	2000.00	Thursday	4–5 PM	https://thecancerfoundation.pk/radiation-oncology/	Pending Review	f
516	KHI-0052	371	Dr. Fatima Shaukat	MBBS; FCPS	\N	2000.00	Thursday	4–5 PM	https://thecancerfoundation.pk/radiation-oncology/	Pending Review	f
517	KHI-0008	23	Dr. Aijaz Ahmed	MBBS	\N	\N	\N	\N	https://oladoc.com/pakistan/Karachi/h/darul-sehat/473	Pending Review	f
518	KHI-0008	4	Dr. Nosheen Waheed	MBBS; D.Derm	\N	\N	\N	\N	https://oladoc.com/pakistan/Karachi/h/darul-sehat/473	Pending Review	f
519	KHI-0008	8	Dr. Fawad Qureshi	MBBS; FCPS	\N	\N	\N	\N	https://oladoc.com/pakistan/Karachi/h/darul-sehat/473	Pending Review	f
520	KHI-0008	11	Dr. Feroz Ahmed Mahar	MBBS; MS Urology	\N	\N	\N	\N	https://oladoc.com/pakistan/Karachi/h/darul-sehat/473	Pending Review	f
521	KHI-0008	18	Dr. Paras Ali	MBBS; FCPS	\N	\N	\N	\N	https://oladoc.com/pakistan/Karachi/h/darul-sehat/473	Pending Review	f
522	KHI-0008	4	Dr. S. Mahanum Ali	MBBS; MCPS Dermatology	\N	\N	\N	\N	https://oladoc.com/pakistan/Karachi/h/darul-sehat/473	Pending Review	f
523	KHI-0018	15	Dr. Khursheed Ahmed Samo	MBBS, FCPS, MRCPS (Glasgow)	\N	\N	\N	\N	https://www.duhs.edu.pk/dow-university-hospital/	Pending Review	f
524	KHI-0019	10	Dr. Imran Hussain	\N	\N	\N	Monday, Thursday, Saturday	Monday: 11 AM-3 PM; Thursday: 11 AM-4 PM; Saturday: 11 AM-4 PM	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	f
525	KHI-0019	10	Dr. Adil Aslam	\N	\N	\N	Tuesday, Wednesday, Thursday, Saturday	Tuesday: 6 PM-8 PM; Wednesday: 6 PM-9 PM; Thursday: 6 PM-8 PM; Saturday: 6 PM-8 PM	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	f
526	KHI-0019	457	Dr. Abdur Rehman	\N	\N	\N	Friday	Friday: 7 PM-9 PM	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	f
527	KHI-0019	10	Dr. Irshad Hussain	\N	\N	\N	Monday, Tuesday, Wednesday, Thursday, Friday, Saturday	Monday: 9 AM-9 PM; Tuesday: 9 AM-4 PM; Wednesday: 9 AM-9 PM; Thursday: 9 AM-4 PM; Friday: 9 AM-4 PM; Saturday: 9 AM-4 PM	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	f
528	KHI-0019	10	Dr. Sikandar Shamsi	\N	\N	\N	Monday, Tuesday, Wednesday, Thursday, Friday, Saturday	Monday: 10 AM-4 PM; Tuesday: 10 AM-4 PM; Wednesday: 10 AM-4 PM; Thursday: 3 PM-4 PM; Friday: 10 AM-4 PM; Saturday: 10 AM-4 PM	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	f
529	KHI-0019	12	Dr. A. Asad	\N	\N	\N	Tuesday, Thursday, Saturday	Tuesday: 4 PM-5 PM; Thursday: 4 PM-5 PM; Saturday: 4 PM-5 PM	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	f
530	KHI-0019	10	Dr. Jamshed Ahmed	\N	\N	\N	Monday, Friday, Saturday	Monday: 5 PM-10 PM; Friday: 5 PM-10 PM; Saturday: 7 PM-10 PM	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	f
531	KHI-0019	19	Dr. M. Ali Khan	\N	\N	\N	Monday, Tuesday, Wednesday, Thursday, Friday	Monday: 6 PM-8 PM; Tuesday: 6 PM-8 PM; Wednesday: 6 PM-8 PM; Thursday: 6 PM-8 PM; Friday: 6 PM-8 PM	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	f
532	KHI-0019	36	Dr. Yusra Kalam	\N	\N	\N	Monday, Tuesday, Wednesday, Thursday, Friday, Saturday	Monday: 10 AM-4:30 PM; Tuesday: 10 AM-4:30 PM; Wednesday: 10 AM-4:30 PM; Thursday: 10 AM-4:30 PM; Friday: 10 AM-4:30 PM; Saturday: 10 AM-4:30 PM	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	f
533	KHI-0019	36	Dr. Sania Dur Muhammad	\N	\N	\N	Monday, Tuesday, Wednesday, Thursday, Friday, Saturday	Monday: 5 PM-10 PM; Tuesday: 5 PM-10 PM; Wednesday: 5 PM-10 PM; Thursday: 5 PM-10 PM; Friday: 5 PM-10 PM; Saturday: 5 PM-10 PM	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	f
534	KHI-0019	10	Dr. Nisar Ahmed	\N	\N	\N	Tuesday, Thursday, Friday	Tuesday: 4:30 PM-9 PM; Thursday: 4:30 PM-9 PM; Friday: 4:30 PM-9 PM	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	f
535	KHI-0021	472	Dr. Naseem Ahmed	MBBS, FRCOG	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
536	KHI-0021	472	Dr. Nighat Khalid	MBBS, DGO, MCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
537	KHI-0021	472	Dr. Parveen Azam	MBBS, MCPS, FICS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
538	KHI-0021	472	Dr. Rumina Tabbasum	MBBS, MCPS, FCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
539	KHI-0021	472	Dr. Samina Amin Baqi	MBBS, MCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
540	KHI-0021	472	Dr. Subhana Tayyab	MBBS, MCPS, FCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
541	KHI-0021	472	Dr. Rahila Imtiaz	MBBS, MCPS, FCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
542	KHI-0021	117	Dr. Ikram ul Haq	MBBS, Dip Card	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
543	KHI-0021	117	Dr. K.U. Makki	MBBS, MCPS, FCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
544	KHI-0021	15	Dr. Abdul Khalique	MBBS, FCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
545	KHI-0021	15	Dr. Qamar Baloch	MBBS, FCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
546	KHI-0021	15	Dr. Zahid Ali	MBBS, FCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
547	KHI-0021	15	Dr. Samreena	MBBS, MRCS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
548	KHI-0021	477	Dr. Muhammad Anwar	MBBS, FCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
549	KHI-0021	477	Dr. Naima	MBBS, FCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
550	KHI-0021	17	Dr. Syed Maroof Hashmi	MBBS, MCPS, MRCS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
551	KHI-0021	17	Dr. Shazia Khalid Jatoi	MBBS, FCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
552	KHI-0021	3	Dr. Waqar Hussain Kazmi	MD, MS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
553	KHI-0021	6	Dr. Ucksy Mallick	MBBS, MPA, DSM (BRD), DDC CRA	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
554	KHI-0021	6	Dr. A.A. Kamal	MBBS, MCPS, FICS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
555	KHI-0021	6	Dr. Ghulam Mustafa	MBBS, FCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
556	KHI-0021	6	Dr. Sajid Khan	D.Ortho, FICS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
557	KHI-0021	5	Dr. Abdul Sattar	MBBS, FMCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
558	KHI-0021	19	Dr. Qaiser Sajjad	MBBS, DLO, FICS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
559	KHI-0021	19	Dr. Tarique Zahid Khan	MBBS, DLO, FICS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
560	KHI-0021	1	Dr. Zia Yaqoob	MD, FACC	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
561	KHI-0021	7	Dr. Waqar Hussain	MBBS, MRCPCH-1	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
562	KHI-0021	7	Dr. Farida Qureshi	MBBS, DCH	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
563	KHI-0021	7	Dr. Afzal Yousuf Memon	MBBS, DCH	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
564	KHI-0021	7	Dr. Shaheen Tabassum	\N	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
565	KHI-0021	13	Dr. Abdul Aziz	MBBS, MCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
566	KHI-0021	13	Dr. Asif Naseem	MBBS, MCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
567	KHI-0021	10	Dr. Muhammad Kashif	MBBS, MRCS, FCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
568	KHI-0021	4	Dr. Misbah ur Rehman	MBBS, MCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
569	KHI-0021	4	Dr. Hina Omer	MBBS, MCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
570	KHI-0021	4	Dr. M. Athar Khan	MBBS, DDV	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
571	KHI-0021	9	Dr. Ayaz Padela	MBBS, MCPS	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
572	KHI-0021	36	Dr. Ashar Afaq	\N	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
573	KHI-0021	36	Dr. Jaffar	\N	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
574	KHI-0021	186	Dr. Saima Amber	BSPT	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
575	KHI-0021	186	Dr. Anum	\N	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
576	KHI-0021	186	Dr. Azhar Shah	\N	\N	\N	\N	\N	https://amh.com.pk/consultant.html	Pending Review	f
577	KHI-0034	19	Dr. Aftab Ahmed Memon	MBBS, DLO, FICS	38	5000.00	\N	\N	https://oladoc.com/pakistan/karachi/h/park-lane/304	Pending Review	f
578	KHI-0034	57	Dr. Nasreen Siddiqui	MHPE, Diploma in Aesthetic Medicine, MBBS, FCPS (Surgery), FCPS (Plastic Surgery)	35	5000.00	\N	\N	https://oladoc.com/pakistan/karachi/h/park-lane/304	Pending Review	f
579	KHI-0034	36	Dr. Musadaq Ashraf Arain	BDS	30	2500.00	\N	\N	https://oladoc.com/pakistan/karachi/h/park-lane/304	Pending Review	f
580	KHI-0034	5	Dr. Sami Khan	MBBS, FACP (Medicine), Dip. (Medicine)	28	4000.00	\N	\N	https://oladoc.com/pakistan/karachi/h/park-lane/304	Pending Review	f
581	KHI-0034	10	Dr. M. Saeed Iqbal	MBBS, FCPS (Ophthalmology), FRCS (UK)	26	3000.00	\N	\N	https://oladoc.com/pakistan/karachi/h/park-lane/304	Pending Review	f
582	KHI-0034	472	Dr. Nasreen Fatima	MBBS, FCPS	22	2500.00	\N	\N	https://oladoc.com/pakistan/karachi/h/park-lane/304	Pending Review	f
583	KHI-0034	472	Dr. Rabail Qureshi	MBBS, FCPS	18	2500.00	\N	\N	https://oladoc.com/pakistan/karachi/h/park-lane/304	Pending Review	f
584	KHI-0034	9	Dr. Ayesha Uquaily	MBBS (Dow), FCPS (Pak), MRCPsych (London)	18	6500.00	\N	\N	https://oladoc.com/pakistan/karachi/h/park-lane/304	Pending Review	f
585	KHI-0034	19	Dr. S.M. Hammad Raza	MBBS, DLO	17	2500.00	\N	\N	https://oladoc.com/pakistan/karachi/h/park-lane/304	Pending Review	f
586	KHI-0034	472	Dr. Ayesha Mushtaq	MBBS, FCPS	17	3000.00	\N	\N	https://oladoc.com/pakistan/karachi/h/park-lane/304	Pending Review	f
596	KHI-0087	484	Dr. Sumaira (RMO)	\N	\N	\N	\N	\N	https://oladoc.com/pakistan/karachi/h/abdus-samad-memorial-hospital/1890	Pending Review	f
597	KHI-0087	484	Dr. Ghazala (RMO)	\N	\N	\N	\N	\N	https://oladoc.com/pakistan/karachi/h/abdus-samad-memorial-hospital/1890	Pending Review	f
145	KHI-0075	29	Dr. Muhammad Imran Khan	MBBS, FCPS (Plastic Surgery)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
158	KHI-0075	30	Dr. Muhammad Yousuf Shaikh	MBBS, FCPS (Neurosurgery)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
46	KHI-0075	23	Dr. Rabeeya Saeed	MBBS, FCPS, MRCGP [INT], PGD (HCM)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
65	KHI-0075	5	Dr. Kiran Bajaj	MBBS, FCPS (Gastroenterology)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
172	KHI-0075	11	Dr. Adnan Munir Khawaja	MBBS, MCPS, FCPS (Urology), FECSM, Fellowship in Andrology & Prosthetic Urology (Spain)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
589	KHI-0087	486	Dr. Amna Tariq	MBBS, MCPS (Gynecology and Obstetrics)	6	600.00	Wednesday, Thursday	3:30 PM-6:00 PM	https://aas.org.pk/doctors/	Pending Review	f
591	KHI-0087	488	Dr. Beenish Shariq	MBBS, FCPS	20	1000.00	Monday-Saturday	10:00 AM-1:00 PM	https://aas.org.pk/doctors/	Pending Review	f
588	KHI-0087	\N	Dr. Erum Rashid	MBBS, MCS, FCPS	\N	\N	Monday, Wednesday, Saturday	Monday 4:00 PM-6:00 PM; Wednesday 11:00 AM-2:00 PM; Saturday 11:00 AM-2:00 PM	https://aas.org.pk/doctors/	Pending Review	f
590	KHI-0087	\N	Dr. Farhan Ahmed	MBBS	\N	\N	Monday-Saturday	5:30 PM-7:30 PM	https://aas.org.pk/doctors/	Pending Review	f
595	KHI-0087	484	Dr. Gohar Afsar	MBBS	\N	\N	Monday-Saturday	2:30 PM-8:00 PM	https://oladoc.com/pakistan/karachi/h/abdus-samad-memorial-hospital/1890	Pending Review	f
594	KHI-0087	485	Dr. Marij Faridi	MBBS, FCPS	\N	\N	\N	\N	https://aas.org.pk/doctors/	Pending Review	f
592	KHI-0087	489	Dr. Mehar Masood	MBBS, FCPS	\N	\N	Monday, Tuesday, Thursday	11:00 AM-1:30 PM	https://aas.org.pk/doctors/	Pending Review	f
587	KHI-0087	\N	Dr. Rehana Javed	MBBS	\N	\N	Tuesday, Friday	3:00 PM-6:30 PM	https://aas.org.pk/doctors/	Pending Review	f
593	KHI-0087	487	Dr. Tanveer Iftikhar	MBBS, MCPS	\N	\N	Tuesday, Thursday, Friday, Saturday	Tuesday 10:00 AM-2:00 PM; Thursday 10:00 AM-2:00 PM; Friday 10:00 AM-2:00 PM; Saturday 5:00 PM-7:00 PM	https://aas.org.pk/doctors/	Pending Review	f
140	KHI-0075	29	Dr. Afaq Saleem Siddiqui	FCPS	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
44	KHI-0075	19	Dr. Ahmad Nawaz	MCPS, FCPS	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
96	KHI-0075	18	Dr. Aisha Taj	MBBS, FCPS, F. MAS (India), D. MAS (India), Diploma of Laparoscopic Surgery (Germany), Advanced Laparoscopic Course (Dubai)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
40	KHI-0075	12	Dr. Ali Asghar	MBBS, MRCP (UK), FACE (USA), FRCP (Edin)	\N	\N	\N	\N	https://www.lnh.edu.pk/schedule/opdschedule	Pending Review	f
\.


--
-- TOC entry 6264 (class 0 OID 18069)
-- Dependencies: 273
-- Data for Name: doctor_schedule; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.doctor_schedule (schedule_id, doctor_id, day_name, timings, venue, source_url, verification_status, collected_at) FROM stdin;
1	21	Saturday	05:00 pm - 07:00 pm	Cardiac OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
2	21	Friday	02:00 pm - 04:30 pm	Cardiac OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
3	21	Wednesday	09:00 am - 01:00 pm	Cardiac OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
4	21	Tuesday	02:00 pm - 04:30 pm	Cardiac OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
5	21	Monday	09:00 am - 01:00 pm	Cardiac OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
6	24	Friday	09:00 am - 01:00 pm	Chest Medicine OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
7	24	Wednesday	02:00 pm - 04:00 pm	Chest Medicine OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
8	24	Tuesday	04:00 pm - 06:00 pm	Chest Medicine OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
9	24	Monday	02:00 pm - 04:30 pm	Chest Medicine OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
10	24	Monday	09:00 am - 01:00 pm	Chest Medicine OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
11	80	Thursday	02:00 pm - 04:30 pm	MEDICAL I OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
12	80	Thursday	09:00 am - 01:00 pm	MEDICAL I OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
13	80	Monday	02:00 pm - 04:30 pm	MEDICAL I OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
14	80	Monday	09:00 am - 01:00 pm	MEDICAL I OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
15	94	Friday	09:00 am - 01:00 pm	Neurology OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
16	94	Thursday	02:00 pm - 04:30 pm	Neurology OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
17	94	Monday	09:00 am - 01:00 pm	Neurology OPD , Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-29 11:58:17.249005+05
18	209	Thursday	4:30 PM - 7:00 PM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-asad-akram-faruqi/	Pending Review	2026-11-29 12:07:54.79794+05
19	209	Monday	4:30 PM - 7:00 PM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-asad-akram-faruqi/	Pending Review	2026-11-29 12:07:54.79794+05
20	209	Wednesday	4:00 PM - 5:00 PM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-asad-akram-faruqi/	Pending Review	2026-11-29 12:07:54.79794+05
21	208	Thursday	4:00 PM - 6:00 PM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-asma-ashique/	Pending Review	2026-11-29 12:07:54.79794+05
22	210	Thursday	5:00 PM - 6:00 PM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-asma-bandhani/	Pending Review	2026-11-29 12:07:54.79794+05
23	210	Tuesday	6:30 PM - 7:20 PM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-asma-bandhani/	Pending Review	2026-11-29 12:07:54.79794+05
24	207	Friday	9:00 AM - 11:00 AM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-bashir-hanif/	Pending Review	2026-11-29 12:07:54.79794+05
25	207	Monday	9:00 AM - 1:00 PM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-bashir-hanif/	Pending Review	2026-11-29 12:07:54.79794+05
26	207	Monday	1:00 PM - 3:00 PM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-bashir-hanif/	Pending Review	2026-11-29 12:07:54.79794+05
27	212	Tuesday	1:00 PM - 4:00 PM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-batool-javed/	Pending Review	2026-11-29 12:07:54.79794+05
28	212	Thursday	1:00 PM - 4:00 PM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-batool-javed/	Pending Review	2026-11-29 12:07:54.79794+05
29	211	Saturday	9:00 AM - 2:00 PM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-m-yaqoob-ahmedani/	Pending Review	2026-11-29 12:07:54.79794+05
30	211	Wednesday	3:00 PM - 5:00 PM	Tabba Heart Institute - F B Area	https://tabbaheart.org/doctors/dr-m-yaqoob-ahmedani/	Pending Review	2026-11-29 12:07:54.79794+05
31	216	Thursday	2:00 PM - 5:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/51b7a939-5109-4b4e-81d5-8479d482727b	Pending Review	2026-11-29 12:07:54.79794+05
32	216	Monday	9:00 AM - 12:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/51b7a939-5109-4b4e-81d5-8479d482727b	Pending Review	2026-11-29 12:07:54.79794+05
33	216	Wednesday	2:00 PM - 4:30 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/51b7a939-5109-4b4e-81d5-8479d482727b	Pending Review	2026-11-29 12:07:54.79794+05
34	216	Saturday	9:30 AM - 12:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/51b7a939-5109-4b4e-81d5-8479d482727b	Pending Review	2026-11-29 12:07:54.79794+05
35	217	Thursday	2:00 PM - 5:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/18b6b249-447f-4273-8f76-cbfddbc14106	Pending Review	2026-11-29 12:07:54.79794+05
36	217	Thursday	5:00 PM - 6:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/18b6b249-447f-4273-8f76-cbfddbc14106	Pending Review	2026-11-29 12:07:54.79794+05
37	217	Saturday	9:00 AM - 12:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/18b6b249-447f-4273-8f76-cbfddbc14106	Pending Review	2026-11-29 12:07:54.79794+05
38	217	Monday	9:00 AM - 12:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/18b6b249-447f-4273-8f76-cbfddbc14106	Pending Review	2026-11-29 12:07:54.79794+05
39	217	Wednesday	2:00 PM - 5:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/18b6b249-447f-4273-8f76-cbfddbc14106	Pending Review	2026-11-29 12:07:54.79794+05
40	217	Wednesday	5:00 PM - 6:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/18b6b249-447f-4273-8f76-cbfddbc14106	Pending Review	2026-11-29 12:07:54.79794+05
41	214	Thursday	5:30 PM - 7:30 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/07586f19-a5be-48f5-83c0-34de89725b9c	Pending Review	2026-11-29 12:07:54.79794+05
42	214	Saturday	2:00 PM - 5:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/07586f19-a5be-48f5-83c0-34de89725b9c	Pending Review	2026-11-29 12:07:54.79794+05
43	215	Saturday	2:00 PM - 5:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/58ce5116-f4c3-41c1-b923-a8272cd2a9a2	Pending Review	2026-11-29 12:07:54.79794+05
44	215	Tuesday	5:00 PM - 7:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/58ce5116-f4c3-41c1-b923-a8272cd2a9a2	Pending Review	2026-11-29 12:07:54.79794+05
45	213	Thursday	11:00 AM - 1:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/bfd9908f-fd53-4203-8b5d-9a764f207bcf	Pending Review	2026-11-29 12:07:54.79794+05
46	213	Monday	2:00 PM - 5:30 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/bfd9908f-fd53-4203-8b5d-9a764f207bcf	Pending Review	2026-11-29 12:07:54.79794+05
47	213	Tuesday	2:00 PM - 5:30 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/bfd9908f-fd53-4203-8b5d-9a764f207bcf	Pending Review	2026-11-29 12:07:54.79794+05
48	213	Friday	5:00 PM - 8:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/bfd9908f-fd53-4203-8b5d-9a764f207bcf	Pending Review	2026-11-29 12:07:54.79794+05
49	218	Wednesday	9:00 AM - 12:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/ce03484f-ac2b-49f0-bfb7-234bf53ba9f1	Pending Review	2026-11-29 12:07:54.79794+05
50	218	Tuesday	2:00 PM - 5:00 PM	AKUH Main Campus - CC Nazerali Walji Building 2nd Floor	https://hospitals.aku.edu/pakistan/doctor/ce03484f-ac2b-49f0-bfb7-234bf53ba9f1	Pending Review	2026-11-29 12:07:54.79794+05
51	206	Thursday	06:00 PM - 07:30 PM	Patel Hospital	https://patel-hospital.org.pk/doctor/dr-muhammad-tariq-farman	Pending Review	2026-11-29 12:07:54.79794+05
52	206	Tuesday	05:00 PM - 07:00 PM	Patel Hospital	https://patel-hospital.org.pk/doctor/dr-muhammad-tariq-farman	Pending Review	2026-11-29 12:07:54.79794+05
53	205	Saturday	06:00 PM - 08:00 PM	Patel Hospital	https://patel-hospital.org.pk/doctor/dr-muhammad-yasir-paracha	Pending Review	2026-11-29 12:07:54.79794+05
54	203	Monday	07:30 PM - 08:30 PM	Patel Hospital	https://patel-hospital.org.pk/doctor/dr-sehran-bhatti	Pending Review	2026-11-29 12:07:54.79794+05
55	203	Wednesday	07:30 PM - 08:30 PM	Patel Hospital	https://patel-hospital.org.pk/doctor/dr-sehran-bhatti	Pending Review	2026-11-29 12:07:54.79794+05
56	204	Monday	05:00 PM - 07:00 PM	Patel Hospital	https://patel-hospital.org.pk/doctor/dr-shamim-siddiqui	Pending Review	2026-11-29 12:07:54.79794+05
57	204	Wednesday	05:00 PM - 07:00 PM	Patel Hospital	https://patel-hospital.org.pk/doctor/dr-shamim-siddiqui	Pending Review	2026-11-29 12:07:54.79794+05
58	378	Monday	9 AM - 4 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
59	378	Thursday	9 AM - 1 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
60	379	Thursday	10 AM - 2 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
61	380	Wednesday	10 AM - 3 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
62	380	Saturday	10 AM - 3 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
63	381	Saturday	2 PM - 4 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
64	382	Saturday	11 AM - 12:30 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
65	383	Tuesday	5 PM - 7:30 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
66	383	Wednesday	5 PM - 7:30 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
67	383	Thursday	5 PM - 7:30 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
68	383	Saturday	5 PM - 7:30 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
69	384	Wednesday	12 PM - 1 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
70	385	Monday	4 PM - 5 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
71	385	Friday	4 PM - 5 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
72	386	Monday	11 AM - 1 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
73	387	Tuesday	3 PM - 5 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
74	387	Thursday	3 PM - 5 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
75	387	Saturday	3 PM - 5 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
76	388	Thursday	3 PM - 4 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
77	388	Friday	3 PM - 4 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
78	389	Monday	4:30 PM - 5:30 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
79	389	Wednesday	4:30 PM - 5:30 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
80	389	Friday	4:30 PM - 5:30 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
81	390	Tuesday	12 PM - 1 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
131	532	Wednesday	10 AM-4:30 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
82	391	Monday	4:30 PM - 6:30 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
83	391	Wednesday	4:30 PM - 6:30 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
84	391	Friday	4:30 PM - 6:30 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
85	392	Monday	12 PM - 2 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
86	392	Tuesday	12 PM - 2 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
87	392	Friday	12 PM - 2 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
88	393	Monday	2 PM - 4 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
89	393	Thursday	2 PM - 4 PM	AKH Kharadar consulting clinics	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	Pending Review	2026-11-29 16:11:18.818289+05
90	509	Thursday	2–4 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	2026-11-29 18:51:21.329541+05
91	509	Saturday	10 AM–12 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	2026-11-29 18:51:21.329541+05
92	509	Tuesday	2–4 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	2026-11-29 18:51:21.329541+05
93	514	Tuesday	1–3 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	2026-11-29 18:51:21.329541+05
94	516	Thursday	4–5 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/radiation-oncology/	Pending Review	2026-11-29 18:51:21.329541+05
95	513	Wednesday	2–4 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	2026-11-29 18:51:21.329541+05
96	513	Saturday	2–4 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	2026-11-29 18:51:21.329541+05
97	511	Monday	3–4 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	2026-11-29 18:51:21.329541+05
98	511	Wednesday	3–4 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	2026-11-29 18:51:21.329541+05
99	511	Friday	3–4 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	2026-11-29 18:51:21.329541+05
100	512	Monday	11 AM–1 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	2026-11-29 18:51:21.329541+05
101	512	Saturday	11 AM–1 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	2026-11-29 18:51:21.329541+05
102	512	Wednesday	11 AM–1 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/general-cancer-surgery/	Pending Review	2026-11-29 18:51:21.329541+05
103	515	Thursday	4–5 PM	Cancer Foundation Hospital	https://thecancerfoundation.pk/radiation-oncology/	Pending Review	2026-11-29 18:51:21.329541+05
104	524	Monday	11 AM-3 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
105	524	Thursday	11 AM-4 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
106	524	Saturday	11 AM-4 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
107	525	Tuesday	6 PM-8 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
108	525	Wednesday	6 PM-9 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
109	525	Thursday	6 PM-8 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
110	525	Saturday	6 PM-8 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
111	528	Monday	10 AM-4 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
112	528	Tuesday	10 AM-4 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
113	528	Wednesday	10 AM-4 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
114	528	Thursday	3 PM-4 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
115	528	Friday	10 AM-4 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
116	528	Saturday	10 AM-4 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
117	534	Tuesday	4:30 PM-9 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
118	534	Thursday	4:30 PM-9 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
119	534	Friday	4:30 PM-9 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
120	530	Monday	5 PM-10 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
121	530	Friday	5 PM-10 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
122	530	Saturday	7 PM-10 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
123	527	Monday	9 AM-9 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
124	527	Tuesday	9 AM-4 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
125	527	Wednesday	9 AM-9 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
126	527	Thursday	9 AM-4 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
127	527	Friday	9 AM-4 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
128	527	Saturday	9 AM-4 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
129	532	Monday	10 AM-4:30 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
130	532	Tuesday	10 AM-4:30 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
132	532	Thursday	10 AM-4:30 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
133	532	Friday	10 AM-4:30 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
134	532	Saturday	10 AM-4:30 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
135	533	Monday	5 PM-10 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
136	533	Tuesday	5 PM-10 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
137	533	Wednesday	5 PM-10 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
138	533	Thursday	5 PM-10 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
139	533	Friday	5 PM-10 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
140	533	Saturday	5 PM-10 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
141	531	Monday	6 PM-8 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
142	531	Tuesday	6 PM-8 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
143	531	Wednesday	6 PM-8 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
144	531	Thursday	6 PM-8 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
145	531	Friday	6 PM-8 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
146	529	Tuesday	4 PM-5 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
147	529	Thursday	4 PM-5 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
148	529	Saturday	4 PM-5 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
149	526	Friday	7 PM-9 PM	Akhtar Eye Hospital	https://www.akhtareye.com.pk/doctors_schedule.html	Pending Review	2026-11-29 20:36:44.810822+05
150	397	Saturday	8 AM–1 PM	Lady Dufferin Hospital	https://ladydufferinhospital.org/our-doctors/	Pending Review	2026-11-29 23:43:43.241443+05
151	414	Wednesday	9 AM–noon	Lady Dufferin Hospital	https://ladydufferinhospital.org/our-doctors/	Pending Review	2026-11-29 23:43:43.241443+05
152	403	Wednesday	8 AM–1 PM	Lady Dufferin Hospital	https://ladydufferinhospital.org/our-doctors/	Pending Review	2026-11-29 23:43:43.241443+05
153	417	Tuesday	10 AM–noon	Lady Dufferin Hospital	https://ladydufferinhospital.org/our-doctors/	Pending Review	2026-11-29 23:43:43.241443+05
154	395	Friday	8 AM–1 PM	Lady Dufferin Hospital	https://ladydufferinhospital.org/our-doctors/	Pending Review	2026-11-29 23:43:43.241443+05
155	19	Thursday	02:00 PM - 04:30 PM	Cardiac OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
156	19	Tuesday	05:00 PM - 09:00 PM	Cardiac OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
157	19	Wednesday	05:00 PM - 09:00 PM	Cardiac OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
158	21	Friday	02:00 PM - 04:30 PM	Cardiac OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
159	21	Monday	09:00 AM - 01:00 PM	Cardiac OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
160	21	Saturday	05:00 PM - 07:00 PM	Cardiac OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
161	21	Tuesday	02:00 PM - 04:30 PM	Cardiac OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
162	21	Wednesday	09:00 AM - 01:00 PM	Cardiac OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
163	24	Friday	09:00 AM - 01:00 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
164	24	Monday	02:00 PM - 04:30 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
165	24	Monday	09:00 AM - 01:00 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
166	24	Tuesday	04:00 PM - 06:00 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
167	24	Wednesday	02:00 PM - 04:00 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
168	25	Friday	02:00 PM - 04:30 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
169	25	Friday	09:00 AM - 01:00 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
170	25	Saturday	02:00 PM - 04:30 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
171	25	Wednesday	09:00 AM - 01:00 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
172	26	Saturday	09:00 AM - 01:00 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
173	26	Thursday	02:00 PM - 04:30 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
174	26	Tuesday	02:00 PM - 04:30 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
175	26	Tuesday	09:00 AM - 01:00 PM	Chest Medicine OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
176	61	Monday	04:00 PM - 06:00 PM	Gastro OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
177	61	Monday	09:00 AM - 01:00 PM	Gastro OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
178	61	Thursday	02:00 PM - 04:30 PM	Gastro OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
179	61	Thursday	04:31 PM - 06:00 PM	Gastro OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
180	61	Thursday	09:00 AM - 01:00 PM	Gastro OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
181	61	Wednesday	02:00 PM - 04:30 PM	Gastro OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
182	65	Friday	04:30 PM - 06:30 PM	Gastroenterology Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/kiran-bajaj	Pending Review	2026-11-30 01:24:41.742706+05
183	65	Monday	04:30 PM - 06:30 PM	Gastroenterology Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/kiran-bajaj	Pending Review	2026-11-30 01:24:41.742706+05
184	65	Thursday	06:00 PM - 07:00 PM	Gastroenterology Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/kiran-bajaj	Pending Review	2026-11-30 01:24:41.742706+05
185	65	Tuesday	04:30 PM - 06:30 PM	Gastroenterology Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/kiran-bajaj	Pending Review	2026-11-30 01:24:41.742706+05
186	65	Wednesday	06:00 PM - 07:00 PM	Gastroenterology Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/kiran-bajaj	Pending Review	2026-11-30 01:24:41.742706+05
187	95	Monday	02:30 PM - 05:30 PM	Gynae OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
188	95	Thursday	02:30 PM - 05:30 PM	Gynae OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
189	98	Monday	02:00 PM - 04:30 PM	Gynae OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
190	98	Thursday	02:00 PM - 04:30 PM	Gynae OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
191	151	Monday	09:00 AM - 01:00 PM	Rheumatology OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
192	151	Thursday	09:00 AM - 01:00 PM	Rheumatology OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
193	151	Tuesday	09:00 AM - 01:00 PM	Rheumatology OPD, Liaquat National Hospital	https://www.lnh.edu.pk/schedule/opdschedule?display=True	Pending Review	2026-11-30 01:24:41.742706+05
194	172	Thursday	04:30 PM - 06:00 PM	Urology Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/adnan-munir-khawaja	Pending Review	2026-11-30 01:24:41.742706+05
195	172	Tuesday	04:30 PM - 06:00 PM	Urology Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/adnan-munir-khawaja	Pending Review	2026-11-30 01:24:41.742706+05
196	587	Friday	03:00 PM - 06:30 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
197	587	Tuesday	03:00 PM - 06:30 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
198	588	Monday	04:00 PM - 06:00 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
199	588	Saturday	11:00 AM - 02:00 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
200	588	Wednesday	11:00 AM - 02:00 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
201	589	Thursday	03:30 PM - 06:00 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
202	589	Wednesday	03:30 PM - 06:00 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
203	590	Friday	05:30 PM - 07:30 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
204	590	Monday	05:30 PM - 07:30 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
205	590	Saturday	05:30 PM - 07:30 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
206	590	Thursday	05:30 PM - 07:30 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
207	590	Tuesday	05:30 PM - 07:30 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
208	590	Wednesday	05:30 PM - 07:30 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
209	592	Monday	11:00 AM - 01:30 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
210	592	Thursday	11:00 AM - 01:30 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
211	592	Tuesday	11:00 AM - 01:30 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
212	593	Friday	10:00 AM - 02:00 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
213	593	Saturday	05:00 PM - 07:00 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
214	593	Thursday	10:00 AM - 02:00 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
215	593	Tuesday	10:00 AM - 02:00 PM	Abdus Samad Memorial Hospital	https://aas.org.pk/team/doctor-details/	Pending Review	2026-11-30 01:24:41.742706+05
216	40	Friday	02:00 PM - 04:30 PM	Diabetes & Endocrine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/ali-asghar	Pending Review	2026-11-30 02:19:24.310769+05
217	40	Saturday	09:00 AM - 01:00 PM	Diabetes & Endocrine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/ali-asghar	Pending Review	2026-11-30 02:19:24.310769+05
218	40	Tuesday	02:00 PM - 04:30 PM	Diabetes & Endocrine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/ali-asghar	Pending Review	2026-11-30 02:19:24.310769+05
219	40	Wednesday	09:00 AM - 01:00 PM	Diabetes & Endocrine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/ali-asghar	Pending Review	2026-11-30 02:19:24.310769+05
220	44	Friday	08:00 AM - 12:00 PM	ENT Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/ahmed-nawaz	Pending Review	2026-11-30 02:19:24.310769+05
221	44	Monday	02:30 PM - 04:29 PM	ENT Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/ahmed-nawaz	Pending Review	2026-11-30 02:19:24.310769+05
222	44	Thursday	08:00 AM - 12:00 PM	ENT Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/ahmed-nawaz	Pending Review	2026-11-30 02:19:24.310769+05
223	44	Tuesday	02:30 PM - 04:29 PM	ENT Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/ahmed-nawaz	Pending Review	2026-11-30 02:19:24.310769+05
224	44	Tuesday	04:30 PM - 06:30 PM	ENT Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/ahmed-nawaz	Pending Review	2026-11-30 02:19:24.310769+05
225	96	Friday	04:30 PM - 06:00 PM	Gynaecology & Obstetrics Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/aisha-taj	Pending Review	2026-11-30 02:19:24.310769+05
226	96	Friday	09:00 AM - 01:00 PM	Gynaecology & Obstetrics Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/aisha-taj	Pending Review	2026-11-30 02:19:24.310769+05
227	96	Saturday	02:00 PM - 04:30 PM	Gynaecology & Obstetrics Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/aisha-taj	Pending Review	2026-11-30 02:19:24.310769+05
228	96	Tuesday	09:00 AM - 01:00 PM	Gynaecology & Obstetrics Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/aisha-taj	Pending Review	2026-11-30 02:19:24.310769+05
229	96	Wednesday	02:00 PM - 04:30 PM	Gynaecology & Obstetrics Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/aisha-taj	Pending Review	2026-11-30 02:19:24.310769+05
230	123	Sunday	12:00 PM - 02:00 PM	Orthopaedics Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/Abdul-Rafay-Qazi	Pending Review	2026-11-30 02:19:24.310769+05
231	140	Friday	02:00 PM - 04:30 PM	Plastic Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/afaq-saleem-siddiqui	Pending Review	2026-11-30 02:19:24.310769+05
232	140	Saturday	02:00 PM - 04:30 PM	Plastic Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/afaq-saleem-siddiqui	Pending Review	2026-11-30 02:19:24.310769+05
233	140	Saturday	09:00 AM - 01:00 PM	Plastic Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/afaq-saleem-siddiqui	Pending Review	2026-11-30 02:19:24.310769+05
234	140	Tuesday	02:00 PM - 04:30 PM	Plastic Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/afaq-saleem-siddiqui	Pending Review	2026-11-30 02:19:24.310769+05
235	154	Sunday	03:00 PM - 04:00 PM	Neuro Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/afifa-afsar	Pending Review	2026-11-30 02:19:24.310769+05
236	13	Saturday	05:00 PM - 07:00 PM	Breast Disease Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/qurat-ul-ain-ali	Pending Review	2026-11-30 02:42:08.468716+05
237	13	Sunday	10:00 AM - 01:00 PM	Breast Disease Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/qurat-ul-ain-ali	Pending Review	2026-11-30 02:42:08.468716+05
238	13	Wednesday	05:00 PM - 07:00 PM	Breast Disease Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/qurat-ul-ain-ali	Pending Review	2026-11-30 02:42:08.468716+05
239	46	Friday	11:00 AM - 01:00 PM	Family Medicine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/Rabeeya-Saeed	Pending Review	2026-11-30 02:42:08.468716+05
240	46	Monday	09:00 AM - 01:00 PM	Family Medicine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/Rabeeya-Saeed	Pending Review	2026-11-30 02:42:08.468716+05
241	46	Tuesday	09:00 AM - 01:00 PM	Family Medicine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/Rabeeya-Saeed	Pending Review	2026-11-30 02:42:08.468716+05
242	46	Wednesday	11:00 AM - 01:00 PM	Family Medicine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/Rabeeya-Saeed	Pending Review	2026-11-30 02:42:08.468716+05
243	66	Friday	02:00 PM - 04:30 PM	General Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/faisal-siddiqui	Pending Review	2026-11-30 02:42:08.468716+05
244	66	Monday	09:00 AM - 01:00 PM	General Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/faisal-siddiqui	Pending Review	2026-11-30 02:42:08.468716+05
245	66	Thursday	05:00 PM - 07:00 PM	General Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/faisal-siddiqui	Pending Review	2026-11-30 02:42:08.468716+05
246	66	Thursday	09:00 AM - 01:00 PM	General Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/faisal-siddiqui	Pending Review	2026-11-30 02:42:08.468716+05
247	124	Friday	09:00 AM - 01:00 PM	Paeds Cardiology Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/abdul-ahad	Pending Review	2026-11-30 02:42:08.468716+05
248	124	Monday	02:00 PM - 04:30 PM	Paeds Cardiology Speciality Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/abdul-ahad	Pending Review	2026-11-30 02:42:08.468716+05
249	124	Tuesday	04:30 PM - 06:00 PM	Paeds Cardiology Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/abdul-ahad	Pending Review	2026-11-30 02:42:08.468716+05
250	145	Saturday	06:30 PM - 08:00 PM	Plastic Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/muhammad-imran-khan	Pending Review	2026-11-30 02:42:08.468716+05
251	145	Thursday	06:30 PM - 08:00 PM	Plastic Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/muhammad-imran-khan	Pending Review	2026-11-30 02:42:08.468716+05
252	158	Friday	05:00 PM - 07:00 PM	Neuro Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/Muhammad-Yousuf-Shaikh	Pending Review	2026-11-30 02:42:08.468716+05
253	158	Monday	03:00 PM - 05:00 PM	Neuro Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/Muhammad-Yousuf-Shaikh	Pending Review	2026-11-30 02:42:08.468716+05
254	158	Wednesday	03:00 PM - 05:00 PM	Neuro Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/Muhammad-Yousuf-Shaikh	Pending Review	2026-11-30 02:42:08.468716+05
293	70	Thursday	05:00 PM - 07:00 PM	General Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/ayisha-kanwal	Pending Review	2026-11-30 02:45:08.937895+05
294	70	Tuesday	07:00 PM - 09:00 PM	General Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/ayisha-kanwal	Pending Review	2026-11-30 02:45:08.937895+05
295	70	Sunday	03:00 PM - 05:00 PM	General Surgery Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/ayisha-kanwal	Pending Review	2026-11-30 02:45:08.937895+05
296	48	Wednesday	09:00 AM - 01:00 PM	Family Medicine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/Noor-e-Sahar	Pending Review	2026-11-30 02:45:08.937895+05
297	48	Saturday	09:00 AM - 01:00 PM	Family Medicine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/Noor-e-Sahar	Pending Review	2026-11-30 02:45:08.937895+05
298	48	Friday	11:00 AM - 01:00 PM	Specialized Adolescent Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/b0375623-36ac-4bd2-8a2e-159007ea4138	Pending Review	2026-11-30 02:45:08.937895+05
299	48	Wednesday	02:00 PM - 05:00 PM	Palliative Care Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/b0375623-36ac-4bd2-8a2e-159007ea4138	Pending Review	2026-11-30 02:45:08.937895+05
300	41	Monday	02:00 PM - 04:30 PM	Diabetes & Endocrine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/muhammad-owais-rashid	Pending Review	2026-11-30 02:45:08.937895+05
301	41	Tuesday	09:00 AM - 01:00 PM	Diabetes & Endocrine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/muhammad-owais-rashid	Pending Review	2026-11-30 02:45:08.937895+05
302	41	Wednesday	02:00 PM - 04:30 PM	Diabetes & Endocrine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/muhammad-owais-rashid	Pending Review	2026-11-30 02:45:08.937895+05
303	41	Thursday	09:00 AM - 01:00 PM	Diabetes & Endocrine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/muhammad-owais-rashid	Pending Review	2026-11-30 02:45:08.937895+05
304	41	Saturday	03:00 PM - 05:00 PM	Specialized Endocrine Clinic, Liaquat National Hospital	https://www.lnh.edu.pk/doctors/detail/muhammad-owais-rashid	Pending Review	2026-11-30 02:45:08.937895+05
305	197	Tuesday	03:00 PM to 05:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
306	197	Thursday	03:00 PM to 05:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
307	197	Saturday	03:00 PM to 05:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
308	198	Monday	03:00 PM to 04:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
309	199	Monday	05:30 PM to 07:30 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
310	199	Tuesday	05:30 PM to 07:30 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
311	199	Wednesday	05:30 PM to 07:30 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
312	199	Thursday	05:30 PM to 07:30 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
313	199	Friday	05:30 PM to 07:30 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
314	199	Saturday	05:30 PM to 07:30 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
315	200	Monday	09:00 AM to 01:00 PM & 03:00 PM to 05:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
316	200	Tuesday	09:00 AM to 01:00 PM & 03:00 PM to 05:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
317	200	Wednesday	09:00 AM to 01:00 PM & 03:00 PM to 05:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
318	200	Thursday	09:00 AM to 01:00 PM & 03:00 PM to 05:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
319	200	Friday	09:00 AM to 01:00 PM & 03:00 PM to 05:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
320	201	Tuesday	07:00 PM to 09:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
321	201	Friday	07:00 PM to 09:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
322	202	Thursday	02:00 PM to 06:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
323	202	Saturday	11:30 AM to 02:00 PM	Memon Medical Institute Hospital	https://mmi.edu.pk/find-a-doctor/	Pending Review	2026-11-30 02:52:46.928733+05
\.


--
-- TOC entry 6231 (class 0 OID 17599)
-- Dependencies: 240
-- Data for Name: facility_department; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.facility_department (facility_id, department_id, verification_status, source_url, is_mock) FROM stdin;
KHI-0050	1	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	2	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	3	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	4	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	5	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	6	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	7	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	8	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	9	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	10	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	11	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	12	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	13	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	14	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	15	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	16	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	17	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	18	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	19	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	20	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	21	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	22	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	23	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	24	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	25	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	26	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	27	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	28	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	29	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	30	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	31	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	32	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	33	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	34	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	35	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	36	Published	https://patel-hospital.org.pk/departments	f
KHI-0050	37	Published	https://patel-hospital.org.pk/departments	f
KHI-0047	38	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	39	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	40	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	41	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	42	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	43	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	44	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	45	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	46	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	6	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	5	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	49	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	9	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	51	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	52	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	53	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	54	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	12	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	14	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	57	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	58	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	59	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	19	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	61	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	62	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	22	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	31	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	65	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	66	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	67	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	68	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	69	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	70	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	71	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	72	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	36	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	74	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0075	41	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0075	1	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0075	3	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0075	5	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0075	6	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0075	80	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0075	81	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0075	82	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0075	9	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0075	84	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0075	85	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0075	86	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0022	1	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	22	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	23	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	26	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	31	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	39	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	51	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	58	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	70	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	72	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	86	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	92	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	95	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	97	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	98	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	99	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0007	104	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	14	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	49	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	120	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	12	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	25	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	65	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	17	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	112	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	116	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	123	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	33	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	119	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	18	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	95	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	103	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	108	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0006	120	Pending Review	https://mmi.edu.pk/residency-programme/	f
KHI-0006	14	Pending Review	https://mmi.edu.pk/residency-programme/	f
KHI-0006	92	Pending Review	https://mmi.edu.pk/residency-programme/	f
KHI-0006	65	Pending Review	https://mmi.edu.pk/residency-programme/	f
KHI-0006	115	Pending Review	https://mmi.edu.pk/residency-programme/	f
KHI-0036	110	Pending Review	https://nicvd.org/	f
KHI-0036	5	Pending Review	https://nicvd.org/	f
KHI-0036	106	Pending Review	https://nicvd.org/	f
KHI-0013	124	Pending Review	https://tabbaheart.org/patient-relations/	f
KHI-0055	1	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	9	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	12	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	14	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	18	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	19	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	20	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	23	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	31	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	33	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	36	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	37	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	41	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	51	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	68	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	70	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	74	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	92	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	95	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	104	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	120	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	128	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	135	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	146	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0025	30	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	70	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	92	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	151	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	152	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	155	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	163	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	166	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0046	70	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	92	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	156	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	161	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0054	6	Pending Review	https://mamjihospital.com/about-hospital/	f
KHI-0054	14	Pending Review	https://mamjihospital.com/about-hospital/	f
KHI-0054	18	Pending Review	https://mamjihospital.com/about-hospital/	f
KHI-0054	20	Pending Review	https://mamjihospital.com/about-hospital/	f
KHI-0054	37	Pending Review	https://mamjihospital.com/about-hospital/	f
KHI-0054	58	Pending Review	https://mamjihospital.com/about-hospital/	f
KHI-0054	65	Pending Review	https://mamjihospital.com/about-hospital/	f
KHI-0054	92	Pending Review	https://mamjihospital.com/about-hospital/	f
KHI-0054	95	Pending Review	https://mamjihospital.com/about-hospital/	f
KHI-0033	70	Pending Review	https://www.cgh-k.com/Home/About	f
KHI-0033	98	Pending Review	https://www.cgh-k.com/Home/About	f
KHI-0033	151	Pending Review	https://www.cgh-k.com/Home/About	f
KHI-0033	152	Pending Review	https://www.cgh-k.com/Home/About	f
KHI-0033	161	Pending Review	https://www.cgh-k.com/Home/About	f
KHI-0033	170	Pending Review	https://www.cgh-k.com/Home/About	f
KHI-0035	151	Pending Review	https://lab.ziauddinhospital.com/keamari-campus-pathalogists.php	f
KHI-0056	14	Pending Review	https://nmc.net.pk/	f
KHI-0056	65	Pending Review	https://nmc.net.pk/	f
KHI-0056	95	Pending Review	https://nmc.net.pk/	f
KHI-0056	186	Pending Review	https://nmc.net.pk/	f
KHI-0056	189	Pending Review	https://nmc.net.pk/	f
KHI-0056	193	Pending Review	https://nmc.net.pk/	f
KHI-0066	151	Pending Review	https://lab.ziauddinhospital.com/contact-clifton-departments.php	f
KHI-0066	187	Pending Review	https://lab.ziauddinhospital.com/contact-clifton-departments.php	f
KHI-0066	191	Pending Review	https://lab.ziauddinhospital.com/contact-clifton-departments.php	f
KHI-0066	192	Pending Review	https://lab.ziauddinhospital.com/contact-clifton-departments.php	f
KHI-0057	18	Pending Review	https://tabbakidney.org/departments/	f
KHI-0057	37	Pending Review	https://tabbakidney.org/departments/	f
KHI-0015	15	Pending Review	https://dressalab.com/pages/departments	f
KHI-0015	81	Pending Review	https://dressalab.com/pages/departments	f
KHI-0015	218	Pending Review	https://dressalab.com/pages/departments	f
KHI-0015	222	Pending Review	https://dressalab.com/pages/departments	f
KHI-0018	3	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	6	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	9	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	10	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	12	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	14	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	16	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	18	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	19	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	20	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	23	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	31	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	33	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	34	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	35	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	36	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	37	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	49	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	65	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	68	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	70	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	74	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	86	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	92	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	95	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	104	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	189	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	198	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	199	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	204	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	208	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	217	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	220	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	221	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	235	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	237	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0102	205	Pending Review	https://aieh.pk/special-clinics/	f
KHI-0102	243	Pending Review	https://aieh.pk/special-clinics/	f
OSM-node-4611200091	98	Pending Review	https://nibd.edu.pk/departments/	f
OSM-node-4611200091	170	Pending Review	https://nibd.edu.pk/departments/	f
OSM-node-4611200091	199	Pending Review	https://nibd.edu.pk/departments/	f
OSM-node-4611200091	200	Pending Review	https://nibd.edu.pk/departments/	f
OSM-node-4611200091	215	Pending Review	https://nibd.edu.pk/departments/	f
OSM-node-4611200091	220	Pending Review	https://nibd.edu.pk/departments/	f
KHI-0040	6	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	12	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	70	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	97	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	208	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	261	Pending Review	https://kmh.org.pk/services/	f
KHI-0067	6	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	9	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	10	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	14	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	19	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	23	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	33	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	95	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	208	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0080	6	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	10	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	12	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	33	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	95	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0099	14	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	23	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	65	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	70	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	92	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	104	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	120	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	220	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0017	70	Pending Review	https://kiranaech.gov.pk/	f
KHI-0017	146	Pending Review	https://kiranaech.gov.pk/	f
KHI-0017	266	Pending Review	https://kiranaech.gov.pk/	f
KHI-0019	10	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0019	23	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0019	104	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0019	262	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0019	265	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0069	65	Pending Review	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	f
KHI-0069	270	Pending Review	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	f
KHI-0069	271	Pending Review	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	f
KHI-0069	272	Pending Review	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	f
\.


--
-- TOC entry 6265 (class 0 OID 18101)
-- Dependencies: 274
-- Data for Name: facility_published_detail; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.facility_published_detail (facility_id, field_name, field_value, source_url, collected_at) FROM stdin;
KHI-0047	OPD hours	Monday-Saturday 8 AM-2 PM; Sunday closed	https://www.chk.gov.pk/departments/medicine.php	2026-11-29 12:07:54.79794+05
KHI-0047	Emergency and pharmacy hours	24 hours daily	https://www.chk.gov.pk/departments/medicine.php	2026-11-29 12:07:54.79794+05
KHI-0047	Public phone	021-99215740	https://www.chk.gov.pk/departments/medicine.php	2026-11-29 12:07:54.79794+05
KHI-0047	Public email	info@chk.gov.pk	https://www.chk.gov.pk/departments/medicine.php	2026-11-29 12:07:54.79794+05
KHI-0036	Appointment phone hours	9 AM-8 PM	https://nicvd.org/executive-clinic-schedule	2026-11-29 12:07:54.79794+05
KHI-0036	Appointment phones	0300-8594907, 0300-8594908	https://nicvd.org/executive-clinic-schedule	2026-11-29 12:07:54.79794+05
KHI-0036	Public email	info@nicvd.org	https://nicvd.org/executive-clinic-schedule	2026-11-29 12:07:54.79794+05
KHI-0050	Public phone	021-111-174-174	https://patel-hospital.org.pk/doctor/dr-shamim-siddiqui	2026-11-29 12:07:54.79794+05
KHI-0007	Public phone	021-111-111-880	https://indushospital.org.pk/korangi-campus/	2026-11-29 15:44:55.525015+05
KHI-0007	Elective outpatient hours	8 AM–8 PM	https://indushospital.org.pk/korangi-campus/	2026-11-29 15:44:55.525015+05
KHI-0007	Emergency and inpatient hours	24/7	https://indushospital.org.pk/korangi-campus/	2026-11-29 15:44:55.525015+05
KHI-0036	Public phone	021-99201271-5	https://nicvd.org/	2026-11-29 15:44:55.525015+05
KHI-0036	Emergency hours	24/7	https://nicvd.org/	2026-11-29 15:44:55.525015+05
KHI-0013	Public phone	021-111844844	https://tabbaheart.org/contact-us/	2026-11-29 15:44:55.525015+05
KHI-0013	Alternate public phone	031-20844844	https://tabbaheart.org/contact-us/	2026-11-29 15:44:55.525015+05
KHI-0047	Public phone (footer)	021-99521740	https://chk.gov.pk/doctors.php	2026-11-29 15:44:55.525015+05
OSM-node-4739600300	phone	+92 21-36633834	https://www.remedialcentre.com/c.html	2026-11-29 15:56:08.952921+05
OSM-node-4739600300	email	info@remedialcentre.com	https://www.remedialcentre.com/c.html	2026-11-29 15:56:08.952921+05
OSM-node-4739600300	website	https://remedialcentre.com/	https://www.remedialcentre.com/c.html	2026-11-29 15:56:08.952921+05
OSM-node-4739600300	published_address	D-9, Block I, North Nazimabad, Karachi	https://www.remedialcentre.com/c.html	2026-11-29 15:56:08.952921+05
OSM-node-4739600300	published_timings	Laboratory: 24 hours (historical website listing; reconfirm)	https://remedialcentre.com/a.html	2026-11-29 15:56:08.952921+05
OSM-node-4737685500	phone	021-111-911-911	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	2026-11-29 15:56:08.952921+05
OSM-node-4737685500	website	https://hospitals.aku.edu/	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	2026-11-29 15:56:08.952921+05
OSM-node-4737685500	published_address	Plot 16/423, Darakhshan Housing Society, Kala-board, Malir	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	2026-11-29 15:56:08.952921+05
OSM-node-4737685500	published_timings	Clinic and pharmacy: Mon-Sat 9am-8:30pm; specimen collection: Mon-Sat 8am-10:30pm, Sun 8am-8:30pm; vaccination and ECG: Mon-Sat 9am-5pm	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	2026-11-29 15:56:08.952921+05
OSM-node-4758017032	phone	021-34981190	https://www.kashifiqbal.com/contact-us/	2026-11-29 15:56:08.952921+05
OSM-node-4758017032	email	info@kashifiqbal.com	https://www.kashifiqbal.com/contact-us/	2026-11-29 15:56:08.952921+05
OSM-node-4758017032	website	https://www.kashifiqbal.com/	https://www.kashifiqbal.com/contact-us/	2026-11-29 15:56:08.952921+05
OSM-node-4758017032	published_address	A-19, Street 1, Mujahid Colony, Dalmia Cement Factory Road, Gulshan-e-Iqbal, Karachi	https://www.kashifiqbal.com/contact-us/	2026-11-29 15:56:08.952921+05
OSM-node-4770282107	phone	0345-4014984	https://chughtailab.com/medical-center/locations-99/	2026-11-29 15:56:08.952921+05
OSM-node-4770282107	website	https://chughtailab.com/	https://chughtailab.com/medical-center/locations-99/	2026-11-29 15:56:08.952921+05
OSM-node-4770282107	published_address	Plot 10-C, Shop 04, Sehar Commercial Avenue, Phase VII DHA, Karachi	https://chughtailab.com/medical-center/locations-99/	2026-11-29 15:56:08.952921+05
OSM-node-12140191699	phone	021-32725233	https://staginghospitals.aku.edu/pakistan/Pages/Find-a-Location.aspx	2026-11-29 15:56:08.952921+05
OSM-node-12140191699	published_timings	Mon-Sat 8am-8:30pm; Sunday closed	https://staginghospitals.aku.edu/pakistan/Pages/Find-a-Location.aspx	2026-11-29 15:56:08.952921+05
OSM-node-12140191699	published_address	Nishtar Road, Shops 1-2, Sumara Apartment, Garden	https://staginghospitals.aku.edu/pakistan/Pages/Find-a-Location.aspx	2026-11-29 15:56:08.952921+05
OSM-node-12140191699	website	https://hospitals.aku.edu/	https://staginghospitals.aku.edu/pakistan/Pages/Find-a-Location.aspx	2026-11-29 15:56:08.952921+05
OSM-node-4740117260	phone	03332155634	https://pk.linkedin.com/company/mumtaz-hospital	2026-11-29 16:02:02.187431+05
OSM-node-4740117260	published_address	Block K, North Nazimabad	https://pk.linkedin.com/company/mumtaz-hospital	2026-11-29 16:02:02.187431+05
OSM-node-4769518748	phone	021-35115563-9	https://tawasultpa.com/panel-hospitals-2/	2026-11-29 16:02:02.187431+05
OSM-node-4769518748	email	hospitaleastside@gmail.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-29 16:02:02.187431+05
OSM-node-12151204207	phone	0333-3998339	https://husaini.org/locate-us/	2026-11-29 16:02:02.187431+05
OSM-node-12151204207	published_address	Area 36/1 near Dakhana Chowrangi, Shahrah-e-Pakistan	https://husaini.org/locate-us/	2026-11-29 16:02:02.187431+05
KHI-0055	Public phone	+92 21 99201300	https://jpmc.edu.pk/composition-of-jpmc.php	2026-11-29 16:08:23.799944+05
KHI-0055	website	https://jpmc.edu.pk/composition-of-jpmc.php	https://jpmc.edu.pk/composition-of-jpmc.php	2026-11-29 16:08:23.799944+05
KHI-0064	Public phone	+92 21 99260400	https://commissionerkarachi.gos.pk/health	2026-11-29 16:08:23.799944+05
KHI-0079	Public phone	+92 21 3616 7800	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	2026-11-29 16:08:23.799944+05
KHI-0079	email	contact.kharadar@aku.edu	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	2026-11-29 16:08:23.799944+05
KHI-0079	website	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	2026-11-29 16:08:23.799944+05
KHI-0079	Appointment phone hours	9 AM–10 PM	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	2026-11-29 16:08:23.799944+05
KHI-0079	Urgent care hours	24 hours for women and children	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	2026-11-29 16:08:23.799944+05
KHI-0007	OPD hours	Elective outpatient services: 8 AM–8 PM	https://indushospital.org.pk/korangi-campus/	2026-11-29 16:08:23.799944+05
KHI-0007	website	https://indushospital.org.pk/korangi-campus/	https://indushospital.org.pk/korangi-campus/	2026-11-29 16:08:23.799944+05
KHI-0027	Pediatric surgical emergency hours	24 hours	https://nich.pk/about-us/	2026-11-29 16:08:23.799944+05
KHI-0027	Public phone	+92 21 99228000	https://commissionerkarachi.gos.pk/health	2026-11-29 16:08:23.799944+05
KHI-0027	website	https://nich.pk/about-us/	https://nich.pk/about-us/	2026-11-29 16:08:23.799944+05
KHI-0055	OPD hours	Most listed clinics 8 AM - 1 PM; days vary by ward; emergency 24/7	https://www.jpmc.edu.pk/opd-schedule.php	2026-11-29 16:11:18.818289+05
KHI-0079	Appointment hours	9 AM - 10 PM; urgent care for women and children 24 hours	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	2026-11-29 16:11:18.818289+05
KHI-0027	Public phone	+92 21 111 11 6424	https://nich.pk/our-projects/	2026-11-29 16:11:18.818289+05
KHI-0006	website	https://mmi.edu.pk/	https://mmi.edu.pk/	2026-11-29 16:21:50.873024+05
KHI-0008	website	https://www.dsh.com.pk/contact-us	https://www.dsh.com.pk/contact-us	2026-11-29 16:21:50.873024+05
KHI-0013	website	https://tabbaheart.org/	https://tabbaheart.org/	2026-11-29 16:21:50.873024+05
KHI-0022	website	https://hospitals.aku.edu/	https://hospitals.aku.edu/	2026-11-29 16:21:50.873024+05
KHI-0023	website	https://southcityhospital.org/	https://southcityhospital.org/	2026-11-29 16:21:50.873024+05
KHI-0036	website	https://nicvd.org/	https://nicvd.org/	2026-11-29 16:21:50.873024+05
KHI-0046	website	https://ladydufferinhospital.org/	https://ladydufferinhospital.org/	2026-11-29 16:21:50.873024+05
KHI-0047	website	https://www.chk.gov.pk/departments.php	https://www.chk.gov.pk/departments.php	2026-11-29 16:21:50.873024+05
KHI-0050	website	https://patel-hospital.org.pk/	https://patel-hospital.org.pk/	2026-11-29 16:21:50.873024+05
KHI-0054	website	https://mamjihospital.com/	https://mamjihospital.com/	2026-11-29 16:21:50.873024+05
KHI-0075	website	https://www.lnh.edu.pk/	https://www.lnh.edu.pk/	2026-11-29 16:21:50.873024+05
KHI-0079	Official geo candidate	24.86529200, 66.99127900	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	2026-11-29 16:21:50.873024+05
KHI-0054	Emergency hours	Cardiac emergency 24/7	https://mamjihospital.com/	2026-11-29 16:21:50.873024+05
KHI-0023	Emergency hours	Emergency department 24/7	https://southcityhospital.org/	2026-11-29 16:21:50.873024+05
KHI-0046	phone	021-111-534-534	https://ladydufferinhospital.org/services/	2026-11-29 17:12:36.281324+05
KHI-0046	email	info@ladydufferinhospital.org	https://ladydufferinhospital.org/services/	2026-11-29 17:12:36.281324+05
KHI-0025	phone	021-111-544-544	https://kgh.org.pk/about-us/	2026-11-29 17:12:36.281324+05
KHI-0025	email	info@kgh.org.pk	https://kgh.org.pk/about-us/	2026-11-29 17:12:36.281324+05
KHI-0054	phone	021-36804777	https://mamjihospital.com/consultants/	2026-11-29 17:12:36.281324+05
KHI-0054	email	mamjihospital@gmail.com	https://mamjihospital.com/consultants/	2026-11-29 17:12:36.281324+05
KHI-0008	phone	021-111-300-999	https://www.dsh.com.pk/our_specialties	2026-11-29 17:12:36.281324+05
KHI-0033	published_timings	OPD: 9 AM-3 PM, 3-6 PM, 6-9 PM; emergency 24/7	https://www.cgh-k.com/Home/About	2026-11-29 17:28:23.479521+05
KHI-0033	email	cgh@cgh-k.com	https://www.cgh-k.com/Home/About	2026-11-29 17:28:23.479521+05
KHI-0033	phone	+92 (21) 35063443	https://www.cgh-k.com/Home/About	2026-11-29 17:28:23.479521+05
KHI-0056	website	https://nmc.net.pk/	https://nmc.net.pk/care-centers/	2026-11-29 17:28:23.479521+05
KHI-0056	email	info@nmc.net.pk	https://nmc.net.pk/care-centers/	2026-11-29 17:28:23.479521+05
KHI-0066	website	https://www.ziauddinhospital.com/campuses/clifton/	https://www.ziauddinhospital.com/campuses/clifton/	2026-11-29 17:28:23.479521+05
KHI-0066	phone	021-111-942-942	https://www.ziauddinhospital.com/campuses/clifton/	2026-11-29 17:28:23.479521+05
KHI-0066	published_timings	24/7; individual consultation hours vary	https://www.ziauddinhospital.com/campuses/clifton/	2026-11-29 17:28:23.479521+05
KHI-0035	website	https://www.ziauddinhospital.com/campuses/keamari/	https://www.ziauddinhospital.com/campuses/keamari/	2026-11-29 17:28:23.479521+05
KHI-0035	phone	021-111-942-942	https://www.ziauddinhospital.com/campuses/keamari/	2026-11-29 17:28:23.479521+05
KHI-0035	published_timings	24/7; individual consultation hours vary	https://www.ziauddinhospital.com/campuses/keamari/	2026-11-29 17:28:23.479521+05
KHI-0069	phone	02134718801	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	2026-11-29 20:36:44.810822+05
KHI-0069	website	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	2026-11-29 20:36:44.810822+05
KHI-0069	address	C-1 Ext. Phase III, Gulshan-e-Hadeed, Bin Qasim Town, Karachi	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	2026-11-29 20:36:44.810822+05
KHI-0069	published_timings	24/7 emergency and clinical services	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	2026-11-29 20:36:44.810822+05
KHI-0069	published_emergency	24/7 emergency	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	2026-11-29 20:36:44.810822+05
KHI-0029	phone	111-111-525	https://www.lifelinehospital.com.pk/	2026-11-29 20:36:44.810822+05
KHI-0029	email	lifelinehospital@lifelinehospital.com.pk	https://www.lifelinehospital.com.pk/	2026-11-29 20:36:44.810822+05
KHI-0029	website	https://www.lifelinehospital.com.pk/	https://www.lifelinehospital.com.pk/	2026-11-29 20:36:44.810822+05
KHI-0029	address	D-14 Shahrah-e-Sher Shah Suri North, Block B Nazimabad, Karachi	https://www.lifelinehospital.com.pk/	2026-11-29 20:36:44.810822+05
KHI-0029	published_emergency	24/7 emergency	https://www.lifelinehospital.com.pk/	2026-11-29 20:36:44.810822+05
KHI-0015	phone	021111786986	https://dressalab.com/	2026-11-29 20:36:44.810822+05
KHI-0015	email	info@essalab.com	https://dressalab.com/	2026-11-29 20:36:44.810822+05
KHI-0015	website	https://dressalab.com/	https://dressalab.com/	2026-11-29 20:36:44.810822+05
KHI-0018	phone	02199216901	https://www.duhs.edu.pk/dow-university-hospital/emergency-department/	2026-11-29 20:36:44.810822+05
KHI-0018	website	https://www.duhs.edu.pk/dow-university-hospital/	https://www.duhs.edu.pk/dow-university-hospital/emergency-department/	2026-11-29 20:36:44.810822+05
KHI-0018	published_emergency	24/7 emergency	https://www.duhs.edu.pk/dow-university-hospital/emergency-department/	2026-11-29 20:36:44.810822+05
KHI-0049	phone	02136626111	https://phca.com.pk/iman-clinic/	2026-11-29 20:36:44.810822+05
KHI-0049	email	info@imamclinic.com	https://phca.com.pk/iman-clinic/	2026-11-29 20:36:44.810822+05
KHI-0049	website	https://www.imamclinic.com/	https://phca.com.pk/iman-clinic/	2026-11-29 20:36:44.810822+05
KHI-0021	phone	02134822261	https://amh.com.pk/consultant.html	2026-11-29 21:58:42.764501+05
KHI-0021	website	https://amh.com.pk/	https://amh.com.pk/consultant.html	2026-11-29 21:58:42.764501+05
KHI-0021	address	SB, 13/C, Main University Road, Gulshan-e-Iqbal, Karachi	https://amh.com.pk/consultant.html	2026-11-29 21:58:42.764501+05
KHI-0004	phone	02134989006	https://toclinic.net/contact/	2026-11-29 21:58:42.764501+05
KHI-0004	website	https://toclinic.net/	https://toclinic.net/contact/	2026-11-29 21:58:42.764501+05
KHI-0004	address	ST-1, Block 6, Gulshan-e-Iqbal, Karachi	https://toclinic.net/contact/	2026-11-29 21:58:42.764501+05
KHI-0004	published_emergency	24/7 emergency	https://toclinic.net/contact/	2026-11-29 21:58:42.764501+05
KHI-0034	phone	02135374361	https://oladoc.com/pakistan/karachi/h/park-lane/304	2026-11-29 21:58:42.764501+05
KHI-0034	address	56 Shahra-e-Iran, Old Clifton, Karachi	https://oladoc.com/pakistan/karachi/h/park-lane/304	2026-11-29 21:58:42.764501+05
KHI-0034	published_timings	24/7	https://oladoc.com/pakistan/karachi/h/park-lane/304	2026-11-29 21:58:42.764501+05
KHI-0061	phone	02136602527	https://pqftl.com.pk/wp-content/uploads/2025/06/PQFTL_Panel_Hospital_List_Monthly_Update_June_10-2026.pdf	2026-11-29 21:58:42.764501+05
KHI-0060	email	ibnesenahospital@gmail.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-29 23:43:43.241443+05
KHI-0061	address	4-F, 10/5, Nazimabad, Karachi	https://pqftl.com.pk/wp-content/uploads/2025/06/PQFTL_Panel_Hospital_List_Monthly_Update_June_10-2026.pdf	2026-11-29 21:58:42.764501+05
KHI-0002	phone	345-13000	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0010	phone	021-35865220-21 / 0344-2593661	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0024	phone	0213-4315407-11	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0031	phone	021-36751650	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0032	phone	3272 0371	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0048	phone	0334-7302210	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0053	phone	021-34715283	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0060	phone	021-34992706	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0073	phone	0335-1328619	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0083	phone	0333-5222510	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0105	phone	021-36654191	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0106	phone	021-34580051	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0110	phone	021-35872000 / 021-35821955-7	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0118	phone	021-32250387	https://crescentcare.pk/panel-hospital/	2026-11-29 22:08:11.869222+05
KHI-0082	address	91 Depot Lines, M.A. Jinnah Road, Karachi 74400	https://7kah.org/contact	2026-11-29 23:43:43.241443+05
KHI-0082	phone	021-32236752	https://7kah.org/contact	2026-11-29 23:43:43.241443+05
KHI-0082	email	info@7kah.org	https://7kah.org/contact	2026-11-29 23:43:43.241443+05
KHI-0082	website	https://7kah.org	https://7kah.org/contact	2026-11-29 23:43:43.241443+05
KHI-0082	published_emergency	24/7 emergency	https://7kah.org/contact	2026-11-29 23:43:43.241443+05
KHI-0102	address	Memon Goth Road, Old Thana, Gadap Town, Karachi	https://aieh.pk/reach-out/	2026-11-29 23:43:43.241443+05
KHI-0102	phone	0311-2223897	https://aieh.pk/reach-out/	2026-11-29 23:43:43.241443+05
KHI-0102	email	alibrahimmarketingdept@gmail.com	https://aieh.pk/reach-out/	2026-11-29 23:43:43.241443+05
KHI-0102	website	https://aieh.pk	https://aieh.pk/reach-out/	2026-11-29 23:43:43.241443+05
KHI-0099	address	Old Thana, Gadap Town, Malir, Karachi	https://altibri.edu.pk/about.html	2026-11-29 23:43:43.241443+05
KHI-0099	phone	021-34561711-20	https://altibri.edu.pk/about.html	2026-11-29 23:43:43.241443+05
KHI-0099	email	administrator@altibri.edu.pk	https://altibri.edu.pk/about.html	2026-11-29 23:43:43.241443+05
KHI-0099	website	https://altibri.edu.pk	https://altibri.edu.pk/about.html	2026-11-29 23:43:43.241443+05
KHI-0088	address	SNPA 39-B, Block C, Adamjee Nagar, Dhoraji Colony, Karachi	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0089	address	C11, W2, Gulshan-e-Maymar, Karachi	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0090	address	Adamjee Nagar, Block A, Tipu Sultan Road, PECHS, Karachi	https://branches.pk/branches/Hospitals-in-Karachi&page=2&id=Hospitals-in-Karachi&location=Karachi	2026-11-29 23:43:43.241443+05
KHI-0090	phone	021-34386668 / 021-34521211	https://branches.pk/branches/Hospitals-in-Karachi&page=2&id=Hospitals-in-Karachi&location=Karachi	2026-11-29 23:43:43.241443+05
KHI-0132	address	Plot 52-53, Delhi Mercantile Society, Karachi	https://oladoc.com/pakistan/karachi/h/bantva-anis-hospital/718	2026-11-29 23:43:43.241443+05
KHI-0132	published_timings	Hospital open 24 hours; consultation hours vary	https://oladoc.com/pakistan/karachi/h/bantva-anis-hospital/718	2026-11-29 23:43:43.241443+05
KHI-0088	phone	021-34192824-6	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0089	phone	021-36353125	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0143	address	140-17 East Street, off Korangi Road, DHA Phase 1, Karachi	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0143	phone	021-35311691-9	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0147	address	Street 2/2, Block 5, Gulshan-e-Iqbal, Karachi	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0147	phone	021-34999181	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0151	address	F-17/2, Rojhan Street, Block 5, Clifton, Karachi	https://alfalahinsurance.com/Alfalah-Hospital-Panel.php/12-Contact-Us.html	2026-11-29 23:43:43.241443+05
KHI-0151	phone	021-35837965 / 0333-2432587	https://alfalahinsurance.com/Alfalah-Hospital-Panel.php/12-Contact-Us.html	2026-11-29 23:43:43.241443+05
KHI-0118	address	JM 1/63, Parsi Colony, M.A. Jinnah Road, Karachi	https://alfalahinsurance.com/Alfalah-Hospital-Panel.php/12-Contact-Us.html	2026-11-29 23:43:43.241443+05
KHI-0110	address	ST-9 A Street, behind Behbud Association, Karachi	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0087	address	JV-1-S 2/A, Liaquatabad No. 4, S.M. Taufeeq Road, Karachi	https://aas.org.pk/contact/	2026-11-29 23:43:43.241443+05
KHI-0087	phone	021-34913323	https://aas.org.pk/contact/	2026-11-29 23:43:43.241443+05
KHI-0087	email	info@aas.org.pk	https://aas.org.pk/contact/	2026-11-29 23:43:43.241443+05
KHI-0087	website	https://aas.org.pk/	https://aas.org.pk/contact/	2026-11-29 23:43:43.241443+05
KHI-0087	area	Liaquatabad	https://aas.org.pk/contact/	2026-11-29 23:43:43.241443+05
KHI-0088	area	Dhoraji Colony	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0089	area	Gulshan-e-Maymar	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0143	area	DHA Phase 1	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0147	area	Gulshan-e-Iqbal	https://admin.umt.edu.pk/Media/Site/UMT/SubSites/OHCM/FileManager/2022/adamjee/Panel-Hospital-List.pdf	2026-11-29 23:43:43.241443+05
KHI-0151	area	Clifton	https://alfalahinsurance.com/Alfalah-Hospital-Panel.php/12-Contact-Us.html	2026-11-29 23:43:43.241443+05
KHI-0128	address	Azam Town, Defence, Karachi	https://hamariweb.com/directories/karachi_hospital_numbers14-1.aspx	2026-11-29 23:43:43.241443+05
KHI-0128	phone	021-35880363 / 021-35884365	https://hamariweb.com/directories/karachi_hospital_numbers14-1.aspx	2026-11-29 23:43:43.241443+05
KHI-0026	email	h.m.c.k@live.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-29 23:43:43.241443+05
KHI-0077	email	hamdaradcorporate@gmail.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-29 23:43:43.241443+05
KHI-0002	email	hgh02@ymail.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-29 23:43:43.241443+05
KHI-0078	email	corporate3@zmc.com.pk	https://tawasultpa.com/panel-hospitals-2/	2026-11-29 23:43:43.241443+05
KHI-0087	published_doctor_name	Dr. Rehana Javed	https://aas.org.pk/doctors/	2026-11-29 23:43:43.241443+05
KHI-0087	doctor_profile	Dr. Amna Tariq: MBBS, MCPS; listed experience 6 years; listed in-person fee PKR 600	https://oladoc.com/pakistan/karachi/h/abdus-samad-memorial-hospital/1890	2026-11-29 23:43:43.241443+05
KHI-0009	phone	021-34508390-91	https://tawasultpa.com/panel-hospitals-2/	2026-11-30 00:44:49.094653+05
KHI-0009	email	darulshifa.corporate@gmail.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-30 00:44:49.094653+05
KHI-0068	email	alaineye2002@yahoo.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-30 00:44:49.094653+05
KHI-0032	email	gbanklesaria.nursing.home@gmail.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-30 00:44:49.094653+05
KHI-0014	email	hillparkhospital@gmail.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-30 00:44:49.094653+05
KHI-0067	email	corp.incharge@gmail.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-30 00:44:49.094653+05
KHI-0019	email	akhtareyehospital@hotmail.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-30 00:44:49.094653+05
KHI-0054	email	mamjihospital@gmail.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-30 00:44:49.094653+05
KHI-0049	email	billing@imamclinic.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-30 00:44:49.094653+05
KHI-0029	email	lifelinehospital247@gmail.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-30 00:44:49.094653+05
KHI-0059	email	creekgeneralhospital456@gmail.com	https://tawasultpa.com/panel-hospitals-2/	2026-11-30 00:44:49.094653+05
KHI-0113	area	North Karachi	https://hamariweb.com/directories/karachi_hospital_important_numbers14-1.aspx	2026-11-30 00:44:49.094653+05
KHI-0128	area	Azam Town	https://hamariweb.com/directories/karachi_hospital_important_numbers14-1.aspx	2026-11-30 00:44:49.094653+05
KHI-0106	address	ST-25, Shah Faisal Colony No. 1, Karachi	https://hamariweb.com/directories/karachi_hospital_important_numbers14-1.aspx	2026-11-30 00:44:49.094653+05
KHI-0064	district	Karachi Central	https://cdc.gos.pk/sentinel_sites.php	2026-11-30 00:44:49.094653+05
KHI-0047	district	Karachi South	https://cdc.gos.pk/sentinel_sites.php	2026-11-30 00:44:49.094653+05
KHI-0055	district	Karachi South	https://cdc.gos.pk/sentinel_sites.php	2026-11-30 00:44:49.094653+05
OSM-node-4769518748	address	Main Korangi Industrial Road, Sector 23, Karachi	https://tawasultpa.com/panel-hospitals-2/	2026-11-30 00:44:49.094653+05
KHI-0083	address	4-F, 15/6 Dr Muhammad Ali Shah Road, Nazimabad 4, Karachi	https://crescentcare.pk/panel-hospital/	2026-11-30 00:49:51.294362+05
KHI-0105	address	Opposite Orangi police station, Muhammad Nagar, Sector 5, Karachi	https://crescentcare.pk/panel-hospital/	2026-11-30 00:49:51.294362+05
KHI-0110	address	ST-9/A, Block 1, Clifton, Karachi	https://crescentcare.pk/panel-hospital/	2026-11-30 00:49:51.294362+05
KHI-0118	address	Madina Road, Parsi Colony, Saddar, Karachi	https://crescentcare.pk/panel-hospital/	2026-11-30 00:49:51.294362+05
KHI-0090	address	Adamjee Nagar, Block A, Tipu Sultan Road, PECHS, Karachi	https://www.lookup.pk/dynamic/search.aspx?k=eye+surgeons&l=pakistan&searchtype=kl	2026-11-30 00:49:51.294362+05
KHI-0090	phone	021-34386668	https://www.lookup.pk/dynamic/search.aspx?k=eye+surgeons&l=pakistan&searchtype=kl	2026-11-30 00:49:51.294362+05
KHI-0094	address	Landhi Road, Karachi	https://pakistan-streets.openalfa.com/sindh/health	2026-11-30 00:49:51.294362+05
KHI-0097	address	24 Market Road, Sector 5-A, Saeedabad, Baldia, Karachi	https://pakistan-streets.openalfa.com/sindh/health	2026-11-30 00:49:51.294362+05
KHI-0097	phone	03111977932	https://pakistan-streets.openalfa.com/sindh/health	2026-11-30 00:49:51.294362+05
KHI-0101	address	Mubarak Shaheed Road, Karachi	https://pakistan-streets.openalfa.com/sindh/health	2026-11-30 00:49:51.294362+05
KHI-0099	address	Memon Goth Road, Karachi	https://pakistan-streets.openalfa.com/sindh/health	2026-11-30 00:49:51.294362+05
KHI-0098	address	D7 Road, Karachi	https://pakistan-streets.openalfa.com/sindh/health	2026-11-30 00:49:51.294362+05
KHI-0088	address	Ameer Khusro Road, Karachi	https://pakistan-streets.openalfa.com/karachi/health	2026-11-30 00:49:51.294362+05
KHI-0135	district	Karachi West	https://www.scribd.com/document/1091747050/List-of-HCEs-with-Provisional-License-pdf	2026-11-30 00:49:51.294362+05
KHI-0087	csv_doctor_candidate	Dr. Amna Tariq: Gynecologist, Obstetrician; Wednesday, Thursday; 3:30 PM-6:00 PM	https://aas.org.pk/doctors/	2026-11-30 01:31:19.405424+05
KHI-0087	csv_doctor_candidate	Dr. Gohar Afsar: Monday-Saturday; 2:30 PM-8:00 PM	https://oladoc.com/pakistan/karachi/h/abdus-samad-memorial-hospital/1890	2026-11-30 01:31:19.405424+05
KHI-0076	email	info.medicare@jmc.edu.pk	https://medicarehospital.pk/contact-us1/	2026-11-30 02:52:46.928733+05
KHI-0076	website	https://medicarehospital.pk/	https://medicarehospital.pk/contact-us1/	2026-11-30 02:52:46.928733+05
KHI-0006	email	info@mmi.edu.pk	https://mmi.edu.pk/contact-us/	2026-11-30 02:52:46.928733+05
KHI-0040	email	info@kmh.org.pk	https://kmh.org.pk/	2026-11-30 02:52:46.928733+05
KHI-0040	website	https://kmh.org.pk/	https://kmh.org.pk/	2026-11-30 02:52:46.928733+05
KHI-0040	published_timings	Open 24 hours; confirm individual service hours	https://kmh.org.pk/	2026-11-30 02:52:46.928733+05
KHI-0040	area	Kharadar	https://kmh.org.pk/	2026-11-30 02:52:46.928733+05
KHI-0127	address	Plot S.N.P.A. 17-J, Block 3, K.C.H.S. Union, Karachi	https://baitulsukoon.org/contact-us/	2026-11-30 02:57:57.32969+05
KHI-0127	phone	021-34553833-5	https://baitulsukoon.org/contact-us/	2026-11-30 02:57:57.32969+05
KHI-0127	website	https://baitulsukoon.org/	https://baitulsukoon.org/contact-us/	2026-11-30 02:57:57.32969+05
KHI-0091	address	Plot 2829, old no. 1726/636, Baldia, Karachi	https://branches.pk/branch-detail/Hospitals-in-Karachi-Ahmed-Ibrahim-Welfare-Eye-Hospital-Baldia-Karachi	2026-11-30 02:57:57.32969+05
KHI-0091	phone	0321-2419132	https://branches.pk/branch-detail/Hospitals-in-Karachi-Ahmed-Ibrahim-Welfare-Eye-Hospital-Baldia-Karachi	2026-11-30 02:57:57.32969+05
KHI-0120	address	Behind Alamgir Masjid, Bara Maidan, Aurangabad, Karachi 74600	https://eyesociety.org.pk/about-us/	2026-11-30 02:57:57.32969+05
KHI-0120	website	https://eyesociety.org.pk/	https://eyesociety.org.pk/about-us/	2026-11-30 02:57:57.32969+05
KHI-0120	phone	021-36617564	https://www.bizsouthasia.com/PK/apwa-shirin-eye-hospital-021-36617564	2026-11-30 02:57:57.32969+05
KHI-0125	address	4/16 Nishtar Road, Garden West, Karachi	https://www.lookup.pk/59759/baghehalar-general-hospital	2026-11-30 02:57:57.32969+05
KHI-0125	phone	021-32231660 / 32252150	https://www.lookup.pk/59759/baghehalar-general-hospital	2026-11-30 02:57:57.32969+05
KHI-0086	address	Shahrah-e-Faisal, Karachi	https://mapcarta.com/N5188687719	2026-11-30 02:57:57.32969+05
KHI-0114	address	Shahrah-e-Qaddafi, Sector 14-D, Orangi Town, Karachi	https://mapcarta.com/N12222516619	2026-11-30 02:57:57.32969+05
KHI-0115	address	Plot 117, Allama Iqbal Town, Block W, Nazimabad, Karachi	https://mapcarta.com/N12196745579	2026-11-30 02:57:57.32969+05
KHI-0111	website	https://alvidental.com/	https://alvidental.com/about-us/	2026-11-30 02:57:57.32969+05
KHI-0134	address	Nazimabad, Karachi	https://www.baqaifoundation.com/	2026-11-30 02:57:57.32969+05
KHI-0134	phone	021-36616445	https://branches.pk/branches/Hospitals-and-Local-Clinics%26page%3D25%26id%3DHospitals-and-Local-Clinics%26location%3DKarachi	2026-11-30 02:57:57.32969+05
KHI-0086	location_candidate	24.88472, 67.12608	https://mapcarta.com/N5188687719	2026-11-30 02:57:57.32969+05
KHI-0114	location_candidate	24.95757, 66.99589	https://mapcarta.com/N12222516619	2026-11-30 02:57:57.32969+05
KHI-0115	location_candidate	24.9279, 67.02418	https://mapcarta.com/N12196745579	2026-11-30 02:57:57.32969+05
KHI-0005	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0007	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0012	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0016	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0017	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0019	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0021	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0026	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0029	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0030	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0033	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0037	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0038	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0041	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0043	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0045	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0046	district_inferred_from_address	Karachi South	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0048	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0049	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0050	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0051	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0052	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0054	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0056	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0057	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0058	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0060	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0061	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0063	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0070	district_inferred_from_address	Karachi South	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0073	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0077	district_inferred_from_address	Karachi South	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0081	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0083	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0087	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0091	district_inferred_from_address	Keamari	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0094	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0097	district_inferred_from_address	Keamari	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0099	district_inferred_from_address	Malir	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0102	district_inferred_from_address	Malir	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0106	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0114	district_inferred_from_address	Karachi West	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0115	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0125	district_inferred_from_address	Karachi South	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0134	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0147	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-12128496763	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-12131995299	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-12133483545	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-12137342778	district_inferred_from_address	Karachi East	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-12140203159	district_inferred_from_address	Karachi South	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-12142121770	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-12149557821	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-12150005071	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-12151407121	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-12154150384	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-12162739407	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-4734023597	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-4738010732	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-4738135538	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-4739587133	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-4739600300	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-4739775279	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-4740117260	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-4741344822	district_inferred_from_address	Karachi Central	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-4769518748	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
OSM-node-4769985101	district_inferred_from_address	Korangi	https://commissionerkarachi.gos.pk/area-maps	2026-11-30 02:57:57.32969+05
KHI-0111	address	23-B, Sindhi Muslim Society, Karachi	https://alvidental.com/map/	2026-11-30 03:12:06.649044+05
KHI-0058	phone	+92 21 36647189 / +92 21 36646915	https://health.hamariweb.com/karachi/hospitals/halim-hospital_hos4594	2026-11-30 03:12:06.649044+05
KHI-0084	address_candidate_osm	Manghopir Road	https://www.openstreetmap.org/node/5133026919	2026-11-30 03:12:06.649044+05
KHI-0093	address_candidate_osm	DHA Phase 1	https://www.openstreetmap.org/node/5130374118	2026-11-30 03:12:06.649044+05
KHI-0096	address_candidate_osm	Gulshan-e-Habeeb Sector 5 Gulshan e Habib, Karachi, Karachi City, Sindh, Pakistan	https://www.openstreetmap.org/node/12287798427	2026-11-30 03:12:06.649044+05
KHI-0107	address_candidate_osm	Lyari Basti Road	https://www.openstreetmap.org/node/5329382230	2026-11-30 03:12:06.649044+05
KHI-0108	address_candidate_osm	Jamia Milla Road	https://www.openstreetmap.org/node/5287119639	2026-11-30 03:12:06.649044+05
KHI-0117	address_candidate_osm	North Nazimabad Block H	https://www.openstreetmap.org/node/5174094341	2026-11-30 03:12:06.649044+05
KHI-0122	address_candidate_osm	Federal B Area Dastagir Block 9 Gulberg Town,	https://www.openstreetmap.org/node/12154002032	2026-11-30 03:12:06.649044+05
KHI-0130	address_candidate_osm	Shahrah-e-Jahangir	https://www.openstreetmap.org/node/5112691243	2026-11-30 03:12:06.649044+05
KHI-0131	address_candidate_osm	Shahrah e Qaddafi	https://www.openstreetmap.org/node/5088685994	2026-11-30 03:12:06.649044+05
KHI-0133	address_candidate_osm	Gadap Road	https://www.openstreetmap.org/node/5133037189	2026-11-30 03:12:06.649044+05
KHI-0137	address_candidate_osm	Abul Asar Hafeez Jalandhari Road	https://www.openstreetmap.org/node/4773122772	2026-11-30 03:12:06.649044+05
KHI-0139	address_candidate_osm	Delhi Colony, Block 8, off Khaliq-uz-Zaman Road, Clifton,	https://www.openstreetmap.org/node/12161817397	2026-11-30 03:12:06.649044+05
KHI-0140	address_candidate_osm	Hawks Bay Road	https://www.openstreetmap.org/node/5091556132	2026-11-30 03:12:06.649044+05
KHI-0141	address_candidate_osm	Korangi Road	https://www.openstreetmap.org/node/4769800425	2026-11-30 03:12:06.649044+05
KHI-0149	address_candidate_osm	Khaleeq uz Zaman Road	https://www.openstreetmap.org/node/4798720931	2026-11-30 03:12:06.649044+05
KHI-0150	address_candidate_osm	Clifton	https://www.openstreetmap.org/node/4785947196	2026-11-30 03:12:06.649044+05
KHI-0152	address_candidate_osm	Fouji Road	https://www.openstreetmap.org/node/4344000389	2026-11-30 03:12:06.649044+05
KHI-0085	address_candidate_osm	Surjani Town Sector 6	https://www.openstreetmap.org/node/5329124584	2026-11-30 03:12:06.649044+05
\.


--
-- TOC entry 6232 (class 0 OID 17618)
-- Dependencies: 241
-- Data for Name: facility_service; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.facility_service (facility_id, service_id, verification_status, source_url, is_mock) FROM stdin;
KHI-0006	1	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	2	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	3	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	4	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	5	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	6	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	7	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	8	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	9	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	10	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	11	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	12	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	13	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	14	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	15	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	16	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	17	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	18	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	19	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	20	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	21	Pending Review	https://mmi.edu.pk/services/	f
KHI-0006	22	Pending Review	https://mmi.edu.pk/services/	f
KHI-0007	25	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	27	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	31	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	32	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	33	Pending Review	https://indushospital.org.pk/newsletters/Indus-Nama/IndusNama-June-2025.html	f
KHI-0007	37	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	43	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	47	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	53	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	56	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	59	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	61	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	64	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	69	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	70	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0007	72	Pending Review	https://indushospital.org.pk/newsletters/Indus-Nama/IndusNama-June-2025.html	f
KHI-0007	74	Pending Review	https://indushospital.org.pk/newsletters/Indus-Nama/IndusNama-June-2025.html	f
KHI-0013	23	Pending Review	https://tabbaheart.org/	f
KHI-0013	24	Pending Review	https://tabbaheart.org/	f
KHI-0013	36	Pending Review	https://tabbaheart.org/	f
KHI-0013	37	Pending Review	https://tabbaheart.org/	f
KHI-0013	39	Pending Review	https://tabbaheart.org/	f
KHI-0013	40	Pending Review	https://tabbaheart.org/	f
KHI-0013	41	Pending Review	https://tabbaheart.org/	f
KHI-0013	66	Pending Review	https://tabbaheart.org/	f
KHI-0022	34	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	37	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	44	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	55	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	57	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	60	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0036	23	Pending Review	https://www.nicvd.org/support-nicvd	f
KHI-0036	24	Pending Review	https://www.nicvd.org/support-nicvd	f
KHI-0036	30	Pending Review	https://nicvd.org/	f
KHI-0036	36	Pending Review	https://www.nicvd.org/support-nicvd	f
KHI-0036	37	Pending Review	https://nicvd.org/	f
KHI-0036	44	Pending Review	https://nicvd.org/	f
KHI-0036	46	Pending Review	https://www.nicvd.org/support-nicvd	f
KHI-0036	51	Pending Review	https://www.nicvd.org/support-nicvd	f
KHI-0036	52	Pending Review	https://www.nicvd.org/support-nicvd	f
KHI-0036	60	Pending Review	https://www.nicvd.org/support-nicvd	f
KHI-0036	65	Pending Review	https://www.nicvd.org/support-nicvd	f
KHI-0036	71	Pending Review	https://www.nicvd.org/support-nicvd	f
KHI-0047	29	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	30	Pending Review	https://www.chk.gov.pk/departments/sample2.php	f
KHI-0047	37	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	50	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	54	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	60	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0050	26	Pending Review	https://patel-hospital.org.pk/specialty-services	f
KHI-0050	28	Pending Review	https://patel-hospital.org.pk/specialty-services	f
KHI-0050	35	Pending Review	https://patel-hospital.org.pk/specialty-services	f
KHI-0050	41	Pending Review	https://patel-hospital.org.pk/specialty-services	f
KHI-0050	42	Pending Review	https://patel-hospital.org.pk/specialty-services	f
KHI-0050	45	Pending Review	https://patel-hospital.org.pk/specialty-services	f
KHI-0050	48	Pending Review	https://patel-hospital.org.pk/specialty-services	f
KHI-0050	49	Pending Review	https://patel-hospital.org.pk/specialty-services	f
KHI-0025	185	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0050	58	Pending Review	https://patel-hospital.org.pk/specialty-services	f
KHI-0050	67	Pending Review	https://patel-hospital.org.pk/specialty-services	f
KHI-0050	68	Pending Review	https://patel-hospital.org.pk/specialty-services	f
KHI-0050	73	Pending Review	https://patel-hospital.org.pk/specialty-services	f
KHI-0075	37	Pending Review	https://www.lnh.edu.pk/	f
KHI-0075	38	Pending Review	https://www.lnh.edu.pk/	f
KHI-0075	40	Pending Review	https://www.lnh.edu.pk/	f
KHI-0075	57	Pending Review	https://www.lnh.edu.pk/	f
KHI-0075	62	Pending Review	https://www.lnh.edu.pk/	f
KHI-0075	63	Pending Review	https://www.lnh.edu.pk/	f
KHI-0047	80	Pending Review	https://www.chk.gov.pk/departments/medicine.php	f
KHI-0047	86	Pending Review	https://www.chk.gov.pk/departments/medicine.php	f
KHI-0047	87	Pending Review	https://www.chk.gov.pk/departments/medicine.php	f
KHI-0047	84	Pending Review	https://www.chk.gov.pk/departments/medicine.php	f
KHI-0047	83	Pending Review	https://www.chk.gov.pk/departments/medicine.php	f
KHI-0047	76	Pending Review	https://www.chk.gov.pk/departments/medicine.php	f
KHI-0047	82	Pending Review	https://www.chk.gov.pk/departments/medicine.php	f
KHI-0047	75	Pending Review	https://www.chk.gov.pk/departments/medicine.php	f
KHI-0047	33	Pending Review	https://chk.gov.pk/departments/diagnostic_radiology.php	f
KHI-0047	79	Pending Review	https://chk.gov.pk/departments/diagnostic_radiology.php	f
KHI-0047	85	Pending Review	https://chk.gov.pk/departments/diagnostic_radiology.php	f
KHI-0047	77	Pending Review	https://chk.gov.pk/departments/diagnostic_radiology.php	f
KHI-0047	81	Pending Review	https://chk.gov.pk/departments/diagnostic_radiology.php	f
KHI-0047	78	Pending Review	https://chk.gov.pk/departments/diagnostic_radiology.php	f
OSM-node-4758017032	72	Pending Review	https://www.kashifiqbal.com/our-services/	f
OSM-node-4758017032	74	Pending Review	https://www.kashifiqbal.com/our-services/	f
OSM-node-4758017032	89	Pending Review	https://www.kashifiqbal.com/our-services/	f
OSM-node-4758017032	90	Pending Review	https://www.kashifiqbal.com/our-services/	f
OSM-node-4758017032	91	Pending Review	https://www.kashifiqbal.com/our-services/	f
OSM-node-4758017032	92	Pending Review	https://www.kashifiqbal.com/our-services/	f
OSM-node-4737685500	93	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-12162733850	94	Pending Review	https://www.brecorder.com/news/40287091/alkhidmat-opens-new-diagnostic-lab-in-nazimabad	f
OSM-node-4737685500	95	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-4758017032	96	Pending Review	https://www.kashifiqbal.com/our-services/	f
OSM-node-4739600300	97	Pending Review	https://remedialcentre.com/a.html	f
OSM-node-4739600300	98	Pending Review	https://remedialcentre.com/a.html	f
OSM-node-4739600300	99	Pending Review	https://remedialcentre.com/a.html	f
OSM-node-4758017032	100	Pending Review	https://www.kashifiqbal.com/our-services/	f
OSM-node-4770282107	101	Pending Review	https://chughtailab.com/locations/?code=e1cgmY8nZO+16BTarQeHTpfC8qlqIn%2FC4iSa9qleHxo%3D	f
OSM-node-4758017032	102	Pending Review	https://www.kashifiqbal.com/our-services/	f
OSM-node-4739600300	102	Pending Review	https://remedialcentre.com/a.html	f
OSM-node-12132023705	103	Pending Review	https://www.duhs.edu.pk/events/new-collection-center-of-dow-lab-at-hussainabad/	f
OSM-node-12140191699	103	Pending Review	https://staginghospitals.aku.edu/pakistan/Pages/Find-a-Location.aspx	f
OSM-node-4737685500	103	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-4739600300	104	Pending Review	https://remedialcentre.com/a.html	f
OSM-node-4739600300	105	Pending Review	https://remedialcentre.com/a.html	f
OSM-node-4739600300	106	Pending Review	https://remedialcentre.com/a.html	f
OSM-node-4737685500	107	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-4739600300	108	Pending Review	https://remedialcentre.com/a.html	f
OSM-node-4758017032	109	Pending Review	https://www.kashifiqbal.com/our-services/	f
OSM-node-4739600300	110	Pending Review	https://remedialcentre.com/a.html	f
OSM-node-4758017032	111	Pending Review	https://www.kashifiqbal.com/our-services/	f
OSM-node-4737685500	113	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-4737685500	114	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-12151204207	102	Pending Review	https://husaini.org/locate-us/	f
KHI-0079	57	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0055	99	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0079	102	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0055	102	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0079	105	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0079	107	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0079	108	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0079	117	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0007	119	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0079	120	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0007	121	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0079	122	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0025	192	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0055	123	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0027	124	Pending Review	https://nich.pk/about-us/	f
KHI-0079	125	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0079	128	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0079	129	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0064	131	Pending Review	https://www.thenews.pk/print/1447320-wahab-inaugurates-opd-block-at-abbasi-shaheed-hospital	f
KHI-0027	131	Pending Review	https://nich.pk/about-us/	f
KHI-0079	131	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0055	131	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0079	132	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0027	133	Pending Review	https://nich.pk/about-us/	f
KHI-0027	134	Pending Review	https://nich.pk/about-us/	f
KHI-0007	136	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0079	138	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0007	140	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0079	141	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0055	141	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	142	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0007	143	Pending Review	https://indushospital.org.pk/korangi-campus/	f
KHI-0064	144	Pending Review	https://cdc.gos.pk/sentinel_sites_tb.php	f
KHI-0079	145	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0027	32	Pending Review	https://nich.pk/our-projects/	f
KHI-0027	60	Pending Review	https://nich.pk/our-projects/	f
KHI-0027	75	Pending Review	https://nich.pk/our-projects/	f
KHI-0027	147	Pending Review	https://nich.pk/our-projects/	f
KHI-0027	150	Pending Review	https://nich.pk/our-projects/	f
KHI-0027	151	Pending Review	https://nich.pk/our-projects/	f
KHI-0027	152	Pending Review	https://nich.pk/our-projects/	f
KHI-0054	167	Pending Review	https://mamjihospital.com/	f
KHI-0054	23	Pending Review	https://mamjihospital.com/	f
KHI-0054	24	Pending Review	https://mamjihospital.com/	f
KHI-0054	155	Pending Review	https://mamjihospital.com/	f
KHI-0054	160	Pending Review	https://mamjihospital.com/	f
KHI-0054	169	Pending Review	https://mamjihospital.com/	f
KHI-0054	76	Pending Review	https://mamjihospital.com/	f
KHI-0054	172	Pending Review	https://mamjihospital.com/	f
KHI-0054	161	Pending Review	https://mamjihospital.com/	f
KHI-0054	162	Pending Review	https://mamjihospital.com/	f
KHI-0054	157	Pending Review	https://mamjihospital.com/	f
KHI-0054	79	Pending Review	https://mamjihospital.com/	f
KHI-0054	171	Pending Review	https://mamjihospital.com/	f
KHI-0054	153	Pending Review	https://mamjihospital.com/	f
KHI-0054	166	Pending Review	https://mamjihospital.com/	f
KHI-0023	37	Pending Review	https://southcityhospital.org/	f
KHI-0023	75	Pending Review	https://southcityhospital.org/	f
KHI-0023	164	Pending Review	https://southcityhospital.org/	f
KHI-0023	158	Pending Review	https://southcityhospital.org/	f
KHI-0023	170	Pending Review	https://southcityhospital.org/	f
KHI-0008	35	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	55	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	57	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	60	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	80	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	84	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	89	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	105	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	123	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	143	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	158	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	171	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	178	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	179	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	192	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	193	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	194	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	204	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	206	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	207	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	208	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	210	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	214	Pending Review	https://dsh.com.pk/our_services	f
KHI-0023	105	Pending Review	https://southcityhospital.org/about-us/our-facilities/	f
KHI-0023	196	Pending Review	https://southcityhospital.org/about-us/our-facilities/	f
KHI-0023	210	Pending Review	https://southcityhospital.org/about-us/our-facilities/	f
KHI-0023	215	Pending Review	https://southcityhospital.org/about-us/our-facilities/	f
KHI-0025	35	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	57	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	60	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	89	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	105	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	143	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	158	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	193	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	199	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	203	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	214	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	215	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0033	33	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0033	72	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0033	77	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0033	80	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0033	95	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0033	96	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0033	123	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0033	162	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0033	166	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0033	174	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0033	188	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0033	193	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0033	212	Pending Review	https://www.cgh-k.com/Home/Services	f
KHI-0046	33	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	55	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	72	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	105	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	158	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	166	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	176	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	189	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	190	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	191	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	193	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	195	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	197	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	214	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0033	55	Pending Review	https://www.cgh-k.com/Home/About	f
KHI-0033	219	Pending Review	https://www.cgh-k.com/Home/About	f
KHI-0033	229	Pending Review	https://www.cgh-k.com/Home/About	f
KHI-0035	55	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	60	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	123	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	193	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	214	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	230	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0056	6	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	35	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	80	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	89	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	123	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	218	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	230	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	231	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	235	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	238	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0066	55	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	60	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	72	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	95	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	123	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	166	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	193	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	232	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	234	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0056	19	Pending Review	https://nmc.net.pk/	f
KHI-0056	33	Pending Review	https://nmc.net.pk/	f
KHI-0056	79	Pending Review	https://nmc.net.pk/	f
KHI-0056	190	Pending Review	https://nmc.net.pk/	f
KHI-0056	296	Pending Review	https://nmc.net.pk/	f
KHI-0008	64	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	297	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	299	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	312	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	314	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	316	Pending Review	https://dsh.com.pk/our_services	f
KHI-0008	317	Pending Review	https://dsh.com.pk/our_services	f
KHI-0052	35	Pending Review	https://thecancerfoundation.pk/medical-oncology/	f
KHI-0052	44	Pending Review	https://thecancerfoundation.pk/medical-oncology/	f
KHI-0052	55	Pending Review	https://thecancerfoundation.pk/medical-oncology/	f
KHI-0052	57	Pending Review	https://thecancerfoundation.pk/medical-oncology/	f
KHI-0052	60	Pending Review	https://thecancerfoundation.pk/medical-oncology/	f
KHI-0052	80	Pending Review	https://thecancerfoundation.pk/medical-oncology/	f
KHI-0052	193	Pending Review	https://thecancerfoundation.pk/medical-oncology/	f
KHI-0052	230	Pending Review	https://thecancerfoundation.pk/medical-oncology/	f
KHI-0052	300	Pending Review	https://thecancerfoundation.pk/medical-oncology/	f
KHI-0052	308	Pending Review	https://thecancerfoundation.pk/medical-oncology/	f
KHI-0052	311	Pending Review	https://thecancerfoundation.pk/medical-oncology/	f
KHI-0052	318	Pending Review	https://thecancerfoundation.pk/medical-oncology/	f
KHI-0057	44	Pending Review	https://tabbakidney.org/inpatient-services/	f
KHI-0057	60	Pending Review	https://tabbakidney.org/hospital-introduction/	f
KHI-0057	193	Pending Review	https://tabbakidney.org/hospital-introduction/	f
KHI-0057	230	Pending Review	https://tabbakidney.org/hospital-introduction/	f
KHI-0057	304	Pending Review	https://tabbakidney.org/dialysis/	f
KHI-0015	321	Pending Review	https://dressalab.com/pages/departments	f
KHI-0015	323	Pending Review	https://dressalab.com/pages/departments	f
KHI-0015	333	Pending Review	https://dressalab.com/pages/departments	f
KHI-0015	335	Pending Review	https://dressalab.com/pages/departments	f
KHI-0015	350	Pending Review	https://dressalab.com/pages/departments	f
KHI-0015	356	Pending Review	https://dressalab.com/pages/departments	f
KHI-0015	361	Pending Review	https://dressalab.com/pages/departments	f
KHI-0018	158	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	170	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	192	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	234	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	332	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	339	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	345	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	346	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	362	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0028	340	Pending Review	https://hashmanis.com.pk/services/general-services/	f
KHI-0102	328	Pending Review	https://aieh.pk/special-clinics/	f
KHI-0102	329	Pending Review	https://aieh.pk/special-clinics/	f
KHI-0102	347	Pending Review	https://aieh.pk/special-clinics/	f
KHI-0102	348	Pending Review	https://aieh.pk/special-clinics/	f
KHI-0102	355	Pending Review	https://aieh.pk/special-clinics/	f
KHI-0102	359	Pending Review	https://aieh.pk/special-clinics/	f
KHI-0102	363	Pending Review	https://aieh.pk/special-clinics/	f
KHI-0127	33	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	55	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	57	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	72	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	74	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	79	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	142	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	169	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	218	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	325	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	331	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	336	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	337	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	349	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	353	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	357	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	358	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
OSM-node-4611200091	322	Pending Review	https://nibd.edu.pk/locations/karachi/	f
OSM-node-4611200091	324	Pending Review	https://nibd.edu.pk/locations/karachi/	f
OSM-node-4611200091	326	Pending Review	https://nibd.edu.pk/locations/karachi/	f
KHI-0040	23	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	24	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	80	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	87	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	95	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	96	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	105	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	169	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	188	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	192	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	193	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	332	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	345	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	367	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	368	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	369	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	375	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	387	Pending Review	https://kmh.org.pk/services/	f
KHI-0049	57	Pending Review	https://imamclinic.com/	f
KHI-0049	143	Pending Review	https://imamclinic.com/	f
KHI-0049	214	Pending Review	https://imamclinic.com/	f
KHI-0049	332	Pending Review	https://imamclinic.com/	f
KHI-0067	55	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	72	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	74	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	105	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	169	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	193	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	332	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	339	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	372	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0080	33	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	55	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	60	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	72	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	74	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	79	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	169	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	193	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	332	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	373	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	374	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	383	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	384	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	390	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	392	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	395	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	402	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0099	33	Pending Review	https://altibri.edu.pk/hospital.html	f
KHI-0099	57	Pending Review	https://altibri.edu.pk/hospital.html	f
KHI-0099	72	Pending Review	https://altibri.edu.pk/hospital.html	f
KHI-0099	79	Pending Review	https://altibri.edu.pk/hospital.html	f
KHI-0099	105	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	190	Pending Review	https://altibri.edu.pk/hospital.html	f
KHI-0099	193	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	332	Pending Review	https://altibri.edu.pk/hospital.html	f
KHI-0099	376	Pending Review	https://altibri.edu.pk/hospital.html	f
KHI-0017	72	Pending Review	https://kiranaech.gov.pk/About/News/Detail?LatestUpdateId=7	f
KHI-0017	142	Pending Review	https://kiranaech.gov.pk/About/News/Detail?LatestUpdateId=7	f
KHI-0017	169	Pending Review	https://kiranaech.gov.pk/About/News/Detail?LatestUpdateId=7	f
KHI-0017	373	Pending Review	https://kiranaech.gov.pk/About/News/Detail?LatestUpdateId=7	f
KHI-0017	405	Pending Review	https://kiranaech.gov.pk/About/News/Detail?LatestUpdateId=7	f
KHI-0017	420	Pending Review	https://kiranaech.gov.pk/About/News/Detail?LatestUpdateId=7	f
KHI-0017	426	Pending Review	https://kiranaech.gov.pk/About/News/Detail?LatestUpdateId=7	f
KHI-0019	348	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0019	407	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0019	408	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0019	409	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0019	412	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0019	415	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0019	419	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0019	425	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0019	429	Pending Review	https://www.akhtareye.com.pk/eye_care.html	f
KHI-0030	55	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	f
KHI-0030	57	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	f
KHI-0030	117	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	f
KHI-0030	120	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	f
KHI-0030	129	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	f
KHI-0030	138	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	f
KHI-0030	145	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	f
KHI-0030	193	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	f
KHI-0030	339	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	f
KHI-0030	410	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	f
KHI-0015	384	Pending Review	https://dressalab.com/	f
KHI-0015	431	Pending Review	https://dressalab.com/	f
KHI-0015	433	Pending Review	https://dressalab.com/	f
KHI-0015	443	Pending Review	https://dressalab.com/	f
KHI-0015	444	Pending Review	https://dressalab.com/	f
KHI-0015	449	Pending Review	https://dressalab.com/	f
KHI-0015	450	Pending Review	https://dressalab.com/	f
KHI-0029	35	Pending Review	https://www.lifelinehospital.com.pk/	f
KHI-0029	55	Pending Review	https://www.lifelinehospital.com.pk/	f
KHI-0029	57	Pending Review	https://www.lifelinehospital.com.pk/	f
KHI-0029	72	Pending Review	https://www.lifelinehospital.com.pk/	f
KHI-0029	74	Pending Review	https://www.lifelinehospital.com.pk/	f
KHI-0029	105	Pending Review	https://www.lifelinehospital.com.pk/	f
KHI-0029	158	Pending Review	https://www.lifelinehospital.com.pk/	f
KHI-0029	192	Pending Review	https://www.lifelinehospital.com.pk/	f
KHI-0029	194	Pending Review	https://www.lifelinehospital.com.pk/	f
KHI-0029	332	Pending Review	https://www.lifelinehospital.com.pk/	f
KHI-0029	432	Pending Review	https://www.lifelinehospital.com.pk/	f
KHI-0029	441	Pending Review	https://www.lifelinehospital.com.pk/	f
KHI-0069	55	Pending Review	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	f
KHI-0069	77	Pending Review	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	f
KHI-0069	89	Pending Review	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	f
KHI-0069	105	Pending Review	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	f
KHI-0069	158	Pending Review	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	f
KHI-0069	332	Pending Review	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	f
KHI-0069	434	Pending Review	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	f
KHI-0069	436	Pending Review	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	f
KHI-0004	55	Pending Review	https://toclinic.net/services/	f
KHI-0004	57	Pending Review	https://toclinic.net/services/	f
KHI-0004	60	Pending Review	https://toclinic.net/services/	f
KHI-0004	74	Pending Review	https://toclinic.net/services/	f
KHI-0004	105	Pending Review	https://toclinic.net/services/	f
KHI-0004	332	Pending Review	https://toclinic.net/services/	f
KHI-0004	345	Pending Review	https://toclinic.net/services/	f
KHI-0004	434	Pending Review	https://toclinic.net/services/	f
KHI-0004	453	Pending Review	https://toclinic.net/services/	f
KHI-0004	456	Pending Review	https://toclinic.net/services/	f
KHI-0004	457	Pending Review	https://toclinic.net/services/	f
KHI-0004	458	Pending Review	https://toclinic.net/services/	f
KHI-0004	459	Pending Review	https://toclinic.net/services/	f
KHI-0004	460	Pending Review	https://toclinic.net/services/	f
KHI-0004	466	Pending Review	https://toclinic.net/services/	f
KHI-0004	467	Pending Review	https://toclinic.net/services/	f
KHI-0004	468	Pending Review	https://toclinic.net/services/	f
KHI-0004	469	Pending Review	https://toclinic.net/services/	f
KHI-0004	470	Pending Review	https://toclinic.net/services/	f
KHI-0087	472	Pending Review	https://aas.org.pk/department/	f
KHI-0087	55	Pending Review	https://aas.org.pk/department/	f
KHI-0087	434	Pending Review	https://aas.org.pk/department/	f
KHI-0087	475	Pending Review	https://aas.org.pk/department/	f
KHI-0087	476	Pending Review	https://aas.org.pk/department/	f
KHI-0087	477	Pending Review	https://aas.org.pk/department/	f
KHI-0087	372	Pending Review	https://aas.org.pk/department/	f
KHI-0087	136	Pending Review	https://aas.org.pk/department/	f
KHI-0087	480	Pending Review	https://aas.org.pk/department/	f
KHI-0087	481	Pending Review	https://aas.org.pk/department/	f
KHI-0087	89	Pending Review	https://aas.org.pk/department/	f
KHI-0087	72	Pending Review	https://aas.org.pk/department/	f
KHI-0087	484	Pending Review	https://aas.org.pk/department/	f
KHI-0087	485	Pending Review	https://aas.org.pk/department/	f
\.


--
-- TOC entry 6230 (class 0 OID 17580)
-- Dependencies: 239
-- Data for Name: facility_specialty; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.facility_specialty (facility_id, specialty_id, verification_status, source_url, is_mock) FROM stdin;
KHI-0075	1	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0047	1	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0050	1	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0047	2	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0050	2	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0050	3	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0075	4	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0047	4	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0050	4	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0047	5	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0050	5	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0047	7	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	8	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0050	8	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0047	9	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0050	9	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0050	10	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0050	11	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0050	12	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0050	13	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0050	14	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0047	15	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0050	15	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0075	16	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0047	16	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0050	16	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0050	17	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0075	20	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0050	20	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0047	6	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0050	6	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0050	7	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0047	10	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0075	12	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0047	17	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0047	18	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0050	18	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0075	19	Pending Review	https://www.lnh.edu.pk/departments	f
KHI-0047	19	Pending Review	https://www.chk.gov.pk/departments.php	f
KHI-0050	19	Pending Review	https://patel-hospital.org.pk/departments	f
KHI-0075	21	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	13	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	22	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	23	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	5	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	15	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	24	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	25	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	26	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	3	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	2	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	18	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	8	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	10	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	6	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	27	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	7	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	28	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	29	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	14	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	30	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	31	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	11	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0075	32	Pending Review	https://www.lnh.edu.pk/schedule/opdschedule	f
KHI-0006	1	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	3	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	4	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	5	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	6	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	7	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	8	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	10	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	11	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	13	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	15	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	17	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	18	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	19	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	23	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	25	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	36	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	47	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0006	57	Pending Review	https://mmi.edu.pk/our-specialties/	f
KHI-0007	7	Pending Review	https://indushospital.org.pk/pediatric-services/	f
KHI-0007	28	Pending Review	https://indushospital.org.pk/pediatric-services/	f
KHI-0007	54	Pending Review	https://indushospital.org.pk/pediatric-services/	f
KHI-0007	55	Pending Review	https://indushospital.org.pk/pediatric-services/	f
KHI-0013	1	Pending Review	https://tabbaheart.org/	f
KHI-0013	38	Pending Review	https://tabbaheart.org/	f
KHI-0013	44	Pending Review	https://tabbaheart.org/	f
KHI-0022	6	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	7	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	8	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	9	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	10	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	18	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	20	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	23	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	36	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	53	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0022	60	Pending Review	https://hospitals.aku.edu/pakistan/facility/akuh-main-campus	f
KHI-0036	1	Pending Review	https://nicvd.org/	f
KHI-0036	16	Pending Review	https://nicvd.org/	f
KHI-0007	71	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	3	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	14	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	23	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	67	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	15	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	75	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0006	32	Pending Review	https://mmi.edu.pk/find-a-doctor/	f
KHI-0007	66	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0006	72	Pending Review	https://mmi.edu.pk/find-a-doctor/	f
KHI-0007	24	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0013	2	Pending Review	https://tabbaheart.org/doctors/dr-asad-akram-faruqi/	f
KHI-0013	5	Pending Review	https://tabbaheart.org/doctors/dr-asma-bandhani/	f
KHI-0013	12	Pending Review	https://tabbaheart.org/doctors/dr-m-yaqoob-ahmedani/	f
KHI-0022	1	Pending Review	https://hospitals.aku.edu/pakistan/doctor/07586f19-a5be-48f5-83c0-34de89725b9c	f
KHI-0036	2	Pending Review	https://nicvd.org/opd-schedule	f
KHI-0036	20	Pending Review	https://nicvd.org/opd-schedule	f
KHI-0036	27	Pending Review	https://nicvd.org/opd-schedule	f
KHI-0036	78	Pending Review	https://nicvd.org/opd-schedule	f
KHI-0036	84	Pending Review	https://nicvd.org/opd-schedule	f
KHI-0007	11	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	13	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	93	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	6	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	1	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0047	60	Pending Review	https://chk.gov.pk/doctors.php	f
KHI-0007	95	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	5	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	25	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0047	28	Pending Review	https://chk.gov.pk/doctors.php	f
KHI-0047	57	Pending Review	https://chk.gov.pk/doctors.php	f
KHI-0007	44	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	90	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0047	20	Pending Review	https://chk.gov.pk/doctors.php	f
KHI-0047	25	Pending Review	https://chk.gov.pk/doctors.php	f
KHI-0007	20	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
KHI-0007	19	Pending Review	https://indushospital.org.pk/doctor-category/korangi-campus/	f
OSM-node-4737685500	2	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-4737685500	4	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-4737685500	5	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-4737685500	11	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-4737685500	12	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-4737685500	18	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-4737685500	25	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-4737685500	117	Pending Review	https://staginghospitals.aku.edu/pakistan/medical-and-diagnostics/medical-centres/medical-centres/Pages/default.aspx	f
OSM-node-4740117260	5	Pending Review	https://oladoc.com/pakistan/karachi/dr/gastroenterologist/ayesha-zia-gastroenterology/2707609	f
OSM-node-4740117260	25	Pending Review	https://oladoc.com/pakistan/karachi/dr/internal-medicine-specialist/muhammad-kamil/484032	f
KHI-0055	2	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	3	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	4	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	5	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	6	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0027	7	Pending Review	https://nich.pk/about-us/	f
KHI-0079	7	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0055	9	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	10	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	11	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	13	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	15	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	17	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0079	18	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	f
KHI-0055	18	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	19	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	20	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	25	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0027	28	Pending Review	https://nich.pk/about-us/	f
KHI-0055	31	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	32	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	36	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	57	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	60	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0055	143	Pending Review	https://jpmc.edu.pk/composition-of-jpmc.php	f
KHI-0079	4	Pending Review	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	f
KHI-0079	9	Pending Review	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	f
KHI-0079	15	Pending Review	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	f
KHI-0079	19	Pending Review	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	f
KHI-0079	25	Pending Review	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	f
KHI-0079	5	Pending Review	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	f
KHI-0079	2	Pending Review	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	f
KHI-0079	23	Pending Review	https://staginghospitals.aku.edu/pakistan/Kharadar/Pages/clinic-schedule.aspx	f
KHI-0021	19	Pending Review	https://www.openstreetmap.org/node/5128335472	f
OSM-node-4758017032	158	Pending Review	https://www.openstreetmap.org/node/4758017032	f
KHI-0023	6	Pending Review	https://southcityhospital.org/about-us/our-facilities/	f
KHI-0023	15	Pending Review	https://southcityhospital.org/about-us/our-facilities/	f
KHI-0023	16	Pending Review	https://southcityhospital.org/about-us/our-facilities/	f
KHI-0023	18	Pending Review	https://southcityhospital.org/about-us/our-facilities/	f
KHI-0025	7	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	15	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	18	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	25	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0025	176	Pending Review	https://kgh.org.pk/about-us/	f
KHI-0046	1	Pending Review	https://ladydufferinhospital.org/our-doctors/	f
KHI-0046	5	Pending Review	https://ladydufferinhospital.org/our-doctors/	f
KHI-0046	7	Pending Review	https://ladydufferinhospital.org/our-doctors/	f
KHI-0046	11	Pending Review	https://ladydufferinhospital.org/our-doctors/	f
KHI-0046	12	Pending Review	https://ladydufferinhospital.org/our-doctors/	f
KHI-0046	15	Pending Review	https://ladydufferinhospital.org/our-doctors/	f
KHI-0046	18	Pending Review	https://ladydufferinhospital.org/our-doctors/	f
KHI-0046	24	Pending Review	https://ladydufferinhospital.org/our-doctors/	f
KHI-0046	25	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	117	Pending Review	https://ladydufferinhospital.org/our-doctors/	f
KHI-0046	165	Pending Review	https://ladydufferinhospital.org/our-doctors/	f
KHI-0046	171	Pending Review	https://ladydufferinhospital.org/our-doctors/	f
KHI-0046	173	Pending Review	https://ladydufferinhospital.org/services/	f
KHI-0046	175	Pending Review	https://ladydufferinhospital.org/our-doctors/	f
KHI-0054	1	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	2	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	3	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	4	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	5	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	6	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	7	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	8	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	9	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	10	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	11	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	12	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	13	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	14	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	15	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	17	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	18	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	19	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	20	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	28	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	31	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	57	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	160	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	163	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	176	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	186	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	189	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0054	192	Pending Review	https://mamjihospital.com/consultants/	f
KHI-0023	1	Pending Review	https://southcityhospital.org/category/treatments-and-specialties/	f
KHI-0054	195	Pending Review	https://mamjihospital.com/general-physician/	f
KHI-0023	197	Pending Review	https://southcityhospital.org/category/treatments-and-specialties/	f
KHI-0008	13	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0033	1	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	2	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	3	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	4	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	5	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	6	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	7	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	9	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	11	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	13	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	15	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	18	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	19	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	22	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	36	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	53	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	57	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	60	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	195	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0033	235	Pending Review	https://www.cgh-k.com/Consultant/PhysiciansAndProfessionals	f
KHI-0035	1	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	2	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	3	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	4	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	5	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	6	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	7	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	8	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	9	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	10	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	11	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	12	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	13	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	14	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	18	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	19	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	24	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	25	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	36	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	47	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	57	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	72	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	95	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	160	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	189	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	219	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	225	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0035	229	Pending Review	https://www.ziauddinhospital.com/campuses/keamari/	f
KHI-0056	1	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	2	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	3	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	4	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	5	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	6	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	7	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	8	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	10	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	11	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	12	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	13	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	15	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	16	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	17	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	18	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	19	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	20	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	31	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	32	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	72	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	95	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0056	117	Pending Review	https://nmc.net.pk/care-centers/	f
KHI-0066	1	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	2	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	3	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	4	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	5	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	6	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	7	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	8	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	9	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	10	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	11	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	12	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	13	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	14	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	18	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	19	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	24	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	25	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	36	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	47	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	57	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	72	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	95	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	160	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	189	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	219	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	225	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0066	229	Pending Review	https://www.ziauddinhospital.com/campuses/clifton/	f
KHI-0008	1	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	2	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	3	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	4	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	5	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	6	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	7	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	8	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	9	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	10	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	11	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	12	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	14	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	15	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	17	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	18	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	19	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	20	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	24	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	31	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	32	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	57	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	72	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0008	176	Pending Review	https://www.dsh.com.pk/our_specialties	f
KHI-0035	53	Pending Review	https://lab.ziauddinhospital.com/keamari-campus-pathalogists.php	f
KHI-0066	53	Pending Review	https://lab.ziauddinhospital.com/clifton-campus-pathalogists.php	f
KHI-0008	23	Pending Review	https://oladoc.com/pakistan/Karachi/h/darul-sehat/473	f
KHI-0052	1	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	2	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	5	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	6	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	11	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	12	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	13	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	15	Pending Review	https://thecancerfoundation.pk/general-cancer-surgery/	f
KHI-0052	20	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	21	Pending Review	https://thecancerfoundation.pk/general-cancer-surgery/	f
KHI-0052	25	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	31	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	32	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	57	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	60	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	171	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	173	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	189	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	345	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	354	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	355	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	358	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	361	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	364	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	371	Pending Review	https://thecancerfoundation.pk/our-doctors-specialties/	f
KHI-0052	374	Pending Review	https://thecancerfoundation.pk/general-cancer-surgery/	f
KHI-0057	1	Pending Review	https://tabbakidney.org/outpatient-services/	f
KHI-0057	2	Pending Review	https://tabbakidney.org/our-doctors/	f
KHI-0057	3	Pending Review	https://tabbakidney.org/our-doctors/	f
KHI-0057	5	Pending Review	https://tabbakidney.org/our-doctors/	f
KHI-0057	8	Pending Review	https://tabbakidney.org/our-doctors/	f
KHI-0057	11	Pending Review	https://tabbakidney.org/our-doctors/	f
KHI-0057	12	Pending Review	https://tabbakidney.org/our-doctors/	f
KHI-0057	13	Pending Review	https://tabbakidney.org/our-doctors/	f
KHI-0057	15	Pending Review	https://tabbakidney.org/our-doctors/	f
KHI-0057	173	Pending Review	https://tabbakidney.org/our-doctors/	f
KHI-0057	186	Pending Review	https://tabbakidney.org/outpatient-services/	f
KHI-0057	361	Pending Review	https://tabbakidney.org/outpatient-services/	f
KHI-0057	366	Pending Review	https://tabbakidney.org/outpatient-services/	f
KHI-0057	373	Pending Review	https://tabbakidney.org/our-doctors/	f
KHI-0057	376	Pending Review	https://tabbakidney.org/our-doctors/	f
KHI-0018	1	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	2	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	3	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	4	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	5	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	6	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	7	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	8	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	9	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	10	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	11	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	12	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	13	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	14	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	15	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	17	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	18	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	19	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	23	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	24	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	31	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	32	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	57	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	60	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	72	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	117	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0018	379	Pending Review	https://www.duhs.edu.pk/dow-university-hospital/	f
KHI-0102	10	Pending Review	https://aieh.pk/special-clinics/	f
KHI-0127	8	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	53	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	60	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
KHI-0127	374	Pending Review	https://baitulsukoon.org/about-us/mission-vision/	f
OSM-node-4611200091	24	Pending Review	https://nibd.edu.pk/locations/karachi/	f
OSM-node-4611200091	358	Pending Review	https://nibd.edu.pk/locations/karachi/	f
KHI-0014	5	Pending Review	https://doctorlane.pk/karachi/hospitals/hill-park-general-hospital-hpgh-karachi	f
KHI-0014	7	Pending Review	https://doctorlane.pk/karachi/hospitals/hill-park-general-hospital-hpgh-karachi	f
KHI-0014	17	Pending Review	https://doctorlane.pk/karachi/hospitals/hill-park-general-hospital-hpgh-karachi	f
KHI-0014	18	Pending Review	https://doctorlane.pk/karachi/hospitals/hill-park-general-hospital-hpgh-karachi	f
KHI-0040	1	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	5	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	53	Pending Review	https://kmh.org.pk/services/	f
KHI-0040	60	Pending Review	https://kmh.org.pk/services/	f
KHI-0049	1	Pending Review	https://imamclinic.com/	f
KHI-0049	2	Pending Review	https://imamclinic.com/	f
KHI-0049	3	Pending Review	https://imamclinic.com/	f
KHI-0049	4	Pending Review	https://imamclinic.com/	f
KHI-0049	5	Pending Review	https://imamclinic.com/	f
KHI-0049	6	Pending Review	https://imamclinic.com/	f
KHI-0049	7	Pending Review	https://imamclinic.com/	f
KHI-0049	8	Pending Review	https://imamclinic.com/	f
KHI-0049	9	Pending Review	https://imamclinic.com/	f
KHI-0049	10	Pending Review	https://imamclinic.com/	f
KHI-0049	12	Pending Review	https://imamclinic.com/	f
KHI-0049	13	Pending Review	https://imamclinic.com/	f
KHI-0049	14	Pending Review	https://imamclinic.com/	f
KHI-0049	15	Pending Review	https://imamclinic.com/	f
KHI-0049	17	Pending Review	https://imamclinic.com/	f
KHI-0049	19	Pending Review	https://imamclinic.com/	f
KHI-0049	24	Pending Review	https://imamclinic.com/	f
KHI-0049	36	Pending Review	https://imamclinic.com/	f
KHI-0049	57	Pending Review	https://imamclinic.com/	f
KHI-0049	117	Pending Review	https://imamclinic.com/	f
KHI-0049	165	Pending Review	https://imamclinic.com/	f
KHI-0049	173	Pending Review	https://imamclinic.com/	f
KHI-0049	186	Pending Review	https://imamclinic.com/	f
KHI-0049	189	Pending Review	https://imamclinic.com/	f
KHI-0049	192	Pending Review	https://imamclinic.com/	f
KHI-0049	361	Pending Review	https://imamclinic.com/	f
KHI-0049	379	Pending Review	https://imamclinic.com/	f
KHI-0049	419	Pending Review	https://imamclinic.com/	f
KHI-0049	423	Pending Review	https://imamclinic.com/	f
KHI-0049	442	Pending Review	https://imamclinic.com/	f
KHI-0067	1	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	2	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	4	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	6	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	10	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	12	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	13	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	15	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0067	36	Pending Review	https://burhanihospital.org.pk/clinical-services/	f
KHI-0080	1	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	3	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	5	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	6	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	7	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	12	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	13	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	15	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0080	25	Pending Review	https://omihospital.com/about-us/omi-profile	f
KHI-0099	7	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	10	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	15	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	18	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	19	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	25	Pending Review	https://israuniversity.edu.pk/faculties-and-academics-karachi/	f
KHI-0099	36	Pending Review	https://altibri.edu.pk/hospital.html	f
KHI-0003	1	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	4	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	5	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	6	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	7	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	11	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	14	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	15	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	17	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	18	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	19	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	57	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	117	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0003	165	Pending Review	https://lyfehealthcare.com.pk/contact/	f
KHI-0017	8	Pending Review	https://kiranaech.gov.pk/	f
KHI-0017	219	Pending Review	https://kiranaech.gov.pk/	f
KHI-0019	10	Pending Review	https://www.akhtareye.com.pk/doctors_schedule.html	f
KHI-0019	12	Pending Review	https://www.akhtareye.com.pk/doctors_schedule.html	f
KHI-0019	19	Pending Review	https://www.akhtareye.com.pk/doctors_schedule.html	f
KHI-0019	36	Pending Review	https://www.akhtareye.com.pk/doctors_schedule.html	f
KHI-0019	457	Pending Review	https://www.akhtareye.com.pk/doctors_schedule.html	f
KHI-0030	7	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	f
KHI-0030	18	Pending Review	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	f
KHI-0004	6	Pending Review	https://toclinic.net/services/	f
KHI-0004	225	Pending Review	https://toclinic.net/services/	f
KHI-0004	476	Pending Review	https://toclinic.net/services/	f
KHI-0004	483	Pending Review	https://toclinic.net/services/	f
KHI-0021	1	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	3	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	4	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	5	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	6	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	7	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	9	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	10	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	13	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	15	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	17	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	36	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	117	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	186	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	472	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0021	477	Pending Review	https://amh.com.pk/consultant.html	f
KHI-0034	5	Pending Review	https://oladoc.com/pakistan/karachi/h/park-lane/304	f
KHI-0034	9	Pending Review	https://oladoc.com/pakistan/karachi/h/park-lane/304	f
KHI-0034	10	Pending Review	https://oladoc.com/pakistan/karachi/h/park-lane/304	f
KHI-0034	19	Pending Review	https://oladoc.com/pakistan/karachi/h/park-lane/304	f
KHI-0034	36	Pending Review	https://oladoc.com/pakistan/karachi/h/park-lane/304	f
KHI-0034	57	Pending Review	https://oladoc.com/pakistan/karachi/h/park-lane/304	f
KHI-0034	472	Pending Review	https://oladoc.com/pakistan/karachi/h/park-lane/304	f
\.


--
-- TOC entry 6223 (class 0 OID 17530)
-- Dependencies: 232
-- Data for Name: healthcare_facility; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.healthcare_facility (facility_id, facility_name, facility_type, ownership, country, province, city, district, area, address, phone, email, website, latitude, longitude, location, source_url, source_type, source_document_date, verification_status, location_verification, last_checked, research_notes, is_mock, created_at, updated_at, published_specialties, published_emergency, published_timings, original_directory_record, location_source_url, location_checked_at) FROM stdin;
KHI-0001	Karachi Lab & Diagnostic Centre	Diagnostic Laboratory	Private	Pakistan	Sindh	Karachi	\N	PECHS / Shaheed-e-Millat	Delhi Mercantile Medical Complex, Siraj-ud-Daula Road, off Shaheed-e-Millat	\N	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0001", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Karachi Lab & Diagnostic Centre", "Facility Type": "Diagnostic Laboratory", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "PECHS / Shaheed-e-Millat", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Delhi Mercantile Medical Complex, Siraj-ud-Daula Road, off Shaheed-e-Millat", "Departments / Specialties": null}	\N	\N
KHI-0002	Hassan General Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Malir Cantonment	Plot A-58/59, Shahrah-e-Faisal Road, Darakhshan Society	345-13000	hgh02@ymail.com	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0002", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Hassan General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Malir Cantonment", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Plot A-58/59, Shahrah-e-Faisal Road, Darakhshan Society", "Departments / Specialties": null}	\N	\N
KHI-0005	Aisha General Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Gulshan-e-Iqbal	B-10, FI-8, Allama Shabir Ahmed Usmani Road, Block 7	\N	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0005", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Aisha General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Iqbal", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "B-10, FI-8, Allama Shabir Ahmed Usmani Road, Block 7", "Departments / Specialties": null}	\N	\N
OSM-node-4737664783	FOMG Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	Shahrah e Faisal	\N	\N	\N	24.8851411	67.1750989	0101000020E6100000324404D234CB504070D86C9B98E23840	https://www.openstreetmap.org/node/4737664783	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4737664783	\N
OSM-node-4737685501	Dr Atiq Orthopedic & Medical Centre	Medical Centre	\N	Pakistan	Sindh	Karachi	\N	\N	National Highway	\N	\N	\N	24.8830274	67.1809059	0101000020E6100000D20957F693CB5040CF786C150EE23840	https://www.openstreetmap.org/node/4737685501	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4737685501	\N
OSM-node-4737689208	Al Mumtaz Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	National Highway	\N	\N	\N	24.8826404	67.1820404	0101000020E61000004023C78CA6CB5040DC20A4B8F4E13840	https://www.openstreetmap.org/node/4737689208	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4737689208	\N
OSM-node-4737814936	Aurangzeb Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	National Highway	\N	\N	\N	24.8591711	67.2079895	0101000020E6100000541A31B34FCD5040192B20A3F2DB3840	https://www.openstreetmap.org/node/4737814936	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4737814936	\N
KHI-0010	Infinity Eye Care Centre	Clinic / eye specialty	Private	Pakistan	Sindh	Karachi	\N	Clifton	Suite 05, Ground Floor, Clifton Garden 1, Block 3	021-35865220-21 / 0344-2593661	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0010", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Infinity Eye Care Centre", "Facility Type": "Clinic / eye specialty", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Clifton", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Suite 05, Ground Floor, Clifton Garden 1, Block 3", "Departments / Specialties": null}	\N	\N
OSM-node-4738010732	Midway Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	Nazimabad	Nawab Siddique Ali Khan Road	\N	\N	\N	24.9204202	67.0310582	0101000020E6100000735188DBFCC15040E99381A8A0EB3840	https://www.openstreetmap.org/node/4738010732	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4738010732	\N
OSM-node-4738135538	Lab Test Clinical Laboratory	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	North Nazimabad Town	North Nazimabad Block A	\N	\N	\N	24.9284022	67.0342363	0101000020E6100000823573ED30C25040D2883EC4ABED3840	https://www.openstreetmap.org/node/4738135538	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4738135538	\N
OSM-node-4739587133	MediComplex Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	North Nazimabad Town	Shahrah e Jahangir	\N	\N	\N	24.9416803	67.0492284	0101000020E61000003402E08E26C3504098C9CBF511F13840	https://www.openstreetmap.org/node/4739587133	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4739587133	\N
OSM-node-4739775279	Munawar Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	North Nazimabad Town	Allama Rasheed Turabi Road	\N	\N	\N	24.9318047	67.0517254	0101000020E6100000D7570D784FC3504054C2B8C08AEE3840	https://www.openstreetmap.org/node/4739775279	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4739775279	\N
KHI-0008	Darul Sehat Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Gulistan-e-Johar	ST-19, Abul Asar Hafeez Jalandhari Road, Block 15	021-111-300-999	\N	https://www.dsh.com.pk/contact-us	24.91424	67.12749	0101000020E61000004A24D1CB28C85040EEB1F4A10BEA3840	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0008", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Darul Sehat Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulistan-e-Johar", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "ST-19, Abul Asar Hafeez Jalandhari Road, Block 15", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5128368408	2026-11-29 16:40:25.550319+05
KHI-0011	Darul Shifa (Khumeni) Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Jaffer-e-Tayyar / Malir	26/6 Raja House Street, Jaffer-e-Tayyar Society	021-34405176 / 34405177 / 34408990	\N	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0011", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Darul Shifa (Khumeni) Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Jaffer-e-Tayyar / Malir", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-34405176 / 34405177 / 34408990", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "26/6 Raja House Street, Jaffer-e-Tayyar Society", "Departments / Specialties": null}	\N	\N
KHI-0012	Razia Medical Complex	Medical Centre	Private	Pakistan	Sindh	Karachi	\N	Landhi / Cattle Colony	Road 7½, Commercial Area, Cattle Colony, Landhi	0331-2020307	\N	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0012", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Razia Medical Complex", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Landhi / Cattle Colony", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "0331-2020307", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Road 7½, Commercial Area, Cattle Colony, Landhi", "Departments / Specialties": null}	\N	\N
KHI-0024	Institute of Orthopaedics & Surgery	Specialty Hospital	Private	Pakistan	Sindh	Karachi	\N	PECHS	187-C, Block 2, PECHS, Shahrah-e-Quaideen	0213-4315407-11	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0024", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Institute of Orthopaedics & Surgery", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "PECHS", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "187-C, Block 2, PECHS, Shahrah-e-Quaideen", "Departments / Specialties": null}	\N	\N
KHI-0015	Dr. Essa Laboratory & Diagnostic Centres	Diagnostic Laboratory	Private	Pakistan	Sindh	Karachi	\N	DHA Phase V	5-C, Baddar Commercial Street 1, Phase V, DHA	021111786986	info@essalab.com	https://dressalab.com/	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0015", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Dr. Essa Laboratory & Diagnostic Centres", "Facility Type": "Diagnostic Laboratory", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "DHA Phase V", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "5-C, Baddar Commercial Street 1, Phase V, DHA", "Departments / Specialties": null}	\N	\N
KHI-0016	Fatima Medical Centre	Medical Centre	Private	Pakistan	Sindh	Karachi	\N	Korangi Crossing	Plot B-10, Sector 31-G, Main Korangi Crossing	\N	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0016", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Fatima Medical Centre", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Korangi Crossing", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Plot B-10, Sector 31-G, Main Korangi Crossing", "Departments / Specialties": null}	\N	\N
KHI-0105	Al-Khidmat Hospital Orangi 5	Hospital / welfare	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Opposite Orangi police station, Muhammad Nagar, Sector 5, Karachi	021-36654191	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0105", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al-Khidmat Hospital Orangi 5", "Facility Type": "Hospital / welfare", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0020	Ziauddin Hospital – Karachi campuses	Hospital	Private	Pakistan	Sindh	Karachi	\N	Clifton / multiple campuses	Clifton and multiple campuses across Karachi	+92 21 111942942	\N	\N	\N	\N	\N	https://commissionerkarachi.gos.pk/health	Government directory	Web page accessed 2026-11-13	Contact/address published by Commissioner Karachi	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://commissionerkarachi.gos.pk/health", "Facility ID": "KHI-0020", "Source Type": "Government directory", "Last Checked": "2026-11-13", "Facility Name": "Ziauddin Hospital – Karachi campuses", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Clifton / multiple campuses", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Contact/address published by Commissioner Karachi", "Ownership / Category": "Private", "Phone (as published)": "+92 21 111942942", "Source Document Date": "Web page accessed 2026-11-13", "Address (as published)": "Clifton and multiple campuses across Karachi", "Departments / Specialties": null}	\N	\N
OSM-node-4739782289	City Medical Centre	Medical Centre	\N	Pakistan	Sindh	Karachi	\N	\N	دیار حبیب روڈ	\N	\N	\N	24.8682626	67.3539676	0101000020E6100000FE75B867A7D6504006572F7546DE3840	https://www.openstreetmap.org/node/4739782289	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4739782289	\N
OSM-node-4740020149	A To Z Clinic	Clinic	\N	Pakistan	Sindh	Karachi	\N	\N	Shahrah Sher Shah Suri	\N	\N	\N	24.9658342	67.0630589	0101000020E6100000314E322809C45040BB5BFEE840F73840	https://www.openstreetmap.org/node/4740020149	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4740020149	\N
OSM-node-4740020151	Shed Homes Complex & Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	Shahrah Sher Shah Suri	\N	\N	\N	24.9657302	67.0585065	0101000020E61000009E060C92BEC3504071C229183AF73840	https://www.openstreetmap.org/node/4740020151	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4740020151	\N
OSM-node-4740020152	Aiwan e Tijarat O Sanat Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	Shahrah Sher Shah Suri	\N	\N	\N	24.965884	67.0568476	0101000020E6100000CAB61D64A3C35040CBBA7F2C44F73840	https://www.openstreetmap.org/node/4740020152	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4740020152	\N
OSM-node-4741344822	Florence Medical Centre	Clinic	\N	Pakistan	Sindh	Karachi	\N	North Nazimabad Town	Shahrah Jahangir	\N	\N	\N	24.9419766	67.0481255	0101000020E6100000A226FA7C14C35040E798E26025F13840	https://www.openstreetmap.org/node/4741344822	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4741344822	\N
OSM-node-4742815625	Ali Clinic	Clinic	\N	Pakistan	Sindh	Karachi	\N	Clifton	Clifton	\N	\N	\N	24.8116334	67.0176635	0101000020E61000004EB5166621C150405F57DD34C7CF3840	https://www.openstreetmap.org/node/4742815625	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4742815625	\N
OSM-node-4761891273	Al-Hayat Clinic	Clinic	\N	Pakistan	Sindh	Karachi	\N	Clifton	Clifton	\N	\N	\N	24.8156498	67.0215875	0101000020E610000027A089B061C150402BFDDF6CCED03840	https://www.openstreetmap.org/node/4761891273	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4761891273	\N
OSM-node-4762593168	Rameez Clinic	Clinic	\N	Pakistan	Sindh	Karachi	\N	\N	Rae Ave	\N	\N	\N	24.9043187	67.0805128	0101000020E610000033BA281F27C5504047A9296E81E73840	https://www.openstreetmap.org/node/4762593168	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4762593168	\N
OSM-node-4764575642	Model Colony Town Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	Saudabad Road	\N	\N	\N	24.9027827	67.1887172	0101000020E6100000558C4EF113CC504003E55BC41CE73840	https://www.openstreetmap.org/node/4764575642	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4764575642	\N
OSM-node-4764777143	Ain-Dental Clinic	Clinic	\N	Pakistan	Sindh	Karachi	\N	\N	Begum Khursheed Road	\N	\N	\N	24.8939403	67.1957944	0101000020E61000005B2F3CE587CC504091138145D9E43840	https://www.openstreetmap.org/node/4764777143	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4764777143	\N
OSM-node-4767455641	Pakistan Health Care Trust Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	Begum Khursheed Road	\N	\N	\N	24.9024554	67.1976322	0101000020E6100000BDE88601A6CC50403E192D5107E73840	https://www.openstreetmap.org/node/4767455641	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4767455641	\N
OSM-node-4767455654	Sindh Heart Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	Begum Khursheed Road	\N	\N	\N	24.9013601	67.2010517	0101000020E61000008813F307DECC5040576B1789BFE63840	https://www.openstreetmap.org/node/4767455654	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4767455654	\N
OSM-node-4767455692	Government Saudabad Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	Liaqat Road	\N	\N	\N	24.9030267	67.2112591	0101000020E6100000E05EE34485CD504031EAFFC12CE73840	https://www.openstreetmap.org/node/4767455692	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4767455692	\N
OSM-node-4767455693	Khokrapar No.2 Govt Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	Liaqat Road	\N	\N	\N	24.903444	67.2113618	0101000020E6100000EBA7A4F386CD504076C4211B48E73840	https://www.openstreetmap.org/node/4767455693	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4767455693	\N
OSM-node-4767542676	Shahid Clinic	Clinic	\N	Pakistan	Sindh	Karachi	\N	\N	Begum Khursheed Road	\N	\N	\N	24.8911723	67.1974888	0101000020E6100000E25410A8A3CC5040E2992BDE23E43840	https://www.openstreetmap.org/node/4767542676	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4767542676	\N
OSM-node-4767596793	Rashid Clinic	Clinic	\N	Pakistan	Sindh	Karachi	\N	\N	Pir Mahfooz Ali Road	\N	\N	\N	24.8817731	67.1932669	0101000020E61000008EB9217C5ECC504017FEC2E1BBE13840	https://www.openstreetmap.org/node/4767596793	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4767596793	\N
OSM-node-4767920568	Al-Mansoor Clininc	Clinic	\N	Pakistan	Sindh	Karachi	\N	\N	Shah Faisal	\N	\N	\N	24.8816999	67.1456468	0101000020E610000017B1F44652C95040F062AB15B7E13840	https://www.openstreetmap.org/node/4767920568	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4767920568	\N
OSM-node-4769985101	Star Charitable Clinic	Clinic	\N	Pakistan	Sindh	Karachi	\N	\N	Korangi Industrial Area	\N	\N	\N	24.859777	67.1320911	0101000020E6100000EEA53A2E74C850405EDA70581ADC3840	https://www.openstreetmap.org/node/4769985101	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4769985101	\N
OSM-node-4770056035	Agha Khan Laboratory	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	Defence Housing Authority	Khayaban-e-Seher	\N	\N	\N	24.8066784	67.0612686	0101000020E6100000645122D3EBC35040BD63C27982CE3840	https://www.openstreetmap.org/node/4770056035	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4770056035	\N
OSM-node-4770980719	Najum Clinic	Clinic	\N	Pakistan	Sindh	Karachi	\N	\N	Darul Aman Street 6	\N	\N	\N	24.8734635	67.0684331	0101000020E6100000B09D393561C45040ECBFCE4D9BDF3840	https://www.openstreetmap.org/node/4770980719	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4770980719	\N
OSM-node-4772802712	Cure Clinic	Clinic	\N	Pakistan	Sindh	Karachi	\N	\N	Professor Ghafoor Ahmed Road	\N	\N	\N	24.9179269	67.1313939	0101000020E610000036D9F5C168C85040619EDF41FDEA3840	https://www.openstreetmap.org/node/4772802712	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4772802712	\N
OSM-node-4774769860	Medical Health Care Services- Zamzama	Clinic	\N	Pakistan	Sindh	Karachi	\N	Defence Housing Authority	8th Commercial Lane	\N	\N	\N	24.8179557	67.0399697	0101000020E61000002E9512DD8EC25040A813758B65D13840	https://www.openstreetmap.org/node/4774769860	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4774769860	\N
OSM-node-4775013574	Sindhlab	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	Tariq Road	\N	\N	\N	24.8778585	67.0637624	0101000020E6100000BAADE3AE14C45040FF03AC55BBE03840	https://www.openstreetmap.org/node/4775013574	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4775013574	\N
KHI-0029	Lifeline Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	North Nazimabad	D-14, Block B, Shahrah-e-Sher Shah Suri	111-111-525	lifelinehospital@lifelinehospital.com.pk	https://www.lifelinehospital.com.pk/	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	24/7 emergency	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0029", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Lifeline Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "North Nazimabad", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "D-14, Block B, Shahrah-e-Sher Shah Suri", "Departments / Specialties": null}	\N	\N
KHI-0031	Faiz Rehman Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	SITE / Metroville	Metroville, Azad Nagar, Sector 4, SITE	021-36751650	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0031", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Faiz Rehman Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "SITE / Metroville", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Metroville, Azad Nagar, Sector 4, SITE", "Departments / Specialties": null}	\N	\N
KHI-0032	Goolbanoo & Dr. Burjor Anklesaria Nursing Home	Nursing Home	Private	Pakistan	Sindh	Karachi	\N	Garden / Saddar	Garden Road, near Makki Masjid, Saddar	3272 0371	gbanklesaria.nursing.home@gmail.com	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0032", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Goolbanoo & Dr. Burjor Anklesaria Nursing Home", "Facility Type": "Nursing Home", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Garden / Saddar", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Garden Road, near Makki Masjid, Saddar", "Departments / Specialties": null}	\N	\N
OSM-node-4779033036	The Dow Clinical & Research Laboratory	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	Stadium Road	\N	\N	\N	24.8885593	67.063117	0101000020E610000096B4E21B0AC45040810E4E9F78E33840	https://www.openstreetmap.org/node/4779033036	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4779033036	\N
OSM-node-4779033041	Kara Medical Clinic	Clinic	\N	Pakistan	Sindh	Karachi	\N	\N	Stadium Road	\N	\N	\N	24.8899422	67.0641949	0101000020E61000007B04EDC41BC450408E548440D3E33840	https://www.openstreetmap.org/node/4779033041	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4779033041	\N
OSM-node-4790118547	Dr.Saeed Diabetes Clinic & Foot care Center	Clinic	\N	Pakistan	Sindh	Karachi	\N	\N	Tipu Sultan Road	\N	\N	\N	24.8748932	67.0846057	0101000020E610000088A3062E6AC55040277E3100F9DF3840	https://www.openstreetmap.org/node/4790118547	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4790118547	\N
OSM-node-12126169826	Sindlab	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	AL-ZEHRA DIAGNOSTIC CENTRE B-41, near Continental Bakery, Block 1 Gulshan-e-Iqbal,	02134817401	\N	https://sindlab.com.pk/	24.9204409	67.0861713	0101000020E6100000A5D6A0D483C550409B66CB03A2EB3840	https://www.openstreetmap.org/node/12126169826	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12126169826	\N
KHI-0037	Ziauddin Cancer Hospital – North	Specialty Hospital	Private	Pakistan	Sindh	Karachi	\N	North Nazimabad	Block B, Street 16, North Nazimabad	021-36848237-9	\N	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0037", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Ziauddin Cancer Hospital – North", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "North Nazimabad", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-36848237-9", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Block B, Street 16, North Nazimabad", "Departments / Specialties": null}	\N	\N
KHI-0038	Chiniot Mother and Child Hospital	Maternity / children hospital	Private / charitable	Pakistan	Sindh	Karachi	\N	Korangi	Karachi (listed in panel directory)	\N	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0038", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Chiniot Mother and Child Hospital", "Facility Type": "Maternity / children hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Korangi", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private / charitable", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Karachi (listed in panel directory)", "Departments / Specialties": null}	\N	\N
OSM-node-12131995299	Dr. Attiya Ultrasound and Collection Centre	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	Ground Floor, Plot-44, Saleem Housing Project, Peoples Colony Shah Faisal Shah Faisal Colony, Karachi	\N	\N	\N	24.8844854	67.1549965	0101000020E6100000A59F7076EBC950401BCA9AA26DE23840	https://www.openstreetmap.org/node/12131995299	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12131995299	\N
OSM-node-12133483545	Sind Laboratory	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	A 560, Sindh, Block 5 Gulshan-e-Iqbal, Karachi	\N	\N	\N	24.9214634	67.0881549	0101000020E6100000DC1E7354A4C5504002767F06E5EB3840	https://www.openstreetmap.org/node/12133483545	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12133483545	\N
OSM-node-12137342778	AKU lab collection point	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	Sahba Akhtar Rd, Block 13D-2 Block 13 D 2 Gulshan-e-Iqbal, Karachi,	\N	\N	https://hospitals.aku.edu/pakistan/Pages/default.aspx	24.9101265	67.0736402	0101000020E6100000F0AA6285B6C4504013B9E00CFEE83840	https://www.openstreetmap.org/node/12137342778	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12137342778	\N
OSM-node-12128496763	Test Zone Diagnostic center	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	153, Block 13 G Gulshan-e-Iqbal, Karachi,	03414225198	\N	\N	24.9153761	67.0812861	0101000020E6100000A4479DCA33C550403F0A8D1656EA3840	https://www.openstreetmap.org/node/12128496763	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12128496763	\N
KHI-0041	Afroze Memorial Centre	Hospital / medical centre	Private	Pakistan	Sindh	Karachi	\N	Gulshan-e-Iqbal	W3Fr+X76, Block 2, Gulshan-e-Iqbal	\N	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0041", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Afroze Memorial Centre", "Facility Type": "Hospital / medical centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Iqbal", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "W3Fr+X76, Block 2, Gulshan-e-Iqbal", "Departments / Specialties": null}	\N	\N
KHI-0042	Bilal Medical Centre	Medical Centre	Private	Pakistan	Sindh	Karachi	\N	Star Gate / Airport	Plot 61/1, Star Gate, near Airport	\N	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0042", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Bilal Medical Centre", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Star Gate / Airport", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Plot 61/1, Star Gate, near Airport", "Departments / Specialties": null}	\N	\N
KHI-0043	Hafiz Medical Centre	Medical Centre	Private	Pakistan	Sindh	Karachi	\N	Korangi	Nasir Colony, Sector 32-E, Korangi	\N	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0043", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Hafiz Medical Centre", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Korangi", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Nasir Colony, Sector 32-E, Korangi", "Departments / Specialties": null}	\N	\N
KHI-0044	Aga Khan Maternity Home – Kharadar	Maternity Home	Private	Pakistan	Sindh	Karachi	\N	Kharadar	Atmaram Pritam Das Road, Kharadar	32526315 / 32524618 ext. 318	\N	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0044", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Aga Khan Maternity Home – Kharadar", "Facility Type": "Maternity Home", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Kharadar", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "32526315 / 32524618 ext. 318", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Atmaram Pritam Das Road, Kharadar", "Departments / Specialties": null}	\N	\N
OSM-node-12140203159	Moosa Laboratory موسیٰ لیبارٹری	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	Millat Nagar Garden West Area, Karachi, Karachi City, Sindh, Pakistan	03313018560	\N	\N	24.8727691	67.0182333	0101000020E6100000AFCC00BC2AC150409875B5CB6DDF3840	https://www.openstreetmap.org/node/12140203159	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12140203159	\N
KHI-0048	Al Hamd Medical Centre	Medical Centre	Private	Pakistan	Sindh	Karachi	\N	Gulshan-e-Iqbal	Rashid Minhas Road, 4/C, Block 5	0334-7302210	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0048", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Al Hamd Medical Centre", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Iqbal", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Rashid Minhas Road, 4/C, Block 5", "Departments / Specialties": null}	\N	\N
OSM-node-12142121770	Husaini Laboratory Collection Point	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	Sector 36 C Landhi Town,	\N	\N	\N	24.8310965	67.1689281	0101000020E61000000738CEB7CFCA5040F0517FBDC2D43840	https://www.openstreetmap.org/node/12142121770	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12142121770	\N
OSM-node-12150005071	Pathcare Lab	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	W3G8+3CP, Federal B Area Block 7 Gulberg Town,	\N	\N	\N	24.9252035	67.0660748	0101000020E6100000BE45CC913AC450400DA5F622DAEC3840	https://www.openstreetmap.org/node/12150005071	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12150005071	\N
OSM-node-12162733850	Alkhidmat Diagnostics	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	11-A 7/3, near Enquiry Office, behind Model park, Nazimabad Number 2 Block 2 Nazimabad, Karachi, Karachi City, Sindh 74600, Pakistan	\N	\N	https://alkhidmat.com/	24.905559	67.0316526	0101000020E61000005675A09806C250403599F1B6D2E73840	https://www.openstreetmap.org/node/12162733850	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12162733850	\N
OSM-node-12151204207	Hussaini Lab	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	Shahrah-e-Pakistan, C 1 Area Karachi,	0333-3998339	\N	https://husaini.org/locate-us/	24.896772	67.0438737	0101000020E6100000E4A9A2D3CEC25040F0F78BD992E53840	https://www.openstreetmap.org/node/12151204207	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12151204207	\N
OSM-node-12140205402	Husaini Laboratory	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	Millat Nagar Hashim Khan Haq Nagri	03331219964	\N	\N	24.8727028	67.0181357	0101000020E6100000F798A32229C15040AC20617369DF3840	https://www.openstreetmap.org/node/12140205402	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12140205402	\N
OSM-node-12149557821	C lab diagnostics (pvt).Ltd	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	W3G8+76W, Shahrah-e-Jahangir, Federal B Area Block 7 Gulberg Town,	03453014937	\N	\N	24.9257394	67.0655956	0101000020E6100000BC30E3B732C45040619EDF41FDEC3840	https://www.openstreetmap.org/node/12149557821	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12149557821	\N
OSM-node-12154150384	Karachi X-Ray & Laboratory	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	R-1/548 Liaquatabad Dakkhana, Block 1 Liaquatabad Town, Karachi, Karachi City, Sindh, Pakistan	02134897906	\N	\N	24.9011629	67.043601	0101000020E6100000AA44D95BCAC2504057DE9F9CB2E63840	https://www.openstreetmap.org/node/12154150384	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12154150384	\N
KHI-0051	Asghar General Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	North Nazimabad	SD-23, Block B, North Nazimabad	021-36642389	\N	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0051", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Asghar General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "North Nazimabad", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-36642389", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "SD-23, Block B, North Nazimabad", "Departments / Specialties": null}	\N	\N
KHI-0053	Iftikhar Memorial Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Gulshan-e-Hadeed	B-71, Phase 2, Gulshan-e-Hadeed	021-34715283	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0053", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Iftikhar Memorial Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Hadeed", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "B-71, Phase 2, Gulshan-e-Hadeed", "Departments / Specialties": null}	\N	\N
KHI-0052	Cancer Foundation Hospital	Specialty Hospital	Welfare / non-profit	Pakistan	Sindh	Karachi	\N	Gulshan-e-Iqbal	C-130, Block 9, Gulshan-e-Iqbal	021-34991071-3	info@cfh.org.pk	https://thecancerfoundation.pk/	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	Hospital working hours: 24/7; appointments vary	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0052", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Cancer Foundation Hospital", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Iqbal", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Welfare / non-profit", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "C-130, Block 9, Gulshan-e-Iqbal", "Departments / Specialties": null}	\N	\N
KHI-0059	Creek General Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Ibrahim Hyderi / Korangi	Ibrahim Hyderi Chowk, Korangi	0346-8280072 / 0346-8280073	creekgeneralhospital456@gmail.com	\N	24.8151438	67.1306834	0101000020E61000005348E81D5DC8504084899A43ADD03840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0059", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Creek General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Ibrahim Hyderi / Korangi", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "0346-8280072 / 0346-8280073", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Ibrahim Hyderi Chowk, Korangi", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5581614723	2026-11-29 16:40:25.550319+05
KHI-0058	Dr. Halim Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	North Nazimabad	D-13, Block L, North Nazimabad	+92 21 36647189 / +92 21 36646915	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0058", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Dr. Halim Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "North Nazimabad", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "D-13, Block L, North Nazimabad", "Departments / Specialties": null}	\N	\N
KHI-0057	Tabba Kidney Institute	Specialty Hospital	Private / trust	Pakistan	Sindh	Karachi	\N	Federal B Area	ST-26, Block 7, Federal B Area	021-36334215-18	info@tabbakidney.org	https://tabbakidney.org/	24.9231895	67.0658578	0101000020E6100000F04BA20337C45040B682A62556EC3840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0057", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Tabba Kidney Institute", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Federal B Area", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private / trust", "Phone (as published)": "021-36334215-18", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "ST-26, Block 7, Federal B Area", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5145241858	2026-11-29 16:02:02.187431+05
KHI-0062	Insaaf Medical Center	Medical Centre	Private	Pakistan	Sindh	Karachi	\N	Quetta Town	PB-25, Sector 3, Quetta Town	\N	\N	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0062", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Insaaf Medical Center", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Quetta Town", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "PB-25, Sector 3, Quetta Town", "Departments / Specialties": null}	\N	\N
KHI-0065	United Hospital – Plastic Surgery & General Hospital	Hospital / specialty	Private	Pakistan	Sindh	Karachi	\N	Shaheed-e-Millat Road	Main Shaheed-e-Millat Road	0322-8280222 / 0322-8280444 / 0322-8280555	\N	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0065", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "United Hospital – Plastic Surgery & General Hospital", "Facility Type": "Hospital / specialty", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Shaheed-e-Millat Road", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "0322-8280222 / 0322-8280444 / 0322-8280555", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Main Shaheed-e-Millat Road", "Departments / Specialties": null}	\N	\N
OSM-node-4758017032	Kashif Iqbal Thalassemia Care Center	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	Dalmia Cement Factory Road	021-34981190	info@kashifiqbal.com	https://www.kashifiqbal.com/	24.9006702	67.1059825	0101000020E6100000B1DCD26AC8C65040567B7D5292E63840	https://www.openstreetmap.org/node/4758017032	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4758017032	\N
OSM-node-4770282107	Chughtai Laboratory	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	Defence Housing Authority	Commercial Avenue	0345-4014984	\N	https://chughtailab.com/	24.813763	67.0701309	0101000020E6100000197C50067DC45040E2B19FC552D03840	https://www.openstreetmap.org/node/4770282107	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4770282107	\N
OSM-node-4739600300	Remedial Center - Hospital & Nursing Home	Hospital	\N	Pakistan	Sindh	Karachi	\N	North Nazimabad Town	Shahrah e Sher Shah Suri	+92 21-36633834	info@remedialcentre.com	https://remedialcentre.com/	24.9457973	67.0496945	0101000020E6100000A112D7312EC35040252598C51FF23840	https://www.openstreetmap.org/node/4739600300	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	Laboratory: 24 hours (historical website listing; reconfirm)	\N	https://www.openstreetmap.org/node/4739600300	\N
KHI-0063	Kiran Hospital	Specialty Hospital	Government / public sector	Pakistan	Sindh	Karachi	\N	Gulzar-e-Hijri	SUPARCO Road, Gulzar-e-Hijri	\N	\N	\N	24.9470857	67.1449134	0101000020E61000002370DA4246C950405F025C3574F23840	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0063", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Kiran Hospital", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulzar-e-Hijri", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Government / public sector", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "SUPARCO Road, Gulzar-e-Hijri", "Departments / Specialties": null}	https://www.openstreetmap.org/node/12301503654	2026-11-29 16:24:57.293764+05
KHI-0069	Alkhidmat Fareeda Yaqoob Hospital	Hospital	Welfare / non-profit	Pakistan	Sindh	Karachi	\N	Gulshan-e-Hadeed	Gulshan-e-Hadeed, Karachi	02134718801	\N	https://www.alkhidmat.com/alkhidmat-hospital-fareeda-yaqoob	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	24/7 emergency	24/7 emergency and clinical services	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0069", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Alkhidmat Fareeda Yaqoob Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Hadeed", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Welfare / non-profit", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Gulshan-e-Hadeed, Karachi", "Departments / Specialties": null}	\N	\N
KHI-0066	Ziauddin Hospital – Clifton	Hospital	Private	Pakistan	Sindh	Karachi	\N	Clifton	Block 6, Scheme 5, Clifton	021-35862937-9 ext. 251	\N	https://www.ziauddinhospital.com/campuses/clifton/	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	24/7; individual consultation hours vary	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0066", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Ziauddin Hospital – Clifton", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Clifton", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-35862937-9 ext. 251", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Block 6, Scheme 5, Clifton", "Departments / Specialties": null}	\N	\N
KHI-0068	Al-Ain Institute of Eye Diseases	Specialty Hospital	Private	Pakistan	Sindh	Karachi	\N	PECHS	Shahrah-e-Quaideen, PECHS	021-34556151	alaineye2002@yahoo.com	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0068", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Al-Ain Institute of Eye Diseases", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "PECHS", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-34556151", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Shahrah-e-Quaideen, PECHS", "Departments / Specialties": null}	\N	\N
KHI-0071	Sir Syed Hospital	Hospital	Private / trust	Pakistan	Sindh	Karachi	\N	Qayyumabad	Qayyumabad Road, Karachi	021-35374905	\N	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0071", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Sir Syed Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Qayyumabad", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private / trust", "Phone (as published)": "021-35374905", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Qayyumabad Road, Karachi", "Departments / Specialties": null}	\N	\N
KHI-0074	Advance Eye Clinic	Clinic / eye specialty	Private	Pakistan	Sindh	Karachi	\N	PECHS	17-C/1, Block 6, PECHS	021-34540999	\N	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0074", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Advance Eye Clinic", "Facility Type": "Clinic / eye specialty", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "PECHS", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-34540999", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "17-C/1, Block 6, PECHS", "Departments / Specialties": null}	\N	\N
OSM-node-4737685500	Aga Khan University Hospital Medical Centre Malir	Medical Centre	\N	Pakistan	Sindh	Karachi	\N	\N	National Highway	021-111-911-911	\N	https://hospitals.aku.edu/	24.8831173	67.1805947	0101000020E61000002E9512DD8ECB50402508B2F913E23840	https://www.openstreetmap.org/node/4737685500	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	Clinic and pharmacy: Mon-Sat 9am-8:30pm; specimen collection: Mon-Sat 8am-10:30pm, Sun 8am-8:30pm; vaccination and ECG: Mon-Sat 9am-5pm	\N	https://www.openstreetmap.org/node/4737685500	\N
OSM-node-12140191699	Aga Khan Laboratory Shoe Market	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	near bhag e helal, Nishtar Rd, Hashim Khan Haq Nagri	021-32725233	\N	https://hospitals.aku.edu/	24.8730368	67.0185528	0101000020E6100000F34F15F82FC150405A34F8567FDF3840	https://www.openstreetmap.org/node/12140191699	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	Mon-Sat 8am-8:30pm; Sunday closed	\N	https://www.openstreetmap.org/node/12140191699	\N
KHI-0072	Al-Hadeed Medical Center	Medical Centre	Private	Pakistan	Sindh	Karachi	\N	Gulshan-e-Hadeed	Gulshan-e-Hadeed Phase 1	021-34713800	\N	\N	24.8700417	67.3554507	0101000020E6100000C8F54AB4BFD6504000A8870DBBDE3840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0072", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Al-Hadeed Medical Center", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Hadeed", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-34713800", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Gulshan-e-Hadeed Phase 1", "Departments / Specialties": null}	https://www.openstreetmap.org/node/2552024424	2026-11-29 16:40:25.550319+05
KHI-0118	Anklesaria Eye Hospital	Specialty Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	JM 1/63, Parsi Colony, M.A. Jinnah Road, Karachi	021-32250387	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0118", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Anklesaria Eye Hospital", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0080	Orthopedic & Medical Institute (OMI)	Specialty Hospital	Private	Pakistan	Sindh	Karachi	\N	Depot Lines	85/1, Depot Lines	021-32258075-79	\N	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0080", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Orthopedic & Medical Institute (OMI)", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Depot Lines", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-32258075-79", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "85/1, Depot Lines", "Departments / Specialties": null}	\N	\N
KHI-0081	Halim Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	North Nazimabad	North Nazimabad	021-36647189	\N	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0081", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Halim Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "North Nazimabad", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-36647189", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "North Nazimabad", "Departments / Specialties": null}	\N	\N
KHI-0084	Abdul Rehman General Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0084", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Abdul Rehman General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0086	Abdullah Haroon Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Shahrah-e-Faisal, Karachi	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0086", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Abdullah Haroon Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0092	Al Nas Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0092", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al Nas Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0091	Ahmed Ibrahim Welfare Eye Hospital	Specialty Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Plot 2829, old no. 1726/636, Baldia, Karachi	0321-2419132	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0091", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Ahmed Ibrahim Welfare Eye Hospital", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0093	Al Noor Eye Hospital	Specialty Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0093", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al Noor Eye Hospital", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0095	Al Rehman Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0095", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al Rehman Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0096	Al Rehmat Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0096", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al Rehmat Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0100	Al-Mustafa Care Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0100", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al-Mustafa Care Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0103	Al-Khidmat Hospital	Hospital / welfare	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0103", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al-Khidmat Hospital", "Facility Type": "Hospital / welfare", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0104	Al-Khidmat Hospital and Maternity Home	Maternity / hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0104", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al-Khidmat Hospital and Maternity Home", "Facility Type": "Maternity / hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0101	Al-Baraka Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Mubarak Shaheed Road, Karachi	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0101", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al-Baraka Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0107	Al-Mujeeb Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0107", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al-Mujeeb Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0108	Al-Shifa Hospital & Maternity Home	Maternity / hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0108", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al-Shifa Hospital & Maternity Home", "Facility Type": "Maternity / hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0109	Ali Medical Complex	Medical Centre	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0109", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Ali Medical Complex", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0112	Ameena Yousuf Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0112", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Ameena Yousuf Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0116	Anayat Medical Centre	Medical Centre	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0116", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Anayat Medical Centre", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0114	Ammi Jan Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Shahrah-e-Qaddafi, Sector 14-D, Orangi Town, Karachi	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0114", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Ammi Jan Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0117	Anjuman-e-Ehbab Dar-ul-Shifa Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0117", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Anjuman-e-Ehbab Dar-ul-Shifa Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0119	Ansa Maternity Home	Maternity Home	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0119", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Ansa Maternity Home", "Facility Type": "Maternity Home", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0121	Aqeela Latif Memorial Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0121", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Aqeela Latif Memorial Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0122	Arif Shah Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0122", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Arif Shah Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0123	Arifa Medical Complex	Medical Centre	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0123", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Arifa Medical Complex", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0124	Babar Psychiatric Hospital	Specialty Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0124", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Babar Psychiatric Hospital", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0126	Bahria Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0126", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Bahria Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0129	Baldia Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0129", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Baldia Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0130	Balqis Cancer Hospital	Specialty Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0130", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Balqis Cancer Hospital", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0131	Banaras National Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0131", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Banaras National Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0133	Baqai Hospital – Gadap	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0133", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Baqai Hospital – Gadap", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0136	Barkhia Memorial Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0136", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Barkhia Memorial Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0137	Batool General Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0137", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Batool General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0138	Begum Akhtar Rukhsana Memorial Trust Hospital	Hospital / trust	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0138", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Begum Akhtar Rukhsana Memorial Trust Hospital", "Facility Type": "Hospital / trust", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0139	Begum Haji Yousuf Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0139", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Begum Haji Yousuf Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0140	Bilal Welfare Hospital	Hospital / welfare	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0140", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Bilal Welfare Hospital", "Facility Type": "Hospital / welfare", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0141	Bilqees Memorial Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0141", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Bilqees Memorial Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0142	Bismillah Bhukhari Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0142", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Bismillah Bhukhari Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0144	Cantonment General Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0144", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Cantonment General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0145	Central Hospital Usmanabad	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0145", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Central Hospital Usmanabad", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0146	Child Care Hospital	Children's Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0146", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Child Care Hospital", "Facility Type": "Children's Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0148	City Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0148", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "City Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0149	Clifton City Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0149", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Clifton City Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0150	Clifton Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0150", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Clifton Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0152	CMH Malir	Military Hospital	Military	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0152", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "CMH Malir", "Facility Type": "Military Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Military", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0153	Danish Medical Centre & Maternity Home	Medical Centre / maternity	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0153", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Danish Medical Centre & Maternity Home", "Facility Type": "Medical Centre / maternity", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0004	TO Clinic	Clinic / medical centre	Private	Pakistan	Sindh	Karachi	\N	Gulshan-e-Iqbal	ST-1, Block 6, Gulshan-e-Iqbal, near Gulshan Chowrangi	021-34989005	\N	https://toclinic.net/	24.9247481	67.0923325	0101000020E6100000E8F692C6E8C55040C3899E4ABCEC3840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	24/7 emergency	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0004", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "TO Clinic", "Facility Type": "Clinic / medical centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Iqbal", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-34989005", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "ST-1, Block 6, Gulshan-e-Iqbal, near Gulshan Chowrangi", "Departments / Specialties": null}	https://www.openstreetmap.org/node/4809964495	2026-11-29 02:29:58.508811+05
KHI-0110	Altamash General Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	ST-9 A Street, behind Behbud Association, Karachi	021-35872000 / 021-35821955-7	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0110", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Altamash General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0025	Kharadar General Hospital	Hospital	Private / trust	Pakistan	Sindh	Karachi	\N	Kharadar	Agha Khan Road, Nawab Mahabat Khanji Road	021-111-544-544	info@kgh.org.pk	https://kgh.org.pk/	24.8537397	66.9953653	0101000020E6100000B0C4A810B4BF5040FECB5AAF8EDA3840	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0025", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Kharadar General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Kharadar", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private / trust", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Agha Khan Road, Nawab Mahabat Khanji Road", "Departments / Specialties": null}	https://www.openstreetmap.org/node/12168246140	2026-11-29 02:29:58.508811+05
KHI-0021	Ashfaq Memorial Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Gulshan-e-Iqbal	SB-9, 13/C, Main University Road, Block 13-C	021-34822261	\N	https://amh.com.pk/	24.9088159	67.0840837	0101000020E61000001B6899A061C55040B695A828A8E83840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0021", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Ashfaq Memorial Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Iqbal", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-34822261", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "SB-9, 13/C, Main University Road, Block 13-C", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5128335472	2026-11-29 02:29:58.508811+05
KHI-0017	Karachi Institute of Radiotherapy and Nuclear Medicine (KIRAN)	Specialty Hospital	Government	Pakistan	Sindh	Karachi	\N	Gulzar-e-Hijri	Kiran Hospital Road, Gulzar-e-Hijri, Scheme 3	021-99261601-4	\N	https://kiranaech.gov.pk/	24.9477474	67.1438494	0101000020E610000026231DD434C9504079DED7929FF23840	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0017", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Karachi Institute of Radiotherapy and Nuclear Medicine (KIRAN)", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulzar-e-Hijri", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Government", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Kiran Hospital Road, Gulzar-e-Hijri, Scheme 3", "Departments / Specialties": null}	https://www.openstreetmap.org/way/874930240	2026-11-29 02:29:58.508811+05
KHI-0014	HillPark General Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Shaheed-e-Millat Road	SNCC 3/4, Block 3, Main Shaheed-e-Millat Road	021-34538563	hillparkhospital@gmail.com	\N	24.8740947	67.0740445	0101000020E6100000B77C2425BDC45040601B96ABC4DF3840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0014", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "HillPark General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Shaheed-e-Millat Road", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-34538563", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "SNCC 3/4, Block 3, Main Shaheed-e-Millat Road", "Departments / Specialties": null}	https://www.openstreetmap.org/node/4773397451	2026-11-29 02:29:58.508811+05
KHI-0034	Park Lane Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Clifton	Old Clifton, Shahrah-e-Iran, Block 5	021-111-222-911	\N	\N	24.8167004	67.0314159	0101000020E6100000C3C4D5B702C250404FA1044713D13840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	24/7	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0034", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Park Lane Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Clifton", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-111-222-911", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Old Clifton, Shahrah-e-Iran, Block 5", "Departments / Specialties": null}	https://www.openstreetmap.org/node/4724110185	2026-11-29 02:29:58.508811+05
KHI-0028	Hashmanis Hospital – Numaish	Hospital / eye specialty	Private	Pakistan	Sindh	Karachi	\N	Jacob Lines / Numaish	JM-75, Jacob Lines, off M.A. Jinnah Road	021-32780329-35	\N	\N	24.8697192	67.0346649	0101000020E61000006CF420F337C250400AB4E0EAA5DE3840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0028", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Hashmanis Hospital – Numaish", "Facility Type": "Hospital / eye specialty", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Jacob Lines / Numaish", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-32780329-35", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "JM-75, Jacob Lines, off M.A. Jinnah Road", "Departments / Specialties": null}	https://www.openstreetmap.org/node/4769325040	2026-11-29 02:29:58.508811+05
KHI-0128	Bakht Bhari Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	Azam Town	Azam Town, Defence, Karachi	021-35880363 / 021-35884365	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0128", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Bakht Bhari Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0049	Imam Clinic	Clinic / medical centre	Private	Pakistan	Sindh	Karachi	\N	North Nazimabad	5 Star Roundabout, ST-5, Block I	02136626111	info@imamclinic.com	https://www.imamclinic.com/	24.9436581	67.0472874	0101000020E6100000D320BBC106C35040021BC69393F13840	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0049", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Imam Clinic", "Facility Type": "Clinic / medical centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "North Nazimabad", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "5 Star Roundabout, ST-5, Block I", "Departments / Specialties": null}	https://www.openstreetmap.org/way/995452167	2026-11-29 02:29:58.508811+05
KHI-0056	National Medical Centre (NMC)	Hospital	Private	Pakistan	Sindh	Karachi	\N	DHA Phase 1	Main Korangi Road, DHA Phase 1	021-111-222-662	info@nmc.net.pk	https://nmc.net.pk/	24.8466365	67.0558431	0101000020E6100000440DF0EE92C3504093196F2BBDD83840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0056", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "National Medical Centre (NMC)", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "DHA Phase 1", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-111-222-662", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Main Korangi Road, DHA Phase 1", "Departments / Specialties": null}	https://www.openstreetmap.org/way/364303445	2026-11-29 02:29:58.508811+05
KHI-0060	Ibn-e-Seena Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Gulshan-e-Iqbal	ST-22-B, Main University Road	021-34992706	ibnesenahospital@gmail.com	\N	24.9220222	67.1019989	0101000020E610000097EE642687C650409C2F9BA509EC3840	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0060", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Ibn-e-Seena Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Iqbal", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "ST-22-B, Main University Road", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5127796859	2026-11-29 02:29:58.508811+05
KHI-0061	Khalid Eye Clinic	Clinic / eye specialty	Private	Pakistan	Sindh	Karachi	\N	Nazimabad	4-F, 10/5, Minhaj Ghori Road	021-36805257	\N	\N	24.9166951	67.0330741	0101000020E61000000E76D4E21DC2504048E7B287ACEA3840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0061", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Khalid Eye Clinic", "Facility Type": "Clinic / eye specialty", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Nazimabad", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-36805257", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "4-F, 10/5, Minhaj Ghori Road", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5132720037	2026-11-29 02:29:58.508811+05
OSM-node-732019120	Tania Clinic	Clinic	\N	Pakistan	Sindh	Karachi	\N	\N	Jail Road	\N	\N	\N	24.8947671	67.0570175	0101000020E61000002E73BA2CA6C350406909E8740FE53840	https://www.openstreetmap.org/node/732019120	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/732019120	\N
OSM-node-4611200091	NIBD Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	Sir Shah Muhammad Suleman Road	\N	\N	\N	24.8976232	67.0783887	0101000020E610000010B8095204C55040812150A2CAE53840	https://www.openstreetmap.org/node/4611200091	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4611200091	\N
OSM-node-4734023561	Usmania Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	Shahrah-e-Millat	\N	\N	\N	24.8868015	67.0533003	0101000020E61000007D57A94569C35040338B506C05E33840	https://www.openstreetmap.org/node/4734023561	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4734023561	\N
OSM-node-4734023597	Safi Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	North Nazimabad Town	Sher Shah Suri road	\N	\N	\N	24.9314545	67.0383043	0101000020E6100000F4F2E09373C25040483657CD73EE3840	https://www.openstreetmap.org/node/4734023597	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4734023597	\N
KHI-0073	Al-Wasay Medical Centre	Medical Centre	Private	Pakistan	Sindh	Karachi	\N	Gulshan-e-Iqbal	Block 6, Gulshan-e-Iqbal	0335-1328619	\N	\N	24.9249895	67.0928406	0101000020E61000006D2FB319F1C55040B5A4A31CCCEC3840	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0073", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Al-Wasay Medical Centre", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Iqbal", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Block 6, Gulshan-e-Iqbal", "Departments / Specialties": null}	https://www.openstreetmap.org/node/12134309802	2026-11-29 02:29:58.508811+05
KHI-0045	Korangi Landhi Medical Centre	Medical Centre	Private	Pakistan	Sindh	Karachi	\N	Korangi / Landhi	Sector E-35, Main Road, Korangi 5	021-35058717	\N	\N	24.8283119	67.161001	0101000020E6100000E46723D74DCA50403B63A93F0CD43840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0045", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Korangi Landhi Medical Centre", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Korangi / Landhi", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-35058717", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Sector E-35, Main Road, Korangi 5", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5128042359	2026-11-29 16:02:02.187431+05
OSM-node-4740117260	Mumtaz Hospital	Hospital	\N	Pakistan	Sindh	Karachi	\N	North Nazimabad Town	North Nazimabad Block K	03332155634	\N	\N	24.9495187	67.0529808	0101000020E610000038D4940964C35040C07053A813F33840	https://www.openstreetmap.org/node/4740117260	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4740117260	\N
OSM-node-4769518748	East Side Hospital - Korangi	Hospital	\N	Pakistan	Sindh	Karachi	\N	\N	Korangi Road	021-35115563-9	hospitaleastside@gmail.com	\N	24.8379987	67.1188283	0101000020E6100000B79503E29AC750402C97321587D63840	https://www.openstreetmap.org/node/4769518748	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/4769518748	\N
KHI-0026	Habib Medical Centre	Medical Centre	Private	Pakistan	Sindh	Karachi	\N	Karimabad	BS/3, Block 4, Karimabad, Federal B Area	021-9221-6344787	h.m.c.k@live.com	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0026", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Habib Medical Centre", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Karimabad", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-9221-6344787", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "BS/3, Block 4, Karimabad, Federal B Area", "Departments / Specialties": null}	\N	\N
KHI-0077	Hamdard University Hospital (Taj Medical Complex)	Hospital	Private / university	Pakistan	Sindh	Karachi	\N	Saddar	Main M.A. Jinnah Road	021-32786705	hamdaradcorporate@gmail.com	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0077", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Hamdard University Hospital (Taj Medical Complex)", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Saddar", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private / university", "Phone (as published)": "021-32786705", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Main M.A. Jinnah Road", "Departments / Specialties": null}	\N	\N
KHI-0033	Chiniot General Hospital	Hospital	Private / charitable	Pakistan	Sindh	Karachi	\N	Korangi	ST-1/3, Sector 41-B, Korangi Township	021-35063443	cgh@cgh-k.com	https://www.cgh-k.com/	24.842633	67.1331502	0101000020E61000002D9D6A8885C85040C687D9CBB6D73840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	OPD: 9 AM-3 PM, 3-6 PM, 6-9 PM; emergency 24/7	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0033", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Chiniot General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Korangi", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private / charitable", "Phone (as published)": "021-35063443", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "ST-1/3, Sector 41-B, Korangi Township", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5259800626	2026-11-29 16:02:02.187431+05
KHI-0027	National Institute of Child Health (NICH)	Specialty Hospital	Government	Pakistan	Sindh	Karachi	\N	Rafiqui Shaheed Road	Near JPMC, Rafiqui Shaheed Road, Karachi	+92 21 99228000	\N	https://nich.pk/about-us/	24.8535094	67.0422892	0101000020E610000056BEC2DDB4C250401ED48F977FDA3840	https://commissionerkarachi.gos.pk/health	Government directory	Web page accessed 2026-11-13	Contact/address published by Commissioner Karachi	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://commissionerkarachi.gos.pk/health", "Facility ID": "KHI-0027", "Source Type": "Government directory", "Last Checked": "2026-11-13", "Facility Name": "National Institute of Child Health (NICH)", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Rafiqui Shaheed Road", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Contact/address published by Commissioner Karachi", "Ownership / Category": "Government", "Phone (as published)": "+92 21 99228000", "Source Document Date": "Web page accessed 2026-11-13", "Address (as published)": "Near JPMC, Rafiqui Shaheed Road, Karachi", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5133026907	2026-11-29 02:29:58.508811+05
KHI-0078	Zubaida Medical Centre	Medical Centre	Private	Pakistan	Sindh	Karachi	\N	Mohammad Ali Society	Mohammad Ali Society	0300-2017861	corporate3@zmc.com.pk	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0078", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Zubaida Medical Centre", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Mohammad Ali Society", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "0300-2017861", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Mohammad Ali Society", "Departments / Specialties": null}	\N	\N
KHI-0007	Indus Hospital & Health Network – Korangi Campus	Hospital	Welfare / non-profit	Pakistan	Sindh	Karachi	\N	Korangi	Plot C-76, Sector 31/5, Korangi Crossing, Karachi	+92 21 35112709-17	\N	https://indushospital.org.pk/korangi-campus/	24.81659	67.11146	0101000020E6100000FAB31F2922C750409B3DD00A0CD13840	https://commissionerkarachi.gos.pk/health	Government directory	Web page accessed 2026-11-13	Contact/address published by Commissioner Karachi	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	Elective outpatient services 8 AM - 8 PM; emergency and inpatient services 24/7	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://commissionerkarachi.gos.pk/health", "Facility ID": "KHI-0007", "Source Type": "Government directory", "Last Checked": "2026-11-13", "Facility Name": "Indus Hospital & Health Network – Korangi Campus", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Korangi", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Contact/address published by Commissioner Karachi", "Ownership / Category": "Welfare / non-profit", "Phone (as published)": "+92 21 35112709-17", "Source Document Date": "Web page accessed 2026-11-13", "Address (as published)": "Plot C-76, Sector 31/5, Korangi Crossing, Karachi", "Departments / Specialties": null}	https://www.openstreetmap.org/way/1144173764	2026-11-29 16:11:18.818289+05
KHI-0064	Abbasi Shaheed Hospital	Hospital	Government / municipal	Pakistan	Sindh	Karachi	Karachi Central	Nazimabad	Block 3, Nazimabad, Karachi	+92 21 99260400	\N	\N	24.9204599	67.0298288	0101000020E6100000A71E0EB7E8C1504089C78F42A3EB3840	https://commissionerkarachi.gos.pk/health	Government directory	Web page accessed 2026-11-13	Contact/address published by Commissioner Karachi	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	Open 24 hours, Monday-Sunday	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://commissionerkarachi.gos.pk/health", "Facility ID": "KHI-0064", "Source Type": "Government directory", "Last Checked": "2026-11-13", "Facility Name": "Abbasi Shaheed Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Nazimabad", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Contact/address published by Commissioner Karachi", "Ownership / Category": "Government / municipal", "Phone (as published)": "+92 21 99260400", "Source Document Date": "Web page accessed 2026-11-13", "Address (as published)": "Block 3, Nazimabad, Karachi", "Departments / Specialties": null}	https://www.openstreetmap.org/way/895818330	2026-11-29 16:08:23.799944+05
KHI-0079	Aga Khan Maternity / Women & Children – Kharadar	Maternity / Women & Children Hospital	Private / charitable	Pakistan	Sindh	Karachi	\N	Kharadar	Kharadar, Karachi	+92 21 32526315	contact.kharadar@aku.edu	https://hospitals.aku.edu/pakistan/facility/akh-kharadar	24.8541229	66.9962819	0101000020E610000031862815C3BF5040C24362CCA7DA3840	https://commissionerkarachi.gos.pk/health	Government directory	Web page accessed 2026-11-13	Contact/address published by Commissioner Karachi	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	9 AM - 10 PM; urgent care for women and children 24 hours	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://commissionerkarachi.gos.pk/health", "Facility ID": "KHI-0079", "Source Type": "Government directory", "Last Checked": "2026-11-13", "Facility Name": "Aga Khan Maternity / Women & Children – Kharadar", "Facility Type": "Maternity / Women & Children Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Kharadar", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Contact/address published by Commissioner Karachi", "Ownership / Category": "Private / charitable", "Phone (as published)": "+92 21 32526315", "Source Document Date": "Web page accessed 2026-11-13", "Address (as published)": "Kharadar, Karachi", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5232539122	2026-11-29 16:08:23.799944+05
KHI-0055	Jinnah Postgraduate Medical Centre (JPMC)	Hospital	Government	Pakistan	Sindh	Karachi	Karachi South	Rafiqui Shaheed Road	Rafiquee Shaheed Road, Karachi	+92 21 99201300	\N	https://jpmc.edu.pk/composition-of-jpmc.php	24.85174	67.04714	0101000020E610000057957D5704C35040EEB1F4A10BDA3840	https://commissionerkarachi.gos.pk/health	Government directory	Web page accessed 2026-11-13	Contact/address published by Commissioner Karachi	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	Most listed clinics 8 AM - 1 PM; days vary by ward; emergency 24/7	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://commissionerkarachi.gos.pk/health", "Facility ID": "KHI-0055", "Source Type": "Government directory", "Last Checked": "2026-11-13", "Facility Name": "Jinnah Postgraduate Medical Centre (JPMC)", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Rafiqui Shaheed Road", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Contact/address published by Commissioner Karachi", "Ownership / Category": "Government", "Phone (as published)": "+92 21 99201300", "Source Document Date": "Web page accessed 2026-11-13", "Address (as published)": "Rafiquee Shaheed Road, Karachi", "Departments / Specialties": null}	https://www.openstreetmap.org/node/4785947197	2026-11-29 16:11:18.818289+05
KHI-0013	Tabba Heart Institute	Specialty Hospital	Private / charitable	Pakistan	Sindh	Karachi	\N	Federal B Area	ST-01, Block 2, F.B. Area, opposite Noor Masjid	111-844-844	\N	https://tabbaheart.org/	24.9186802	67.0633874	0101000020E61000009F7E068A0EC45040957B26A02EEB3840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0013", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Tabba Heart Institute", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Federal B Area", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private / charitable", "Phone (as published)": "111-844-844", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "ST-01, Block 2, F.B. Area, opposite Noor Masjid", "Departments / Specialties": null}	https://www.openstreetmap.org/node/12132096118	2026-11-29 02:29:58.508811+05
KHI-0022	Aga Khan University Hospital (AKUH)	Hospital	Private	Pakistan	Sindh	Karachi	\N	Stadium Road	Stadium Road, P.O. Box 3500, Karachi 74800	+92 21 111-911-911	\N	https://hospitals.aku.edu/	24.892804	67.0750982	0101000020E6100000433FAE68CEC45040EDBC8DCD8EE43840	https://commissionerkarachi.gos.pk/health	Government directory	Web page accessed 2026-11-13	Contact/address published by Commissioner Karachi	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://commissionerkarachi.gos.pk/health", "Facility ID": "KHI-0022", "Source Type": "Government directory", "Last Checked": "2026-11-13", "Facility Name": "Aga Khan University Hospital (AKUH)", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Stadium Road", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Contact/address published by Commissioner Karachi", "Ownership / Category": "Private", "Phone (as published)": "+92 21 111-911-911", "Source Document Date": "Web page accessed 2026-11-13", "Address (as published)": "Stadium Road, P.O. Box 3500, Karachi 74800", "Departments / Specialties": null}	https://www.openstreetmap.org/relation/17336276	2026-11-29 02:29:58.508811+05
KHI-0023	South City Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Clifton	ST-1, Shahrah-e-Firdousi, Block 3, Clifton	021-111-724-000	\N	https://southcityhospital.org/	24.814304	67.0225082	0101000020E610000014B93BC670C150408200193A76D03840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0023", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "South City Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Clifton", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-111-724-000", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "ST-1, Shahrah-e-Firdousi, Block 3, Clifton", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5128455359	2026-11-29 02:29:58.508811+05
KHI-0036	National Institute of Cardiovascular Diseases (NICVD)	Specialty Hospital	Government / autonomous	Pakistan	Sindh	Karachi	\N	Rafiqui Shaheed Road	Rafiqui Shaheed Road, Karachi 75510	+92 21 99201271	\N	https://nicvd.org/	24.8536162	67.0393163	0101000020E6100000C8AC832884C25040F7555E9786DA3840	https://commissionerkarachi.gos.pk/health	Government directory	Web page accessed 2026-11-13	Contact/address published by Commissioner Karachi	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://commissionerkarachi.gos.pk/health", "Facility ID": "KHI-0036", "Source Type": "Government directory", "Last Checked": "2026-11-13", "Facility Name": "National Institute of Cardiovascular Diseases (NICVD)", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Rafiqui Shaheed Road", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Contact/address published by Commissioner Karachi", "Ownership / Category": "Government / autonomous", "Phone (as published)": "+92 21 99201271", "Source Document Date": "Web page accessed 2026-11-13", "Address (as published)": "Rafiqui Shaheed Road, Karachi 75510", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5133026906	2026-11-29 02:29:58.508811+05
KHI-0090	Ahmed General Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Adamjee Nagar, Block A, Tipu Sultan Road, PECHS, Karachi	021-34386668 / 021-34521211	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0090", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Ahmed General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0050	Patel Hospital	Hospital	Private / trust	Pakistan	Sindh	Karachi	\N	Gulshan-e-Iqbal	ST-18, Block 4, Gulshan-e-Iqbal	021-111-174-174	\N	https://patel-hospital.org.pk/	24.9349861	67.0972332	0101000020E61000007885991139C65040EFB6C13F5BEF3840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0050", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Patel Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Iqbal", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private / trust", "Phone (as published)": "021-111-174-174", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "ST-18, Block 4, Gulshan-e-Iqbal", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5133026917	2026-11-29 02:29:58.508811+05
KHI-0075	Liaquat National Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Stadium Road	Stadium Road, Karachi	+92 21 34412526	\N	https://www.lnh.edu.pk/	24.8922795	67.0682447	0101000020E610000005A8041F5EC450402864E76D6CE43840	https://commissionerkarachi.gos.pk/health	Government directory	Web page accessed 2026-11-13	Contact/address published by Commissioner Karachi	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://commissionerkarachi.gos.pk/health", "Facility ID": "KHI-0075", "Source Type": "Government directory", "Last Checked": "2026-11-13", "Facility Name": "Liaquat National Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Stadium Road", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Contact/address published by Commissioner Karachi", "Ownership / Category": "Private", "Phone (as published)": "+92 21 34412526", "Source Document Date": "Web page accessed 2026-11-13", "Address (as published)": "Stadium Road, Karachi", "Departments / Specialties": null}	https://www.openstreetmap.org/relation/17336275	2026-11-29 02:29:58.508811+05
OSM-node-12132023705	Dow Laboratory Hussainabad Branch	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	Dow Laboratory & Radiology, Hussainabad Rd, opposite Memon medical complex, Federal B Area Azizabad Block 8 Gulberg Town	02136339930	\N	https://www.duhs.edu.pk/events/new-collection-center-of-dow-lab-at-hussainabad/	24.9181204	67.0623085	0101000020E6100000D270CADCFCC350405ACA43F009EB3840	https://www.openstreetmap.org/node/12132023705	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12132023705	\N
OSM-node-12151407121	Aga Khan University Hospital Clinical Laboratories Liaqautabad Specimen Collection Centre	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	11/6c Shahrah-e-Pakistan, C Area Liaquatabad Town, Karachi, Karachi City, Sindh 75900, Pakistan	03341208867	\N	\N	24.8991053	67.0437346	0101000020E6100000082D358CCCC250400729D3C32BE63840	https://www.openstreetmap.org/node/12151407121	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12151407121	\N
OSM-node-12162739407	Dow Diagnostic Laboratory | Nazimabad Branch	Diagnostic Laboratory	\N	Pakistan	Sindh	Karachi	\N	\N	Block 2 Nazimabad, Karachi, Karachi City, Sindh 74600, Pakistan	02199260385	\N	\N	24.9063307	67.0316754	0101000020E61000009DC541F806C250405DDCEB4905E83840	https://www.openstreetmap.org/node/12162739407	OpenStreetMap	\N	Pending Review	OSM Matched - Review Pending	\N	OSM candidate; confirm branch, category, licensing and operating status before public use.	f	2026-11-29 02:41:35.058162	2026-11-29 02:41:35.058162	\N	\N	\N	\N	https://www.openstreetmap.org/node/12162739407	\N
KHI-0047	Dr. Ruth K.M. Pfau Civil Hospital Karachi	Hospital	Government	Pakistan	Sindh	Karachi	Karachi South	Mission Road / Nanakwara	Mission Road, Nanakwara, Karachi	+92 21 99215740	\N	https://www.chk.gov.pk/departments.php	24.8593498	67.010318	0101000020E6100000D923D40CA9C05040FBD23659FEDB3840	https://commissionerkarachi.gos.pk/health	Government directory	Web page accessed 2026-11-13	Contact/address published by Commissioner Karachi	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://commissionerkarachi.gos.pk/health", "Facility ID": "KHI-0047", "Source Type": "Government directory", "Last Checked": "2026-11-13", "Facility Name": "Dr. Ruth K.M. Pfau Civil Hospital Karachi", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Mission Road / Nanakwara", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Contact/address published by Commissioner Karachi", "Ownership / Category": "Government", "Phone (as published)": "+92 21 99215740", "Source Document Date": "Web page accessed 2026-11-13", "Address (as published)": "Mission Road, Nanakwara, Karachi", "Departments / Specialties": null}	https://www.openstreetmap.org/node/12252667172	2026-11-29 02:29:58.508811+05
KHI-0070	Aga Khan Maternity Home – Garden	Maternity Home	Private	Pakistan	Sindh	Karachi	\N	Garden East	Gold Street, Garden East	3225-0966 / 0522; +92 21 3225 6903 ext. 7468	\N	\N	24.88338	67.03517	0101000020E610000038F3AB3940C25040C3F0113125E23840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0070", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Aga Khan Maternity Home – Garden", "Facility Type": "Maternity Home", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Garden East", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "3225-0966 / 0522; +92 21 3225 6903 ext. 7468", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Gold Street, Garden East", "Departments / Specialties": null}	https://www.openstreetmap.org/node/6109350185	2026-11-29 16:40:25.550319+05
KHI-0046	Lady Dufferin Hospital	Hospital / maternity	Private / charitable	Pakistan	Sindh	Karachi	\N	Saddar	Adhumal Oodharam Quarter, Karachi	021-111-534-534	info@ladydufferinhospital.org	https://ladydufferinhospital.org/	24.8584561	67.0083618	0101000020E61000004962EEFF88C050403D8D6AC7C3DB3840	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0046", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Lady Dufferin Hospital", "Facility Type": "Hospital / maternity", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Saddar", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private / charitable", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "Adhumal Oodharam Quarter, Karachi", "Departments / Specialties": null}	https://www.openstreetmap.org/node/5132720049	2026-11-29 16:40:25.550319+05
KHI-0054	Mamji Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Federal B Area	C-19, Block 17, Federal B Area	021-36804666-777	mamjihospital@gmail.com	https://mamjihospital.com/	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0054", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Mamji Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Federal B Area", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-36804666-777", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "C-19, Block 17, Federal B Area", "Departments / Specialties": null}	\N	\N
KHI-0018	Dow University Hospital – Ojha Campus	Teaching Hospital	Public university	Pakistan	Sindh	Karachi	\N	Scheme 33 / Ojha	DUHS Ojha Campus, SUPARCO Road, KDA Scheme 33	02199216901	\N	https://www.duhs.edu.pk/dow-university-hospital/	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	24/7 emergency	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0018", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Dow University Hospital – Ojha Campus", "Facility Type": "Teaching Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Scheme 33 / Ojha", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Public university", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "DUHS Ojha Campus, SUPARCO Road, KDA Scheme 33", "Departments / Specialties": null}	\N	\N
KHI-0067	Burhani Hospital	Hospital	Private / charitable	Pakistan	Sindh	Karachi	\N	Gari Khata	Tayyabia Road, Gari Khata	021-32633038 / 32632556	corp.incharge@gmail.com	https://burhanihospital.org.pk/contact-us/	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0067", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Burhani Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gari Khata", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private / charitable", "Phone (as published)": "021-32633038 / 32632556", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Tayyabia Road, Gari Khata", "Departments / Specialties": null}	\N	\N
KHI-0035	Ziauddin Hospital – Kemari	Hospital	Private	Pakistan	Sindh	Karachi	\N	Keamari	Plot 33, behind KPT Hospital, Kemari	021-285-1881-5	\N	https://www.ziauddinhospital.com/campuses/keamari/	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	24/7; individual consultation hours vary	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0035", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Ziauddin Hospital – Kemari", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Keamari", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-285-1881-5", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Plot 33, behind KPT Hospital, Kemari", "Departments / Specialties": null}	\N	\N
KHI-0003	Lyfe Healthcare Medical Center	Medical Centre	Private	Pakistan	Sindh	Karachi	\N	Tipu Sultan Road	SNPA 27-A, Hospital Building, Block A, Tipu Sultan Road	021-34307560	info@lyfehealthcare.com.pk	https://lyfehealthcare.com.pk/	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	Mon-Sat 12 PM-9 PM	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0003", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Lyfe Healthcare Medical Center", "Facility Type": "Medical Centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Tipu Sultan Road", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "SNPA 27-A, Hospital Building, Block A, Tipu Sultan Road", "Departments / Specialties": null}	\N	\N
KHI-0019	Akhtar Eye Hospital	Specialty Hospital	Private	Pakistan	Sindh	Karachi	\N	Gulshan-e-Iqbal	Block 5, Gulshan-e-Iqbal, Rashid Minhas Road	021-34963801 / 34813368	info@akhtareyehospital.com	https://www.akhtareye.com.pk/contacts.html	24.9225212	67.0922155	0101000020E6100000CB2BD7DBE6C55040DEDD6F592AEC3840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	Mon-Sat 9 AM-10 PM; Sun closed	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0019", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Akhtar Eye Hospital", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Gulshan-e-Iqbal", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-34963801 / 34813368", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Block 5, Gulshan-e-Iqbal, Rashid Minhas Road", "Departments / Specialties": null}	https://www.openstreetmap.org/node/4496336860	2026-11-29 16:40:25.550319+05
KHI-0085	Abdullah Abad Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	Surjani Town	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	Open 24 hours	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0085", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Abdullah Abad Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0132	Bantva Anis Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Plot 52-53, Delhi Mercantile Society, Karachi	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	Hospital open 24 hours; consultation hours vary	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0132", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Bantva Anis Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0102	Al-Ibrahim Eye Hospital	Specialty Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Memon Goth Road, Old Thana, Gadap Town, Karachi	0311-2223897	alibrahimmarketingdept@gmail.com	https://aieh.pk	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0102", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al-Ibrahim Eye Hospital", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0099	Al Tibri General Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Old Thana, Gadap Town, Malir, Karachi	021-34561711-20	administrator@altibri.edu.pk	https://altibri.edu.pk	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0099", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al Tibri General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0089	Afsar Memorial Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	Gulshan-e-Maymar	C11, W2, Gulshan-e-Maymar, Karachi	021-36353125	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0089", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Afsar Memorial Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0143	Boulevard Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	DHA Phase 1	140-17 East Street, off Korangi Road, DHA Phase 1, Karachi	021-35311691-9	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0143", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Boulevard Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0147	Children's Hospital	Children's Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	Gulshan-e-Iqbal	Street 2/2, Block 5, Gulshan-e-Iqbal, Karachi	021-34999181	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0147", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Children's Hospital", "Facility Type": "Children's Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0151	Clifton Kidney & General Hospital	Specialty / general hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	Clifton	F-17/2, Rojhan Street, Block 5, Clifton, Karachi	021-35837965 / 0333-2432587	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0151", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Clifton Kidney & General Hospital", "Facility Type": "Specialty / general hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0106	Al-Khidmat Hospital Shah Faisal	Hospital / welfare	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	ST-25, Shah Faisal Colony No. 1, Karachi	021-34580051	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0106", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al-Khidmat Hospital Shah Faisal", "Facility Type": "Hospital / welfare", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0113	Amjad Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	North Karachi	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0113", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Amjad Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0009	Darul Shifa General Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Malir / Jaffer-e-Tayyar	C-4/1, Survey 675, Jaffer-e-Tayyar Society, Malir	021-34508390-91	darulshifa.corporate@gmail.com	\N	\N	\N	\N	https://sef.org.pk/public/files/17107531294.pdf	Insurance panel list	2023-12	Address listed in State Life panel list (December 2023); re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Facility ID": "KHI-0009", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Darul Shifa General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Malir / Jaffer-e-Tayyar", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address listed in State Life panel list (December 2023); re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": null, "Source Document Date": "2023-12", "Address (as published)": "C-4/1, Survey 675, Jaffer-e-Tayyar Society, Malir", "Departments / Specialties": null}	\N	\N
KHI-0094	Al Razi Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Landhi Road, Karachi	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0094", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al Razi Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0098	Al Syed Hospital & Maternity Home	Maternity / hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	D7 Road, Karachi	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0098", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al Syed Hospital & Maternity Home", "Facility Type": "Maternity / hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0135	Barkat General Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	Karachi West	\N	\N	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0135", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Barkat General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0097	Al Sadat Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	24 Market Road, Sector 5-A, Saeedabad, Baldia, Karachi	03111977932	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0097", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Al Sadat Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0082	7th Day Adventist Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	Depot Lines / M.A. Jinnah Road	91 Depot Lines, M.A. Jinnah Road, Karachi 74400	021-32236752	info@7kah.org	https://7kah.org	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	24/7 emergency	Emergency 24/7	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0082", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "7th Day Adventist Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0083	A.O. Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	4-F, 15/6 Dr Muhammad Ali Shah Road, Nazimabad 4, Karachi	0333-5222510	info@aohospital.com.pk	https://www.aohospital.com.pk	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	24 hours emergency; OPD available	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0083", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "A.O. Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0087	Abdus Samad Memorial Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	Liaquatabad	JV-1-S 2/A, Liaquatabad No. 4, S.M. Taufeeq Road, Karachi	021-34913323	info@aas.org.pk	https://aas.org.pk/	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	24/7 Gynecology & Maternity; 24/7 Pharmacy; 24/7 Diagnostic Laboratory; NICU 24/7	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0087", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Abdus Samad Memorial Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0088	Adamjee Eye Hospital	Specialty Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	Dhoraji Colony	SNPA 39-B, Block C, Adamjee Nagar, Dhoraji Colony, Karachi	021-34192824-6	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	Monday-Saturday, 9am-5pm	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0088", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Adamjee Eye Hospital", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0039	Advance Radiology Clinic	Diagnostic / imaging centre	Private	Pakistan	Sindh	Karachi	\N	Saddar / Hamdard vicinity	Behind Hamdard University Hospital	021-3278536 / 32783535 / 32786500	\N	\N	\N	\N	\N	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	Mon-Thu 8am-10pm; Fri 8am-7:30pm; Sat closed; Sun 8am-10pm	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0039", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Advance Radiology Clinic", "Facility Type": "Diagnostic / imaging centre", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Saddar / Hamdard vicinity", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-3278536 / 32783535 / 32786500", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Behind Hamdard University Hospital", "Departments / Specialties": null}	\N	\N
KHI-0030	Aga Khan Hospital for Women – Karimabad	Hospital / maternity	Private	Pakistan	Sindh	Karachi	\N	Federal B Area	Block 7, Shahrah-e-Pakistan, F.B. Area	3682345 / 36323465	contact.karimabad@aku.edu	https://hospitals.aku.edu/pakistan/facility/akh-karimabad	24.9265842	67.0646827	0101000020E61000007D47E8C223C4504086FD439F34ED3840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	24/7 urgent care for women and children	24/7 Urgent Care	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0030", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Aga Khan Hospital for Women – Karimabad", "Facility Type": "Hospital / maternity", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Federal B Area", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "3682345 / 36323465", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Block 7, Shahrah-e-Pakistan, F.B. Area", "Departments / Specialties": null}	https://www.openstreetmap.org/node/2671312033	2026-11-29 16:40:25.550319+05
KHI-0125	Bagh-e-Halar General Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	4/16 Nishtar Road, Garden West, Karachi	021-32231660 / 32252150	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0125", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Bagh-e-Halar General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0006	Memon Medical Institute Hospital	Hospital	Private / trust	Pakistan	Sindh	Karachi	\N	Safoora Chowrangi	Hyder Bux Gabol Road, Safoora Chowrangi, Scheme 33	021-34691147	info@mmi.edu.pk	https://mmi.edu.pk/	24.9456805	67.1464197	0101000020E61000005EBFBBF05EC9504006F7031E18F23840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0006", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Memon Medical Institute Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Safoora Chowrangi", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private / trust", "Phone (as published)": "021-34691147", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Hyder Bux Gabol Road, Safoora Chowrangi, Scheme 33", "Departments / Specialties": null}	https://www.openstreetmap.org/node/12301337784	2026-11-29 02:29:58.508811+05
KHI-0076	Medicare Cardiac & General Hospital	Hospital	Private	Pakistan	Sindh	Karachi	\N	Shaheed-e-Millat Road	Shaheed-e-Millat Road	021-34931886-9	info.medicare@jmc.edu.pk	https://medicarehospital.pk/	24.8809599	67.0635735	0101000020E61000001BD9959611C450406296879686E13840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0076", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Medicare Cardiac & General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Shaheed-e-Millat Road", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private", "Phone (as published)": "021-34931886-9", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Shaheed-e-Millat Road", "Departments / Specialties": null}	https://www.openstreetmap.org/node/4734370156	2026-11-29 02:29:58.508811+05
KHI-0040	Kutiyana Memon Hospital	Hospital	Private / trust	Pakistan	Sindh	Karachi	\N	Kharadar	Aga Khan / G. Allana Road, Karachi	021-32315376-7	info@kmh.org.pk	https://kmh.org.pk/	24.8519738	66.9933917	0101000020E61000008BE7C7BA93BF5040810C78F41ADA3840	https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	Insurance panel list	2025-02-20 panel list	Address and/or phone listed in insurer panel PDF; re-confirm current details	OSM Matched - Review Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	Open 24 hours; confirm individual service hours	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Facility ID": "KHI-0040", "Source Type": "Insurance panel list", "Last Checked": "2026-11-13", "Facility Name": "Kutiyana Memon Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": "Kharadar", "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Address and/or phone listed in insurer panel PDF; re-confirm current details", "Ownership / Category": "Private / trust", "Phone (as published)": "021-32315376-7", "Source Document Date": "2025-02-20 panel list", "Address (as published)": "Aga Khan / G. Allana Road, Karachi", "Departments / Specialties": null}	https://www.openstreetmap.org/node/12168605280	2026-11-29 02:29:58.508811+05
KHI-0115	Anabiya General Hospital	Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Plot 117, Allama Iqbal Town, Block W, Nazimabad, Karachi	\N	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0115", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Anabiya General Hospital", "Facility Type": "Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0134	Baqai University Hospital	Teaching Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Nazimabad, Karachi	021-36616445	\N	\N	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0134", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Baqai University Hospital", "Facility Type": "Teaching Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0127	Bait-ul-Sukoon Cancer Hospital	Specialty Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Plot S.N.P.A. 17-J, Block 3, K.C.H.S. Union, Karachi	021-34553833-5	\N	https://baitulsukoon.org/	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0127", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Bait-ul-Sukoon Cancer Hospital", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0120	APWA Shirin Eye Hospital	Specialty Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	Behind Alamgir Masjid, Bara Maidan, Aurangabad, Karachi 74600	021-36617564	\N	https://eyesociety.org.pk/	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0120", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "APWA Shirin Eye Hospital", "Facility Type": "Specialty Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
KHI-0111	Alvi Dental Hospital	Dental Hospital	Listed as private / trust / government in online directory	Pakistan	Sindh	Karachi	\N	\N	23-B, Sindhi Muslim Society, Karachi	\N	\N	https://alvidental.com/	\N	\N	\N	https://www.medira.pk/hospitals/karachi/	Online healthcare directory	\N	Name listed in Karachi directory; location/contact details not shown in list entry	Pending	2026-11-13	Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.	f	2026-11-28 23:56:39.376537	2026-11-28 23:56:39.376537	\N	\N	\N	{"Email": null, "Latitude": null, "Longitude": null, "Source URL": "https://www.medira.pk/hospitals/karachi/", "Facility ID": "KHI-0111", "Source Type": "Online healthcare directory", "Last Checked": "2026-11-13", "Facility Name": "Alvi Dental Hospital", "Facility Type": "Dental Hospital", "OPD / Timings": null, "Research Notes": "Retain as a candidate record. Confirm current operating status, exact branch, contact details and services directly before publishing.", "Area / Locality": null, "Emergency / 24-7": null, "Official Website": null, "Verification Status": "Name listed in Karachi directory; location/contact details not shown in list entry", "Ownership / Category": "Listed as private / trust / government in online directory", "Phone (as published)": null, "Source Document Date": null, "Address (as published)": null, "Departments / Specialties": null}	\N	\N
\.


--
-- TOC entry 6253 (class 0 OID 17864)
-- Dependencies: 262
-- Data for Name: hospital_operational_info; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.hospital_operational_info (operational_id, facility_id, service_id, operational_status, total_capacity, available_capacity, updated_by, source_url, verification_status, last_updated, notes, is_mock) FROM stdin;
1	KHI-0050	\N	Unknown	\N	\N	4	\N	Pending	2026-11-29 02:52:11.50761+05	DEMO ONLY - no live availability information	t
2	KHI-0075	\N	Unknown	\N	\N	5	\N	Pending	2026-11-29 02:52:11.50761+05	DEMO ONLY - no live availability information	t
3	KHI-0006	\N	Unknown	\N	\N	6	\N	Pending	2026-11-29 02:52:11.50761+05	DEMO ONLY - no live availability information	t
\.


--
-- TOC entry 6246 (class 0 OID 17755)
-- Dependencies: 255
-- Data for Name: hospital_patient_link; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.hospital_patient_link (link_id, patient_id, facility_id, local_mrn, verification_status, verified_by, is_mock, created_at) FROM stdin;
1	1	KHI-0006	SL-MRN-000001	Pending	\N	t	2026-11-29 02:52:11.50761
2	1	KHI-0050	SL-MRN-000002	Pending	\N	t	2026-11-29 02:52:11.50761
3	2	KHI-0050	SL-MRN-000003	Pending	\N	t	2026-11-29 02:52:11.50761
4	2	KHI-0075	SL-MRN-000004	Pending	\N	t	2026-11-29 02:52:11.50761
5	3	KHI-0075	SL-MRN-000005	Pending	\N	t	2026-11-29 02:52:11.50761
6	3	KHI-0006	SL-MRN-000006	Pending	\N	t	2026-11-29 02:52:11.50761
7	4	KHI-0006	SL-MRN-000007	Pending	\N	t	2026-11-29 02:52:11.50761
8	4	KHI-0050	SL-MRN-000008	Pending	\N	t	2026-11-29 02:52:11.50761
9	5	KHI-0075	SL-MRN-000009	Pending	\N	t	2026-11-29 02:52:11.50761
10	6	KHI-0006	SL-MRN-000010	Pending	\N	t	2026-11-29 02:52:11.50761
11	7	KHI-0050	SL-MRN-000011	Pending	\N	t	2026-11-29 02:52:11.50761
12	8	KHI-0075	SL-MRN-000012	Pending	\N	t	2026-11-29 02:52:11.50761
13	10	KHI-0050	SL-TEST-MRN-0010	Verified	4	t	2026-12-06 01:04:06.066691
\.


--
-- TOC entry 6242 (class 0 OID 17708)
-- Dependencies: 251
-- Data for Name: hospital_staff; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.hospital_staff (staff_id, user_id, facility_id, designation, employee_code, is_authorized, created_at) FROM stdin;
1	9	KHI-0050	HOSPITAL_ADMIN	DEMO-9	f	2026-11-29 02:52:11.50761
2	10	KHI-0075	HOSPITAL_ADMIN	DEMO-10	f	2026-11-29 02:52:11.50761
3	11	KHI-0006	HOSPITAL_ADMIN	DEMO-11	f	2026-11-29 02:52:11.50761
6	14	KHI-0006	HOSPITAL_STAFF	DEMO-14	f	2026-11-29 02:52:11.50761
4	12	KHI-0050	HOSPITAL_STAFF	DEMO-12	f	2026-11-29 02:52:11.50761
5	13	KHI-0075	HOSPITAL_STAFF	DEMO-13	f	2026-11-29 02:52:11.50761
\.


--
-- TOC entry 6248 (class 0 OID 17784)
-- Dependencies: 257
-- Data for Name: medical_record; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.medical_record (record_id, patient_id, uploaded_by, source_facility_id, record_title, record_category, record_date, description, file_name, file_type, file_size_bytes, blob_reference, storage_status, source_type, is_mock, created_at, updated_at) FROM stdin;
1	1	1	\N	Medical Prescription - 0001	Prescription	2026-11-04	Synthetic metadata only; no medical file exists	demo-25.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
2	1	1	\N	Laboratory Test Report - 0002	Lab Report	2026-11-12	Synthetic metadata only; no medical file exists	demo-17.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
3	1	1	\N	Clinical Medical Report - 0003	Medical Report	2026-11-20	Synthetic metadata only; no medical file exists	demo-9.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
4	1	1	\N	Medical Prescription - 0004	Prescription	2026-11-28	Synthetic metadata only; no medical file exists	demo-1.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
5	2	2	\N	Clinical Medical Report - 0005	Medical Report	2026-11-11	Synthetic metadata only; no medical file exists	demo-18.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
6	2	2	\N	Medical Prescription - 0006	Prescription	2026-11-19	Synthetic metadata only; no medical file exists	demo-10.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
7	2	2	\N	Laboratory Test Report - 0007	Lab Report	2026-11-27	Synthetic metadata only; no medical file exists	demo-2.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
8	3	3	\N	Medical Prescription - 0008	Prescription	2026-11-10	Synthetic metadata only; no medical file exists	demo-19.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
9	3	3	\N	Laboratory Test Report - 0009	Lab Report	2026-11-18	Synthetic metadata only; no medical file exists	demo-11.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
10	3	3	\N	Clinical Medical Report - 0010	Medical Report	2026-11-26	Synthetic metadata only; no medical file exists	demo-3.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
11	4	4	\N	Laboratory Test Report - 0011	Lab Report	2026-11-09	Synthetic metadata only; no medical file exists	demo-20.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
12	4	4	\N	Clinical Medical Report - 0012	Medical Report	2026-11-17	Synthetic metadata only; no medical file exists	demo-12.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
13	4	4	\N	Medical Prescription - 0013	Prescription	2026-11-25	Synthetic metadata only; no medical file exists	demo-4.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
14	5	5	\N	Clinical Medical Report - 0014	Medical Report	2026-11-08	Synthetic metadata only; no medical file exists	demo-21.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
15	5	5	\N	Medical Prescription - 0015	Prescription	2026-11-16	Synthetic metadata only; no medical file exists	demo-13.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
16	5	5	\N	Laboratory Test Report - 0016	Lab Report	2026-11-24	Synthetic metadata only; no medical file exists	demo-5.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
17	6	6	\N	Medical Prescription - 0017	Prescription	2026-11-07	Synthetic metadata only; no medical file exists	demo-22.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
18	6	6	\N	Laboratory Test Report - 0018	Lab Report	2026-11-15	Synthetic metadata only; no medical file exists	demo-14.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
19	6	6	\N	Clinical Medical Report - 0019	Medical Report	2026-11-23	Synthetic metadata only; no medical file exists	demo-6.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
20	7	7	\N	Laboratory Test Report - 0020	Lab Report	2026-11-06	Synthetic metadata only; no medical file exists	demo-23.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
21	7	7	\N	Clinical Medical Report - 0021	Medical Report	2026-11-14	Synthetic metadata only; no medical file exists	demo-15.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
22	7	7	\N	Medical Prescription - 0022	Prescription	2026-11-22	Synthetic metadata only; no medical file exists	demo-7.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
23	8	8	\N	Clinical Medical Report - 0023	Medical Report	2026-11-05	Synthetic metadata only; no medical file exists	demo-24.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
24	8	8	\N	Medical Prescription - 0024	Prescription	2026-11-13	Synthetic metadata only; no medical file exists	demo-16.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
25	8	8	\N	Laboratory Test Report - 0025	Lab Report	2026-11-21	Synthetic metadata only; no medical file exists	demo-8.pdf	application/pdf	\N	\N	Pending	Patient	t	2026-11-29 02:52:11.50761	2026-11-29 02:52:11.50761
26	10	17	\N	Test Laboratory Report	Lab Report	2026-12-05	Synthetic record for API testing	\N	\N	\N	\N	Pending	Patient	t	2026-12-06 00:10:28.827466	2026-12-06 00:10:28.827466
\.


--
-- TOC entry 6240 (class 0 OID 17692)
-- Dependencies: 249
-- Data for Name: patient; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.patient (patient_id, user_id, date_of_birth, gender, blood_group, city, district, area, created_at) FROM stdin;
1	1	1987-01-02	\N	\N	Karachi	East	Gulshan-e-Iqbal	2026-11-29 02:52:11.50761
2	2	1989-01-02	\N	\N	Karachi	South	Clifton	2026-11-29 02:52:11.50761
3	3	1991-01-03	\N	\N	Karachi	Central	North Nazimabad	2026-11-29 02:52:11.50761
4	4	1993-01-03	\N	\N	Karachi	Korangi	Korangi	2026-11-29 02:52:11.50761
5	5	1995-01-04	\N	\N	Karachi	East	Gulshan-e-Iqbal	2026-11-29 02:52:11.50761
6	6	1997-01-04	\N	\N	Karachi	South	Clifton	2026-11-29 02:52:11.50761
7	7	1999-01-05	\N	\N	Karachi	Central	North Nazimabad	2026-11-29 02:52:11.50761
8	8	2001-01-05	\N	\N	Karachi	Korangi	Korangi	2026-11-29 02:52:11.50761
9	16	\N	\N	\N	Karachi	\N	\N	2026-12-05 23:38:36.932753
10	17	1998-05-15	Female	B+	Karachi	Karachi East	Gulshan-e-Iqbal	2026-12-05 23:52:24.949582
\.


--
-- TOC entry 6244 (class 0 OID 17734)
-- Dependencies: 253
-- Data for Name: patient_identity; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.patient_identity (identity_id, patient_id, identity_type, identity_reference, verification_status, verified_at, is_mock, created_at) FROM stdin;
1	1	Demo	DEMO-ID-1	Pending	\N	t	2026-11-29 02:52:11.50761
2	2	Demo	DEMO-ID-2	Pending	\N	t	2026-11-29 02:52:11.50761
3	3	Demo	DEMO-ID-3	Pending	\N	t	2026-11-29 02:52:11.50761
4	4	Demo	DEMO-ID-4	Pending	\N	t	2026-11-29 02:52:11.50761
5	5	Demo	DEMO-ID-5	Pending	\N	t	2026-11-29 02:52:11.50761
6	6	Demo	DEMO-ID-6	Pending	\N	t	2026-11-29 02:52:11.50761
7	7	Demo	DEMO-ID-7	Pending	\N	t	2026-11-29 02:52:11.50761
8	8	Demo	DEMO-ID-8	Pending	\N	t	2026-11-29 02:52:11.50761
\.


--
-- TOC entry 6255 (class 0 OID 17895)
-- Dependencies: 264
-- Data for Name: referral; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.referral (referral_id, patient_id, sending_facility_id, receiving_facility_id, created_by, specialty_id, referral_reason, status, rejection_reason, request_reference, is_mock, created_at, updated_at) FROM stdin;
1	1	KHI-0050	KHI-0075	4	\N	Synthetic referral workflow test	Accepted	\N	DEMO-REF-1	t	2026-11-29 02:52:11.50761+05	2026-11-29 02:52:11.50761+05
2	2	KHI-0075	KHI-0006	5	\N	Synthetic referral workflow test	Accepted	\N	DEMO-REF-2	t	2026-11-29 02:52:11.50761+05	2026-11-29 02:52:11.50761+05
3	3	KHI-0006	KHI-0050	6	\N	Synthetic referral workflow test	Accepted	\N	DEMO-REF-3	t	2026-11-29 02:52:11.50761+05	2026-11-29 02:52:11.50761+05
4	4	KHI-0050	KHI-0075	4	\N	Synthetic referral workflow test	Accepted	\N	DEMO-REF-4	t	2026-11-29 02:52:11.50761+05	2026-11-29 02:52:11.50761+05
5	5	KHI-0075	KHI-0006	5	\N	Synthetic referral workflow test	Under Review	\N	DEMO-REF-5	t	2026-11-29 02:52:11.50761+05	2026-11-29 02:52:11.50761+05
6	6	KHI-0006	KHI-0050	6	\N	Synthetic referral workflow test	Created	\N	DEMO-REF-6	t	2026-11-29 02:52:11.50761+05	2026-11-29 02:52:11.50761+05
7	10	KHI-0050	KHI-0075	4	\N	Synthetic referral workflow testing	Accepted	\N	SL-917ff1a7-cef5-435e-bf9c-5870b6910b4c	t	2026-12-06 01:24:02.224014+05	2026-12-06 01:24:49.399831+05
\.


--
-- TOC entry 6257 (class 0 OID 17938)
-- Dependencies: 266
-- Data for Name: referral_status_history; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.referral_status_history (history_id, referral_id, previous_status, new_status, changed_by, remarks, changed_at) FROM stdin;
1	1	\N	Created	4	Synthetic workflow history	2026-11-28 02:53:11.50761+05
2	1	Created	Submitted	4	Synthetic workflow history	2026-11-28 02:54:11.50761+05
3	1	Submitted	Received	5	Synthetic workflow history	2026-11-28 02:55:11.50761+05
4	1	Received	Under Review	5	Synthetic workflow history	2026-11-28 02:56:11.50761+05
5	1	Under Review	Accepted	5	Synthetic workflow history	2026-11-28 02:57:11.50761+05
6	2	\N	Created	5	Synthetic workflow history	2026-11-28 02:53:11.50761+05
7	2	Created	Submitted	5	Synthetic workflow history	2026-11-28 02:54:11.50761+05
8	2	Submitted	Received	6	Synthetic workflow history	2026-11-28 02:55:11.50761+05
9	2	Received	Under Review	6	Synthetic workflow history	2026-11-28 02:56:11.50761+05
10	2	Under Review	Accepted	6	Synthetic workflow history	2026-11-28 02:57:11.50761+05
11	3	\N	Created	6	Synthetic workflow history	2026-11-28 02:53:11.50761+05
12	3	Created	Submitted	6	Synthetic workflow history	2026-11-28 02:54:11.50761+05
13	3	Submitted	Received	4	Synthetic workflow history	2026-11-28 02:55:11.50761+05
14	3	Received	Under Review	4	Synthetic workflow history	2026-11-28 02:56:11.50761+05
15	3	Under Review	Accepted	4	Synthetic workflow history	2026-11-28 02:57:11.50761+05
16	4	\N	Created	4	Synthetic workflow history	2026-11-28 02:53:11.50761+05
17	4	Created	Submitted	4	Synthetic workflow history	2026-11-28 02:54:11.50761+05
18	4	Submitted	Received	5	Synthetic workflow history	2026-11-28 02:55:11.50761+05
19	4	Received	Under Review	5	Synthetic workflow history	2026-11-28 02:56:11.50761+05
20	4	Under Review	Accepted	5	Synthetic workflow history	2026-11-28 02:57:11.50761+05
21	5	\N	Created	5	Synthetic workflow history	2026-11-28 02:53:11.50761+05
22	5	Created	Submitted	5	Synthetic workflow history	2026-11-28 02:54:11.50761+05
23	5	Submitted	Received	6	Synthetic workflow history	2026-11-28 02:55:11.50761+05
24	5	Received	Under Review	6	Synthetic workflow history	2026-11-28 02:56:11.50761+05
25	6	\N	Created	6	Synthetic workflow history	2026-11-28 02:53:11.50761+05
26	7	\N	Created	4	Referral created	2026-12-06 01:24:02.224014+05
27	7	Created	Submitted	4	Synthetic referral submitted	2026-12-06 01:24:18.52192+05
28	7	Submitted	Received	5	Test referral received	2026-12-06 01:24:33.677381+05
29	7	Received	Under Review	5	Synthetic referral under review	2026-12-06 01:24:40.233786+05
30	7	Under Review	Accepted	5	Synthetic referral accepted	2026-12-06 01:24:49.399831+05
\.


--
-- TOC entry 6236 (class 0 OID 17661)
-- Dependencies: 245
-- Data for Name: role; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.role (role_id, role_name, description) FROM stdin;
1	PATIENT	Manage personal medical records and consent
2	HOSPITAL_ADMIN	Manage hospital information
3	HOSPITAL_STAFF	Authorized hospital staff workflows
4	SYSTEM_ADMIN	Manage SehatLink platform
\.


--
-- TOC entry 6229 (class 0 OID 17570)
-- Dependencies: 238
-- Data for Name: service; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.service (service_id, service_name, description) FROM stdin;
1	Out Patient Services	Healthcare service category: Out Patient Services. Confirm availability with the listed facility.
2	24 Hrs. Emergency Services	Healthcare service category: 24 Hrs. Emergency Services. Confirm availability with the listed facility.
3	24 Hrs. Pharmacy Services	Healthcare service category: 24 Hrs. Pharmacy Services. Confirm availability with the listed facility.
4	24 Hrs. Laboratory Services	Healthcare service category: 24 Hrs. Laboratory Services. Confirm availability with the listed facility.
5	Vaccination Service	Healthcare service category: Vaccination Service. Confirm availability with the listed facility.
6	Daycare Services	Healthcare service category: Daycare Services. Confirm availability with the listed facility.
7	Private, Semi Private & General Ward	Healthcare service category: Private, Semi Private & General Ward. Confirm availability with the listed facility.
8	Well Baby Nursery	Healthcare service category: Well Baby Nursery. Confirm availability with the listed facility.
9	Recovery Rooms	Healthcare service category: Recovery Rooms. Confirm availability with the listed facility.
10	ICU (Intensive Care Unit)	Healthcare service category: ICU (Intensive Care Unit). Confirm availability with the listed facility.
11	SCU (Special Care Unit)	Healthcare service category: SCU (Special Care Unit). Confirm availability with the listed facility.
12	Endoscopy Services	Healthcare service category: Endoscopy Services. Confirm availability with the listed facility.
13	24 Hrs. Dialysis Service	Healthcare service category: 24 Hrs. Dialysis Service. Confirm availability with the listed facility.
14	NICU (Neonatal Intensive Care Unit)	Healthcare service category: NICU (Neonatal Intensive Care Unit). Confirm availability with the listed facility.
15	PICU (Paediatric Intensive Care Unit)	Healthcare service category: PICU (Paediatric Intensive Care Unit). Confirm availability with the listed facility.
16	Paeds Ward	Healthcare service category: Paeds Ward. Confirm availability with the listed facility.
17	PFT (Pulmonary Function Test)	Healthcare service category: PFT (Pulmonary Function Test). Confirm availability with the listed facility.
18	Lithotripsy	Healthcare service category: Lithotripsy. Confirm availability with the listed facility.
19	Cath Lab	Healthcare service category: Cath Lab. Confirm availability with the listed facility.
20	Physical & Rehabilitative Medicine Services	Healthcare service category: Physical & Rehabilitative Medicine Services. Confirm availability with the listed facility.
21	24 Hrs. Radiology Services	Healthcare service category: 24 Hrs. Radiology Services. Confirm availability with the listed facility.
22	Outreach Centre	Healthcare service category: Outreach Centre. Confirm availability with the listed facility.
23	Angiography	Healthcare service category: Angiography. Confirm availability with the listed facility.
24	Angioplasty	Healthcare service category: Angioplasty. Confirm availability with the listed facility.
25	Audiology	Healthcare service category: Audiology. Confirm availability with the listed facility.
26	Bariatric surgery	Healthcare service category: Bariatric surgery. Confirm availability with the listed facility.
27	Blood centre	Healthcare service category: Blood centre. Confirm availability with the listed facility.
28	Burn care	Healthcare service category: Burn care. Confirm availability with the listed facility.
29	Burn emergency	Healthcare service category: Burn emergency. Confirm availability with the listed facility.
30	Cardiac surgery	Healthcare service category: Cardiac surgery. Confirm availability with the listed facility.
31	Childhood cancer care	Healthcare service category: Childhood cancer care. Confirm availability with the listed facility.
32	Clinical laboratory	Healthcare service category: Clinical laboratory. Confirm availability with the listed facility.
33	CT Scan	Healthcare service category: CT Scan. Confirm availability with the listed facility.
34	Day care	Healthcare service category: Day care. Confirm availability with the listed facility.
35	Dialysis	Healthcare service category: Dialysis. Confirm availability with the listed facility.
36	Electrophysiology	Healthcare service category: Electrophysiology. Confirm availability with the listed facility.
37	Emergency services	Healthcare service category: Emergency services. Confirm availability with the listed facility.
38	Executive health check-up	Healthcare service category: Executive health check-up. Confirm availability with the listed facility.
39	Financial assistance	Healthcare service category: Financial assistance. Confirm availability with the listed facility.
40	Home healthcare	Healthcare service category: Home healthcare. Confirm availability with the listed facility.
41	Home laboratory sample collection	Healthcare service category: Home laboratory sample collection. Confirm availability with the listed facility.
42	Home physiotherapy	Healthcare service category: Home physiotherapy. Confirm availability with the listed facility.
43	Infection control	Healthcare service category: Infection control. Confirm availability with the listed facility.
44	Inpatient care	Healthcare service category: Inpatient care. Confirm availability with the listed facility.
45	Interventional radiology	Healthcare service category: Interventional radiology. Confirm availability with the listed facility.
46	Laboratory diagnostics	Healthcare service category: Laboratory diagnostics. Confirm availability with the listed facility.
47	Medical care	Healthcare service category: Medical care. Confirm availability with the listed facility.
48	Neurosurgery	Healthcare service category: Neurosurgery. Confirm availability with the listed facility.
49	Oncology care	Healthcare service category: Oncology care. Confirm availability with the listed facility.
50	Outpatient clinics	Healthcare service category: Outpatient clinics. Confirm availability with the listed facility.
51	Outpatient consultations	Healthcare service category: Outpatient consultations. Confirm availability with the listed facility.
52	Pacemaker implantation	Healthcare service category: Pacemaker implantation. Confirm availability with the listed facility.
53	Pediatric care	Healthcare service category: Pediatric care. Confirm availability with the listed facility.
54	Pediatric emergency	Healthcare service category: Pediatric emergency. Confirm availability with the listed facility.
55	Pharmacy	Healthcare service category: Pharmacy. Confirm availability with the listed facility.
56	Physical rehabilitation	Healthcare service category: Physical rehabilitation. Confirm availability with the listed facility.
57	Physiotherapy	Healthcare service category: Physiotherapy. Confirm availability with the listed facility.
58	Private rooms	Healthcare service category: Private rooms. Confirm availability with the listed facility.
59	Prosthetics and orthotics	Healthcare service category: Prosthetics and orthotics. Confirm availability with the listed facility.
60	Radiology	Healthcare service category: Radiology. Confirm availability with the listed facility.
61	Radiology and imaging	Healthcare service category: Radiology and imaging. Confirm availability with the listed facility.
62	Senior citizen primary care	Healthcare service category: Senior citizen primary care. Confirm availability with the listed facility.
63	Specialty clinics	Healthcare service category: Specialty clinics. Confirm availability with the listed facility.
64	Speech therapy	Healthcare service category: Speech therapy. Confirm availability with the listed facility.
65	Stroke intervention	Healthcare service category: Stroke intervention. Confirm availability with the listed facility.
66	Stroke management	Healthcare service category: Stroke management. Confirm availability with the listed facility.
67	Stroke treatment	Healthcare service category: Stroke treatment. Confirm availability with the listed facility.
68	Subsidized obstetrics and gynaecology clinic	Healthcare service category: Subsidized obstetrics and gynaecology clinic. Confirm availability with the listed facility.
69	Surgical intensive care	Healthcare service category: Surgical intensive care. Confirm availability with the listed facility.
70	Surgical services	Healthcare service category: Surgical services. Confirm availability with the listed facility.
71	TAVI	Healthcare service category: TAVI. Confirm availability with the listed facility.
72	Ultrasound	Healthcare service category: Ultrasound. Confirm availability with the listed facility.
73	VIP rooms	Healthcare service category: VIP rooms. Confirm availability with the listed facility.
74	X-Ray	Healthcare service category: X-Ray. Confirm availability with the listed facility.
75	Medical ICU	Healthcare service category: Medical ICU. Confirm availability with the listed facility.
76	Laryngoscopy	Healthcare service category: Laryngoscopy. Confirm availability with the listed facility.
77	Doppler Ultrasound	Healthcare service category: Doppler Ultrasound. Confirm availability with the listed facility.
78	FibroScan	Healthcare service category: FibroScan. Confirm availability with the listed facility.
79	MRI	Healthcare service category: MRI. Confirm availability with the listed facility.
80	Endoscopy	Healthcare service category: Endoscopy. Confirm availability with the listed facility.
81	Digital Fluoroscopy	Healthcare service category: Digital Fluoroscopy. Confirm availability with the listed facility.
82	Cystoscopy	Healthcare service category: Cystoscopy. Confirm availability with the listed facility.
83	Gastroscopy	Healthcare service category: Gastroscopy. Confirm availability with the listed facility.
84	Bronchoscopy	Healthcare service category: Bronchoscopy. Confirm availability with the listed facility.
85	Digital Mammography	Healthcare service category: Digital Mammography. Confirm availability with the listed facility.
86	ERCP	Healthcare service category: ERCP. Confirm availability with the listed facility.
87	Colonoscopy	Healthcare service category: Colonoscopy. Confirm availability with the listed facility.
89	Blood Bank	Healthcare service category: Blood Bank. Confirm availability with the listed facility.
90	Blood Crossmatching	Healthcare service category: Blood Crossmatching. Confirm availability with the listed facility.
91	Blood Screening	Healthcare service category: Blood Screening. Confirm availability with the listed facility.
92	Blood Transfusion Services	Healthcare service category: Blood Transfusion Services. Confirm availability with the listed facility.
93	Consulting Clinics	Healthcare service category: Consulting Clinics. Confirm availability with the listed facility.
94	Diagnostic Laboratory Services	Healthcare service category: Diagnostic Laboratory Services. Confirm availability with the listed facility.
95	ECG	Healthcare service category: ECG. Confirm availability with the listed facility.
96	Echocardiography	Healthcare service category: Echocardiography. Confirm availability with the listed facility.
97	General Wards	Healthcare service category: General Wards. Confirm availability with the listed facility.
98	High Dependency Unit (HDU)	Healthcare service category: High Dependency Unit (HDU). Confirm availability with the listed facility.
99	Intensive Care Unit (ICU)	Healthcare service category: Intensive Care Unit (ICU). Confirm availability with the listed facility.
100	Iron Chelation Services	Healthcare service category: Iron Chelation Services. Confirm availability with the listed facility.
101	Laboratory Collection Services	Healthcare service category: Laboratory Collection Services. Confirm availability with the listed facility.
102	Laboratory Services	Healthcare service category: Laboratory Services. Confirm availability with the listed facility.
103	Laboratory Specimen Collection	Healthcare service category: Laboratory Specimen Collection. Confirm availability with the listed facility.
104	Neonatal Intensive Care Unit (NICU)	Healthcare service category: Neonatal Intensive Care Unit (NICU). Confirm availability with the listed facility.
105	Operation Theatre	Healthcare service category: Operation Theatre. Confirm availability with the listed facility.
106	Pediatric Intensive Care Unit (PICU)	Healthcare service category: Pediatric Intensive Care Unit (PICU). Confirm availability with the listed facility.
107	Pharmacy Services	Healthcare service category: Pharmacy Services. Confirm availability with the listed facility.
108	Private Rooms	Healthcare service category: Private Rooms. Confirm availability with the listed facility.
109	Psychosocial Support	Healthcare service category: Psychosocial Support. Confirm availability with the listed facility.
110	Semi-private Rooms	Healthcare service category: Semi-private Rooms. Confirm availability with the listed facility.
111	Thalassemia Screening	Healthcare service category: Thalassemia Screening. Confirm availability with the listed facility.
113	Vaccination Services	Healthcare service category: Vaccination Services. Confirm availability with the listed facility.
114	Wound Dressing	Healthcare service category: Wound Dressing. Confirm availability with the listed facility.
117	Antenatal Care	Healthcare service category: Antenatal Care. Confirm availability with the listed facility.
119	Blood Center	Healthcare service category: Blood Center. Confirm availability with the listed facility.
120	Caesarean Delivery	Healthcare service category: Caesarean Delivery. Confirm availability with the listed facility.
121	Childhood Cancer Care	Healthcare service category: Childhood Cancer Care. Confirm availability with the listed facility.
122	Daycare Surgery	Healthcare service category: Daycare Surgery. Confirm availability with the listed facility.
123	Emergency Services	Healthcare service category: Emergency Services. Confirm availability with the listed facility.
124	Infant Incubators	Healthcare service category: Infant Incubators. Confirm availability with the listed facility.
125	Inpatient Services	Healthcare service category: Inpatient Services. Confirm availability with the listed facility.
128	Maternity Services	Healthcare service category: Maternity Services. Confirm availability with the listed facility.
129	Nutrition Services	Healthcare service category: Nutrition Services. Confirm availability with the listed facility.
131	Outpatient Services	Healthcare service category: Outpatient Services. Confirm availability with the listed facility.
132	Patient Welfare	Healthcare service category: Patient Welfare. Confirm availability with the listed facility.
133	Pediatric Emergency	Healthcare service category: Pediatric Emergency. Confirm availability with the listed facility.
134	Pediatric Surgical Emergency	Healthcare service category: Pediatric Surgical Emergency. Confirm availability with the listed facility.
136	Physical Therapy	Healthcare service category: Physical Therapy. Confirm availability with the listed facility.
138	Postnatal Care	Healthcare service category: Postnatal Care. Confirm availability with the listed facility.
140	Prosthetic and Orthotic Services	Healthcare service category: Prosthetic and Orthotic Services. Confirm availability with the listed facility.
141	Radiology Services	Healthcare service category: Radiology Services. Confirm availability with the listed facility.
142	Radiotherapy	Healthcare service category: Radiotherapy. Confirm availability with the listed facility.
143	Speech Therapy	Healthcare service category: Speech Therapy. Confirm availability with the listed facility.
144	Tuberculosis Services	Healthcare service category: Tuberculosis Services. Confirm availability with the listed facility.
145	Urgent Care	Healthcare service category: Urgent Care. Confirm availability with the listed facility.
147	Diabetes ward	Healthcare service category: Diabetes ward. Confirm availability with the listed facility.
150	IV drug preparation pharmacy	Healthcare service category: IV drug preparation pharmacy. Confirm availability with the listed facility.
151	Medicine delivery	Healthcare service category: Medicine delivery. Confirm availability with the listed facility.
152	Patient education	Healthcare service category: Patient education. Confirm availability with the listed facility.
153	Laboratory tests	Healthcare service category: Laboratory tests. Confirm availability with the listed facility.
155	Open heart surgery	Healthcare service category: Open heart surgery. Confirm availability with the listed facility.
157	CT scan	Healthcare service category: CT scan. Confirm availability with the listed facility.
158	NICU	Healthcare service category: NICU. Confirm availability with the listed facility.
160	DEXA scan	Healthcare service category: DEXA scan. Confirm availability with the listed facility.
161	EMG/NCV	Healthcare service category: EMG/NCV. Confirm availability with the listed facility.
162	EEG	Healthcare service category: EEG. Confirm availability with the listed facility.
164	Surgical ICU	Healthcare service category: Surgical ICU. Confirm availability with the listed facility.
166	X-ray	Healthcare service category: X-ray. Confirm availability with the listed facility.
167	Cardiac emergency	Healthcare service category: Cardiac emergency. Confirm availability with the listed facility.
169	Mammography	Healthcare service category: Mammography. Confirm availability with the listed facility.
170	HDU	Healthcare service category: HDU. Confirm availability with the listed facility.
171	Uroflowmetry	Healthcare service category: Uroflowmetry. Confirm availability with the listed facility.
172	Rhinoscopy	Healthcare service category: Rhinoscopy. Confirm availability with the listed facility.
174	Blood Testing	Healthcare service category: Blood Testing. Confirm availability with the listed facility.
176	Colposcopy	Healthcare service category: Colposcopy. Confirm availability with the listed facility.
178	Daycare	Healthcare service category: Daycare. Confirm availability with the listed facility.
179	Dental OPD	Healthcare service category: Dental OPD. Confirm availability with the listed facility.
185	Emergency Obstetrics	Healthcare service category: Emergency Obstetrics. Confirm availability with the listed facility.
188	Exercise Tolerance Test	Healthcare service category: Exercise Tolerance Test. Confirm availability with the listed facility.
189	Family Planning	Healthcare service category: Family Planning. Confirm availability with the listed facility.
190	Fluoroscopy	Healthcare service category: Fluoroscopy. Confirm availability with the listed facility.
191	Hysteroscopy	Healthcare service category: Hysteroscopy. Confirm availability with the listed facility.
192	ICU	Healthcare service category: ICU. Confirm availability with the listed facility.
193	Laboratory	Healthcare service category: Laboratory. Confirm availability with the listed facility.
194	Labour Room	Healthcare service category: Labour Room. Confirm availability with the listed facility.
195	Lactation Support	Healthcare service category: Lactation Support. Confirm availability with the listed facility.
196	Laparoscopic Surgery	Healthcare service category: Laparoscopic Surgery. Confirm availability with the listed facility.
197	Maternity Care	Healthcare service category: Maternity Care. Confirm availability with the listed facility.
199	Occupational Therapy	Healthcare service category: Occupational Therapy. Confirm availability with the listed facility.
203	PICU	Healthcare service category: PICU. Confirm availability with the listed facility.
204	Pulmonary Function Test	Healthcare service category: Pulmonary Function Test. Confirm availability with the listed facility.
206	Recovery Room	Healthcare service category: Recovery Room. Confirm availability with the listed facility.
207	Sleep Study	Healthcare service category: Sleep Study. Confirm availability with the listed facility.
208	Special Care Unit	Healthcare service category: Special Care Unit. Confirm availability with the listed facility.
210	Trauma Care	Healthcare service category: Trauma Care. Confirm availability with the listed facility.
212	Urine Testing	Healthcare service category: Urine Testing. Confirm availability with the listed facility.
214	Vaccination	Healthcare service category: Vaccination. Confirm availability with the listed facility.
215	Ventilation	Healthcare service category: Ventilation. Confirm availability with the listed facility.
218	Chemotherapy	Healthcare service category: Chemotherapy. Confirm availability with the listed facility.
219	Clinical Laboratory	Healthcare service category: Clinical Laboratory. Confirm availability with the listed facility.
229	ETT	Healthcare service category: ETT. Confirm availability with the listed facility.
230	Intensive Care Unit	Healthcare service category: Intensive Care Unit. Confirm availability with the listed facility.
231	Joint Replacement	Healthcare service category: Joint Replacement. Confirm availability with the listed facility.
232	Kidney Transplant	Healthcare service category: Kidney Transplant. Confirm availability with the listed facility.
234	Liver Transplant	Healthcare service category: Liver Transplant. Confirm availability with the listed facility.
235	Pain Management	Healthcare service category: Pain Management. Confirm availability with the listed facility.
238	Rehabilitation	Healthcare service category: Rehabilitation. Confirm availability with the listed facility.
296	Nuclear Medicine	Healthcare service category: Nuclear Medicine. Confirm availability with the listed facility.
297	Blood bank	Healthcare service category: Blood bank. Confirm availability with the listed facility.
299	Cataract surgery	Healthcare service category: Cataract surgery. Confirm availability with the listed facility.
300	Daycare chemotherapy	Healthcare service category: Daycare chemotherapy. Confirm availability with the listed facility.
304	Hemodialysis	Healthcare service category: Hemodialysis. Confirm availability with the listed facility.
308	Operation theatres	Healthcare service category: Operation theatres. Confirm availability with the listed facility.
311	Private and semi-private wards	Healthcare service category: Private and semi-private wards. Confirm availability with the listed facility.
312	Pulmonary function testing	Healthcare service category: Pulmonary function testing. Confirm availability with the listed facility.
314	Sleep study	Healthcare service category: Sleep study. Confirm availability with the listed facility.
316	Step-down unit	Healthcare service category: Step-down unit. Confirm availability with the listed facility.
317	Sterile services	Healthcare service category: Sterile services. Confirm availability with the listed facility.
318	Urgent care	Healthcare service category: Urgent care. Confirm availability with the listed facility.
321	Biopsy Testing	Healthcare service category: Biopsy Testing. Confirm availability with the listed facility.
322	Blood Disease Treatment	Healthcare service category: Blood Disease Treatment. Confirm availability with the listed facility.
323	Blood Tests	Healthcare service category: Blood Tests. Confirm availability with the listed facility.
324	Bone Marrow Transplantation	Healthcare service category: Bone Marrow Transplantation. Confirm availability with the listed facility.
325	Breast Clinic	Healthcare service category: Breast Clinic. Confirm availability with the listed facility.
326	Cancer Care	Healthcare service category: Cancer Care. Confirm availability with the listed facility.
328	Corneal Topography	Healthcare service category: Corneal Topography. Confirm availability with the listed facility.
329	Corneal Transplantation	Healthcare service category: Corneal Transplantation. Confirm availability with the listed facility.
331	Dietetics	Healthcare service category: Dietetics. Confirm availability with the listed facility.
332	Emergency Care	Healthcare service category: Emergency Care. Confirm availability with the listed facility.
333	FNAC	Healthcare service category: FNAC. Confirm availability with the listed facility.
335	Histopathology	Healthcare service category: Histopathology. Confirm availability with the listed facility.
336	Hormonal Therapy	Healthcare service category: Hormonal Therapy. Confirm availability with the listed facility.
337	Hospice Care	Healthcare service category: Hospice Care. Confirm availability with the listed facility.
339	Inpatient Care	Healthcare service category: Inpatient Care. Confirm availability with the listed facility.
340	Laboratory Sample Collection	Healthcare service category: Laboratory Sample Collection. Confirm availability with the listed facility.
345	OPD	Healthcare service category: OPD. Confirm availability with the listed facility.
346	Operating Theatre	Healthcare service category: Operating Theatre. Confirm availability with the listed facility.
347	Ophthalmoscopy	Healthcare service category: Ophthalmoscopy. Confirm availability with the listed facility.
348	Optical Coherence Tomography	Healthcare service category: Optical Coherence Tomography. Confirm availability with the listed facility.
349	Pathology	Healthcare service category: Pathology. Confirm availability with the listed facility.
350	PCR Testing	Healthcare service category: PCR Testing. Confirm availability with the listed facility.
353	Psychological Counseling	Healthcare service category: Psychological Counseling. Confirm availability with the listed facility.
355	Retinal Care	Healthcare service category: Retinal Care. Confirm availability with the listed facility.
356	Serology	Healthcare service category: Serology. Confirm availability with the listed facility.
357	Supportive Care	Healthcare service category: Supportive Care. Confirm availability with the listed facility.
358	Surgical Oncology	Healthcare service category: Surgical Oncology. Confirm availability with the listed facility.
359	Tonometry	Healthcare service category: Tonometry. Confirm availability with the listed facility.
361	Urine Tests	Healthcare service category: Urine Tests. Confirm availability with the listed facility.
362	Vascular Surgery	Healthcare service category: Vascular Surgery. Confirm availability with the listed facility.
363	Visual Acuity Assessment	Healthcare service category: Visual Acuity Assessment. Confirm availability with the listed facility.
367	Blood Transfusion	Healthcare service category: Blood Transfusion. Confirm availability with the listed facility.
368	Cardiac ICU	Healthcare service category: Cardiac ICU. Confirm availability with the listed facility.
369	Cardiac Surgery	Healthcare service category: Cardiac Surgery. Confirm availability with the listed facility.
372	Dental Care	Healthcare service category: Dental Care. Confirm availability with the listed facility.
373	DEXA Scan	Healthcare service category: DEXA Scan. Confirm availability with the listed facility.
374	Diagnostic Endoscopy	Healthcare service category: Diagnostic Endoscopy. Confirm availability with the listed facility.
375	Diagnostic Imaging	Healthcare service category: Diagnostic Imaging. Confirm availability with the listed facility.
376	Digital Radiography	Healthcare service category: Digital Radiography. Confirm availability with the listed facility.
383	Home Healthcare	Healthcare service category: Home Healthcare. Confirm availability with the listed facility.
384	Home Sample Collection	Healthcare service category: Home Sample Collection. Confirm availability with the listed facility.
387	Iron Chelation Therapy	Healthcare service category: Iron Chelation Therapy. Confirm availability with the listed facility.
390	Medicine Delivery	Healthcare service category: Medicine Delivery. Confirm availability with the listed facility.
392	Online Consultation	Healthcare service category: Online Consultation. Confirm availability with the listed facility.
395	OPG	Healthcare service category: OPG. Confirm availability with the listed facility.
402	Vascular Studies	Healthcare service category: Vascular Studies. Confirm availability with the listed facility.
405	Brachytherapy	Healthcare service category: Brachytherapy. Confirm availability with the listed facility.
407	Cataract Surgery	Healthcare service category: Cataract Surgery. Confirm availability with the listed facility.
408	Contact Lens Fitting	Healthcare service category: Contact Lens Fitting. Confirm availability with the listed facility.
409	Corneal Transplant	Healthcare service category: Corneal Transplant. Confirm availability with the listed facility.
410	Day Care Surgery	Healthcare service category: Day Care Surgery. Confirm availability with the listed facility.
412	Glaucoma Care	Healthcare service category: Glaucoma Care. Confirm availability with the listed facility.
415	LASIK	Healthcare service category: LASIK. Confirm availability with the listed facility.
419	Pediatric Eye Care	Healthcare service category: Pediatric Eye Care. Confirm availability with the listed facility.
420	PET-CT	Healthcare service category: PET-CT. Confirm availability with the listed facility.
425	Retinal Detachment Treatment	Healthcare service category: Retinal Detachment Treatment. Confirm availability with the listed facility.
426	SPECT-CT	Healthcare service category: SPECT-CT. Confirm availability with the listed facility.
429	Vitrectomy	Healthcare service category: Vitrectomy. Confirm availability with the listed facility.
431	CBC Test	Healthcare service category: CBC Test. Confirm availability with the listed facility.
432	Consultant Clinic	Healthcare service category: Consultant Clinic. Confirm availability with the listed facility.
433	Creatinine Test	Healthcare service category: Creatinine Test. Confirm availability with the listed facility.
434	Diagnostic Laboratory	Healthcare service category: Diagnostic Laboratory. Confirm availability with the listed facility.
436	Digital X-Ray	Healthcare service category: Digital X-Ray. Confirm availability with the listed facility.
441	Laboratory Tests	Healthcare service category: Laboratory Tests. Confirm availability with the listed facility.
443	Lipid Profile	Healthcare service category: Lipid Profile. Confirm availability with the listed facility.
444	Liver Function Test	Healthcare service category: Liver Function Test. Confirm availability with the listed facility.
449	Serum Uric Acid Test	Healthcare service category: Serum Uric Acid Test. Confirm availability with the listed facility.
450	UCE Profile	Healthcare service category: UCE Profile. Confirm availability with the listed facility.
453	Arthroscopy	Healthcare service category: Arthroscopy. Confirm availability with the listed facility.
456	Fracture Care	Healthcare service category: Fracture Care. Confirm availability with the listed facility.
457	Hip Replacement	Healthcare service category: Hip Replacement. Confirm availability with the listed facility.
458	Joint Replacement Surgery	Healthcare service category: Joint Replacement Surgery. Confirm availability with the listed facility.
459	Knee Replacement	Healthcare service category: Knee Replacement. Confirm availability with the listed facility.
460	Ligament Repair	Healthcare service category: Ligament Repair. Confirm availability with the listed facility.
466	Revision Joint Surgery	Healthcare service category: Revision Joint Surgery. Confirm availability with the listed facility.
467	Rotator Cuff Repair	Healthcare service category: Rotator Cuff Repair. Confirm availability with the listed facility.
468	Shoulder Replacement	Healthcare service category: Shoulder Replacement. Confirm availability with the listed facility.
469	Spinal Fusion	Healthcare service category: Spinal Fusion. Confirm availability with the listed facility.
470	Wrist Arthroscopy	Healthcare service category: Wrist Arthroscopy. Confirm availability with the listed facility.
472	Gynecology and Maternity	Healthcare service category: Gynecology and Maternity. Confirm availability with the listed facility.
475	RMO OPD	Healthcare service category: RMO OPD. Confirm availability with the listed facility.
476	Neonatal Intensive Care (NICU)	Healthcare service category: Neonatal Intensive Care (NICU). Confirm availability with the listed facility.
477	Eye Clinic	Healthcare service category: Eye Clinic. Confirm availability with the listed facility.
480	Pediatric Ward	Healthcare service category: Pediatric Ward. Confirm availability with the listed facility.
481	General OPD	Healthcare service category: General OPD. Confirm availability with the listed facility.
484	Dermatology OPD	Healthcare service category: Dermatology OPD. Confirm availability with the listed facility.
485	Specialist Consultation	Healthcare service category: Specialist Consultation. Confirm availability with the listed facility.
\.


--
-- TOC entry 6225 (class 0 OID 17548)
-- Dependencies: 234
-- Data for Name: specialty; Type: TABLE DATA; Schema: sehatlink; Owner: postgres
--

COPY sehatlink.specialty (specialty_id, specialty_name, description) FROM stdin;
485	General Surgeon, Laparoscopic Surgeon	Published specialty label: General Surgeon, Laparoscopic Surgeon
486	Gynecologist, Obstetrician	Published specialty label: Gynecologist, Obstetrician
487	Obstetrician and Gynecologist / Surgeon	Published specialty label: Obstetrician and Gynecologist / Surgeon
488	Pediatrician	Published specialty label: Pediatrician
489	Sub-Fertility Specialist	Published specialty label: Sub-Fertility Specialist
1	Cardiology	Clinical specialty category: Cardiology. Check the doctor or facility listing for published details.
2	Neurology	Clinical specialty category: Neurology. Check the doctor or facility listing for published details.
3	Nephrology	Clinical specialty category: Nephrology. Check the doctor or facility listing for published details.
4	Dermatology	Clinical specialty category: Dermatology. Check the doctor or facility listing for published details.
5	Gastroenterology	Clinical specialty category: Gastroenterology. Check the doctor or facility listing for published details.
6	Orthopedics	Clinical specialty category: Orthopedics. Check the doctor or facility listing for published details.
7	Pediatrics	Clinical specialty category: Pediatrics. Check the doctor or facility listing for published details.
8	Oncology	Clinical specialty category: Oncology. Check the doctor or facility listing for published details.
9	Psychiatry	Clinical specialty category: Psychiatry. Check the doctor or facility listing for published details.
10	Ophthalmology	Clinical specialty category: Ophthalmology. Check the doctor or facility listing for published details.
11	Urology	Clinical specialty category: Urology. Check the doctor or facility listing for published details.
12	Endocrinology	Clinical specialty category: Endocrinology. Check the doctor or facility listing for published details.
13	Pulmonology	Clinical specialty category: Pulmonology. Check the doctor or facility listing for published details.
14	Rheumatology	Clinical specialty category: Rheumatology. Check the doctor or facility listing for published details.
15	General Surgery	Clinical specialty category: General Surgery. Check the doctor or facility listing for published details.
16	Cardiac Surgery	Clinical specialty category: Cardiac Surgery. Check the doctor or facility listing for published details.
17	Neurosurgery	Clinical specialty category: Neurosurgery. Check the doctor or facility listing for published details.
18	Obstetrics and Gynaecology	Clinical specialty category: Obstetrics and Gynaecology. Check the doctor or facility listing for published details.
19	ENT	Clinical specialty category: ENT. Check the doctor or facility listing for published details.
20	Anaesthesiology	Clinical specialty category: Anaesthesiology. Check the doctor or facility listing for published details.
21	Breast Surgery	Clinical specialty category: Breast Surgery. Check the doctor or facility listing for published details.
22	Dental & Maxillofacial Surgery	Clinical specialty category: Dental & Maxillofacial Surgery. Check the doctor or facility listing for published details.
23	Family Medicine	Clinical specialty category: Family Medicine. Check the doctor or facility listing for published details.
24	Hematology	Clinical specialty category: Hematology. Check the doctor or facility listing for published details.
25	Internal Medicine	Clinical specialty category: Internal Medicine. Check the doctor or facility listing for published details.
26	Mental Health	Clinical specialty category: Mental Health. Check the doctor or facility listing for published details.
27	Paediatric Cardiology	Clinical specialty category: Paediatric Cardiology. Check the doctor or facility listing for published details.
28	Paediatric Surgery	Clinical specialty category: Paediatric Surgery. Check the doctor or facility listing for published details.
29	Plastic And Reconstructive Surgery	Clinical specialty category: Plastic And Reconstructive Surgery. Check the doctor or facility listing for published details.
30	Spinal And Neurosurgery	Clinical specialty category: Spinal And Neurosurgery. Check the doctor or facility listing for published details.
31	Thoracic Surgery	Clinical specialty category: Thoracic Surgery. Check the doctor or facility listing for published details.
32	Vascular Surgery	Clinical specialty category: Vascular Surgery. Check the doctor or facility listing for published details.
36	Dentistry	Clinical specialty category: Dentistry. Check the doctor or facility listing for published details.
38	Electrophysiology	Clinical specialty category: Electrophysiology. Check the doctor or facility listing for published details.
44	Interventional Cardiology	Clinical specialty category: Interventional Cardiology. Check the doctor or facility listing for published details.
47	Nutrition and Dietetics	Clinical specialty category: Nutrition and Dietetics. Check the doctor or facility listing for published details.
53	Pathology	Clinical specialty category: Pathology. Check the doctor or facility listing for published details.
54	Pediatric Nephrology	Clinical specialty category: Pediatric Nephrology. Check the doctor or facility listing for published details.
55	Pediatric Oncology	Clinical specialty category: Pediatric Oncology. Check the doctor or facility listing for published details.
57	Plastic Surgery	Clinical specialty category: Plastic Surgery. Check the doctor or facility listing for published details.
60	Radiology	Clinical specialty category: Radiology. Check the doctor or facility listing for published details.
66	Histopathology	Clinical specialty category: Histopathology. Check the doctor or facility listing for published details.
67	Chemical Pathology	Clinical specialty category: Chemical Pathology. Check the doctor or facility listing for published details.
71	Microbiology	Clinical specialty category: Microbiology. Check the doctor or facility listing for published details.
72	Infectious Disease	Clinical specialty category: Infectious Disease. Check the doctor or facility listing for published details.
75	Pediatric Critical Care	Clinical specialty category: Pediatric Critical Care. Check the doctor or facility listing for published details.
78	Cardiac Electrophysiology	Clinical specialty category: Cardiac Electrophysiology. Check the doctor or facility listing for published details.
84	Paediatric Cardiac Surgery	Clinical specialty category: Paediatric Cardiac Surgery. Check the doctor or facility listing for published details.
90	Molecular Biology	Clinical specialty category: Molecular Biology. Check the doctor or facility listing for published details.
93	Critical Care	Clinical specialty category: Critical Care. Check the doctor or facility listing for published details.
95	Interventional Radiology	Clinical specialty category: Interventional Radiology. Check the doctor or facility listing for published details.
117	General Medicine	Clinical specialty category: General Medicine. Check the doctor or facility listing for published details.
143	Radiotherapy	Clinical specialty category: Radiotherapy. Check the doctor or facility listing for published details.
158	Thalassemia Care	Clinical specialty category: Thalassemia Care. Check the doctor or facility listing for published details.
160	Audiology	Clinical specialty category: Audiology. Check the doctor or facility listing for published details.
163	Dental Surgery	Clinical specialty category: Dental Surgery. Check the doctor or facility listing for published details.
165	Diabetology	Clinical specialty category: Diabetology. Check the doctor or facility listing for published details.
171	Gynaecologic Oncology	Clinical specialty category: Gynaecologic Oncology. Check the doctor or facility listing for published details.
173	Infectious Diseases	Clinical specialty category: Infectious Diseases. Check the doctor or facility listing for published details.
175	Maternal Fetal Medicine	Clinical specialty category: Maternal Fetal Medicine. Check the doctor or facility listing for published details.
176	Neonatology	Clinical specialty category: Neonatology. Check the doctor or facility listing for published details.
186	Physiotherapy	Clinical specialty category: Physiotherapy. Check the doctor or facility listing for published details.
189	Psychology	Clinical specialty category: Psychology. Check the doctor or facility listing for published details.
192	Speech Therapy	Clinical specialty category: Speech Therapy. Check the doctor or facility listing for published details.
195	General Physician	Clinical specialty category: General Physician. Check the doctor or facility listing for published details.
197	Pediatric Neurology	Clinical specialty category: Pediatric Neurology. Check the doctor or facility listing for published details.
219	Nuclear Medicine	Clinical specialty category: Nuclear Medicine. Check the doctor or facility listing for published details.
225	Pain Management	Clinical specialty category: Pain Management. Check the doctor or facility listing for published details.
229	Podiatry	Clinical specialty category: Podiatry. Check the doctor or facility listing for published details.
235	Sonology	Clinical specialty category: Sonology. Check the doctor or facility listing for published details.
345	Bariatric Surgery	Clinical specialty category: Bariatric Surgery. Check the doctor or facility listing for published details.
354	Hand Surgery	Clinical specialty category: Hand Surgery. Check the doctor or facility listing for published details.
355	Head and Neck Surgery	Clinical specialty category: Head and Neck Surgery. Check the doctor or facility listing for published details.
358	Medical Oncology	Clinical specialty category: Medical Oncology. Check the doctor or facility listing for published details.
361	Nutrition	Clinical specialty category: Nutrition. Check the doctor or facility listing for published details.
364	Oral and Maxillofacial Surgery	Clinical specialty category: Oral and Maxillofacial Surgery. Check the doctor or facility listing for published details.
366	Pediatric Urology	Clinical specialty category: Pediatric Urology. Check the doctor or facility listing for published details.
371	Radiation Oncology	Clinical specialty category: Radiation Oncology. Check the doctor or facility listing for published details.
373	Surgery	Clinical specialty category: Surgery. Check the doctor or facility listing for published details.
374	Surgical Oncology	Clinical specialty category: Surgical Oncology. Check the doctor or facility listing for published details.
376	Urogynaecology	Clinical specialty category: Urogynaecology. Check the doctor or facility listing for published details.
379	Anesthesiology	Clinical specialty category: Anesthesiology. Check the doctor or facility listing for published details.
419	Gynecology	Clinical specialty category: Gynecology. Check the doctor or facility listing for published details.
423	Liver Transplant	Clinical specialty category: Liver Transplant. Check the doctor or facility listing for published details.
442	Urogynecology	Clinical specialty category: Urogynecology. Check the doctor or facility listing for published details.
457	Orthodontics	Clinical specialty category: Orthodontics. Check the doctor or facility listing for published details.
472	Obstetrics and Gynecology	Clinical specialty category: Obstetrics and Gynecology. Check the doctor or facility listing for published details.
476	Pediatric Orthopedics	Clinical specialty category: Pediatric Orthopedics. Check the doctor or facility listing for published details.
477	Pediatric Surgery	Clinical specialty category: Pediatric Surgery. Check the doctor or facility listing for published details.
483	Sports Medicine	Clinical specialty category: Sports Medicine. Check the doctor or facility listing for published details.
484	Gynecology and Obstetrics	Clinical specialty category: Gynecology and Obstetrics. Check the doctor or facility listing for published details.
\.


--
-- TOC entry 6267 (class 0 OID 18216)
-- Dependencies: 276
-- Data for Name: bulk_location_review_stage; Type: TABLE DATA; Schema: sehatlink_research; Owner: postgres
--

COPY sehatlink_research.bulk_location_review_stage (facility_id, osm_name, latitude, longitude, source_url, database_address, osm_address, review_hint) FROM stdin;
KHI-0002	Hassan General Hospital	24.8805309	67.1858192	https://www.openstreetmap.org/node/4737716792	Plot A-58/59, Shahrah-e-Faisal Road, Darakhshan Society	National Highway	Review required
KHI-0010	Infinity Eye Care Centre	24.814065	67.0232722	https://www.openstreetmap.org/node/5128455357	Suite 05, Ground Floor, Clifton Garden 1, Block 3	سروس روڈ	Review required
KHI-0019	Akhtar Eye Hospital	24.9225212	67.0922155	https://www.openstreetmap.org/node/4496336860	Block 5, Gulshan-e-Iqbal, Rashid Minhas Road		Review required
KHI-0038	Chiniot Mother and Child Hospital	24.9182835	67.0345052	https://www.openstreetmap.org/node/5081844141	Karachi (listed in panel directory)	M Nasir Street	Review required
KHI-0046	Lady Dufferin Hospital	24.8584561	67.0083618	https://www.openstreetmap.org/node/5132720049	Adhumal Oodharam Quarter, Karachi	Princes street	Review required
KHI-0054	Mamji Hospital	24.9363212	67.0824972	https://www.openstreetmap.org/node/5109530473	C-19, Block 17, Federal B Area	Shahrah e Pakistan	Review required
KHI-0054	Mamji Hospital	24.9386491	67.0777018	https://www.openstreetmap.org/node/5127823733	C-19, Block 17, Federal B Area	Water Pump Fly Over	Review required
KHI-0054	Mamji Hospital	24.9389825	67.0778715	https://www.openstreetmap.org/way/537965358	C-19, Block 17, Federal B Area	Service Road	Review required
KHI-0059	Creek General Hospital	24.8151438	67.1306834	https://www.openstreetmap.org/node/5581614723	Ibrahim Hyderi Chowk, Korangi		Review required
KHI-0063	Kiran Hospital	24.9470857	67.1449134	https://www.openstreetmap.org/node/12301503654	SUPARCO Road, Gulzar-e-Hijri	W4WV+RVP, Gulzar-e-Hijri Gulzar E Hijri Scheme 33,	Strong candidate
KHI-0067	Burhani Hospital	24.8529168	67.0099872	https://www.openstreetmap.org/node/5128368405	Tayyabia Road, Gari Khata	Bembridge Road	Review required
KHI-0071	Sir Syed Hospital	24.829363	67.0791157	https://www.openstreetmap.org/node/4786500681	Qayyumabad Road, Karachi	Khayaban-e-Jami	Review required
KHI-0071	Sir Syed Hospital	24.8257353	67.0807692	https://www.openstreetmap.org/node/4786563402	Qayyumabad Road, Karachi	1st Street	Review required
KHI-0072	Al Hadeed Medical Centre	24.8700417	67.3554507	https://www.openstreetmap.org/node/2552024424	Gulshan-e-Hadeed Phase 1		Review required
KHI-0082	7th Day Adventist Hospital	24.8661919	67.0276242	https://www.openstreetmap.org/way/723897308			Review required
KHI-0083	A.O. HOSPITAL	24.9179128	67.032076	https://www.openstreetmap.org/node/12184233855		4-F, 15/6 Dr Muhammad Ali Shah Rd, Nazimabad No. 4 Block 4 Nazimabad, Karachi, Karachi City, Sindh 74700, Pakistan	Review required
KHI-0084	Abdul Rehman General Hospital	24.9334116	67.0164182	https://www.openstreetmap.org/node/5133026919		Manghopir Road	Review required
KHI-0085	Abdullah Abad Hospital	25.0335222	67.0607859	https://www.openstreetmap.org/node/5329124584		Surjani Town Sector 6	Review required
KHI-0086	Abdullah Haroon Hospital	24.8847168	67.1260804	https://www.openstreetmap.org/node/5188687719		Shahrah e Faisal	Review required
KHI-0087	Abdus Samad Memorial Hospital	24.9090098	67.0485471	https://www.openstreetmap.org/node/12155978396		General Post Office,Liaquatabad Underpass, Block 4 Liaquatabad Town, Karachi,	Review required
KHI-0088	Adamjee Eye Hospital	24.8852695	67.0830814	https://www.openstreetmap.org/node/5128618762		Ameer Khusro Road	Review required
KHI-0089	Afsar Memorial Hospital	24.8787474	67.0596398	https://www.openstreetmap.org/node/12285052319		Khalid Bin Walid Rd, Block 3 PECHS	Review required
KHI-0090	Ahmed General Hospital	24.8746136	67.0843045	https://www.openstreetmap.org/node/4790118548		Tipu Sultan Road	Review required
KHI-0091	Ahmed Ibrahim Welfare Eye Hospital	24.9135362	66.9720627	https://www.openstreetmap.org/node/5130080829		muslim mujahid colony union council no., Street 6,	Review required
KHI-0091	Ahmed Ibrahim Welfare Eye Hospital	24.9132279	66.9719247	https://www.openstreetmap.org/node/12205398836		WX7C+CR5 muslim mujahid colony union council no, Street 6, Rasheedabad Tajik Colony,	Review required
KHI-0092	Al Nas Hospital	24.8764061	67.1627406	https://www.openstreetmap.org/node/5130354341		Street Number 6	Review required
KHI-0093	AL NOOR EYE HOSPITAL	24.8375709	67.0675494	https://www.openstreetmap.org/node/5130374118		DHA Phase 1	Review required
KHI-0094	Al Razi Hospital	24.8409832	67.1873521	https://www.openstreetmap.org/node/5133370625		Landhi Road	Review required
KHI-0095	Al Rehman Hospital	24.9388891	67.1493164	https://www.openstreetmap.org/node/3947043735			Review required
KHI-0096	Al Rehmat Hospital	24.9142766	66.9577417	https://www.openstreetmap.org/node/12287798427		Gulshan-e-Habeeb Sector 5 Gulshan e Habib, Karachi, Karachi City, Sindh, Pakistan	Review required
KHI-0097	Al Sadat Hospital	24.9141737	66.9579246	https://www.openstreetmap.org/node/12287866215		24 Market Rd, Sector 5-A, Saeedabad Sector 5 Baldia, Karachi City, Sindh 75760, Pakistan	Review required
KHI-0099	Al Tibri General Hospital	24.8850609	67.2251216	https://www.openstreetmap.org/node/5156794596		Memon Goth Road	Review required
KHI-0100	Al- Mustafa Care Hospital	24.8448563	67.0728175	https://www.openstreetmap.org/node/7229396482			Review required
KHI-0102	Al-Ibrahim Eye Hospital	24.8848673	67.2247678	https://www.openstreetmap.org/node/4767647536		Memon Goth Road	Review required
KHI-0103	Al-Khidmat Hospital	24.9050194	67.0316683	https://www.openstreetmap.org/node/5127967767		Nazimabad 2	Review required
KHI-0103	Al-Khidmat Hospital	24.9034986	67.2052655	https://www.openstreetmap.org/node/5130353811		Liaqat Road	Review required
KHI-0103	Al-Khidmat Hospital	24.8259023	67.1518492	https://www.openstreetmap.org/node/5130353814		Landhi Road	Review required
KHI-0103	Al Khidmat Hospital	24.8128127	67.0089655	https://www.openstreetmap.org/node/5130353816		Clifton	Review required
KHI-0103	Al-Khidmat Hospital	24.905573	67.031915	https://www.openstreetmap.org/node/12162762044		II-A، 2 5/7، near Enquiry Office، opposite Model Park, Nazimabad, Karachi, 74600, Pakistan	Review required
KHI-0104	Al-Khidmat Hospital and Maternity Home	24.9051826	67.0316631	https://www.openstreetmap.org/node/5127967766		Nazimabad 2	Review required
KHI-0105	Al Khidmat Hospital Orangi 5	24.938144	67.005069	https://www.openstreetmap.org/node/5089149965			Review required
KHI-0105	Al-Khidmat Hospital Orangi 5	24.9379415	67.0049371	https://www.openstreetmap.org/way/792435388			Review required
KHI-0107	Al-Mujeeb Hospital	25.0239302	67.0651327	https://www.openstreetmap.org/node/5329382230		Lyari Basti Road	Review required
KHI-0108	Al-Shifa Hospital & Maternity Home	24.8763229	67.1807897	https://www.openstreetmap.org/node/5287119639		Jamia Milla Road	Review required
KHI-0109	Ali Medical Complex	24.8863792	67.1547019	https://www.openstreetmap.org/node/4737625706		Shahrah e Faisal	Review required
KHI-0111	Alvi Dental Hospital	24.8563966	67.0544131	https://www.openstreetmap.org/node/479737407		SMCHS	Review required
KHI-0113	Amjad Hospital	24.9111156	67.1052954	https://www.openstreetmap.org/node/5115427051		Rashid Minhas Road	Review required
KHI-0115	Anabiya General hospital	24.9279014	67.0241786	https://www.openstreetmap.org/node/12196745579		Plot 117, Allama Iqbal Town Block W Nazimabad,	Review required
KHI-0117	Anjuman e Ehbab Dar ul Shifa Hospital	24.9378212	67.0491073	https://www.openstreetmap.org/node/5174094341		North Nazimabad Block H	Review required
KHI-0118	Anklesaria Eye Hospital	24.8726791	67.0311716	https://www.openstreetmap.org/node/12241372558		, Madina Rd, Parsi Colony Parsi Colony Saddar,	Review required
KHI-0118	Anklesaria Eye Hospital	24.8727351	67.0311031	https://www.openstreetmap.org/way/732849330			Review required
KHI-0120	APWA Shirin EYE Hospital	24.9162371	67.0207785	https://www.openstreetmap.org/node/5130498611		behind alamgir masjid bara maidan	Review required
KHI-0121	Aqeela Latif Memorial Hospital	25.0012	67.063981	https://www.openstreetmap.org/node/5071297221		Service Lane	Review required
KHI-0121	Aqeela Latif Memorial Hospital	25.0014214	67.0638129	https://www.openstreetmap.org/node/12235013140		Sector 5 A 4 North Karachi Twp	Review required
KHI-0122	Arif Shah Hospital	24.9244502	67.0717512	https://www.openstreetmap.org/node/12154002032		Federal B Area Dastagir Block 9 Gulberg Town,	Review required
KHI-0125	Bagh E Halar General Hospital	24.8727691	67.0179339	https://www.openstreetmap.org/node/5119821451		Nishtar Road	Review required
KHI-0126	Bahria hospital	25.0155865	67.3110444	https://www.openstreetmap.org/node/6339320886			Review required
KHI-0127	Bait-ul-sukoon Cancer hospital	24.8728007	67.0734853	https://www.openstreetmap.org/node/4773397455		Lal Muhammad Chaudary Rd	Review required
KHI-0128	Bakht Bhari Hospital	24.8437439	67.0731544	https://www.openstreetmap.org/node/7229485427			Review required
KHI-0128	Bakht Bhari Hospital	24.8437247	67.0731898	https://www.openstreetmap.org/way/774899027			Review required
KHI-0129	Baldia Hospital	24.8239846	67.1419456	https://www.openstreetmap.org/node/5130682867		Landhi Road	Review required
KHI-0129	Baldia Hospital	24.8345128	67.1773668	https://www.openstreetmap.org/node/5133527584		Landhi Road	Review required
KHI-0130	Balqis Cancer Hospital	24.9283662	67.0636422	https://www.openstreetmap.org/node/5112691243		Shahrah-e-Jahangir	Review required
KHI-0131	Banaras National Hospital	24.9430161	67.0084993	https://www.openstreetmap.org/node/5088685994		Shahrah e Qaddafi	Review required
KHI-0132	Bantva Anis Hospital	24.8774074	67.0706386	https://www.openstreetmap.org/node/4793640281		Ashfaq Inam Elahi Road	Review required
KHI-0133	Baqai Hospital - Gadap	24.9879388	67.2133669	https://www.openstreetmap.org/node/5133037189		Gadap Road	Review required
KHI-0134	Baqai University Hospital	24.9160963	67.0308507	https://www.openstreetmap.org/node/5117205313		Nawab Siddique Ali Khan Road	Review required
KHI-0137	Batool General Hospital	24.9336331	67.1396225	https://www.openstreetmap.org/node/4773122772		Abul Asar Hafeez Jalandhari Road	Review required
KHI-0139	Begum Haji Yousuf Hospital	24.8321465	67.0409233	https://www.openstreetmap.org/node/12161817397		Delhi Colony, Block 8, off Khaliq-uz-Zaman Road, Clifton,	Review required
KHI-0140	Bilal Welfare Hospital	24.8667544	66.9367266	https://www.openstreetmap.org/node/5091556132		Hawks Bay Road	Review required
KHI-0141	Bilqees Memorial Hospital	24.819112	67.1071389	https://www.openstreetmap.org/node/4769800425		Korangi Road	Review required
KHI-0142	Bismillah Bhukhari Hospital	24.8485	67.0777758	https://www.openstreetmap.org/node/7241491369			Review required
KHI-0143	Boulevard Hospital	24.8370967	67.0698798	https://www.openstreetmap.org/node/4774619852		DHA Phase 1	Review required
KHI-0144	Cantonment General Hospital	24.8610403	67.0410163	https://www.openstreetmap.org/way/723893980			Review required
KHI-0146	Child Care Hospital	24.822029	67.1321899	https://www.openstreetmap.org/node/12144315074		R4CJ+RVM, Landhi Rd, Gulzar Colony Sector 32 B Korangi,	Review required
KHI-0148	City Hospital	24.9656974	67.1723123	https://www.openstreetmap.org/node/5127942425		Super Link Road	Review required
KHI-0149	Clifton City Hospital	24.83048	67.0413377	https://www.openstreetmap.org/node/4798720931		Khaleeq uz Zaman Road	Review required
KHI-0150	Clifton Hospital	24.8211201	67.0314052	https://www.openstreetmap.org/node/4785947196		Clifton	Review required
KHI-0151	Clifton Kidney & General Hospital	24.8162234	67.0222861	https://www.openstreetmap.org/node/4761891272		Clifton	Review required
KHI-0152	CMH Malir	24.9494808	67.214321	https://www.openstreetmap.org/node/4344000389		Fouji Road	Review required
\.


--
-- TOC entry 6261 (class 0 OID 17976)
-- Dependencies: 270
-- Data for Name: demo_location; Type: TABLE DATA; Schema: sehatlink_research; Owner: postgres
--

COPY sehatlink_research.demo_location (location_id, location_name, city, district, area, latitude, longitude, is_mock, description) FROM stdin;
1	Demo search 1	Karachi	\N	\N	24.92	67.09	t	Synthetic search origin
2	Demo search 2	Karachi	\N	\N	24.81	67.03	t	Synthetic search origin
3	Demo search 3	Karachi	\N	\N	24.85	67.04	t	Synthetic search origin
4	Demo search 4	Karachi	\N	\N	24.93	67.04	t	Synthetic search origin
5	Demo search 5	Karachi	\N	\N	24.84	67.13	t	Synthetic search origin
6	Demo search 6	Karachi	\N	\N	24.95	67.15	t	Synthetic search origin
7	Demo search 7	Karachi	\N	\N	24.89	67.07	t	Synthetic search origin
8	Demo search 8	Karachi	\N	\N	24.88	67.18	t	Synthetic search origin
\.


--
-- TOC entry 6262 (class 0 OID 17991)
-- Dependencies: 271
-- Data for Name: directory_research_source; Type: TABLE DATA; Schema: sehatlink_research; Owner: postgres
--

COPY sehatlink_research.directory_research_source (source_url, source_details) FROM stdin;
https://commissionerkarachi.gos.pk/health	{"Source URL": "https://commissionerkarachi.gos.pk/health", "Source Name": "Commissioner Karachi – Health Directory", "Source Category": "Official government directory", "Date / freshness": "Accessed 2026-11-13", "Use / limitation": "High for listed facts; still reconfirm with facility", "What it contributes": "Major hospitals with contact numbers and addresses"}
https://shcc.org.pk/	{"Source URL": "https://shcc.org.pk/", "Source Name": "Sindh Healthcare Commission (SHCC)", "Source Category": "Regulator", "Date / freshness": "Accessed 2026-11-13", "Use / limitation": "Best source for legal registration status; this workbook does not certify individual licences", "What it contributes": "Registration/licensing framework and provider lists; request/download current Karachi lists"}
https://health.sindh.gov.pk/hospitals	{"Source URL": "https://health.sindh.gov.pk/hospitals", "Source Name": "Sindh Health Department – Hospitals", "Source Category": "Official government department", "Date / freshness": "Accessed 2026-11-13", "Use / limitation": "Official source; verify district/city and current list", "What it contributes": "Government hospitals and health facilities"}
https://www.chk.gov.pk/	{"Source URL": "https://www.chk.gov.pk/", "Source Name": "Civil Hospital Karachi", "Source Category": "Official hospital website", "Date / freshness": "Accessed 2026-11-13", "Use / limitation": "Facility-level source", "What it contributes": "Official contact, departments and emergency/OPD details"}
https://www.medira.pk/hospitals/karachi/	{"Source URL": "https://www.medira.pk/hospitals/karachi/", "Source Name": "Medira – Karachi Hospitals", "Source Category": "Online healthcare directory", "Date / freshness": "Accessed 2026-11-13", "Use / limitation": "Secondary directory; many list entries show location only and need verification", "What it contributes": "Directory states 438 Karachi hospitals; names and some profiles/specialties/phones"}
https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf	{"Source URL": "https://www.sindhinsuranceltd.com/wp-content/uploads/2025/04/CCare-IPD-HOSPITAL-PANEL-LIST-FINAL-20-02-2025.pdf", "Source Name": "Crescent Care Panel Hospital List", "Source Category": "Insurance panel PDF", "Date / freshness": "Published 2025-02-20", "Use / limitation": "Useful cross-check; insurer-panel membership is not a quality endorsement", "What it contributes": "Karachi hospital names, addresses and phone numbers; document dated 20-Feb-2025"}
https://sef.org.pk/public/files/17107531294.pdf	{"Source URL": "https://sef.org.pk/public/files/17107531294.pdf", "Source Name": "State Life Panel Hospitals/Laboratories", "Source Category": "Insurance panel PDF", "Date / freshness": "Published 2023-12", "Use / limitation": "Older list; verify current status and panel membership", "What it contributes": "Karachi hospitals, labs, branches and addresses; list dated December 2023"}
\.


--
-- TOC entry 6266 (class 0 OID 18137)
-- Dependencies: 275
-- Data for Name: facility_location_candidate; Type: TABLE DATA; Schema: sehatlink_research; Owner: postgres
--

COPY sehatlink_research.facility_location_candidate (facility_id, osm_name, osm_area, osm_address, latitude, longitude, match_score, source_url, review_status) FROM stdin;
KHI-0001	Karachi Laboratory Diagnostic Centre		Abbas Square, Pakistan Ave, Federal B Area Naseerabad Block 7 Gulberg Town	24.9278209	67.0652549	89.23	https://www.openstreetmap.org/node/12151188233	Pending Review
KHI-0001	Citilab Diagnostic Center		Shahrah-e-Jahangir, Federal B Area Naseerabad Block 14 Gulberg Town, Karachi, Karachi City, Sindh, Shahrah-e-Jahangir, Naseerabad Block 14 Gulberg Town,	24.9269412	67.0647426	85.19	https://www.openstreetmap.org/node/12151167778	Pending Review
KHI-0001	A 1 Diagnostic Centre			24.8449	67.0717105	80.0	https://www.openstreetmap.org/node/6095344218	Pending Review
KHI-0002	Hassan General Hospital		National Highway	24.8805309	67.1858192	100.0	https://www.openstreetmap.org/node/4737716792	Pending Review
KHI-0002	Essa General Hospital		C-177, 2, Block C North Nazimabad Town	24.9402129	67.0338511	90.91	https://www.openstreetmap.org/node/12188301402	Pending Review
KHI-0002	Atia General Hospital		National Highway	24.8820016	67.1831665	86.36	https://www.openstreetmap.org/node/5130682839	Pending Review
KHI-0003	Life Care Medical Centre			24.9388822	67.0052449	85.19	https://www.openstreetmap.org/node/5089149962	Pending Review
KHI-0003	Meher Medical Centre			24.8410556	67.0174985	76.0	https://www.openstreetmap.org/node/6553107988	Pending Review
KHI-0003	Al Hamra Medical Centre			24.875208	67.07975	75.47	https://www.openstreetmap.org/node/8950847475	Pending Review
KHI-0004	T.O Clinic		Gulshan Chowrangi Fly Over	24.9247481	67.0923325	94.74	https://www.openstreetmap.org/node/4809964495	Pending Review
KHI-0004	RO Clinic		, Webb St, Garden East	24.8838578	67.0346276	88.89	https://www.openstreetmap.org/node/12178113493	Pending Review
KHI-0004	J.O Clinic		Godhra Road	24.976153	67.0714668	84.21	https://www.openstreetmap.org/node/5144678712	Pending Review
KHI-0005	Ayesha General Hospital		Khayaban e Hadeed	24.8666265	67.3578774	93.33	https://www.openstreetmap.org/node/5068951561	Pending Review
KHI-0005	Ayesha General Hospital عائشہ جنرل ہسپتال			24.866496	67.3579109	93.33	https://www.openstreetmap.org/node/5476033525	Pending Review
KHI-0005	Atia General Hospital		National Highway	24.8820016	67.1831665	93.02	https://www.openstreetmap.org/node/5130682839	Pending Review
KHI-0006	Memon Medical Institute Hospital		Hyder Buksh، Safoora Chowrangi، Gabol Road	24.9456805	67.1464197	100.0	https://www.openstreetmap.org/node/12301337784	Pending Review
KHI-0006	Memon Medical Institute Hospital EMERGENCY		MMI Circulation Rd, Gulzar-e-Hijri Gulzar E Hijri Schem	24.9460842	67.1462776	86.49	https://www.openstreetmap.org/node/12301393369	Pending Review
KHI-0006	Memon Medical Institute			24.9456709	67.146444	83.64	https://www.openstreetmap.org/way/874930241	Pending Review
KHI-0008	Al Rehmat Hospital		Gulshan-e-Habeeb Sector 5 Gulshan e Habib, Karachi, Karachi City, Sindh, Pakistan	24.9142766	66.9577417	84.21	https://www.openstreetmap.org/node/12287798427	Pending Review
KHI-0008	Al Sadat Hospital		24 Market Rd, Sector 5-A, Saeedabad Sector 5 Baldia, Karachi City, Sindh 75760, Pakistan	24.9141737	66.9579246	81.08	https://www.openstreetmap.org/node/12287866215	Pending Review
KHI-0008	Al Rehman Hospital			24.9388891	67.1493164	78.95	https://www.openstreetmap.org/node/3947043735	Pending Review
KHI-0009	Gulshan General Hospital		Abul Hassan Isphani Road	24.9374984	67.0981582	84.62	https://www.openstreetmap.org/node/5130954919	Pending Review
KHI-0009	Parsi General Hospital			24.8635785	67.0285399	84.0	https://www.openstreetmap.org/way/724176534	Pending Review
KHI-0009	Ayesha General Hospital		Khayaban e Hadeed	24.8666265	67.3578774	82.35	https://www.openstreetmap.org/node/5068951561	Pending Review
KHI-0010	Infinity Eye Care Centre	کراچی	سروس روڈ	24.814065	67.0232722	100.0	https://www.openstreetmap.org/node/5128455357	Pending Review
KHI-0010	Fizza Eye Care Center		Gulshane Sabir, B- 171, Block-5,, Mirza Adam Khan Rd, Block 5 Gulshan-e-Iqbal	24.9209059	67.0922421	80.0	https://www.openstreetmap.org/node/12298762104	Pending Review
KHI-0010	Kidney Care Centre		Rafique Shaheed Road	24.8501523	67.0439335	76.19	https://www.openstreetmap.org/node/5132720043	Pending Review
KHI-0011	Saleh Shifa Hospital		Mehran Highway	24.8362259	67.2609315	70.83	https://www.openstreetmap.org/node/4783144514	Pending Review
KHI-0011	Arif Shah Hospital		Federal B Area Dastagir Block 9 Gulberg Town,	24.9244502	67.0717512	69.57	https://www.openstreetmap.org/node/12154002032	Pending Review
KHI-0011	Madani Shifa Hospital		Landhi	24.8285033	67.119629	69.39	https://www.openstreetmap.org/node/5132942490	Pending Review
KHI-0012	Ali Medical Complex		Shahrah e Faisal	24.8863792	67.1547019	90.0	https://www.openstreetmap.org/node/4737625706	Pending Review
KHI-0012	Zubaida Medical Complex		Shahrah e Qaddafi	24.9392869	67.016865	86.36	https://www.openstreetmap.org/node/5088577369	Pending Review
KHI-0012	Nawab Medical Complex		Mehran Highway	24.8377416	67.2170675	85.71	https://www.openstreetmap.org/node/5103425098	Pending Review
KHI-0013	Tabba Heart Institute		ST-01, Block 2 Azizabad Main Rd,	24.9186802	67.0633874	100.0	https://www.openstreetmap.org/node/12132096118	Pending Review
KHI-0013	Tabba Heart Institute			24.9187467	67.0636557	100.0	https://www.openstreetmap.org/way/434728517	Pending Review
KHI-0013	Tabba Kidney Institute		Shahrah-e-Jahangir	24.9231895	67.0658578	79.07	https://www.openstreetmap.org/node/5145241858	Pending Review
KHI-0014	Hill Park General Hospital		Shaheed-e-Millat Service Rd	24.8740947	67.0740445	98.04	https://www.openstreetmap.org/node/4773397451	Pending Review
KHI-0014	Lyari General Hospital			24.8715006	66.9938364	85.11	https://www.openstreetmap.org/way/682317055	Pending Review
KHI-0014	Parsi General Hospital			24.8635785	67.0285399	85.11	https://www.openstreetmap.org/way/724176534	Pending Review
KHI-0015	Dr Essa Laboratory & Diagnostic Centre	North Nazimabad Town	Shahrah e Jahangir	24.941071	67.0494215	98.63	https://www.openstreetmap.org/node/4739587131	Pending Review
KHI-0015	Dr. Essa Laboratory & Diagnostic Centre		Abul Hassan Isphani Road	24.9383706	67.1015992	98.63	https://www.openstreetmap.org/node/5130955223	Pending Review
KHI-0015	Essa Laboratory & Diagnostic Centre		Allama Iqbal Road	24.8491992	67.0856281	94.29	https://www.openstreetmap.org/node/5130890722	Pending Review
KHI-0016	Saima Medical Center		R4JV+M4P, Sector 34-1 Sector 33 D Korangi	24.8317376	67.1427775	92.68	https://www.openstreetmap.org/node/12170262311	Pending Review
KHI-0016	Azma medical centre		V2JV+J4F, Jamshed Rd, Jamshed Quarters	24.8816044	67.0427162	90.0	https://www.openstreetmap.org/node/12243641102	Pending Review
KHI-0033	Cantonment General Hospital			24.8610403	67.0410163	82.35	https://www.openstreetmap.org/way/723893980	Pending Review
KHI-0016	Faiz Medical Center		Faqir Colony Rd, Block B Islam Nagar, Karachi, Karachi City, Sindh, Pakistan	24.9257495	66.9775682	90.0	https://www.openstreetmap.org/node/12254156688	Pending Review
KHI-0017	Karachi Institute of Radiotherapy and Nuclear Medicine		Kiran Hospital Road	24.9477474	67.1438494	94.74	https://www.openstreetmap.org/way/874930240	Pending Review
KHI-0018	Dow University Hospital - Nazimabad		Block 2 Nazimabad, Karachi, Karachi City, Sindh 74600, Pakistan	24.9066822	67.0317789	76.47	https://www.openstreetmap.org/node/12162733831	Pending Review
KHI-0018	Hamdard University Hospital		M.A. Jinnah Road	24.8680139	67.0302428	67.74	https://www.openstreetmap.org/node/5105590644	Pending Review
KHI-0018	Baqai University Hospital	Nazimabad	Nawab Siddique Ali Khan Road	24.9160963	67.0308507	66.67	https://www.openstreetmap.org/node/5117205313	Pending Review
KHI-0019	Akhtar Eye Hospital			24.9225212	67.0922155	100.0	https://www.openstreetmap.org/node/4496336860	Pending Review
KHI-0019	Taj Eye Hospital		Shahrah-e-Jahangir	24.9318327	67.0602204	85.71	https://www.openstreetmap.org/node/5133028147	Pending Review
KHI-0019	Wak Eye Hospital		W5P5+74M, Gulistan-e-Johar Block-8 Block 8 Gulistan-e-Johar,	24.9356416	67.1577181	85.71	https://www.openstreetmap.org/node/12215860992	Pending Review
KHI-0020	Ziauddin Hospital (Keamari)	Clifton	Clifton	24.8163998	67.0033913	74.58	https://www.openstreetmap.org/node/5130890307	Pending Review
KHI-0020	Ziauddin Hospital - Keamari			24.8258552	66.982584	74.58	https://www.openstreetmap.org/way/721765590	Pending Review
KHI-0020	Zia uddin Hospital (OPD)	North Nazimabad Town		24.9243463	67.0469145	69.09	https://www.openstreetmap.org/node/4319407286	Pending Review
KHI-0021	Ashfaq Memorial Hospital		University Road	24.9088159	67.0840837	100.0	https://www.openstreetmap.org/node/5128335472	Pending Review
KHI-0021	Asfar Memorial Hospital		Quaid Avenue	25.0163167	67.1301263	93.62	https://www.openstreetmap.org/node/4741865099	Pending Review
KHI-0021	Ashiq Memorial Hospital		Allama Iqbal Road	24.847436	67.087076	93.62	https://www.openstreetmap.org/node/5133026866	Pending Review
KHI-0022	Agha Khan University Hospital	Defence Housing Authority	Khayaban-e-Jami	24.8293087	67.0655315	91.8	https://www.openstreetmap.org/node/4791846692	Pending Review
KHI-0022	Agha Khan University Hospital		1, Block-B Block B North Nazimabad Town	24.9277297	67.0348747	91.8	https://www.openstreetmap.org/node/12196652732	Pending Review
KHI-0022	Aga Khan University Hospital		Stadium Road	24.892804	67.0750982	91.8	https://www.openstreetmap.org/relation/17336276	Pending Review
KHI-0023	South City Hospital	Clifton	Clifton	24.814304	67.0225082	100.0	https://www.openstreetmap.org/node/5128455359	Pending Review
KHI-0023	South City Hospital			24.8141119	67.0223864	100.0	https://www.openstreetmap.org/way/734635651	Pending Review
KHI-0023	City Hospital		Super Link Road	24.9656974	67.1723123	81.25	https://www.openstreetmap.org/node/5127942425	Pending Review
KHI-0024	Royal Institute Of Medicine & Surgery			24.8807895	67.0639942	73.53	https://www.openstreetmap.org/node/5128109100	Pending Review
KHI-0024	Karachi Institute Of Plastic Surgery		A-303, Block 5 Sardar Ali Sabri Rd, Block 5 Gulshan-e-Iqbal	24.9193746	67.0905074	69.57	https://www.openstreetmap.org/node/12294153144	Pending Review
KHI-0025	Kharadar General Hospital		Agha Khan Road, Nawab Mahabat Khanji Rd, Dharamsala Kharadar,	24.8537397	66.9953653	100.0	https://www.openstreetmap.org/node/12168246140	Pending Review
KHI-0025	Kharadar General Hospital			24.8540289	66.9950535	100.0	https://www.openstreetmap.org/way/682306648	Pending Review
KHI-0025	Hassan General Hospital		National Highway	24.8805309	67.1858192	83.33	https://www.openstreetmap.org/node/4737716792	Pending Review
KHI-0026	Shabbir Medical Center	North Nazimabad Town	Shahrah Noor Jahan	24.9397317	67.0325944	90.48	https://www.openstreetmap.org/node/5140969321	Pending Review
KHI-0026	RAB Medical Centre		Allama Shabbir Ahmed Usmani Road	24.9223154	67.0885875	89.47	https://www.openstreetmap.org/node/1410491679	Pending Review
KHI-0026	DHA Medical Centre	Defence Housing Authority	Khayaban e Rahat	24.8043811	67.0632918	89.47	https://www.openstreetmap.org/node/4786285990	Pending Review
KHI-0027	National Institute of Child Health (NICH)		Rafique Shaheed Road	24.8535094	67.0422892	100.0	https://www.openstreetmap.org/node/5133026907	Pending Review
KHI-0027	National Institute of Cardiovascular Diseases		Rafique Shaheed Road	24.8536162	67.0393163	66.67	https://www.openstreetmap.org/node/5133026906	Pending Review
KHI-0027	National Institute of Cardiovascular Diseases			24.8528347	67.0400044	66.67	https://www.openstreetmap.org/way/723892937	Pending Review
KHI-0028	Hashmanis Hospital Lab		Nishtar Rd, Garden West Garden West Area,	24.8728253	67.0179693	83.33	https://www.openstreetmap.org/node/12215887509	Pending Review
KHI-0028	Hashmanis Hospital		Jacob Line	24.8697192	67.0346649	81.82	https://www.openstreetmap.org/node/4769325040	Pending Review
KHI-0028	Hashmanis Hospital	Clifton	Clifton	24.8295071	67.0407327	81.82	https://www.openstreetmap.org/node/4798720020	Pending Review
KHI-0029	Life Line Hospital			24.9291492	67.0361313	97.14	https://www.openstreetmap.org/node/4738135542	Pending Review
KHI-0029	Clifton Hospital	Clifton	Clifton	24.8211201	67.0314052	78.79	https://www.openstreetmap.org/node/4785947196	Pending Review
KHI-0029	HI LiFe Hospital	North Nazimabad Town	Allama Rasheed Turabi Road	24.9433319	67.0627946	78.79	https://www.openstreetmap.org/node/5133026875	Pending Review
KHI-0030	Agha Khan Hospital for Women			24.9265842	67.0646827	84.38	https://www.openstreetmap.org/node/2671312033	Pending Review
KHI-0030	Aga Khan Hospital for Women and Children		Atmaram Pritamdas Road	24.8649838	66.9912418	77.92	https://www.openstreetmap.org/node/5162828834	Pending Review
KHI-0030	The Aga Khan Hospital for Women and Children Kharadar		Atmaram Pritamdas Road	24.8541229	66.9962819	73.33	https://www.openstreetmap.org/node/5232539122	Pending Review
KHI-0031	Faiz Ul Rehman hospital		Shershah Colony, Karachi, Karachi City, Sindh, Pakistan	24.8874899	66.984505	93.02	https://www.openstreetmap.org/node/12246406338	Pending Review
KHI-0031	New Faiz Rehman Hospital			24.9207691	66.9961902	90.91	https://www.openstreetmap.org/way/792435409	Pending Review
KHI-0031	Al Rehman Hospital			24.9388891	67.1493164	89.47	https://www.openstreetmap.org/node/3947043735	Pending Review
KHI-0033	Chiniot General Hospital		Vita Chowrangi	24.842633	67.1331502	100.0	https://www.openstreetmap.org/node/5259800626	Pending Review
KHI-0033	Chinot General Hospital - Korangi		Landhi Road	24.8236749	67.1433316	83.64	https://www.openstreetmap.org/node/5128085154	Pending Review
KHI-0034	Parklane Hospital	Clifton		24.8167004	67.0314159	97.14	https://www.openstreetmap.org/node/4724110185	Pending Review
KHI-0034	North Lane Hospital		Godhra Road	24.9731569	67.0794037	81.08	https://www.openstreetmap.org/node/5130954918	Pending Review
KHI-0034	Aurangzeb Hospital		National Highway	24.8591711	67.2079895	77.78	https://www.openstreetmap.org/node/4737814936	Pending Review
KHI-0035	Ziauddin Hospital (Keamari)	Clifton	Clifton	24.8163998	67.0033913	97.96	https://www.openstreetmap.org/node/5130890307	Pending Review
KHI-0035	Ziauddin Hospital - Keamari			24.8258552	66.982584	97.96	https://www.openstreetmap.org/way/721765590	Pending Review
KHI-0035	Ziauddin Hospital			24.8175287	67.0074082	82.93	https://www.openstreetmap.org/way/993569855	Pending Review
KHI-0036	National Institute of Cardiovascular Diseases		Rafique Shaheed Road	24.8536162	67.0393163	93.75	https://www.openstreetmap.org/node/5133026906	Pending Review
KHI-0036	National Institute of Cardiovascular Diseases			24.8528347	67.0400044	93.75	https://www.openstreetmap.org/way/723892937	Pending Review
KHI-0036	Baqai Institute of Cardiovascular Disease		Baqai Institute of Cardio Vascular Diseases, Block 2 Nazimabad, Karachi, Karachi City, Sindh 74600, Pakistan	24.9078447	67.0361546	82.61	https://www.openstreetmap.org/node/12161793660	Pending Review
KHI-0037	Zia uddin Hospital (OPD)	North Nazimabad Town		24.9243463	67.0469145	74.51	https://www.openstreetmap.org/node/4319407286	Pending Review
KHI-0037	Ziauddin Hospital North Nazimabad	North Nazimabad Town	Allama Rasheed Turabi Road	24.9239276	67.0447127	73.02	https://www.openstreetmap.org/node/2671409823	Pending Review
KHI-0037	Ziauddin Hospital			24.8175287	67.0074082	72.34	https://www.openstreetmap.org/way/993569855	Pending Review
KHI-0038	Chiniot Mother and Child Hospital	Nazimabad	M Nasir Street	24.9182835	67.0345052	100.0	https://www.openstreetmap.org/node/5081844141	Pending Review
KHI-0038	Chiniot General Hospital		Vita Chowrangi	24.842633	67.1331502	73.68	https://www.openstreetmap.org/node/5259800626	Pending Review
KHI-0038	The Children Hospital		Fatima Road	24.8804544	67.1859505	66.67	https://www.openstreetmap.org/node/5133028136	Pending Review
KHI-0039	Advanced Radiology Clinic		Zainabia Road	24.8680979	67.0320504	97.96	https://www.openstreetmap.org/node/4792035082	Pending Review
KHI-0040	Kutiyana Memon Hospital		Nawab Mahabat Khanji Rd, Kharadar Ghulam Hussain Kasim Quarters,	24.8519738	66.9933917	100.0	https://www.openstreetmap.org/node/12168605280	Pending Review
KHI-0040	KUTYANA EYE HOSPITAL		Federal B Area Karimabad Block 3 Gulberg Town	24.9198191	67.0581371	83.72	https://www.openstreetmap.org/node/12145942387	Pending Review
KHI-0040	Okhai Memon Hospital			24.9159434	67.0574097	79.07	https://www.openstreetmap.org/node/12141864913	Pending Review
KHI-0041	Afroz Medical Centre		Rashid Minhas Road	24.9249656	67.0906968	85.71	https://www.openstreetmap.org/node/5128640416	Pending Review
KHI-0041	AO Medical Centre	ناظم آباد	Nawab Siddique Ali Khan Road	24.9141567	67.0308307	76.92	https://www.openstreetmap.org/node/5079542898	Pending Review
KHI-0041	Zeb Medical Center	Nazimabad	Nazimabad 1	24.909232	67.0254049	75.0	https://www.openstreetmap.org/node/5078966617	Pending Review
KHI-0042	PIA Medical Center		Karsaz Service Road	24.8788904	67.0932648	89.47	https://www.openstreetmap.org/node/4790153225	Pending Review
KHI-0042	Baloch medical centre		Baloch medical centre, Garden West Ghazi Nagar	24.8731297	67.0135567	87.8	https://www.openstreetmap.org/node/12141788729	Pending Review
KHI-0042	Rida Medical Centre		Professor Ghafoor Ahmed Road	24.9095495	67.1205288	87.18	https://www.openstreetmap.org/node/4772708950	Pending Review
KHI-0043	Aziz Medical Centre	ناظم آباد	ناظم آباد 5	24.9257373	67.0307231	92.31	https://www.openstreetmap.org/node/5130611430	Pending Review
KHI-0043	Aziz Medical Centre		Main Korangi Road	24.8565688	67.1954664	92.31	https://www.openstreetmap.org/node/5130682846	Pending Review
KHI-0043	Faiz Medical Center		Faqir Colony Rd, Block B Islam Nagar, Karachi, Karachi City, Sindh, Pakistan	24.9257495	66.9775682	92.31	https://www.openstreetmap.org/node/12254156688	Pending Review
KHI-0044	Aga Khan Maternity Home			24.8548454	66.9959827	83.64	https://www.openstreetmap.org/way/682306646	Pending Review
KHI-0044	Aga Khan Maternity Center			24.8834097	67.0351859	73.68	https://www.openstreetmap.org/way/835694252	Pending Review
KHI-0044	Ayaan Maternity Home		F/A 42/2, F C Area Liaqatabad Karachi, Karachi, Karachi City, Sindh 74700, Pakistan	24.9145435	67.0471346	73.08	https://www.openstreetmap.org/node/12182400189	Pending Review
KHI-0045	Korangi Landhi Medical Center		Landhi Road	24.8283119	67.161001	100.0	https://www.openstreetmap.org/node/5128042359	Pending Review
KHI-0045	Falahi Medical Center		Jail Road	24.8927537	67.0516904	80.0	https://www.openstreetmap.org/node/5345379621	Pending Review
KHI-0045	Razia Medical Centre		Mehran Highway	24.8363586	67.2633692	77.55	https://www.openstreetmap.org/node/4783144512	Pending Review
KHI-0046	Lady Dufferin Hospital		Princes street	24.8584561	67.0083618	100.0	https://www.openstreetmap.org/node/5132720049	Pending Review
KHI-0046	Ziauddin Hospital			24.8175287	67.0074082	71.79	https://www.openstreetmap.org/way/993569855	Pending Review
KHI-0046	Life Line Hospital			24.9291492	67.0361313	70.0	https://www.openstreetmap.org/node/4738135542	Pending Review
KHI-0047	Dr. Ruth K. M. Pfau, Civil Hospital Karachi		Mission Rd، near Civil Hospital Masjid, New Labour Colony Nanakwar	24.8593498	67.010318	100.0	https://www.openstreetmap.org/node/12252667172	Pending Review
KHI-0047	Dr Ruth Pfau Civil Hospital Karachi			24.8602749	67.0115382	94.59	https://www.openstreetmap.org/way/681766132	Pending Review
KHI-0047	Civil hospital, Karachi		Hospital Road	24.8594455	67.0116782	72.13	https://www.openstreetmap.org/node/4610363491	Pending Review
KHI-0048	Al Hamra Medical Centre			24.875208	67.07975	93.33	https://www.openstreetmap.org/node/8950847475	Pending Review
KHI-0048	Al Ahmed Medical Center		ahangir Pirzada Rd, Sector 3, Karachi, Karachi City, Sindh, Pakistan	24.9222645	66.9702582	93.33	https://www.openstreetmap.org/node/12278243112	Pending Review
KHI-0048	Al Hadeed Medical Centre			24.8700417	67.3554507	91.3	https://www.openstreetmap.org/node/2552024424	Pending Review
KHI-0049	Imam Clinic		Begum Khursheed Road	24.8963845	67.1977141	100.0	https://www.openstreetmap.org/node/4764777139	Pending Review
KHI-0049	Imam Clinic	North Nazimabad Town	Shahrah e Sher Shah Suri	24.9436581	67.0472874	100.0	https://www.openstreetmap.org/way/995452167	Pending Review
KHI-0049	Saima Clinic		Gulshan e Hadeed	24.8698235	67.3541955	86.96	https://www.openstreetmap.org/node/4739782288	Pending Review
KHI-0050	Patel Hospital		Allama Shabbir Ahmed Usmani Road	24.9349861	67.0972332	100.0	https://www.openstreetmap.org/node/5133026917	Pending Review
KHI-0050	Patel Hospital			24.9353346	67.0971505	100.0	https://www.openstreetmap.org/way/152324960	Pending Review
KHI-0050	PAF Hospital			24.8819837	66.9471331	84.62	https://www.openstreetmap.org/node/1428217500	Pending Review
KHI-0051	Ayesha General Hospital		Khayaban e Hadeed	24.8666265	67.3578774	91.3	https://www.openstreetmap.org/node/5068951561	Pending Review
KHI-0051	Ayesha General Hospital عائشہ جنرل ہسپتال			24.866496	67.3579109	91.3	https://www.openstreetmap.org/node/5476033525	Pending Review
KHI-0051	Shah General Hospital		Main Korangi Road	24.8520049	67.2049484	90.91	https://www.openstreetmap.org/node/5143340852	Pending Review
KHI-0052	Pakistan Relief Foundation Hospital			24.9122526	67.1394544	75.41	https://www.openstreetmap.org/node/5063491281	Pending Review
KHI-0052	Banaras National Hospital		Shahrah e Qaddafi	24.9430161	67.0084993	74.51	https://www.openstreetmap.org/node/5088685994	Pending Review
KHI-0052	Al Fatima Hospital		D1, Block 4 Gulshan-e-Iqbal	24.9308184	67.0981724	68.18	https://www.openstreetmap.org/node/12260391446	Pending Review
KHI-0053	Imtiaz Memorial Hospital		Banaras Bazar Chowk	24.9438575	67.0090573	88.0	https://www.openstreetmap.org/node/5158915950	Pending Review
KHI-0053	Asfar Memorial Hospital		Quaid Avenue	25.0163167	67.1301263	85.71	https://www.openstreetmap.org/node/4741865099	Pending Review
KHI-0053	Afsar Memorial Hospital		Khalid Bin Walid Rd, Block 3 PECHS	24.8787474	67.0596398	85.71	https://www.openstreetmap.org/node/12285052319	Pending Review
KHI-0054	Mamji Hospital		Shahrah e Pakistan	24.9363212	67.0824972	100.0	https://www.openstreetmap.org/node/5109530473	Pending Review
KHI-0054	Mamji Hospital		Water Pump Fly Over	24.9386491	67.0777018	100.0	https://www.openstreetmap.org/node/5127823733	Pending Review
KHI-0054	Mamji Hospital		Service Road	24.9389825	67.0778715	100.0	https://www.openstreetmap.org/way/537965358	Pending Review
KHI-0055	Jinnah Post Graduate Medical Centre		رفیق شہید روڈ	24.8517423	67.0471346	91.89	https://www.openstreetmap.org/node/4785947197	Pending Review
KHI-0055	Jinnah Post Graduate Medical Centre			24.852475	67.045914	91.89	https://www.openstreetmap.org/node/8950847479	Pending Review
KHI-0055	Jinnah Medical Centre			24.8470981	67.0685101	70.0	https://www.openstreetmap.org/node/5936246867	Pending Review
KHI-0056	National Medical Centre		Korangi service road	24.8466365	67.0558431	92.0	https://www.openstreetmap.org/way/364303445	Pending Review
KHI-0056	Hasnain Medical center		W2XF+86R, Manghopir Rd, Baloch Goth Block E F H K Baloch Colony,	24.9483686	67.0230841	77.55	https://www.openstreetmap.org/node/12189841452	Pending Review
KHI-0056	AO Medical Centre	ناظم آباد	Nawab Siddique Ali Khan Road	24.9141567	67.0308307	77.27	https://www.openstreetmap.org/node/5079542898	Pending Review
KHI-0057	Tabba Kidney Institute		Shahrah-e-Jahangir	24.9231895	67.0658578	100.0	https://www.openstreetmap.org/node/5145241858	Pending Review
KHI-0057	Tabba Heart Institute		ST-01, Block 2 Azizabad Main Rd,	24.9186802	67.0633874	79.07	https://www.openstreetmap.org/node/12132096118	Pending Review
KHI-0057	Tabba Heart Institute			24.9187467	67.0636557	79.07	https://www.openstreetmap.org/way/434728517	Pending Review
KHI-0058	Dr Azhra Hospital		Olympian Islah Uddin Road	24.9229074	67.1018528	82.35	https://www.openstreetmap.org/node/4793731858	Pending Review
KHI-0058	Haleem Hospital	North Nazimabad Town	Shahrah Sher Shah Suri	24.9458859	67.0509714	81.25	https://www.openstreetmap.org/node/5175883626	Pending Review
KHI-0058	Dr Nargis Hospital		Abul Hasan Ispahani Road	24.9446105	67.098752	80.0	https://www.openstreetmap.org/node/5130682854	Pending Review
KHI-0059	Creek General Hospital			24.8151438	67.1306834	100.0	https://www.openstreetmap.org/node/5581614723	Pending Review
KHI-0059	Star General Hospital		Shah Faisal Avenew Road	24.8846413	67.1679225	83.72	https://www.openstreetmap.org/node/5226556643	Pending Review
KHI-0059	Essa General Hospital		C-177, 2, Block C North Nazimabad Town	24.9402129	67.0338511	83.72	https://www.openstreetmap.org/node/12188301402	Pending Review
KHI-0060	Ibn-e-Sina Hospital		University Road	24.9220222	67.1019989	92.31	https://www.openstreetmap.org/node/5127796859	Pending Review
KHI-0060	ibne sina hospital		Sector A-3 Sector 5 Gulshan e Habib, Karachi, Karachi City, Sindh, Pakistan	24.9161575	66.9660979	89.47	https://www.openstreetmap.org/node/12278445362	Pending Review
KHI-0060	Ibn-e-Hassan Hospital		V5HQ+R36, Malir 15 Flyover, Darakhshan Society Darakhshan Cooperative Housing Society Ghazi Dawood Brohi Goth,	24.8795455	67.1875708	82.93	https://www.openstreetmap.org/node/12278525945	Pending Review
KHI-0061	Khalid Eye Clinic	Nazimabad	Nazimabad 4	24.9166951	67.0330741	100.0	https://www.openstreetmap.org/node/5132720037	Pending Review
KHI-0061	Ahmed Eye Clinic		Rae Avenue	24.9039046	67.0785748	78.79	https://www.openstreetmap.org/node/5128555082	Pending Review
KHI-0061	Dr. Zaidi Eye Clinic		Plot A 100, Block 13D-1 Block 13 D Gulshan-e-Iqbal,	24.9178324	67.0881971	77.78	https://www.openstreetmap.org/node/12260992667	Pending Review
KHI-0062	Inayat Medical Center			24.9735512	66.9881187	90.48	https://www.openstreetmap.org/node/5100536829	Pending Review
KHI-0062	Sana Medical Centre		جوہر چورنگی روڈ	24.9139643	67.1222571	90.0	https://www.openstreetmap.org/node/5297001604	Pending Review
KHI-0062	Saima Medical Center		R4JV+M4P, Sector 34-1 Sector 33 D Korangi	24.8317376	67.1427775	87.8	https://www.openstreetmap.org/node/12170262311	Pending Review
KHI-0063	Kiran Hospital		W4WV+RVP, Gulzar-e-Hijri Gulzar E Hijri Scheme 33,	24.9470857	67.1449134	100.0	https://www.openstreetmap.org/node/12301503654	Pending Review
KHI-0063	Khan Hospital		WX8F+JWW, Shah Faisal Mohalla,	24.9164774	66.9747428	88.89	https://www.openstreetmap.org/node/12205333980	Pending Review
KHI-0063	Skin Hospital			24.8611869	67.0247193	88.89	https://www.openstreetmap.org/way/734623782	Pending Review
KHI-0064	Abbasi Shaheed Hospital			24.9204599	67.0298288	100.0	https://www.openstreetmap.org/way/895818330	Pending Review
KHI-0064	Rafique Shaheed Hospital			24.8514601	67.0085715	80.85	https://www.openstreetmap.org/way/734617514	Pending Review
KHI-0064	Arif Shah Hospital		Federal B Area Dastagir Block 9 Gulberg Town,	24.9244502	67.0717512	78.05	https://www.openstreetmap.org/node/12154002032	Pending Review
KHI-0065	Plastic Surgery General Hospital PSG Hospital		Shaheed-e-Millat Service Rd	24.8738691	67.0745757	68.82	https://www.openstreetmap.org/node/5128052896	Pending Review
KHI-0066	Zia uddin Hospital (OPD)	North Nazimabad Town		24.9243463	67.0469145	82.61	https://www.openstreetmap.org/node/4319407286	Pending Review
KHI-0066	Ziauddin Hospital			24.8175287	67.0074082	80.95	https://www.openstreetmap.org/way/993569855	Pending Review
KHI-0066	Ziauddin Hospital (Keamari)	Clifton	Clifton	24.8163998	67.0033913	76.0	https://www.openstreetmap.org/node/5130890307	Pending Review
KHI-0067	Burhani Hospital		Bembridge Road	24.8529168	67.0099872	100.0	https://www.openstreetmap.org/node/5128368405	Pending Review
KHI-0067	Rehman Hospital		University Road	24.9028666	67.0741364	83.87	https://www.openstreetmap.org/node/5145241869	Pending Review
KHI-0067	Tabani Hospital			24.8448354	67.0729399	83.87	https://www.openstreetmap.org/node/7229485438	Pending Review
KHI-0068	KIKD Karachi institute of kidney disease		W3H4+745, Federal B Area Block 6 Gulberg Town	24.9279907	67.0550875	75.0	https://www.openstreetmap.org/node/12201079832	Pending Review
KHI-0068	Baqai Institute of Cardiovascular Disease		Baqai Institute of Cardio Vascular Diseases, Block 2 Nazimabad, Karachi, Karachi City, Sindh 74600, Pakistan	24.9078447	67.0361546	68.49	https://www.openstreetmap.org/node/12161793660	Pending Review
KHI-0069	Alkhidmat Fareeda Yaqoob			24.8708323	67.372562	84.21	https://www.openstreetmap.org/node/4739830940	Pending Review
KHI-0069	Al-Khidmat Hospital	Nazimabad	Nazimabad 2	24.9050194	67.0316683	69.23	https://www.openstreetmap.org/node/5127967767	Pending Review
KHI-0069	Al-Khidmat Hospital		Liaqat Road	24.9034986	67.2052655	69.23	https://www.openstreetmap.org/node/5130353811	Pending Review
KHI-0070	Aga Khan Maternity Home			24.8548454	66.9959827	86.79	https://www.openstreetmap.org/way/682306646	Pending Review
KHI-0070	Aga Khan Maternity Center			24.8834097	67.0351859	76.36	https://www.openstreetmap.org/way/835694252	Pending Review
KHI-0070	Ayaan Maternity Home		F/A 42/2, F C Area Liaqatabad Karachi, Karachi, Karachi City, Sindh 74700, Pakistan	24.9145435	67.0471346	76.0	https://www.openstreetmap.org/node/12182400189	Pending Review
KHI-0071	Sir Syed Hospital		Khayaban-e-Jami	24.829363	67.0791157	100.0	https://www.openstreetmap.org/node/4786500681	Pending Review
KHI-0071	Sir Syed Hospital		1st Street	24.8257353	67.0807692	100.0	https://www.openstreetmap.org/node/4786563402	Pending Review
KHI-0071	Asif Eye Hospital		Ismail Naineetalwala Circle	24.8805957	67.0703331	82.35	https://www.openstreetmap.org/node/5130682837	Pending Review
KHI-0072	Al Hadeed Medical Centre			24.8700417	67.3554507	100.0	https://www.openstreetmap.org/node/2552024424	Pending Review
KHI-0072	Al Zaeem Medical Center	Defence Housing Authority	24th Commercial Street	24.831801	67.0729549	89.36	https://www.openstreetmap.org/node/4791846660	Pending Review
KHI-0072	Al Ahmed Medical Center		ahangir Pirzada Rd, Sector 3, Karachi, Karachi City, Sindh, Pakistan	24.9222645	66.9702582	89.36	https://www.openstreetmap.org/node/12278243112	Pending Review
KHI-0073	Al Wasay Medical Center		Block 6 Gulshan-e-Iqbal, Karachi,	24.9249895	67.0928406	100.0	https://www.openstreetmap.org/node/12134309802	Pending Review
KHI-0073	Ali's Medical Center		R-31, Sector 15-A Sector 15 A 2 Buffer Zone,	24.9565203	67.067085	88.37	https://www.openstreetmap.org/node/12134281347	Pending Review
KHI-0073	Al Hamra Medical Centre			24.875208	67.07975	86.96	https://www.openstreetmap.org/node/8950847475	Pending Review
KHI-0074	Ahmed Eye Clinic		Rae Avenue	24.9039046	67.0785748	76.47	https://www.openstreetmap.org/node/5128555082	Pending Review
KHI-0074	Advanced Radiology Clinic		Zainabia Road	24.8680979	67.0320504	74.42	https://www.openstreetmap.org/node/4792035082	Pending Review
KHI-0074	Khalid Eye Clinic	Nazimabad	Nazimabad 4	24.9166951	67.0330741	74.29	https://www.openstreetmap.org/node/5132720037	Pending Review
KHI-0075	Liaquat National Hospital	Nazimabad	Nawab Siddique Ali Khan Road	24.9139086	67.0308414	100.0	https://www.openstreetmap.org/node/5079542899	Pending Review
KHI-0075	Liaquat National Hospital		Stadium Road	24.8922795	67.0682447	100.0	https://www.openstreetmap.org/relation/17336275	Pending Review
KHI-0075	Banaras National Hospital		Shahrah e Qaddafi	24.9430161	67.0084993	80.0	https://www.openstreetmap.org/node/5088685994	Pending Review
KHI-0076	Medicare Cardiac & General Hospital		Shaheed e Millat Road	24.8809599	67.0635735	100.0	https://www.openstreetmap.org/node/4734370156	Pending Review
KHI-0076	Medicall General Hospital		Shahrah e Usmani	24.9785405	67.0645751	79.31	https://www.openstreetmap.org/node/5133102870	Pending Review
KHI-0076	Mariam General Hospital		C73 Allama Rasheed Turabi Rd, Block H North Nazimabad Town	24.9344684	67.0530074	78.57	https://www.openstreetmap.org/node/12164752016	Pending Review
KHI-0077	Aga Khan University Hospital Medical Centre		Abul Hassan Isphani Road	24.9376954	67.1027095	73.33	https://www.openstreetmap.org/node/5137256193	Pending Review
KHI-0077	Hamdard University Hospital		M.A. Jinnah Road	24.8680139	67.0302428	72.97	https://www.openstreetmap.org/node/5105590644	Pending Review
KHI-0077	Aga Khan University Hospital Medical Centre Malir		National Highway	24.8831173	67.1805947	70.83	https://www.openstreetmap.org/node/4737685500	Pending Review
KHI-0078	Zubair Medical Center		Hari Chand Rai Rd, Garden West Ghazi Nagar,	24.8740334	67.0138717	93.02	https://www.openstreetmap.org/node/12143536907	Pending Review
KHI-0078	Zainab Medical Centre		C-11, Block-4,، Shahrah-e-Pakistan, Block 4 Gulberg Town,	24.9223006	67.0570587	88.37	https://www.openstreetmap.org/node/12201098189	Pending Review
KHI-0078	Rida Medical Centre		Professor Ghafoor Ahmed Road	24.9095495	67.1205288	87.8	https://www.openstreetmap.org/node/4772708950	Pending Review
KHI-0079	The Aga Khan Hospital for Women and Children Kharadar		Atmaram Pritamdas Road	24.8541229	66.9962819	73.68	https://www.openstreetmap.org/node/5232539122	Pending Review
KHI-0079	Aga Khan Maternity Home			24.8548454	66.9959827	67.69	https://www.openstreetmap.org/way/682306646	Pending Review
KHI-0079	Aga Khan Maternity Center			24.8834097	67.0351859	65.67	https://www.openstreetmap.org/way/835694252	Pending Review
KHI-0080	Medical Institute			24.8881829	66.9529916	69.39	https://www.openstreetmap.org/node/1428265981	Pending Review
KHI-0080	Memon Medical Institute			24.9456709	67.146444	69.09	https://www.openstreetmap.org/way/874930241	Pending Review
KHI-0080	Memon Medical Institute Hospital		Hyder Buksh، Safoora Chowrangi، Gabol Road	24.9456805	67.1464197	68.75	https://www.openstreetmap.org/node/12301337784	Pending Review
KHI-0081	Haleem Hospital	North Nazimabad Town	Shahrah Sher Shah Suri	24.9458859	67.0509714	89.66	https://www.openstreetmap.org/node/5175883626	Pending Review
KHI-0081	Nehal Hospital		National Highway	24.8825099	67.1821684	85.71	https://www.openstreetmap.org/node/4737689209	Pending Review
KHI-0081	Hamid Hospital		National Highway	24.8544435	67.2108299	85.71	https://www.openstreetmap.org/node/4737820029	Pending Review
KHI-0082	7th Day Adventist Hospital			24.8661919	67.0276242	100.0	https://www.openstreetmap.org/way/723897308	Pending Review
KHI-0082	Bantva Anis Hospital		Ashfaq Inam Elahi Road	24.8774074	67.0706386	69.57	https://www.openstreetmap.org/node/4793640281	Pending Review
KHI-0082	Tabani Hospital			24.8448354	67.0729399	68.29	https://www.openstreetmap.org/node/7229485438	Pending Review
KHI-0083	A.O. HOSPITAL		4-F, 15/6 Dr Muhammad Ali Shah Rd, Nazimabad No. 4 Block 4 Nazimabad, Karachi, Karachi City, Sindh 74700, Pakistan	24.9179128	67.032076	100.0	https://www.openstreetmap.org/node/12184233855	Pending Review
KHI-0083	PAF Hospital			24.8819837	66.9471331	83.33	https://www.openstreetmap.org/node/1428217500	Pending Review
KHI-0083	Aga Hospital			25.0224775	67.128776	83.33	https://www.openstreetmap.org/node/4741616553	Pending Review
KHI-0084	Abdul Rehman General Hospital		Manghopir Road	24.9334116	67.0164182	100.0	https://www.openstreetmap.org/node/5133026919	Pending Review
KHI-0084	Gulshan General Hospital		Abul Hassan Isphani Road	24.9374984	67.0981582	83.02	https://www.openstreetmap.org/node/5130954919	Pending Review
KHI-0084	Ayesha General Hospital		Khayaban e Hadeed	24.8666265	67.3578774	80.77	https://www.openstreetmap.org/node/5068951561	Pending Review
KHI-0085	Abdullah Abad Hospital		Surjani Town Sector 6	25.0335222	67.0607859	100.0	https://www.openstreetmap.org/node/5329124584	Pending Review
KHI-0085	Abdullah Haroon Hospital		Shahrah e Faisal	24.8847168	67.1260804	82.61	https://www.openstreetmap.org/node/5188687719	Pending Review
KHI-0085	Gazdarabad hospital		Eduljee Dinshaw Dispensary, Hashim Khan Haq Nagri,	24.8698072	67.0155221	78.05	https://www.openstreetmap.org/node/5119821477	Pending Review
KHI-0086	Abdullah Haroon Hospital		Shahrah e Faisal	24.8847168	67.1260804	100.0	https://www.openstreetmap.org/node/5188687719	Pending Review
KHI-0086	Abdullah Abad Hospital		Surjani Town Sector 6	25.0335222	67.0607859	82.61	https://www.openstreetmap.org/node/5329124584	Pending Review
KHI-0086	Tabba Heart Hospital		Street 1	24.9389291	67.0761081	72.73	https://www.openstreetmap.org/node/5109489798	Pending Review
KHI-0087	Abdus Samad Memorial Hospital		General Post Office,Liaquatabad Underpass, Block 4 Liaquatabad Town, Karachi,	24.9090098	67.0485471	100.0	https://www.openstreetmap.org/node/12155978396	Pending Review
KHI-0087	Usman Memorial Hospital		Shahrah Humayun	24.9142658	67.0571429	84.62	https://www.openstreetmap.org/node/4762613097	Pending Review
KHI-0087	Asfar Memorial Hospital		Quaid Avenue	25.0163167	67.1301263	80.77	https://www.openstreetmap.org/node/4741865099	Pending Review
KHI-0088	Adamjee Eye Hospital		Ameer Khusro Road	24.8852695	67.0830814	100.0	https://www.openstreetmap.org/node/5128618762	Pending Review
KHI-0088	Aslam Eye Hospital		, Block 3 Liaquatabad Town, Karachi,	24.9055023	67.0471851	84.21	https://www.openstreetmap.org/node/12155371757	Pending Review
KHI-0088	Taj Eye Hospital		Shahrah-e-Jahangir	24.9318327	67.0602204	83.33	https://www.openstreetmap.org/node/5133028147	Pending Review
KHI-0089	Afsar Memorial Hospital		Khalid Bin Walid Rd, Block 3 PECHS	24.8787474	67.0596398	100.0	https://www.openstreetmap.org/node/12285052319	Pending Review
KHI-0089	Asfar Memorial Hospital		Quaid Avenue	25.0163167	67.1301263	95.65	https://www.openstreetmap.org/node/4741865099	Pending Review
KHI-0089	Ashfaq Memorial Hospital		University Road	24.9088159	67.0840837	89.36	https://www.openstreetmap.org/node/5128335472	Pending Review
KHI-0090	Ahmed General Hospital		Tipu Sultan Road	24.8746136	67.0843045	100.0	https://www.openstreetmap.org/node/4790118548	Pending Review
KHI-0090	Shah General Hospital		Main Korangi Road	24.8520049	67.2049484	88.37	https://www.openstreetmap.org/node/5143340852	Pending Review
KHI-0090	Medicall General Hospital		Shahrah e Usmani	24.9785405	67.0645751	85.11	https://www.openstreetmap.org/node/5133102870	Pending Review
KHI-0091	Ahmed Ibrahim Welfare Eye Hospital		muslim mujahid colony union council no., Street 6,	24.9135362	66.9720627	100.0	https://www.openstreetmap.org/node/5130080829	Pending Review
KHI-0091	Ahmed Ibrahim Welfare Eye Hospital		WX7C+CR5 muslim mujahid colony union council no, Street 6, Rasheedabad Tajik Colony,	24.9132279	66.9719247	100.0	https://www.openstreetmap.org/node/12205398836	Pending Review
KHI-0091	Al-Ibrahim Eye Hospital		Memon Goth Road	24.8848673	67.2247678	77.19	https://www.openstreetmap.org/node/4767647536	Pending Review
KHI-0092	Al Nas Hospital		Street Number 6	24.8764061	67.1627406	100.0	https://www.openstreetmap.org/node/5130354341	Pending Review
KHI-0092	Al Masiha Hospital		Landhi Road	24.8399299	67.1862067	84.85	https://www.openstreetmap.org/node/5130354321	Pending Review
KHI-0092	Al Razi Hospital		Landhi Road	24.8409832	67.1873521	83.87	https://www.openstreetmap.org/node/5133370625	Pending Review
KHI-0093	AL NOOR EYE HOSPITAL	Defence Housing Authority	DHA Phase 1	24.8375709	67.0675494	100.0	https://www.openstreetmap.org/node/5130374118	Pending Review
KHI-0093	Jamal Noor Hospital		Siral ud Dula Rd	24.8862836	67.0763147	82.05	https://www.openstreetmap.org/node/4790094024	Pending Review
KHI-0093	Ansari Eye Hospital		Shahrah e Usman	24.9735532	67.067793	82.05	https://www.openstreetmap.org/node/5130498598	Pending Review
KHI-0094	Al Razi Hospital		Landhi Road	24.8409832	67.1873521	100.0	https://www.openstreetmap.org/node/5133370625	Pending Review
KHI-0094	Al Murtaza Hospital	Nazimabad	Nazimabad 1	24.9078658	67.0357901	85.71	https://www.openstreetmap.org/node/5079173650	Pending Review
KHI-0094	Al Nas Hospital		Street Number 6	24.8764061	67.1627406	83.87	https://www.openstreetmap.org/node/5130354341	Pending Review
KHI-0095	Al Rehman Hospital			24.9388891	67.1493164	100.0	https://www.openstreetmap.org/node/3947043735	Pending Review
KHI-0095	Al Rehmat Hospital		Gulshan-e-Habeeb Sector 5 Gulshan e Habib, Karachi, Karachi City, Sindh, Pakistan	24.9142766	66.9577417	94.44	https://www.openstreetmap.org/node/12287798427	Pending Review
KHI-0095	Rehman Hospital		University Road	24.9028666	67.0741364	90.91	https://www.openstreetmap.org/node/5145241869	Pending Review
KHI-0096	Al Rehmat Hospital		Gulshan-e-Habeeb Sector 5 Gulshan e Habib, Karachi, Karachi City, Sindh, Pakistan	24.9142766	66.9577417	100.0	https://www.openstreetmap.org/node/12287798427	Pending Review
KHI-0096	Al Rehman Hospital			24.9388891	67.1493164	94.44	https://www.openstreetmap.org/node/3947043735	Pending Review
KHI-0096	Al-Khidmat Hospital	Nazimabad	Nazimabad 2	24.9050194	67.0316683	86.49	https://www.openstreetmap.org/node/5127967767	Pending Review
KHI-0097	Al Sadat Hospital		24 Market Rd, Sector 5-A, Saeedabad Sector 5 Baldia, Karachi City, Sindh 75760, Pakistan	24.9141737	66.9579246	100.0	https://www.openstreetmap.org/node/12287866215	Pending Review
KHI-0097	Al-Khidmat Hospital	Nazimabad	Nazimabad 2	24.9050194	67.0316683	83.33	https://www.openstreetmap.org/node/5127967767	Pending Review
KHI-0097	Al-Khidmat Hospital		Liaqat Road	24.9034986	67.2052655	83.33	https://www.openstreetmap.org/node/5130353811	Pending Review
KHI-0098	AL Syed Hospital & Meternity Home		D7 Road	24.8327529	67.2272899	96.77	https://www.openstreetmap.org/node/5228298785	Pending Review
KHI-0098	Al-Shifa Hospital & Maternity Home		Jamia Milla Road	24.8763229	67.1807897	88.89	https://www.openstreetmap.org/node/5287119639	Pending Review
KHI-0098	Saleem Hospital & Maternity Home		Shahrah e Usman	24.9678457	67.067263	88.52	https://www.openstreetmap.org/node/5329128337	Pending Review
KHI-0099	Al Tibri General Hospital		Memon Goth Road	24.8850609	67.2251216	100.0	https://www.openstreetmap.org/node/5156794596	Pending Review
KHI-0099	Atia General Hospital		National Highway	24.8820016	67.1831665	86.96	https://www.openstreetmap.org/node/5130682839	Pending Review
KHI-0099	Lyari General Hospital			24.8715006	66.9938364	85.11	https://www.openstreetmap.org/way/682317055	Pending Review
KHI-0100	Al- Mustafa Care Hospital			24.8448563	67.0728175	100.0	https://www.openstreetmap.org/node/7229396482	Pending Review
KHI-0100	Mustafa Hospital	Defence Housing Authority	13th Street East	24.8415976	67.0630896	80.0	https://www.openstreetmap.org/node/5135016125	Pending Review
KHI-0100	Al Murtaza Hospital	Nazimabad	Nazimabad 1	24.9078658	67.0357901	79.07	https://www.openstreetmap.org/node/5079173650	Pending Review
KHI-0101	Al Razi Hospital		Landhi Road	24.8409832	67.1873521	82.35	https://www.openstreetmap.org/node/5133370625	Pending Review
KHI-0101	Al-Baraka Hospital, Karachi		Mubarak Shaheed Road	24.8600349	67.0474404	81.82	https://www.openstreetmap.org/node/5132720046	Pending Review
KHI-0101	Babar Hospital		University Road	24.8980493	67.0693077	81.25	https://www.openstreetmap.org/node/4781359939	Pending Review
KHI-0102	Al-Ibrahim Eye Hospital		Memon Goth Road	24.8848673	67.2247678	100.0	https://www.openstreetmap.org/node/4767647536	Pending Review
KHI-0102	Aslam Eye Hospital		, Block 3 Liaquatabad Town, Karachi,	24.9055023	67.0471851	82.93	https://www.openstreetmap.org/node/12155371757	Pending Review
KHI-0102	AL NOOR EYE HOSPITAL	Defence Housing Authority	DHA Phase 1	24.8375709	67.0675494	79.07	https://www.openstreetmap.org/node/5130374118	Pending Review
KHI-0103	Al-Khidmat Hospital	Nazimabad	Nazimabad 2	24.9050194	67.0316683	100.0	https://www.openstreetmap.org/node/5127967767	Pending Review
KHI-0103	Al-Khidmat Hospital		Liaqat Road	24.9034986	67.2052655	100.0	https://www.openstreetmap.org/node/5130353811	Pending Review
KHI-0103	Al-Khidmat Hospital		Landhi Road	24.8259023	67.1518492	100.0	https://www.openstreetmap.org/node/5130353814	Pending Review
KHI-0104	Al-Khidmat Hospital and Maternity Home	Nazimabad	Nazimabad 2	24.9051826	67.0316631	100.0	https://www.openstreetmap.org/node/5127967766	Pending Review
KHI-0104	Al-Shifa Hospital & Maternity Home		Jamia Milla Road	24.8763229	67.1807897	85.71	https://www.openstreetmap.org/node/5287119639	Pending Review
KHI-0104	Saleem Hospital & Maternity Home		Shahrah e Usman	24.9678457	67.067263	79.41	https://www.openstreetmap.org/node/5329128337	Pending Review
KHI-0105	Al Khidmat Hospital Orangi 5			24.938144	67.005069	100.0	https://www.openstreetmap.org/node/5089149965	Pending Review
KHI-0105	Al-Khidmat Hospital Orangi 5			24.9379415	67.0049371	100.0	https://www.openstreetmap.org/way/792435388	Pending Review
KHI-0105	Al-Khidmat Hospital	Nazimabad	Nazimabad 2	24.9050194	67.0316683	80.85	https://www.openstreetmap.org/node/5127967767	Pending Review
KHI-0106	Al-Khidmat Hospital, Shahfaisal	Shah Faisal Town	Shah Faisal	24.8801425	67.1419193	98.36	https://www.openstreetmap.org/node/5130353812	Pending Review
KHI-0106	Al-Khidmat Hospital	Nazimabad	Nazimabad 2	24.9050194	67.0316683	76.0	https://www.openstreetmap.org/node/5127967767	Pending Review
KHI-0106	Al-Khidmat Hospital		Liaqat Road	24.9034986	67.2052655	76.0	https://www.openstreetmap.org/node/5130353811	Pending Review
KHI-0107	Al-Mujeeb Hospital		Lyari Basti Road	25.0239302	67.0651327	100.0	https://www.openstreetmap.org/node/5329382230	Pending Review
KHI-0107	Haleem Hospital	North Nazimabad Town	Shahrah Sher Shah Suri	24.9458859	67.0509714	78.79	https://www.openstreetmap.org/node/5175883626	Pending Review
KHI-0107	Al Mumtaz Hospital		National Highway	24.8826404	67.1820404	77.78	https://www.openstreetmap.org/node/4737689208	Pending Review
KHI-0108	Al-Shifa Hospital & Maternity Home		Jamia Milla Road	24.8763229	67.1807897	100.0	https://www.openstreetmap.org/node/5287119639	Pending Review
KHI-0108	Kashif Hospital & Maternity Home		Shahrah-e-Usman, Sector 5C-2, North Karachi	24.9903686	67.065004	93.55	https://www.openstreetmap.org/node/12250621854	Pending Review
KHI-0108	Al-Khidmat Hospital and Maternity Home	Nazimabad	Nazimabad 2	24.9051826	67.0316631	85.71	https://www.openstreetmap.org/node/5127967766	Pending Review
KHI-0109	Ali Medical Complex		Shahrah e Faisal	24.8863792	67.1547019	100.0	https://www.openstreetmap.org/node/4737625706	Pending Review
KHI-0109	Taj Medical Complex		M.A. Jinnah Road	24.8683148	67.0306957	89.47	https://www.openstreetmap.org/node/4792035078	Pending Review
KHI-0109	Landhi Medical Complex		Landhi Road	24.8427569	67.1897143	87.8	https://www.openstreetmap.org/node/5156598714	Pending Review
KHI-0110	Atia General Hospital		National Highway	24.8820016	67.1831665	86.96	https://www.openstreetmap.org/node/5130682839	Pending Review
KHI-0110	Ayesha General Hospital		Khayaban e Hadeed	24.8666265	67.3578774	83.33	https://www.openstreetmap.org/node/5068951561	Pending Review
KHI-0110	Ayesha General Hospital عائشہ جنرل ہسپتال			24.866496	67.3579109	83.33	https://www.openstreetmap.org/node/5476033525	Pending Review
KHI-0111	Alvi Dental Hospital	PECHS	SMCHS	24.8563966	67.0544131	100.0	https://www.openstreetmap.org/node/479737407	Pending Review
KHI-0111	Alvi Dental Hospital DHA	Defence Housing Authority	10th Street	24.806906	67.0606024	90.91	https://www.openstreetmap.org/node/5130498597	Pending Review
KHI-0111	ZAKAI DENTAL HOSPITAL		Block No.3, Gulshan-e-Iqbal, Karachi	24.9293701	67.1284403	87.8	https://www.openstreetmap.org/node/5128563370	Pending Review
KHI-0112	Ameena Yousu Hospital		Hub Chowki Road	24.9003721	66.9693586	97.67	https://www.openstreetmap.org/node/5336782561	Pending Review
KHI-0112	Adamjee Eye Hospital		Ameer Khusro Road	24.8852695	67.0830814	71.43	https://www.openstreetmap.org/node/5128618762	Pending Review
KHI-0112	Begum Haji Yousuf Hospital		Delhi Colony, Block 8, off Khaliq-uz-Zaman Road, Clifton,	24.8321465	67.0409233	70.83	https://www.openstreetmap.org/node/12161817397	Pending Review
KHI-0113	Amjad Hospital		Rashid Minhas Road	24.9111156	67.1052954	100.0	https://www.openstreetmap.org/node/5115427051	Pending Review
KHI-0113	Hamid Hospital		National Highway	24.8544435	67.2108299	85.71	https://www.openstreetmap.org/node/4737820029	Pending Review
KHI-0113	Mamji Hospital		Shahrah e Pakistan	24.9363212	67.0824972	85.71	https://www.openstreetmap.org/node/5109530473	Pending Review
KHI-0114	Ammi Jan Hospital امّی جان ہسپتال		XX5W+C6C, Shahrah-e-Qaddafi, Sector 14-D Sector 14 D Orangi Town	24.9575713	66.9958875	100.0	https://www.openstreetmap.org/node/12222516619	Pending Review
KHI-0114	Amjad Hospital		Rashid Minhas Road	24.9111156	67.1052954	83.87	https://www.openstreetmap.org/node/5115427051	Pending Review
KHI-0114	Zain Hospital		University Road	24.936342	67.1392996	80.0	https://www.openstreetmap.org/node/4773096342	Pending Review
KHI-0115	Anabiya General hospital		Plot 117, Allama Iqbal Town Block W Nazimabad,	24.9279014	67.0241786	100.0	https://www.openstreetmap.org/node/12196745579	Pending Review
KHI-0115	Atia General Hospital		National Highway	24.8820016	67.1831665	88.89	https://www.openstreetmap.org/node/5130682839	Pending Review
KHI-0115	Ayesha General Hospital		Khayaban e Hadeed	24.8666265	67.3578774	85.11	https://www.openstreetmap.org/node/5068951561	Pending Review
KHI-0116	Inayat Medical Center			24.9735512	66.9881187	95.24	https://www.openstreetmap.org/node/5100536829	Pending Review
KHI-0116	AL HAYAT MEDICAL CENTER		near banzeer park, Golimar Qadeem Mohalla, Karachi, Karachi City, Sindh, Pakistan	24.8910698	67.0205293	90.91	https://www.openstreetmap.org/node/12172563970	Pending Review
KHI-0116	Sana Medical Centre		جوہر چورنگی روڈ	24.9139643	67.1222571	90.0	https://www.openstreetmap.org/node/5297001604	Pending Review
KHI-0117	Anjuman e Ehbab Dar ul Shifa Hospital	North Nazimabad Town	North Nazimabad Block H	24.9378212	67.0491073	100.0	https://www.openstreetmap.org/node/5174094341	Pending Review
KHI-0117	Umm-ul-Shifa Hospital		Zia Ahmed Road, KAECHS	24.8575253	67.0822927	68.97	https://www.openstreetmap.org/way/1291911258	Pending Review
KHI-0118	Anklesaria Eye Hospital		, Madina Rd, Parsi Colony Parsi Colony Saddar,	24.8726791	67.0311716	100.0	https://www.openstreetmap.org/node/12241372558	Pending Review
KHI-0118	Anklesaria Eye Hospital			24.8727351	67.0311031	100.0	https://www.openstreetmap.org/way/732849330	Pending Review
KHI-0118	Ansari Eye Hospital		Shahrah e Usman	24.9735532	67.067793	90.48	https://www.openstreetmap.org/node/5130498598	Pending Review
KHI-0119	Raza Maternity Home		House no.88, hassan colony, Nazimabad Number 2 Khamosh Colony, Ka	24.898414	67.0378136	89.47	https://www.openstreetmap.org/node/12289931197	Pending Review
KHI-0119	Ayaan Maternity Home		F/A 42/2, F C Area Liaqatabad Karachi, Karachi, Karachi City, Sindh 74700, Pakistan	24.9145435	67.0471346	87.18	https://www.openstreetmap.org/node/12182400189	Pending Review
KHI-0119	Ayaan Maternity Home		F C Area Liaqatabad	24.9159649	67.0469126	87.18	https://www.openstreetmap.org/node/12213799553	Pending Review
KHI-0120	APWA Shirin EYE Hospital	Nazimabad	behind alamgir masjid bara maidan	24.9162371	67.0207785	100.0	https://www.openstreetmap.org/node/5130498611	Pending Review
KHI-0120	Yasin Eye Hospital		Shah Jahan Avenue	24.93908	67.0735862	80.95	https://www.openstreetmap.org/node/5133102877	Pending Review
KHI-0120	Ansari Eye Hospital		Shahrah e Usman	24.9735532	67.067793	79.07	https://www.openstreetmap.org/node/5130498598	Pending Review
KHI-0121	Aqeela Latif Memorial Hospital		Service Lane	25.0012	67.063981	100.0	https://www.openstreetmap.org/node/5071297221	Pending Review
KHI-0121	Aqeela Latif Memorial Hospital		Sector 5 A 4 North Karachi Twp	25.0014214	67.0638129	100.0	https://www.openstreetmap.org/node/12235013140	Pending Review
KHI-0121	Bilqees Memorial Hospital		Korangi Road	24.819112	67.1071389	76.36	https://www.openstreetmap.org/node/4769800425	Pending Review
KHI-0122	Arif Shah Hospital		Federal B Area Dastagir Block 9 Gulberg Town,	24.9244502	67.0717512	100.0	https://www.openstreetmap.org/node/12154002032	Pending Review
KHI-0122	Mariam Hospital		Shaheed-e-Millat Express Way	24.8504456	67.0881702	78.79	https://www.openstreetmap.org/node/4791866145	Pending Review
KHI-0122	Bahria hospital			25.0155865	67.3110444	78.79	https://www.openstreetmap.org/node/6339320886	Pending Review
KHI-0123	Ali Medical Complex		Shahrah e Faisal	24.8863792	67.1547019	90.0	https://www.openstreetmap.org/node/4737625706	Pending Review
KHI-0123	Zubaida Medical Complex		Shahrah e Qaddafi	24.9392869	67.016865	86.36	https://www.openstreetmap.org/node/5088577369	Pending Review
KHI-0123	Nawab Medical Complex		Mehran Highway	24.8377416	67.2170675	85.71	https://www.openstreetmap.org/node/5103425098	Pending Review
KHI-0124	Karachi Psychiatric Hospital	Nazimabad	Nawab Siddique Ali Khan Road	24.917029	67.030941	85.19	https://www.openstreetmap.org/node/5128052897	Pending Review
KHI-0124	Anwar Clinic & Hospital	Shah Faisal Town	Shah Faisal	24.8747076	67.1305803	72.34	https://www.openstreetmap.org/node/5130498609	Pending Review
KHI-0124	Babar Hospital		University Road	24.8980493	67.0693077	70.0	https://www.openstreetmap.org/node/4781359939	Pending Review
KHI-0125	Bagh E Halar General Hospital		Nishtar Road	24.8727691	67.0179339	100.0	https://www.openstreetmap.org/node/5119821451	Pending Review
KHI-0125	Ayesha General Hospital		Khayaban e Hadeed	24.8666265	67.3578774	80.77	https://www.openstreetmap.org/node/5068951561	Pending Review
KHI-0125	Ayesha General Hospital عائشہ جنرل ہسپتال			24.866496	67.3579109	80.77	https://www.openstreetmap.org/node/5476033525	Pending Review
KHI-0126	Bahria hospital			25.0155865	67.3110444	100.0	https://www.openstreetmap.org/node/6339320886	Pending Review
KHI-0126	Mariam Hospital		Shaheed-e-Millat Express Way	24.8504456	67.0881702	86.67	https://www.openstreetmap.org/node/4791866145	Pending Review
KHI-0126	Baldia Hospital		Landhi Road	24.8239846	67.1419456	86.67	https://www.openstreetmap.org/node/5130682867	Pending Review
KHI-0127	Bait-ul-sukoon Cancer hospital		Lal Muhammad Chaudary Rd	24.8728007	67.0734853	100.0	https://www.openstreetmap.org/node/4773397455	Pending Review
KHI-0127	Balqis Cancer Hospital		Shahrah-e-Jahangir	24.9283662	67.0636422	76.92	https://www.openstreetmap.org/node/5112691243	Pending Review
KHI-0127	Qurat Ul Ann Hospital		Saudabad Road	24.9020507	67.1890059	66.67	https://www.openstreetmap.org/node/5269189188	Pending Review
KHI-0128	Bakht Bhari Hospital			24.8437439	67.0731544	100.0	https://www.openstreetmap.org/node/7229485427	Pending Review
KHI-0128	Bakht Bhari Hospital			24.8437247	67.0731898	100.0	https://www.openstreetmap.org/way/774899027	Pending Review
KHI-0128	Babar Hospital		University Road	24.8980493	67.0693077	82.35	https://www.openstreetmap.org/node/4781359939	Pending Review
KHI-0129	Baldia Hospital		Landhi Road	24.8239846	67.1419456	100.0	https://www.openstreetmap.org/node/5130682867	Pending Review
KHI-0129	Baldia Hospital		Landhi Road	24.8345128	67.1773668	100.0	https://www.openstreetmap.org/node/5133527584	Pending Review
KHI-0129	Bahria hospital			25.0155865	67.3110444	86.67	https://www.openstreetmap.org/node/6339320886	Pending Review
KHI-0130	Balqis Cancer Hospital		Shahrah-e-Jahangir	24.9283662	67.0636422	100.0	https://www.openstreetmap.org/node/5112691243	Pending Review
KHI-0130	Bait-ul-sukoon Cancer hospital		Lal Muhammad Chaudary Rd	24.8728007	67.0734853	76.92	https://www.openstreetmap.org/node/4773397455	Pending Review
KHI-0130	Baldia Hospital		Landhi Road	24.8239846	67.1419456	75.68	https://www.openstreetmap.org/node/5130682867	Pending Review
KHI-0131	Banaras National Hospital		Shahrah e Qaddafi	24.9430161	67.0084993	100.0	https://www.openstreetmap.org/node/5088685994	Pending Review
KHI-0131	Liaquat National Hospital	Nazimabad	Nawab Siddique Ali Khan Road	24.9139086	67.0308414	80.0	https://www.openstreetmap.org/node/5079542899	Pending Review
KHI-0131	Liaquat National Hospital		Stadium Road	24.8922795	67.0682447	80.0	https://www.openstreetmap.org/relation/17336275	Pending Review
KHI-0132	Bantva Anis Hospital		Ashfaq Inam Elahi Road	24.8774074	67.0706386	100.0	https://www.openstreetmap.org/node/4793640281	Pending Review
KHI-0132	Al Nas Hospital		Street Number 6	24.8764061	67.1627406	74.29	https://www.openstreetmap.org/node/5130354341	Pending Review
KHI-0132	Tabani Hospital			24.8448354	67.0729399	74.29	https://www.openstreetmap.org/node/7229485438	Pending Review
KHI-0133	Baqai Hospital - Gadap		Gadap Road	24.9879388	67.2133669	100.0	https://www.openstreetmap.org/node/5133037189	Pending Review
KHI-0133	Babar Hospital		University Road	24.8980493	67.0693077	70.59	https://www.openstreetmap.org/node/4781359939	Pending Review
KHI-0133	Aga Hospital			25.0224775	67.128776	68.75	https://www.openstreetmap.org/node/4741616553	Pending Review
KHI-0134	Baqai University Hospital	Nazimabad	Nawab Siddique Ali Khan Road	24.9160963	67.0308507	100.0	https://www.openstreetmap.org/node/5117205313	Pending Review
KHI-0134	Hamdard University Hospital		M.A. Jinnah Road	24.8680139	67.0302428	84.62	https://www.openstreetmap.org/node/5105590644	Pending Review
KHI-0134	Agha Khan University Hospital	Defence Housing Authority	Khayaban-e-Jami	24.8293087	67.0655315	83.02	https://www.openstreetmap.org/node/4791846692	Pending Review
KHI-0135	Batool General Hospital		Abul Asar Hafeez Jalandhari Road	24.9336331	67.1396225	86.96	https://www.openstreetmap.org/node/4773122772	Pending Review
KHI-0135	Mariam General Hospital		C73 Allama Rasheed Turabi Rd, Block H North Nazimabad Town	24.9344684	67.0530074	86.96	https://www.openstreetmap.org/node/12164752016	Pending Review
KHI-0135	Atia General Hospital		National Highway	24.8820016	67.1831665	86.36	https://www.openstreetmap.org/node/5130682839	Pending Review
KHI-0136	Ashiq Memorial Hospital		Allama Iqbal Road	24.847436	67.087076	87.5	https://www.openstreetmap.org/node/5133026866	Pending Review
KHI-0136	Ashiq Memorial Hospital		R3XP+3QG, Manzoor Colony Sector F Manzoor Colon	24.8477274	67.0869931	87.5	https://www.openstreetmap.org/node/12188129311	Pending Review
KHI-0136	Ashfaq Memorial Hospital		University Road	24.9088159	67.0840837	85.71	https://www.openstreetmap.org/node/5128335472	Pending Review
KHI-0137	Batool General Hospital		Abul Asar Hafeez Jalandhari Road	24.9336331	67.1396225	100.0	https://www.openstreetmap.org/node/4773122772	Pending Review
KHI-0137	Atia General Hospital		National Highway	24.8820016	67.1831665	86.36	https://www.openstreetmap.org/node/5130682839	Pending Review
KHI-0137	Rajput General Hospital		Abul Hassan Isphani Road	24.9388803	67.1010623	82.61	https://www.openstreetmap.org/node/5130954920	Pending Review
KHI-0139	Begum Haji Yousuf Hospital		Delhi Colony, Block 8, off Khaliq-uz-Zaman Road, Clifton,	24.8321465	67.0409233	100.0	https://www.openstreetmap.org/node/12161817397	Pending Review
KHI-0139	Ameena Yousu Hospital		Hub Chowki Road	24.9003721	66.9693586	72.34	https://www.openstreetmap.org/node/5336782561	Pending Review
KHI-0139	Burhani Hospital		Bembridge Road	24.8529168	67.0099872	66.67	https://www.openstreetmap.org/node/5128368405	Pending Review
KHI-0140	Bilal Welfare Hospital		Hawks Bay Road	24.8667544	66.9367266	100.0	https://www.openstreetmap.org/node/5091556132	Pending Review
KHI-0140	Khalil Welfare Eye Hospital		Godhra Road	24.9723063	67.0704884	77.55	https://www.openstreetmap.org/node/5132720024	Pending Review
KHI-0140	Child Care Hospital		R4CJ+RVM, Landhi Rd, Gulzar Colony Sector 32 B Korangi,	24.822029	67.1321899	73.17	https://www.openstreetmap.org/node/12144315074	Pending Review
KHI-0141	Bilqees Memorial Hospital		Korangi Road	24.819112	67.1071389	100.0	https://www.openstreetmap.org/node/4769800425	Pending Review
KHI-0141	Ashiq Memorial Hospital		Allama Iqbal Road	24.847436	67.087076	83.33	https://www.openstreetmap.org/node/5133026866	Pending Review
KHI-0141	Ashiq Memorial Hospital		R3XP+3QG, Manzoor Colony Sector F Manzoor Colon	24.8477274	67.0869931	83.33	https://www.openstreetmap.org/node/12188129311	Pending Review
KHI-0142	Bismillah Bhukhari Hospital			24.8485	67.0777758	100.0	https://www.openstreetmap.org/node/7241491369	Pending Review
KHI-0142	Bakht Bhari Hospital			24.8437439	67.0731544	76.6	https://www.openstreetmap.org/node/7229485427	Pending Review
KHI-0142	Bakht Bhari Hospital			24.8437247	67.0731898	76.6	https://www.openstreetmap.org/way/774899027	Pending Review
KHI-0143	Boulevard Hospital	Defence Housing Authority	DHA Phase 1	24.8370967	67.0698798	100.0	https://www.openstreetmap.org/node/4774619852	Pending Review
KHI-0143	Babar Hospital		University Road	24.8980493	67.0693077	75.0	https://www.openstreetmap.org/node/4781359939	Pending Review
KHI-0143	SoulMind Hospital		Plot No.B, 230, Block N North NazimabPlot No.B, 230, Block N North Nazimabad Town	24.9454446	67.0638038	74.29	https://www.openstreetmap.org/node/12144317661	Pending Review
KHI-0144	Cantonment General Hospital			24.8610403	67.0410163	100.0	https://www.openstreetmap.org/way/723893980	Pending Review
KHI-0144	Chiniot General Hospital		Vita Chowrangi	24.842633	67.1331502	82.35	https://www.openstreetmap.org/node/5259800626	Pending Review
KHI-0144	Ahmed General Hospital		Tipu Sultan Road	24.8746136	67.0843045	81.63	https://www.openstreetmap.org/node/4790118548	Pending Review
KHI-0145	Central Hospital Usmanabad سینٹرل ہسپتال		Azeem Plaza, near Garden West Area, Garden West Garden West Area	24.8744311	67.0153648	100.0	https://www.openstreetmap.org/node/12141723961	Pending Review
KHI-0145	City Dental Hospital Baqai	Nazimabad	Nawab Siddique Ali Khan Road	24.9206526	67.0310378	69.23	https://www.openstreetmap.org/node/5239180001	Pending Review
KHI-0145	Mental Hospital		A Street	24.8915554	67.0821405	68.29	https://www.openstreetmap.org/node/5101083936	Pending Review
KHI-0146	Child Care Hospital		R4CJ+RVM, Landhi Rd, Gulzar Colony Sector 32 B Korangi,	24.822029	67.1321899	100.0	https://www.openstreetmap.org/node/12144315074	Pending Review
KHI-0146	Health Care Hospital	North Nazimabad Town	North Nazimabad Block A	24.929171	67.0349076	82.05	https://www.openstreetmap.org/node/5226273855	Pending Review
KHI-0146	Family Care Hospital		Khalid Bin Walid Rd, Block 2 P.E.C.H.S.,	24.8758363	67.0581406	82.05	https://www.openstreetmap.org/node/12289882042	Pending Review
KHI-0147	The Children Hospital		Fatima Road	24.8804544	67.1859505	85.0	https://www.openstreetmap.org/node/5133028136	Pending Review
KHI-0147	Child Care Hospital		R4CJ+RVM, Landhi Rd, Gulzar Colony Sector 32 B Korangi,	24.822029	67.1321899	84.21	https://www.openstreetmap.org/node/12144315074	Pending Review
KHI-0147	HOPE Children Hospital		021-32245531 021, 41-A Gurumandir Chowrangi, behind Sabeel Wali Masjid, Soldier Bazaar Amil Colony,	24.878368	67.0380112	82.93	https://www.openstreetmap.org/node/12250406708	Pending Review
KHI-0148	City Hospital		Super Link Road	24.9656974	67.1723123	100.0	https://www.openstreetmap.org/node/5127942425	Pending Review
KHI-0148	MI Hospital		Shahrah-e-Pakistan	24.9415696	67.081327	83.33	https://www.openstreetmap.org/node/5127858328	Pending Review
KHI-0148	Clifton Hospital	Clifton	Clifton	24.8211201	67.0314052	82.76	https://www.openstreetmap.org/node/4785947196	Pending Review
KHI-0149	Clifton City Hospital		Khaleeq uz Zaman Road	24.83048	67.0413377	100.0	https://www.openstreetmap.org/node/4798720931	Pending Review
KHI-0149	Clifton Hospital	Clifton	Clifton	24.8211201	67.0314052	86.49	https://www.openstreetmap.org/node/4785947196	Pending Review
KHI-0149	City Hospital		Super Link Road	24.9656974	67.1723123	76.47	https://www.openstreetmap.org/node/5127942425	Pending Review
KHI-0150	Clifton Hospital	Clifton	Clifton	24.8211201	67.0314052	100.0	https://www.openstreetmap.org/node/4785947196	Pending Review
KHI-0150	Clifton City Hospital		Khaleeq uz Zaman Road	24.83048	67.0413377	86.49	https://www.openstreetmap.org/node/4798720931	Pending Review
KHI-0150	City Hospital		Super Link Road	24.9656974	67.1723123	82.76	https://www.openstreetmap.org/node/5127942425	Pending Review
KHI-0151	Clifton Kidney & General Hospital	Clifton	Clifton	24.8162234	67.0222861	100.0	https://www.openstreetmap.org/node/4761891272	Pending Review
KHI-0151	South Side General Hospital		TCF School Road	24.8371282	67.0763005	75.86	https://www.openstreetmap.org/node/5143276359	Pending Review
KHI-0151	Cantonment General Hospital			24.8610403	67.0410163	75.86	https://www.openstreetmap.org/way/723893980	Pending Review
KHI-0152	CMH Malir		Fouji Road	24.9494808	67.214321	100.0	https://www.openstreetmap.org/node/4344000389	Pending Review
KHI-0153	Dr Shazia Medical Centre & Maternity Home		C180 Noor Jahan Ave, Block D North Nazimabad Town	24.9442419	67.0373851	88.0	https://www.openstreetmap.org/node/12188254919	Pending Review
KHI-0153	Momin Medical Centre & Maternity Home		Clayton Road	24.8741217	67.0292483	87.32	https://www.openstreetmap.org/node/5130354330	Pending Review
KHI-0153	Zahid Medical Centre & Maternity Home		RCD Highway	25.0271753	66.8848939	87.32	https://www.openstreetmap.org/node/5314852221	Pending Review
\.


--
-- TOC entry 6268 (class 0 OID 18233)
-- Dependencies: 277
-- Data for Name: osm_published_fact; Type: TABLE DATA; Schema: sehatlink_research; Owner: postgres
--

COPY sehatlink_research.osm_published_fact (facility_id, field_name, field_value, source_url, source_tag, review_status, collected_at) FROM stdin;
OSM-node-12126169826	phone	02134817401	https://www.openstreetmap.org/node/12126169826	phone	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12126169826	website	https://sindlab.com.pk/	https://www.openstreetmap.org/node/12126169826	website	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12128496763	phone	03414225198	https://www.openstreetmap.org/node/12128496763	phone	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12137342778	website	https://hospitals.aku.edu/pakistan/Pages/default.aspx	https://www.openstreetmap.org/node/12137342778	website	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12132023705	phone	02136339930	https://www.openstreetmap.org/node/12132023705	phone	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12132023705	website	https://www.duhs.edu.pk/	https://www.openstreetmap.org/node/12132023705	website	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12140203159	phone	03313018560	https://www.openstreetmap.org/node/12140203159	phone	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12140205402	phone	03331219964	https://www.openstreetmap.org/node/12140205402	phone	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12149557821	phone	03453014937	https://www.openstreetmap.org/node/12149557821	phone	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12151407121	phone	03341208867	https://www.openstreetmap.org/node/12151407121	phone	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12154150384	phone	02134897906	https://www.openstreetmap.org/node/12154150384	phone	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12162733850	website	https://alkhidmat.com/	https://www.openstreetmap.org/node/12162733850	website	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12162739407	phone	02199260385	https://www.openstreetmap.org/node/12162739407	phone	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-4758017032	phone	+922134981190	https://www.openstreetmap.org/node/4758017032	phone	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-4758017032	email	info@kashifiqbal.com	https://www.openstreetmap.org/node/4758017032	email	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-4758017032	specialty	thalassemia	https://www.openstreetmap.org/node/4758017032	healthcare:speciality	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-4758017032	emergency	no	https://www.openstreetmap.org/node/4758017032	emergency	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-12140191699	phone	02132725233	https://www.openstreetmap.org/node/12140191699	phone	Pending Review	2026-11-29 16:27:11.339778+05
KHI-0017	website	https://kpws.org/	https://www.openstreetmap.org/way/874930240	website	Pending Review	2026-11-29 16:27:11.339778+05
KHI-0021	specialty	otolaryngology	https://www.openstreetmap.org/node/5128335472	healthcare:speciality	Pending Review	2026-11-29 16:27:11.339778+05
KHI-0056	phone	+92 (21) 3538 0000	https://www.openstreetmap.org/way/364303445	contact:phone	Pending Review	2026-11-29 16:27:11.339778+05
KHI-0056	emergency	yes	https://www.openstreetmap.org/way/364303445	emergency	Pending Review	2026-11-29 16:27:11.339778+05
OSM-node-4734023561	emergency	yes	https://www.openstreetmap.org/node/4734023561	emergency	Pending Review	2026-11-29 16:27:11.339778+05
KHI-0022	emergency	yes	https://www.openstreetmap.org/relation/17336276	emergency	Pending Review	2026-11-29 16:27:11.339778+05
KHI-0075	emergency	yes	https://www.openstreetmap.org/relation/17336275	emergency	Pending Review	2026-11-29 16:27:11.339778+05
\.


--
-- TOC entry 6269 (class 0 OID 18250)
-- Dependencies: 278
-- Data for Name: provisional_facility_location; Type: TABLE DATA; Schema: sehatlink_research; Owner: postgres
--

COPY sehatlink_research.provisional_facility_location (facility_id, osm_name, latitude, longitude, source_url, osm_address, review_status, collected_at) FROM stdin;
KHI-0083	A.O. HOSPITAL	24.9179128	67.032076	https://www.openstreetmap.org/node/12184233855	4-F, 15/6 Dr Muhammad Ali Shah Rd, Nazimabad No. 4 Block 4 Nazimabad, Karachi, Karachi City, Sindh 74700, Pakistan	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0084	Abdul Rehman General Hospital	24.9334116	67.0164182	https://www.openstreetmap.org/node/5133026919	Manghopir Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0085	Abdullah Abad Hospital	25.0335222	67.0607859	https://www.openstreetmap.org/node/5329124584	Surjani Town Sector 6	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0087	Abdus Samad Memorial Hospital	24.9090098	67.0485471	https://www.openstreetmap.org/node/12155978396	General Post Office,Liaquatabad Underpass, Block 4 Liaquatabad Town, Karachi,	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0088	Adamjee Eye Hospital	24.8852695	67.0830814	https://www.openstreetmap.org/node/5128618762	Ameer Khusro Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0089	Afsar Memorial Hospital	24.8787474	67.0596398	https://www.openstreetmap.org/node/12285052319	Khalid Bin Walid Rd, Block 3 PECHS	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0090	Ahmed General Hospital	24.8746136	67.0843045	https://www.openstreetmap.org/node/4790118548	Tipu Sultan Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0093	AL NOOR EYE HOSPITAL	24.8375709	67.0675494	https://www.openstreetmap.org/node/5130374118	DHA Phase 1	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0094	Al Razi Hospital	24.8409832	67.1873521	https://www.openstreetmap.org/node/5133370625	Landhi Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0096	Al Rehmat Hospital	24.9142766	66.9577417	https://www.openstreetmap.org/node/12287798427	Gulshan-e-Habeeb Sector 5 Gulshan e Habib, Karachi, Karachi City, Sindh, Pakistan	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0097	Al Sadat Hospital	24.9141737	66.9579246	https://www.openstreetmap.org/node/12287866215	24 Market Rd, Sector 5-A, Saeedabad Sector 5 Baldia, Karachi City, Sindh 75760, Pakistan	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0099	Al Tibri General Hospital	24.8850609	67.2251216	https://www.openstreetmap.org/node/5156794596	Memon Goth Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0102	Al-Ibrahim Eye Hospital	24.8848673	67.2247678	https://www.openstreetmap.org/node/4767647536	Memon Goth Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0107	Al-Mujeeb Hospital	25.0239302	67.0651327	https://www.openstreetmap.org/node/5329382230	Lyari Basti Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0108	Al-Shifa Hospital & Maternity Home	24.8763229	67.1807897	https://www.openstreetmap.org/node/5287119639	Jamia Milla Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0111	Alvi Dental Hospital	24.8563966	67.0544131	https://www.openstreetmap.org/node/479737407	SMCHS	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0115	Anabiya General hospital	24.9279014	67.0241786	https://www.openstreetmap.org/node/12196745579	Plot 117, Allama Iqbal Town Block W Nazimabad,	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0117	Anjuman e Ehbab Dar ul Shifa Hospital	24.9378212	67.0491073	https://www.openstreetmap.org/node/5174094341	North Nazimabad Block H	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0120	APWA Shirin EYE Hospital	24.9162371	67.0207785	https://www.openstreetmap.org/node/5130498611	behind alamgir masjid bara maidan	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0122	Arif Shah Hospital	24.9244502	67.0717512	https://www.openstreetmap.org/node/12154002032	Federal B Area Dastagir Block 9 Gulberg Town,	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0125	Bagh E Halar General Hospital	24.8727691	67.0179339	https://www.openstreetmap.org/node/5119821451	Nishtar Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0127	Bait-ul-sukoon Cancer hospital	24.8728007	67.0734853	https://www.openstreetmap.org/node/4773397455	Lal Muhammad Chaudary Rd	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0130	Balqis Cancer Hospital	24.9283662	67.0636422	https://www.openstreetmap.org/node/5112691243	Shahrah-e-Jahangir	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0131	Banaras National Hospital	24.9430161	67.0084993	https://www.openstreetmap.org/node/5088685994	Shahrah e Qaddafi	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0132	Bantva Anis Hospital	24.8774074	67.0706386	https://www.openstreetmap.org/node/4793640281	Ashfaq Inam Elahi Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0133	Baqai Hospital - Gadap	24.9879388	67.2133669	https://www.openstreetmap.org/node/5133037189	Gadap Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0134	Baqai University Hospital	24.9160963	67.0308507	https://www.openstreetmap.org/node/5117205313	Nawab Siddique Ali Khan Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0137	Batool General Hospital	24.9336331	67.1396225	https://www.openstreetmap.org/node/4773122772	Abul Asar Hafeez Jalandhari Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0139	Begum Haji Yousuf Hospital	24.8321465	67.0409233	https://www.openstreetmap.org/node/12161817397	Delhi Colony, Block 8, off Khaliq-uz-Zaman Road, Clifton,	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0140	Bilal Welfare Hospital	24.8667544	66.9367266	https://www.openstreetmap.org/node/5091556132	Hawks Bay Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0141	Bilqees Memorial Hospital	24.819112	67.1071389	https://www.openstreetmap.org/node/4769800425	Korangi Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0143	Boulevard Hospital	24.8370967	67.0698798	https://www.openstreetmap.org/node/4774619852	DHA Phase 1	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0149	Clifton City Hospital	24.83048	67.0413377	https://www.openstreetmap.org/node/4798720931	Khaleeq uz Zaman Road	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0150	Clifton Hospital	24.8211201	67.0314052	https://www.openstreetmap.org/node/4785947196	Clifton	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0151	Clifton Kidney & General Hospital	24.8162234	67.0222861	https://www.openstreetmap.org/node/4761891272	Clifton	Pending Review	2026-11-29 17:00:38.923826+05
KHI-0152	CMH Malir	24.9494808	67.214321	https://www.openstreetmap.org/node/4344000389	Fouji Road	Pending Review	2026-11-29 17:00:38.923826+05
\.


--
-- TOC entry 6295 (class 0 OID 0)
-- Dependencies: 246
-- Name: app_user_user_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.app_user_user_id_seq', 17, true);


--
-- TOC entry 6296 (class 0 OID 0)
-- Dependencies: 267
-- Name: audit_log_audit_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.audit_log_audit_id_seq', 56, true);


--
-- TOC entry 6297 (class 0 OID 0)
-- Dependencies: 258
-- Name: consent_consent_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.consent_consent_id_seq', 14, true);


--
-- TOC entry 6298 (class 0 OID 0)
-- Dependencies: 235
-- Name: department_department_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.department_department_id_seq', 273, true);


--
-- TOC entry 6299 (class 0 OID 0)
-- Dependencies: 242
-- Name: doctor_doctor_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.doctor_doctor_id_seq', 597, true);


--
-- TOC entry 6300 (class 0 OID 0)
-- Dependencies: 272
-- Name: doctor_schedule_schedule_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.doctor_schedule_schedule_id_seq', 323, true);


--
-- TOC entry 6301 (class 0 OID 0)
-- Dependencies: 261
-- Name: hospital_operational_info_operational_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.hospital_operational_info_operational_id_seq', 3, true);


--
-- TOC entry 6302 (class 0 OID 0)
-- Dependencies: 254
-- Name: hospital_patient_link_link_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.hospital_patient_link_link_id_seq', 13, true);


--
-- TOC entry 6303 (class 0 OID 0)
-- Dependencies: 250
-- Name: hospital_staff_staff_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.hospital_staff_staff_id_seq', 6, true);


--
-- TOC entry 6304 (class 0 OID 0)
-- Dependencies: 256
-- Name: medical_record_record_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.medical_record_record_id_seq', 26, true);


--
-- TOC entry 6305 (class 0 OID 0)
-- Dependencies: 252
-- Name: patient_identity_identity_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.patient_identity_identity_id_seq', 8, true);


--
-- TOC entry 6306 (class 0 OID 0)
-- Dependencies: 248
-- Name: patient_patient_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.patient_patient_id_seq', 10, true);


--
-- TOC entry 6307 (class 0 OID 0)
-- Dependencies: 263
-- Name: referral_referral_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.referral_referral_id_seq', 7, true);


--
-- TOC entry 6308 (class 0 OID 0)
-- Dependencies: 265
-- Name: referral_status_history_history_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.referral_status_history_history_id_seq', 30, true);


--
-- TOC entry 6309 (class 0 OID 0)
-- Dependencies: 244
-- Name: role_role_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.role_role_id_seq', 4, true);


--
-- TOC entry 6310 (class 0 OID 0)
-- Dependencies: 237
-- Name: service_service_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.service_service_id_seq', 485, true);


--
-- TOC entry 6311 (class 0 OID 0)
-- Dependencies: 233
-- Name: specialty_specialty_id_seq; Type: SEQUENCE SET; Schema: sehatlink; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink.specialty_specialty_id_seq', 489, true);


--
-- TOC entry 6312 (class 0 OID 0)
-- Dependencies: 269
-- Name: demo_location_location_id_seq; Type: SEQUENCE SET; Schema: sehatlink_research; Owner: postgres
--

SELECT pg_catalog.setval('sehatlink_research.demo_location_location_id_seq', 8, true);


--
-- TOC entry 5966 (class 2606 OID 17685)
-- Name: app_user app_user_email_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.app_user
    ADD CONSTRAINT app_user_email_key UNIQUE (email);


--
-- TOC entry 5968 (class 2606 OID 17683)
-- Name: app_user app_user_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.app_user
    ADD CONSTRAINT app_user_pkey PRIMARY KEY (user_id);


--
-- TOC entry 6012 (class 2606 OID 17969)
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (audit_id);


--
-- TOC entry 5998 (class 2606 OID 17836)
-- Name: consent consent_consent_id_patient_id_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.consent
    ADD CONSTRAINT consent_consent_id_patient_id_key UNIQUE (consent_id, patient_id);


--
-- TOC entry 6000 (class 2606 OID 17834)
-- Name: consent consent_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.consent
    ADD CONSTRAINT consent_pkey PRIMARY KEY (consent_id);


--
-- TOC entry 6002 (class 2606 OID 17852)
-- Name: consent_record consent_record_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.consent_record
    ADD CONSTRAINT consent_record_pkey PRIMARY KEY (consent_id, record_id);


--
-- TOC entry 5946 (class 2606 OID 17568)
-- Name: department department_department_name_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.department
    ADD CONSTRAINT department_department_name_key UNIQUE (department_name);


--
-- TOC entry 5948 (class 2606 OID 17566)
-- Name: department department_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.department
    ADD CONSTRAINT department_pkey PRIMARY KEY (department_id);


--
-- TOC entry 5960 (class 2606 OID 17649)
-- Name: doctor doctor_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.doctor
    ADD CONSTRAINT doctor_pkey PRIMARY KEY (doctor_id);


--
-- TOC entry 6018 (class 2606 OID 18080)
-- Name: doctor_schedule doctor_schedule_doctor_id_day_name_timings_venue_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.doctor_schedule
    ADD CONSTRAINT doctor_schedule_doctor_id_day_name_timings_venue_key UNIQUE (doctor_id, day_name, timings, venue);


--
-- TOC entry 6020 (class 2606 OID 18078)
-- Name: doctor_schedule doctor_schedule_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.doctor_schedule
    ADD CONSTRAINT doctor_schedule_pkey PRIMARY KEY (schedule_id);


--
-- TOC entry 5956 (class 2606 OID 17607)
-- Name: facility_department facility_department_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.facility_department
    ADD CONSTRAINT facility_department_pkey PRIMARY KEY (facility_id, department_id);


--
-- TOC entry 6022 (class 2606 OID 18108)
-- Name: facility_published_detail facility_published_detail_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.facility_published_detail
    ADD CONSTRAINT facility_published_detail_pkey PRIMARY KEY (facility_id, field_name, source_url);


--
-- TOC entry 5958 (class 2606 OID 17626)
-- Name: facility_service facility_service_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.facility_service
    ADD CONSTRAINT facility_service_pkey PRIMARY KEY (facility_id, service_id);


--
-- TOC entry 5954 (class 2606 OID 17588)
-- Name: facility_specialty facility_specialty_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.facility_specialty
    ADD CONSTRAINT facility_specialty_pkey PRIMARY KEY (facility_id, specialty_id);


--
-- TOC entry 5939 (class 2606 OID 17545)
-- Name: healthcare_facility healthcare_facility_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.healthcare_facility
    ADD CONSTRAINT healthcare_facility_pkey PRIMARY KEY (facility_id);


--
-- TOC entry 6004 (class 2606 OID 17878)
-- Name: hospital_operational_info hospital_operational_info_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_operational_info
    ADD CONSTRAINT hospital_operational_info_pkey PRIMARY KEY (operational_id);


--
-- TOC entry 5986 (class 2606 OID 17765)
-- Name: hospital_patient_link hospital_patient_link_facility_id_local_mrn_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_patient_link
    ADD CONSTRAINT hospital_patient_link_facility_id_local_mrn_key UNIQUE (facility_id, local_mrn);


--
-- TOC entry 5988 (class 2606 OID 17767)
-- Name: hospital_patient_link hospital_patient_link_patient_id_facility_id_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_patient_link
    ADD CONSTRAINT hospital_patient_link_patient_id_facility_id_key UNIQUE (patient_id, facility_id);


--
-- TOC entry 5990 (class 2606 OID 17763)
-- Name: hospital_patient_link hospital_patient_link_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_patient_link
    ADD CONSTRAINT hospital_patient_link_pkey PRIMARY KEY (link_id);


--
-- TOC entry 5974 (class 2606 OID 17719)
-- Name: hospital_staff hospital_staff_facility_id_employee_code_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_staff
    ADD CONSTRAINT hospital_staff_facility_id_employee_code_key UNIQUE (facility_id, employee_code);


--
-- TOC entry 5976 (class 2606 OID 17715)
-- Name: hospital_staff hospital_staff_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_staff
    ADD CONSTRAINT hospital_staff_pkey PRIMARY KEY (staff_id);


--
-- TOC entry 5978 (class 2606 OID 17717)
-- Name: hospital_staff hospital_staff_user_id_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_staff
    ADD CONSTRAINT hospital_staff_user_id_key UNIQUE (user_id);


--
-- TOC entry 5992 (class 2606 OID 17802)
-- Name: medical_record medical_record_blob_reference_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.medical_record
    ADD CONSTRAINT medical_record_blob_reference_key UNIQUE (blob_reference);


--
-- TOC entry 5994 (class 2606 OID 17800)
-- Name: medical_record medical_record_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.medical_record
    ADD CONSTRAINT medical_record_pkey PRIMARY KEY (record_id);


--
-- TOC entry 5996 (class 2606 OID 17804)
-- Name: medical_record medical_record_record_id_patient_id_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.medical_record
    ADD CONSTRAINT medical_record_record_id_patient_id_key UNIQUE (record_id, patient_id);


--
-- TOC entry 5980 (class 2606 OID 17748)
-- Name: patient_identity patient_identity_identity_reference_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.patient_identity
    ADD CONSTRAINT patient_identity_identity_reference_key UNIQUE (identity_reference);


--
-- TOC entry 5982 (class 2606 OID 17746)
-- Name: patient_identity patient_identity_patient_id_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.patient_identity
    ADD CONSTRAINT patient_identity_patient_id_key UNIQUE (patient_id);


--
-- TOC entry 5984 (class 2606 OID 17744)
-- Name: patient_identity patient_identity_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.patient_identity
    ADD CONSTRAINT patient_identity_pkey PRIMARY KEY (identity_id);


--
-- TOC entry 5970 (class 2606 OID 17699)
-- Name: patient patient_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.patient
    ADD CONSTRAINT patient_pkey PRIMARY KEY (patient_id);


--
-- TOC entry 5972 (class 2606 OID 17701)
-- Name: patient patient_user_id_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.patient
    ADD CONSTRAINT patient_user_id_key UNIQUE (user_id);


--
-- TOC entry 6006 (class 2606 OID 17909)
-- Name: referral referral_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.referral
    ADD CONSTRAINT referral_pkey PRIMARY KEY (referral_id);


--
-- TOC entry 6008 (class 2606 OID 17911)
-- Name: referral referral_request_reference_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.referral
    ADD CONSTRAINT referral_request_reference_key UNIQUE (request_reference);


--
-- TOC entry 6010 (class 2606 OID 17947)
-- Name: referral_status_history referral_status_history_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.referral_status_history
    ADD CONSTRAINT referral_status_history_pkey PRIMARY KEY (history_id);


--
-- TOC entry 5962 (class 2606 OID 17668)
-- Name: role role_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.role
    ADD CONSTRAINT role_pkey PRIMARY KEY (role_id);


--
-- TOC entry 5964 (class 2606 OID 17670)
-- Name: role role_role_name_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.role
    ADD CONSTRAINT role_role_name_key UNIQUE (role_name);


--
-- TOC entry 5950 (class 2606 OID 17577)
-- Name: service service_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.service
    ADD CONSTRAINT service_pkey PRIMARY KEY (service_id);


--
-- TOC entry 5952 (class 2606 OID 17579)
-- Name: service service_service_name_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.service
    ADD CONSTRAINT service_service_name_key UNIQUE (service_name);


--
-- TOC entry 5942 (class 2606 OID 17555)
-- Name: specialty specialty_pkey; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.specialty
    ADD CONSTRAINT specialty_pkey PRIMARY KEY (specialty_id);


--
-- TOC entry 5944 (class 2606 OID 17557)
-- Name: specialty specialty_specialty_name_key; Type: CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.specialty
    ADD CONSTRAINT specialty_specialty_name_key UNIQUE (specialty_name);


--
-- TOC entry 6026 (class 2606 OID 18222)
-- Name: bulk_location_review_stage bulk_location_review_stage_pkey; Type: CONSTRAINT; Schema: sehatlink_research; Owner: postgres
--

ALTER TABLE ONLY sehatlink_research.bulk_location_review_stage
    ADD CONSTRAINT bulk_location_review_stage_pkey PRIMARY KEY (facility_id, source_url);


--
-- TOC entry 6014 (class 2606 OID 17988)
-- Name: demo_location demo_location_pkey; Type: CONSTRAINT; Schema: sehatlink_research; Owner: postgres
--

ALTER TABLE ONLY sehatlink_research.demo_location
    ADD CONSTRAINT demo_location_pkey PRIMARY KEY (location_id);


--
-- TOC entry 6016 (class 2606 OID 17997)
-- Name: directory_research_source directory_research_source_pkey; Type: CONSTRAINT; Schema: sehatlink_research; Owner: postgres
--

ALTER TABLE ONLY sehatlink_research.directory_research_source
    ADD CONSTRAINT directory_research_source_pkey PRIMARY KEY (source_url);


--
-- TOC entry 6024 (class 2606 OID 18144)
-- Name: facility_location_candidate facility_location_candidate_pkey; Type: CONSTRAINT; Schema: sehatlink_research; Owner: postgres
--

ALTER TABLE ONLY sehatlink_research.facility_location_candidate
    ADD CONSTRAINT facility_location_candidate_pkey PRIMARY KEY (facility_id, source_url);


--
-- TOC entry 6028 (class 2606 OID 18241)
-- Name: osm_published_fact osm_published_fact_pkey; Type: CONSTRAINT; Schema: sehatlink_research; Owner: postgres
--

ALTER TABLE ONLY sehatlink_research.osm_published_fact
    ADD CONSTRAINT osm_published_fact_pkey PRIMARY KEY (facility_id, field_name, field_value, source_url);


--
-- TOC entry 6030 (class 2606 OID 18260)
-- Name: provisional_facility_location provisional_facility_location_pkey; Type: CONSTRAINT; Schema: sehatlink_research; Owner: postgres
--

ALTER TABLE ONLY sehatlink_research.provisional_facility_location
    ADD CONSTRAINT provisional_facility_location_pkey PRIMARY KEY (facility_id);


--
-- TOC entry 5940 (class 1259 OID 17546)
-- Name: idx_facility_location; Type: INDEX; Schema: sehatlink; Owner: postgres
--

CREATE INDEX idx_facility_location ON sehatlink.healthcare_facility USING gist (location);


--
-- TOC entry 6071 (class 2620 OID 17990)
-- Name: healthcare_facility trg_facility_location; Type: TRIGGER; Schema: sehatlink; Owner: postgres
--

CREATE TRIGGER trg_facility_location BEFORE INSERT OR UPDATE ON sehatlink.healthcare_facility FOR EACH ROW EXECUTE FUNCTION sehatlink.update_facility_location();


--
-- TOC entry 6039 (class 2606 OID 17686)
-- Name: app_user app_user_role_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.app_user
    ADD CONSTRAINT app_user_role_id_fkey FOREIGN KEY (role_id) REFERENCES sehatlink.role(role_id);


--
-- TOC entry 6064 (class 2606 OID 17970)
-- Name: audit_log audit_log_actor_user_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.audit_log
    ADD CONSTRAINT audit_log_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES sehatlink.app_user(user_id);


--
-- TOC entry 6050 (class 2606 OID 17837)
-- Name: consent consent_patient_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.consent
    ADD CONSTRAINT consent_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES sehatlink.patient(patient_id);


--
-- TOC entry 6051 (class 2606 OID 17842)
-- Name: consent consent_recipient_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.consent
    ADD CONSTRAINT consent_recipient_facility_id_fkey FOREIGN KEY (recipient_facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6052 (class 2606 OID 17853)
-- Name: consent_record consent_record_consent_id_patient_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.consent_record
    ADD CONSTRAINT consent_record_consent_id_patient_id_fkey FOREIGN KEY (consent_id, patient_id) REFERENCES sehatlink.consent(consent_id, patient_id);


--
-- TOC entry 6053 (class 2606 OID 17858)
-- Name: consent_record consent_record_record_id_patient_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.consent_record
    ADD CONSTRAINT consent_record_record_id_patient_id_fkey FOREIGN KEY (record_id, patient_id) REFERENCES sehatlink.medical_record(record_id, patient_id);


--
-- TOC entry 6037 (class 2606 OID 17650)
-- Name: doctor doctor_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.doctor
    ADD CONSTRAINT doctor_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6065 (class 2606 OID 18081)
-- Name: doctor_schedule doctor_schedule_doctor_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.doctor_schedule
    ADD CONSTRAINT doctor_schedule_doctor_id_fkey FOREIGN KEY (doctor_id) REFERENCES sehatlink.doctor(doctor_id);


--
-- TOC entry 6038 (class 2606 OID 17655)
-- Name: doctor doctor_specialty_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.doctor
    ADD CONSTRAINT doctor_specialty_id_fkey FOREIGN KEY (specialty_id) REFERENCES sehatlink.specialty(specialty_id);


--
-- TOC entry 6033 (class 2606 OID 17613)
-- Name: facility_department facility_department_department_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.facility_department
    ADD CONSTRAINT facility_department_department_id_fkey FOREIGN KEY (department_id) REFERENCES sehatlink.department(department_id);


--
-- TOC entry 6034 (class 2606 OID 17608)
-- Name: facility_department facility_department_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.facility_department
    ADD CONSTRAINT facility_department_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6066 (class 2606 OID 18109)
-- Name: facility_published_detail facility_published_detail_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.facility_published_detail
    ADD CONSTRAINT facility_published_detail_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6035 (class 2606 OID 17627)
-- Name: facility_service facility_service_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.facility_service
    ADD CONSTRAINT facility_service_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6036 (class 2606 OID 17632)
-- Name: facility_service facility_service_service_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.facility_service
    ADD CONSTRAINT facility_service_service_id_fkey FOREIGN KEY (service_id) REFERENCES sehatlink.service(service_id);


--
-- TOC entry 6031 (class 2606 OID 17589)
-- Name: facility_specialty facility_specialty_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.facility_specialty
    ADD CONSTRAINT facility_specialty_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6032 (class 2606 OID 17594)
-- Name: facility_specialty facility_specialty_specialty_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.facility_specialty
    ADD CONSTRAINT facility_specialty_specialty_id_fkey FOREIGN KEY (specialty_id) REFERENCES sehatlink.specialty(specialty_id);


--
-- TOC entry 6054 (class 2606 OID 17879)
-- Name: hospital_operational_info hospital_operational_info_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_operational_info
    ADD CONSTRAINT hospital_operational_info_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6055 (class 2606 OID 17884)
-- Name: hospital_operational_info hospital_operational_info_service_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_operational_info
    ADD CONSTRAINT hospital_operational_info_service_id_fkey FOREIGN KEY (service_id) REFERENCES sehatlink.service(service_id);


--
-- TOC entry 6056 (class 2606 OID 17889)
-- Name: hospital_operational_info hospital_operational_info_updated_by_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_operational_info
    ADD CONSTRAINT hospital_operational_info_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES sehatlink.hospital_staff(staff_id);


--
-- TOC entry 6044 (class 2606 OID 17773)
-- Name: hospital_patient_link hospital_patient_link_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_patient_link
    ADD CONSTRAINT hospital_patient_link_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6045 (class 2606 OID 17768)
-- Name: hospital_patient_link hospital_patient_link_patient_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_patient_link
    ADD CONSTRAINT hospital_patient_link_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES sehatlink.patient(patient_id);


--
-- TOC entry 6046 (class 2606 OID 17778)
-- Name: hospital_patient_link hospital_patient_link_verified_by_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_patient_link
    ADD CONSTRAINT hospital_patient_link_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES sehatlink.hospital_staff(staff_id);


--
-- TOC entry 6041 (class 2606 OID 17725)
-- Name: hospital_staff hospital_staff_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_staff
    ADD CONSTRAINT hospital_staff_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6042 (class 2606 OID 17720)
-- Name: hospital_staff hospital_staff_user_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.hospital_staff
    ADD CONSTRAINT hospital_staff_user_id_fkey FOREIGN KEY (user_id) REFERENCES sehatlink.app_user(user_id);


--
-- TOC entry 6047 (class 2606 OID 17805)
-- Name: medical_record medical_record_patient_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.medical_record
    ADD CONSTRAINT medical_record_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES sehatlink.patient(patient_id);


--
-- TOC entry 6048 (class 2606 OID 17815)
-- Name: medical_record medical_record_source_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.medical_record
    ADD CONSTRAINT medical_record_source_facility_id_fkey FOREIGN KEY (source_facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6049 (class 2606 OID 17810)
-- Name: medical_record medical_record_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.medical_record
    ADD CONSTRAINT medical_record_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES sehatlink.app_user(user_id);


--
-- TOC entry 6043 (class 2606 OID 17749)
-- Name: patient_identity patient_identity_patient_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.patient_identity
    ADD CONSTRAINT patient_identity_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES sehatlink.patient(patient_id);


--
-- TOC entry 6040 (class 2606 OID 17702)
-- Name: patient patient_user_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.patient
    ADD CONSTRAINT patient_user_id_fkey FOREIGN KEY (user_id) REFERENCES sehatlink.app_user(user_id);


--
-- TOC entry 6057 (class 2606 OID 17927)
-- Name: referral referral_created_by_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.referral
    ADD CONSTRAINT referral_created_by_fkey FOREIGN KEY (created_by) REFERENCES sehatlink.hospital_staff(staff_id);


--
-- TOC entry 6058 (class 2606 OID 17912)
-- Name: referral referral_patient_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.referral
    ADD CONSTRAINT referral_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES sehatlink.patient(patient_id);


--
-- TOC entry 6059 (class 2606 OID 17922)
-- Name: referral referral_receiving_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.referral
    ADD CONSTRAINT referral_receiving_facility_id_fkey FOREIGN KEY (receiving_facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6060 (class 2606 OID 17917)
-- Name: referral referral_sending_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.referral
    ADD CONSTRAINT referral_sending_facility_id_fkey FOREIGN KEY (sending_facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6061 (class 2606 OID 17932)
-- Name: referral referral_specialty_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.referral
    ADD CONSTRAINT referral_specialty_id_fkey FOREIGN KEY (specialty_id) REFERENCES sehatlink.specialty(specialty_id);


--
-- TOC entry 6062 (class 2606 OID 17953)
-- Name: referral_status_history referral_status_history_changed_by_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.referral_status_history
    ADD CONSTRAINT referral_status_history_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES sehatlink.hospital_staff(staff_id);


--
-- TOC entry 6063 (class 2606 OID 17948)
-- Name: referral_status_history referral_status_history_referral_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink; Owner: postgres
--

ALTER TABLE ONLY sehatlink.referral_status_history
    ADD CONSTRAINT referral_status_history_referral_id_fkey FOREIGN KEY (referral_id) REFERENCES sehatlink.referral(referral_id);


--
-- TOC entry 6068 (class 2606 OID 18223)
-- Name: bulk_location_review_stage bulk_location_review_stage_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink_research; Owner: postgres
--

ALTER TABLE ONLY sehatlink_research.bulk_location_review_stage
    ADD CONSTRAINT bulk_location_review_stage_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6067 (class 2606 OID 18145)
-- Name: facility_location_candidate facility_location_candidate_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink_research; Owner: postgres
--

ALTER TABLE ONLY sehatlink_research.facility_location_candidate
    ADD CONSTRAINT facility_location_candidate_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6069 (class 2606 OID 18242)
-- Name: osm_published_fact osm_published_fact_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink_research; Owner: postgres
--

ALTER TABLE ONLY sehatlink_research.osm_published_fact
    ADD CONSTRAINT osm_published_fact_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


--
-- TOC entry 6070 (class 2606 OID 18261)
-- Name: provisional_facility_location provisional_facility_location_facility_id_fkey; Type: FK CONSTRAINT; Schema: sehatlink_research; Owner: postgres
--

ALTER TABLE ONLY sehatlink_research.provisional_facility_location
    ADD CONSTRAINT provisional_facility_location_facility_id_fkey FOREIGN KEY (facility_id) REFERENCES sehatlink.healthcare_facility(facility_id);


-- Completed on 2026-12-09 00:43:44

--
-- PostgreSQL database dump complete
--

\unrestrict iU1OU9c66WIlA1N6wrowbKSccbf7TgAYeq5mAmOQ8SWGnUchRAFu8Hv4WfLpjBm

