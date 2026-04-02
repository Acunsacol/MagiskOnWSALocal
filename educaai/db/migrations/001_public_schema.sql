-- ═══════════════════════════════════════════════════════════════════
-- EDUCA.AI — Migration 001: Public Schema (Global Multi-Tenant)
-- ═══════════════════════════════════════════════════════════════════

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ─────────────────────────────────────────────
-- ENUMS
-- ─────────────────────────────────────────────
CREATE TYPE institution_modality AS ENUM ('physical', 'virtual', 'hybrid');
CREATE TYPE institution_status   AS ENUM ('active', 'suspended', 'trial', 'cancelled');
CREATE TYPE plan_type            AS ENUM ('trial', 'starter', 'professional', 'enterprise');

-- ─────────────────────────────────────────────
-- BILLING PLANS
-- ─────────────────────────────────────────────
CREATE TABLE public.plans (
    id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name          plan_type    NOT NULL UNIQUE,
    display_name  VARCHAR(100) NOT NULL,
    max_students  INTEGER      NOT NULL DEFAULT 100,
    max_teachers  INTEGER      NOT NULL DEFAULT 10,
    max_courses   INTEGER      NOT NULL DEFAULT 20,
    features      JSONB        NOT NULL DEFAULT '{}',
    price_monthly NUMERIC(10,2) NOT NULL DEFAULT 0,
    price_yearly  NUMERIC(10,2) NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

INSERT INTO public.plans (name, display_name, max_students, max_teachers, max_courses, price_monthly, price_yearly, features) VALUES
('trial',        'Trial 30 días',  30,   3,   5,   0,     0,      '{"ai_agents": false, "games_3d": true,  "auto_reports": false}'),
('starter',      'Starter',       100,  10,  20,  29.99, 299.99, '{"ai_agents": true,  "games_3d": true,  "auto_reports": false}'),
('professional', 'Professional',  500,  50,  100, 79.99, 799.99, '{"ai_agents": true,  "games_3d": true,  "auto_reports": true}'),
('enterprise',   'Enterprise',    -1,   -1,  -1,  0,     0,      '{"ai_agents": true,  "games_3d": true,  "auto_reports": true, "custom_branding": true}');

-- ─────────────────────────────────────────────
-- SUPER ADMINS
-- ─────────────────────────────────────────────
CREATE TABLE public.super_admins (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email        VARCHAR(255) UNIQUE NOT NULL,
    password     VARCHAR(255)        NOT NULL,
    name         VARCHAR(255)        NOT NULL,
    is_active    BOOLEAN             NOT NULL DEFAULT TRUE,
    last_login   TIMESTAMPTZ,
    created_at   TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ         NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────────
-- INSTITUTIONS (tenants)
-- ─────────────────────────────────────────────
CREATE TABLE public.institutions (
    id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slug             VARCHAR(100)         UNIQUE NOT NULL,
    name             VARCHAR(255)         NOT NULL,
    modality         institution_modality NOT NULL DEFAULT 'hybrid',
    status           institution_status   NOT NULL DEFAULT 'trial',
    plan_id          UUID                 REFERENCES public.plans(id),
    logo_url         TEXT,
    primary_color    VARCHAR(7)           DEFAULT '#3B82F6',
    secondary_color  VARCHAR(7)           DEFAULT '#10B981',
    domain           VARCHAR(255),
    country          VARCHAR(2)           DEFAULT 'AR',
    timezone         VARCHAR(50)          DEFAULT 'America/Argentina/Buenos_Aires',
    language         VARCHAR(5)           DEFAULT 'es-AR',
    -- Módulos según modalidad
    modules          JSONB                NOT NULL DEFAULT '{}',
    -- Config de IA
    ai_config        JSONB                NOT NULL DEFAULT '{"ollama_model": "llama3.2:3b", "auto_agents": true}',
    -- Billing
    trial_ends_at    TIMESTAMPTZ,
    billing_cycle    VARCHAR(10)          DEFAULT 'monthly',
    next_billing_at  TIMESTAMPTZ,
    -- Metadata
    created_by       UUID                 REFERENCES public.super_admins(id),
    created_at       TIMESTAMPTZ          NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ          NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_institutions_slug   ON public.institutions(slug);
CREATE INDEX idx_institutions_status ON public.institutions(status);

-- ─────────────────────────────────────────────
-- GLOBAL AUDIT LOG
-- ─────────────────────────────────────────────
CREATE TABLE public.audit_log (
    id             BIGSERIAL PRIMARY KEY,
    institution_id UUID         REFERENCES public.institutions(id),
    actor_id       UUID,
    actor_role     VARCHAR(50),
    action         VARCHAR(100) NOT NULL,
    entity_type    VARCHAR(100),
    entity_id      UUID,
    payload        JSONB        DEFAULT '{}',
    ip_address     INET,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_institution ON public.audit_log(institution_id, created_at DESC);

-- ─────────────────────────────────────────────
-- FUNCTION: Create tenant schema
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.create_institution_schema(p_slug TEXT)
RETURNS VOID AS $$
DECLARE
    v_schema TEXT := 'inst_' || REPLACE(p_slug, '-', '_');
BEGIN
    -- Create schema
    EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I', v_schema);

    -- ── ENUMS (per schema) ────────────────────
    EXECUTE format('
        CREATE TYPE %I.user_role AS ENUM (
            ''super_director'', ''director'', ''academic_secretary'',
            ''pedagogical_coordinator'', ''finance_admin'', ''it_admin'',
            ''maintenance'', ''wellbeing'', ''teacher'', ''student'', ''parent''
        )', v_schema);

    EXECUTE format('
        CREATE TYPE %I.user_status AS ENUM (''active'', ''inactive'', ''suspended'', ''pending'')',
        v_schema);

    EXECUTE format('
        CREATE TYPE %I.lesson_type AS ENUM (''video'', ''text'', ''game_3d'', ''quiz'', ''live'')',
        v_schema);

    -- ── USERS ─────────────────────────────────
    EXECUTE format('
        CREATE TABLE %I.users (
            id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            email           VARCHAR(255) UNIQUE NOT NULL,
            password        VARCHAR(255) NOT NULL,
            role            %I.user_role NOT NULL,
            status          %I.user_status NOT NULL DEFAULT ''active'',
            first_name      VARCHAR(100) NOT NULL,
            last_name       VARCHAR(100) NOT NULL,
            avatar_url      TEXT,
            phone           VARCHAR(20),
            document_number VARCHAR(20),
            birth_date      DATE,
            metadata        JSONB NOT NULL DEFAULT ''{}'',
            last_login      TIMESTAMPTZ,
            created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )', v_schema, v_schema, v_schema);

    EXECUTE format('CREATE INDEX %I ON %I.users(role)', 'idx_' || v_schema || '_users_role', v_schema);
    EXECUTE format('CREATE INDEX %I ON %I.users(status)', 'idx_' || v_schema || '_users_status', v_schema);

    -- ── COURSES ───────────────────────────────
    EXECUTE format('
        CREATE TABLE %I.courses (
            id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            title           VARCHAR(255) NOT NULL,
            description     TEXT,
            subject         VARCHAR(100),
            grade_level     VARCHAR(50),
            teacher_id      UUID REFERENCES %I.users(id),
            cover_url       TEXT,
            is_published    BOOLEAN NOT NULL DEFAULT FALSE,
            curriculum_json JSONB NOT NULL DEFAULT ''[]'',
            settings        JSONB NOT NULL DEFAULT ''{}'',
            created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )', v_schema, v_schema);

    -- ── COURSE ENROLLMENTS ────────────────────
    EXECUTE format('
        CREATE TABLE %I.enrollments (
            id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            course_id   UUID REFERENCES %I.courses(id) ON DELETE CASCADE,
            student_id  UUID REFERENCES %I.users(id)  ON DELETE CASCADE,
            enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            progress    NUMERIC(5,2) NOT NULL DEFAULT 0,
            status      VARCHAR(20)  NOT NULL DEFAULT ''active'',
            UNIQUE(course_id, student_id)
        )', v_schema, v_schema, v_schema);

    -- ── LESSONS ───────────────────────────────
    EXECUTE format('
        CREATE TABLE %I.lessons (
            id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            course_id    UUID REFERENCES %I.courses(id) ON DELETE CASCADE,
            title        VARCHAR(255) NOT NULL,
            type         %I.lesson_type NOT NULL DEFAULT ''text'',
            content      JSONB NOT NULL DEFAULT ''{}'',
            order_index  INTEGER NOT NULL DEFAULT 0,
            duration_min INTEGER NOT NULL DEFAULT 12,
            is_published BOOLEAN NOT NULL DEFAULT FALSE,
            created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )', v_schema, v_schema, v_schema);

    -- ── GAME SESSIONS ─────────────────────────
    EXECUTE format('
        CREATE TABLE %I.game_sessions (
            id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            lesson_id      UUID REFERENCES %I.lessons(id),
            student_id     UUID REFERENCES %I.users(id),
            game_type      VARCHAR(50) NOT NULL,
            score          INTEGER NOT NULL DEFAULT 0,
            max_score      INTEGER NOT NULL DEFAULT 100,
            duration_sec   INTEGER NOT NULL DEFAULT 0,
            answers        JSONB NOT NULL DEFAULT ''[]'',
            completed      BOOLEAN NOT NULL DEFAULT FALSE,
            started_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            completed_at   TIMESTAMPTZ
        )', v_schema, v_schema, v_schema);

    EXECUTE format('CREATE INDEX %I ON %I.game_sessions(student_id, started_at DESC)',
        'idx_' || v_schema || '_games_student', v_schema);

    -- ── STUDENT LOGS (bitácora auto-alimentada) ──
    EXECUTE format('
        CREATE TABLE %I.logs_students (
            id             BIGSERIAL PRIMARY KEY,
            student_id     UUID REFERENCES %I.users(id),
            event_type     VARCHAR(50) NOT NULL,
            entity_type    VARCHAR(50),
            entity_id      UUID,
            data           JSONB NOT NULL DEFAULT ''{}'',
            ai_summary     TEXT,
            created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )', v_schema, v_schema);

    EXECUTE format('CREATE INDEX %I ON %I.logs_students(student_id, created_at DESC)',
        'idx_' || v_schema || '_logs_student', v_schema);

    -- ── TEACHER LOGS ──────────────────────────
    EXECUTE format('
        CREATE TABLE %I.logs_teachers (
            id             BIGSERIAL PRIMARY KEY,
            teacher_id     UUID REFERENCES %I.users(id),
            event_type     VARCHAR(50) NOT NULL,
            entity_type    VARCHAR(50),
            entity_id      UUID,
            data           JSONB NOT NULL DEFAULT ''{}'',
            ai_summary     TEXT,
            created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )', v_schema, v_schema);

    -- ── AI QUEUE ──────────────────────────────
    EXECUTE format('
        CREATE TABLE %I.ai_queue (
            id           BIGSERIAL PRIMARY KEY,
            job_type     VARCHAR(100) NOT NULL,
            priority     INTEGER NOT NULL DEFAULT 5,
            payload      JSONB NOT NULL DEFAULT ''{}'',
            status       VARCHAR(20) NOT NULL DEFAULT ''pending'',
            attempts     INTEGER NOT NULL DEFAULT 0,
            last_error   TEXT,
            scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            started_at   TIMESTAMPTZ,
            completed_at TIMESTAMPTZ,
            created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )', v_schema);

    EXECUTE format('CREATE INDEX %I ON %I.ai_queue(status, priority DESC, scheduled_at)',
        'idx_' || v_schema || '_ai_queue', v_schema);

    -- ── COMMUNICATIONS ────────────────────────
    EXECUTE format('
        CREATE TABLE %I.communications (
            id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            recipient_id UUID REFERENCES %I.users(id),
            type         VARCHAR(50) NOT NULL,
            subject      TEXT NOT NULL,
            body         TEXT NOT NULL,
            channel      VARCHAR(20) NOT NULL DEFAULT ''email'',
            status       VARCHAR(20) NOT NULL DEFAULT ''pending'',
            sent_at      TIMESTAMPTZ,
            opened_at    TIMESTAMPTZ,
            metadata     JSONB NOT NULL DEFAULT ''{}'',
            created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )', v_schema, v_schema);

    -- ── STUDENT PROGRESS STATS ────────────────
    EXECUTE format('
        CREATE TABLE %I.student_stats (
            student_id          UUID PRIMARY KEY REFERENCES %I.users(id),
            total_sessions      INTEGER NOT NULL DEFAULT 0,
            total_game_time_sec INTEGER NOT NULL DEFAULT 0,
            avg_score           NUMERIC(5,2) NOT NULL DEFAULT 0,
            streak_days         INTEGER NOT NULL DEFAULT 0,
            last_activity_at    TIMESTAMPTZ,
            weekly_report       JSONB NOT NULL DEFAULT ''{}'',
            ai_profile          JSONB NOT NULL DEFAULT ''{}'',
            updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )', v_schema, v_schema);

    -- ── FILES ─────────────────────────────────
    EXECUTE format('
        CREATE TABLE %I.files (
            id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            uploader_id  UUID REFERENCES %I.users(id),
            entity_type  VARCHAR(50),
            entity_id    UUID,
            filename     VARCHAR(255) NOT NULL,
            mime_type    VARCHAR(100),
            size_bytes   BIGINT,
            storage_path TEXT NOT NULL,
            is_public    BOOLEAN NOT NULL DEFAULT FALSE,
            created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )', v_schema, v_schema);

    RAISE NOTICE 'Schema % created successfully', v_schema;
END;
$$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────────
-- FUNCTION: Trigger updated_at
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
