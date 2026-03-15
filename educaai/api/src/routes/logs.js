const router = require('express').Router();
const { query } = require('../services/db');
const { authenticate, authorize, requireInstitution } = require('../middleware/auth');
const logger = require('../services/logger');

// GET /api/logs/students/:studentId — Student bitácora
router.get('/students/:studentId', authenticate, requireInstitution, async (req, res) => {
    const { studentId } = req.params;
    const { event_type, limit = 50, offset = 0 } = req.query;

    // Only self or admin/teacher can view
    if (req.user.sub !== studentId && !['super_director', 'director', 'pedagogical_coordinator', 'teacher'].includes(req.user.role)) {
        return res.status(403).json({ error: 'Sin permisos' });
    }

    let where = 'WHERE student_id = $1';
    const params = [studentId];
    if (event_type) { where += ' AND event_type = $2'; params.push(event_type); }

    try {
        const { rows } = await query(`
            SELECT * FROM logs_students ${where}
            ORDER BY created_at DESC
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `, [...params, limit, offset], req.schema);

        const { rows: total } = await query(
            `SELECT COUNT(*) FROM logs_students ${where}`, params, req.schema
        );

        res.json({ logs: rows, total: parseInt(total[0].count) });
    } catch (err) {
        logger.error('student logs:', err);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// GET /api/logs/teachers/:teacherId — Teacher bitácora
router.get('/teachers/:teacherId', authenticate, requireInstitution,
    authorize('super_director', 'director', 'pedagogical_coordinator', 'teacher'), async (req, res) => {
    const { teacherId } = req.params;
    const { limit = 50, offset = 0 } = req.query;

    if (req.user.role === 'teacher' && req.user.sub !== teacherId) {
        return res.status(403).json({ error: 'Sin permisos' });
    }

    try {
        const { rows } = await query(`
            SELECT * FROM logs_teachers WHERE teacher_id = $1
            ORDER BY created_at DESC LIMIT $2 OFFSET $3
        `, [teacherId, limit, offset], req.schema);
        res.json({ logs: rows });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// POST /api/logs/students — Manual event logging (from frontend)
router.post('/students', authenticate, requireInstitution, async (req, res) => {
    const { event_type, entity_type, entity_id, data = {} } = req.body;
    if (!event_type) return res.status(400).json({ error: 'event_type requerido' });

    const studentId = req.user.role === 'student' ? req.user.sub : req.body.student_id;
    if (!studentId) return res.status(400).json({ error: 'student_id requerido' });

    try {
        await query(`
            INSERT INTO logs_students (student_id, event_type, entity_type, entity_id, data)
            VALUES ($1, $2, $3, $4, $5)
        `, [studentId, event_type, entity_type || null, entity_id || null, JSON.stringify(data)], req.schema);

        res.status(201).json({ message: 'Evento registrado' });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// GET /api/logs/summary/:studentId — AI-generated weekly summary
router.get('/summary/:studentId', authenticate, requireInstitution, async (req, res) => {
    try {
        const { rows } = await query(
            'SELECT ai_profile, weekly_report, updated_at FROM student_stats WHERE student_id = $1',
            [req.params.studentId], req.schema
        );
        if (!rows.length) return res.status(404).json({ error: 'Sin datos' });
        res.json(rows[0]);
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor' });
    }
});

module.exports = router;
