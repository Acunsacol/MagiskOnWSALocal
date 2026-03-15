-- ═══════════════════════════════════════════════════════════════════
-- EDUCA.AI — Migration 002: Seed Super Admin
-- ═══════════════════════════════════════════════════════════════════
-- Password será sobreescrito por la app en startup si SUPER_ADMIN_PASSWORD está seteado.
-- Default hash = 'Admin1234!' con bcrypt cost 12

INSERT INTO public.super_admins (email, password, name)
SELECT
    COALESCE(current_setting('educaai.super_admin_email', true), 'admin@educaai.io'),
    -- bcrypt hash of 'Admin1234!' — la app lo reemplaza en el primer boot
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQyCgSepg3PQPvxb2RAQV/VBe',
    'Super Admin'
WHERE NOT EXISTS (SELECT 1 FROM public.super_admins LIMIT 1);
