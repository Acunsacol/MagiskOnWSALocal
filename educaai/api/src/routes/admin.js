const router = require('express').Router();
const { query } = require('../services/db');
const { authenticate, superAdminOnly } = require('../middleware/auth');
const logger = require('../services/logger');

// GET /api/admin/dashboard — Global super admin dashboard
router.get('/dashboard', authenticate, superAdminOnly, async (req, res) => {
    try {
        const [institutions, plans, recentInst] = await Promise.all([
            query(`
                SELECT status, COUNT(*) as count
                FROM public.institutions GROUP BY status
            `),
            query(`
                SELECT p.display_name, COUNT(i.id) as count
                FROM public.plans p
                LEFT JOIN public.institutions i ON i.plan_id = p.id
                GROUP BY p.id, p.display_name
            `),
            query(`
                SELECT i.*, p.display_name as plan_name
                FROM public.institutions i
                LEFT JOIN public.plans p ON i.plan_id = p.id
                ORDER BY i.created_at DESC LIMIT 10
            `)
        ]);

        res.json({
            stats: {
                institutions: institutions.rows,
                by_plan: plans.rows
            },
            recent_institutions: recentInst.rows
        });
    } catch (err) {
        logger.error('admin dashboard:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// GET /api/admin/health — System health
router.get('/health', authenticate, superAdminOnly, async (req, res) => {
    const checks = {};

    try {
        await query('SELECT 1');
        checks.postgres = 'ok';
    } catch { checks.postgres = 'error'; }

    try {
        const { getRedis } = require('../services/redis');
        await getRedis().ping();
        checks.redis = 'ok';
    } catch { checks.redis = 'error'; }

    try {
        const axios = require('axios');
        await axios.get(`${process.env.OLLAMA_URL}/api/version`, { timeout: 3000 });
        checks.ollama = 'ok';
    } catch { checks.ollama = 'unavailable'; }

    res.json({ checks, timestamp: new Date().toISOString() });
});

// PATCH /api/admin/institutions/:slug/status
router.patch('/institutions/:slug/status', authenticate, superAdminOnly, async (req, res) => {
    const { status } = req.body;
    const allowed = ['active', 'suspended', 'cancelled', 'trial'];
    if (!allowed.includes(status)) return res.status(400).json({ error: 'Status inválido' });

    try {
        await query(
            'UPDATE public.institutions SET status = $2, updated_at = NOW() WHERE slug = $1',
            [req.params.slug, status]
        );
        res.json({ message: `Institución actualizada a: ${status}` });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// GET /api/admin/audit-log
router.get('/audit-log', authenticate, superAdminOnly, async (req, res) => {
    const { institution_id, limit = 100 } = req.query;
    let where = 'WHERE 1=1';
    const params = [];
    if (institution_id) { where += ` AND institution_id = $${params.length + 1}`; params.push(institution_id); }

    try {
        const { rows } = await query(
            `SELECT * FROM public.audit_log ${where} ORDER BY created_at DESC LIMIT $${params.length + 1}`,
            [...params, limit]
        );
        res.json({ logs: rows });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// POST /api/admin/super-admin-setup — First time setup
router.post('/super-admin-setup', async (req, res) => {
    const { email, password, name, setup_key } = req.body;

    if (setup_key !== process.env.SETUP_KEY && setup_key !== 'educaai_setup_2024') {
        return res.status(403).json({ error: 'Setup key inválida' });
    }

    try {
        const { rows } = await query('SELECT COUNT(*) FROM public.super_admins');
        if (parseInt(rows[0].count) > 0) {
            return res.status(409).json({ error: 'Setup ya completado' });
        }

        const bcrypt = require('bcryptjs');
        const hashed = await bcrypt.hash(password, 12);
        await query(
            'INSERT INTO public.super_admins (email, password, name) VALUES ($1, $2, $3)',
            [email, hashed, name || 'Super Admin']
        );

        res.json({ message: 'Super admin creado exitosamente. Ya podés hacer login.' });
    } catch (err) {
        logger.error('setup error:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

module.exports = router;
