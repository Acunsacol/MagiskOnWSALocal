const router  = require('express').Router();
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const { query, tenantSchema } = require('../services/db');
const { authenticate }        = require('../middleware/auth');
const logger                  = require('../services/logger');

function signToken(payload) {
    return jwt.sign(payload, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
        subject: payload.sub
    });
}

// POST /api/auth/super-login — Super admin login
router.post('/super-login', [
    body('email').isEmail().normalizeEmail(),
    body('password').notEmpty()
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { email, password } = req.body;
    try {
        const { rows } = await query(
            'SELECT * FROM public.super_admins WHERE email = $1 AND is_active = true',
            [email]
        );
        if (!rows.length) return res.status(401).json({ error: 'Credenciales inválidas' });

        const admin = rows[0];
        const valid = await bcrypt.compare(password, admin.password);
        if (!valid) return res.status(401).json({ error: 'Credenciales inválidas' });

        await query('UPDATE public.super_admins SET last_login = NOW() WHERE id = $1', [admin.id]);

        const token = signToken({ sub: admin.id, role: 'super_admin', name: admin.name, email: admin.email });
        res.json({ token, user: { id: admin.id, name: admin.name, email: admin.email, role: 'super_admin' } });
    } catch (err) {
        logger.error('super-login error:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// POST /api/auth/login — Tenant user login
router.post('/login', [
    body('email').isEmail().normalizeEmail(),
    body('password').notEmpty(),
    body('institution_slug').notEmpty()
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { email, password, institution_slug } = req.body;
    try {
        // Verify institution exists
        const { rows: insts } = await query(
            "SELECT id, slug, name, status FROM public.institutions WHERE slug = $1",
            [institution_slug]
        );
        if (!insts.length) return res.status(404).json({ error: 'Institución no encontrada' });
        if (insts[0].status === 'suspended') return res.status(403).json({ error: 'Institución suspendida' });

        const schema = tenantSchema(institution_slug);
        const { rows } = await query(
            "SELECT * FROM users WHERE email = $1 AND status = 'active'",
            [email], schema
        );
        if (!rows.length) return res.status(401).json({ error: 'Credenciales inválidas' });

        const user = rows[0];
        const valid = await bcrypt.compare(password, user.password);
        if (!valid) return res.status(401).json({ error: 'Credenciales inválidas' });

        await query('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id], schema);

        const token = signToken({
            sub: user.id,
            role: user.role,
            institution_slug,
            institution_name: insts[0].name,
            name: `${user.first_name} ${user.last_name}`,
            email: user.email
        });

        res.json({
            token,
            user: {
                id: user.id,
                first_name: user.first_name,
                last_name: user.last_name,
                email: user.email,
                role: user.role,
                avatar_url: user.avatar_url,
                institution_slug,
                institution_name: insts[0].name
            }
        });
    } catch (err) {
        logger.error('login error:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
    res.json({ user: req.user });
});

// POST /api/auth/refresh
router.post('/refresh', authenticate, async (req, res) => {
    const { sub, role, institution_slug, institution_name, name, email } = req.user;
    const token = signToken({ sub, role, institution_slug, institution_name, name, email });
    res.json({ token });
});

module.exports = router;
