-- ═══════════════════════════════════════════════════════════════════
-- EDUCA.AI — Migration 002: Seed Super Admin
-- ═══════════════════════════════════════════════════════════════════
-- bcrypt hash of 'Admin1234!' cost 12

INSERT INTO public.super_admins (email, password, name)
SELECT
    'missnoeflourish@gmail.com',
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQyCgSepg3PQPvxb2RAQV/VBe',
    'Admin'
WHERE NOT EXISTS (SELECT 1 FROM public.super_admins LIMIT 1);
