const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const { query, tenantSchema } = require('../services/db');
const { authenticate, authorize, requireInstitution } = require('../middleware/auth');
const { enqueueAIJob } = require('../services/redis');
const logger = require('../services/logger');

const MANAGEABLE_ROLES = [
    'director', 'academic_secretary', 'pedagogical_coordinator',
    'finance_admin', 'it_admin', 'maintenance', 'wellbeing', 'teacher', 'student', 'parent'
];

// GET /api/users — list users in institution
router.get('/', authenticate, requireInstitution, async (req, res) => {
    const { role, status, search, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = 'WHERE 1=1';
    const params = [];
    let idx = 1;

    if (role)   { whereClause += ` AND role = $${idx++}`;   params.push(role); }
    if (status) { whereClause += ` AND status = $${idx++}`; params.push(status); }
    if (search) {
        whereClause += ` AND (first_name ILIKE $${idx} OR last_name ILIKE $${idx} OR email ILIKE $${idx})`;
        params.push(`%${search}%`); idx++;
    }

    try {
        const { rows } = await query(`
            SELECT id, email, role, status, first_name, last_name, avatar_url,
                   phone, last_login, created_at
            FROM users ${whereClause}
            ORDER BY last_name, first_name
            LIMIT $${idx} OFFSET $${idx + 1}
        `, [...params, limit, offset], req.schema);

        const { rows: total } = await query(
            `SELECT COUNT(*) FROM users ${whereClause}`, params, req.schema
        );

        res.json({ users: rows, total: parseInt(total[0].count), page: parseInt(page), limit: parseInt(limit) });
    } catch (err) {
        logger.error('list users:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// POST /api/users — create user
router.post('/', authenticate, requireInstitution,
    authorize('super_director', 'director', 'academic_secretary'), [
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 8 }),
    body('role').isIn(MANAGEABLE_ROLES),
    body('first_name').trim().notEmpty(),
    body('last_name').trim().notEmpty()
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { email, password, role, first_name, last_name, phone, birth_date, document_number } = req.body;

    try {
        const { rows: existing } = await query(
            'SELECT id FROM users WHERE email = $1', [email], req.schema
        );
        if (existing.length) return res.status(409).json({ error: 'El email ya está en uso' });

        const hashed = await bcrypt.hash(password, 12);
        const { rows: [user] } = await query(`
            INSERT INTO users (email, password, role, first_name, last_name, phone, birth_date, document_number)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING id, email, role, first_name, last_name, status, created_at
        `, [email, hashed, role, first_name, last_name, phone || null, birth_date || null, document_number || null],
        req.schema);

        // Initialize stats for students
        if (role === 'student') {
            await query('INSERT INTO student_stats (student_id) VALUES ($1) ON CONFLICT DO NOTHING',
                [user.id], req.schema);

            // Enqueue welcome AI job
            await enqueueAIJob(req.institutionSlug, 'student_welcome', {
                student_id: user.id,
                student_name: `${first_name} ${last_name}`,
                student_email: email
            }, 8);
        }

        res.status(201).json({ user });
    } catch (err) {
        logger.error('create user:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// GET /api/users/:id
router.get('/:id', authenticate, requireInstitution, async (req, res) => {
    try {
        const { rows } = await query(`
            SELECT u.*, ss.total_sessions, ss.avg_score, ss.streak_days,
                   ss.last_activity_at, ss.ai_profile, ss.weekly_report
            FROM users u
            LEFT JOIN student_stats ss ON ss.student_id = u.id
            WHERE u.id = $1
        `, [req.params.id], req.schema);

        if (!rows.length) return res.status(404).json({ error: 'Usuario no encontrado' });

        // Remove password from response
        const { password, ...user } = rows[0];
        res.json({ user });
    } catch (err) {
        logger.error('get user:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// PATCH /api/users/:id
router.patch('/:id', authenticate, requireInstitution, async (req, res) => {
    const allowed = ['first_name', 'last_name', 'phone', 'avatar_url', 'status', 'metadata'];
    const updates = {};
    for (const key of allowed) {
        if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (!Object.keys(updates).length) return res.status(400).json({ error: 'Sin campos' });

    // Only admins can change status; users can update their own profile
    if (updates.status && !['super_director', 'director', 'academic_secretary'].includes(req.user.role)) {
        return res.status(403).json({ error: 'Sin permisos para cambiar el estado' });
    }

    if (req.user.sub !== req.params.id && !['super_director', 'director', 'academic_secretary'].includes(req.user.role)) {
        return res.status(403).json({ error: 'Sin permisos' });
    }

    try {
        const sets = Object.keys(updates).map((k, i) => `${k} = $${i + 2}`).join(', ');
        await query(
            `UPDATE users SET ${sets}, updated_at = NOW() WHERE id = $1`,
            [req.params.id, ...Object.values(updates)], req.schema
        );
        res.json({ message: 'Usuario actualizado' });
    } catch (err) {
        logger.error('update user:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

module.exports = router;
